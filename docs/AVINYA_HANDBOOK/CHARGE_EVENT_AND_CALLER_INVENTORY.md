# Charge Event and Caller Inventory

**Document version:** 0.1.0  
**Status:** Evidence inventory and proposed ownership map; not an implementation approval.  
**Inspected baseline:** `main` at `41614d24f31f3b7ece9623c910ee0155b3312ee8` (2026-11-22).  
**Scope:** Charge-producing clinical/operational paths and their current invoice/RCM callers, including OPD, IPD, diagnostics, surgery/OT, pharmacy, blood bank and insurance.  
**Purpose:** Select one authoritative charge-posting path per billable source event before schema or application changes.

## 1. Executive summary

The current application has two overlapping charge-posting mechanisms:

1. **Direct invoice-line writers** in Billing services and operational routers. They append `InvoiceLineItem` rows and update `Invoice.total_amount_paise` directly.
2. **RCM charge capture** through `post_clinical_charge()`, which appends an invoice line and a `ChargeCaptureEvent` with a unique `source_reference`.

These mechanisms both feed the existing Invoice. They are not yet one consistent charge-event contract. Several workflows have separate direct and RCM paths, and the RCM charge-event ledger does not cover every direct invoice line.

The immediate target is not a new parallel ledger. Keep Invoice and existing IDs as compatibility records; define a canonical charge command that links each source event/component to one invoice line, one pricing snapshot and (in the future) one obligation.

## 2. Current charge-event inventory

| Workflow | Source event / trigger | Current posting path | Current price source | Duplicate / reversal behavior | Inventory assessment |
|---|---|---|---|---|---|
| OPD consultation | Appointment transition to `IN_CONSULTATION` | `auto_bill_opd_consultation()` writes a line to encounter DRAFT invoice | `DoctorProfile.consultation_fee_paise` | Checks any invoice line with description prefix `OPD CONSULTATION:`; no stable charge event row | Direct invoice path only; no gate observed at this transition |
| IPD occupancy — midnight | Daily census run for active admission/current bed/date | `execute_midnight_census_charge_run()` -> `post_clinical_charge()` | `Bed.base_daily_rate_paise`, optionally capped by active plan room-rent cap | Stable `CENSUS-{encounter}-{bed}-{date}` reference; unique ChargeCaptureEvent source reference | RCM path; daily identity exists |
| IPD occupancy — discharge | Admission discharge; iterates BedTransferLog segments | `auto_bill_ipd_bed_stay()` writes direct invoice lines | Historical `BedTransferLog.unit_price_paise`, falling back to current Bed rate | Description includes transfer ID; checks existing line in invoice; no ChargeCaptureEvent | Separate occupancy path overlaps midnight census |
| Diagnostics / lab / radiology | Diagnostic order creation | `auto_bill_diagnostic_order()` writes parent service/package lines | `resolve_patient_service_price_paise()` using active insurance plan tariff or ServiceCatalog base price | Description includes order ID; no explicit duplicate check in this function; cancellation removes matching lines only from DRAFT invoices | Parent/package billing is present; retry and later-state reversal need review |
| Diagnostics — RCM event | Explicit RCM API call for clinical order/result event | `post_clinical_charge()` | `resolve_service_tariff()` when no explicit unit price supplied; request can supply unit price | Unique `ChargeCaptureEvent.source_reference`; duplicate returns 409 | Separate path can overlap order/package charges unless caller mapping is explicit |
| Surgery / OT / implants — operational | Surgery status transition to `COMPLETED` | `auto_bill_completed_surgery()` writes direct lines | Procedure via patient service resolver; OT via theatre hourly rate and duration; implant log `unit_price_paise` | Early guard checks for any line matching surgery case prefix; no ChargeCaptureEvent | Includes procedure, OT and implants; partial-posting retry risk |
| Surgery / OT — RCM | `POST /api/billing/rcm/surgeries/{id}/post-charges` | `post_surgery_completion_charges()` -> two `post_clinical_charge()` calls | OT rate x duration; procedure service tariff | Stable `SURGERY-OT-{id}` and `SURGERY-PROC-{id}` references | Competing procedure/OT path; does not include implants |
| Blood bank | Cross-match order issued to ward/OT | `auto_bill_blood_transfusion_issue()` writes direct invoice line | `BloodBagInventory.processing_fee_paise` | Bag number/description lookup on invoice; issue state prevents ordinary re-issue | Direct invoice path; not represented in ChargeCaptureEvent |
| Pharmacy dispensing | Prescription quantity dispensed | Pharmacy router creates/uses encounter DRAFT invoice and appends lines | `InventoryBatch.unit_price_paise` | RxItem ID embedded in line description; row locks and dispensed quantity guard; no separate charge event/idempotency key | High-priority cost-versus-selling-price semantics risk |
| Pharmacy return | Return of previously dispensed quantity | Restores stock; adjusts matching invoice line for DRAFT/UNPAID/PARTIAL; writes PharmacyReturnLog | Return credit calculated from batch unit price | Return log is evidence; paid invoice does not trigger an automatic cash refund; finance workflow handles excess collection | Financial credit and inventory return need distinct linked movements |
| Insurance settlement | Insurer/TPA claim settlement | Insurance route creates INSURANCE PaymentReceipt and updates invoice amount paid | Claim insurer-payable amount | Claim status/settlement reference; insurance receipt cannot be directly reversed by generic route | Settlement feeds invoice balance, but no obligation allocation |
| Manual / generic RCM | Explicit `POST /api/billing/rcm/post-clinical-charge` | `post_clinical_charge()` | Request may supply `unit_price_paise`; otherwise service tariff resolver | Unique `source_reference` | API permits caller-supplied price and must become a controlled exception, not normal caller behavior |

## 3. Evidence and implementation observations

### 3.1 OPD consultation

- `backend/domains/encounters/opd_router.py` calls `auto_bill_opd_consultation()` when an appointment transitions to `IN_CONSULTATION`.
- The service reads `DoctorProfile.consultation_fee_paise`, then writes one `InvoiceLineItem` directly.
- Duplicate prevention searches for any line with the description prefix `OPD CONSULTATION:` in the selected DRAFT invoice. This is not a stable source-event identity and could treat a different doctor/service as already billed.
- No general payment-gate evaluator is called in the inspected transition. Do not infer that the user-approved future OPD prepayment policy is implemented.
- Proposed canonical source identity: appointment/encounter + consultation occurrence + provider/service component. Repeated consultations must be represented as distinct occurrences.

### 3.2 IPD occupancy: two overlapping mechanisms

**Midnight census**
- Billing exposes `POST /api/billing/rcm/midnight-census-charges`.
- The census scans active admissions with a current bed and constructs `CENSUS-{encounter_id}-{bed_id}-{date}`.
- It resolves `Bed.base_daily_rate_paise` and may apply an insurance plan room-rent cap.
- It calls `post_clinical_charge()`, which writes both invoice line and ChargeCaptureEvent.

**Discharge-time stay calculation**
- ADT discharge calls `auto_bill_ipd_bed_stay()`.
- That function walks BedTransferLog segments, uses historical transfer rates where available and calculates billable days per segment.
- It writes direct invoice lines keyed by transfer log description; it does not create ChargeCaptureEvent rows.

**Conflict**
- Both paths charge room/bed accommodation for the same admission period and write to the same encounter invoice.
- If both are enabled for the same stay, the census daily charges and discharge interval charges can overlap and double-bill.
- Their calculations also differ: current bed and date per census versus historical bed-transfer segments and rounded-up segment days at discharge.
- The pilot must choose one authority. Recommended direction: one occupancy event model that records bed assignment intervals and daily/partial-day pricing deterministically; both daily operational posting and discharge reconciliation must consume the same event identities, never calculate independent overlapping charges.
- Before choosing daily versus discharge posting, hospital finance must approve day-boundary, partial-day, transfer-time, leave/hold, bed-change and tariff-change rules.

### 3.3 Diagnostics / lab / radiology

- Diagnostic order creation expands requested parent services/packages into executable DiagnosticTask rows.
- The order route then calls `auto_bill_diagnostic_order()` with the original ordered service IDs.
- The billing service charges the parent/package price once, intentionally avoiding billing each exploded child task as well.
- The current function has no explicit duplicate guard based on order/service identity. It appends lines on each invocation.
- Cancellation removes matching lines only from DRAFT invoices. It does not establish a full credit/reversal path for an already issued or settled invoice.
- A separate generic RCM endpoint supports `DIAGNOSTIC_VERIFIED` and other event types and can create a second charge for a diagnostic task/service if a caller uses it for an event already included in the parent package.
- Existing tests cover parent package/task explosion and generic RCM charge idempotency separately. They do not prove end-to-end prevention of a parent-package plus child-task double charge.
- Proposed rule: each catalog item must declare whether its billable unit is the parent package, individual components, or a configured combination. The chosen billable components are frozen on the order quote/snapshot. Result verification should not create a second charge unless the service contract explicitly defines a separately chargeable event.

### 3.4 Surgery / OT / implants: two completion paths

**Operational status path**
- `backend/domains/surgery/router.py` calls `auto_bill_completed_surgery()` when status becomes `COMPLETED`.
- This writes procedure fee, OT room fee and implant log items directly to the invoice.
- Its idempotency guard returns early if it finds any line matching the surgery case prefix. If a prior attempt partially wrote items, the early return can leave missing components unposted.

**RCM API path**
- Billing exposes `POST /api/billing/rcm/surgeries/{surgery_id}/post-charges`.
- It calls `post_surgery_completion_charges()`, which posts OT and procedure as separate ChargeCaptureEvents with stable source references.
- This function does not include implant components.
- The inspected helper fetches the surgery but does not itself require the surgery to be in COMPLETED state; route permission is billing/surgery write.

**Conflict**
- Both paths can write procedure and OT fees to the same invoice. If both are invoked for one surgery, they can double-bill those components.
- The two paths also use different duration/rounding rules and different idempotency identities.
- Recommended authority: the surgery completion event should emit a single componentized charge command for procedure, OT and each approved implant. Stable component identities must be unique. The operational route should not separately write lines if it delegates to the RCM posting service.
- A partial retry must resume missing components, not return merely because one case line exists.
- Implant price semantics (purchase cost, patient sale price or approved manual charge) must be confirmed before migration.

### 3.5 Blood bank

- Blood bag issue changes bag state to ISSUED, records `issued_at` and actor, then calls `auto_bill_blood_transfusion_issue()`.
- The service writes `processing_fee_paise` as a direct invoice line.
- The invoice description contains bag number/component details and is used for duplicate lookup.
- Bag state prevents ordinary repeat issue, but the financial event lacks a stable ChargeCaptureEvent identity and explicit link to a price snapshot.
- Confirm whether the billable unit is processing service only, component acquisition cost, or both as separate governed charge components. Do not infer from the current processing-fee field.

### 3.6 Pharmacy: inventory acquisition versus patient selling price

- `InventoryBatch.unit_price_paise` is entered when receiving an inventory batch and is used in stock valuation/reporting.
- Dispensing currently multiplies the quantity by that same batch unit price and writes the result to the patient's invoice.
- Return credits are also calculated using the batch unit price.
- The inspected model has no separate patient-facing selling tariff on the batch or medication master.
- The existing test explicitly expects 10 dispensed units at 1,500 paise per unit to be billed at 15,000 paise; it validates the current implementation, not that this is the correct commercial policy.
- Required separation: procurement/acquisition cost and inventory valuation must not implicitly determine patient sale price. Pricing must return the patient charge from the approved medication/service tariff and effective policy; returns reverse the original committed sale-price snapshot, not a newly resolved tariff or the batch acquisition cost.
- A return must create an inventory movement and a linked financial credit. Whether the patient receives cash refund, account credit or invoice adjustment is a separate finance decision.
- Partial dispense retry needs a stable dispense-command identity and item-level posting identities. Row locks and quantity caps are not a substitute for command idempotency.

### 3.7 Insurance / payer settlement

- Existing InsurancePreAuth is encounter/policy/diagnosis-linked and stores requested and approved amounts.
- Existing InsuranceClaim is unique per invoice and stores claimed amount, insurer payable, patient co-pay and settled amount.
- Claim settlement creates an INSURANCE PaymentReceipt and increments invoice amount paid.
- The ADT discharge route has a configurable no-dues check. It compares unpaid/partial invoice balances for the encounter with an APPROVED preauthorization amount and may allow routine discharge when the approved amount covers the outstanding balance.
- This is a discharge-only financial check, not a reusable OPD/diagnostics payment-gate contract. An approved preauthorization is evidence of potential coverage, not confirmed cash receipt.
- The preauthorization is not mapped to exact invoice-line/obligation components in the inspected model; the claim is invoice-level.
- Preserve the existing preauth/claim workflow and add obligation-level evidence and allocation only through a reviewed migration contract.

### 3.8 Generic RCM charge capture

- `post_clinical_charge()` checks a unique `ChargeCaptureEvent.source_reference`, resolves a tariff only when the caller does not provide a unit price, creates an invoice line, records the event and commits the session.
- The endpoint schema accepts `unit_price_paise` and `gst_rate_percent`; this makes caller-supplied prices possible.
- The unique source reference is a useful idempotency foundation, but callers need canonical namespaced source identities and request-hash conflict semantics.
- The event's foreign keys to encounter, patient and invoice use cascade deletion; invoice-line deletion sets the event line reference to NULL. That is not sufficient for an immutable financial history guarantee.
- The service commits internally. This creates a transaction-boundary hazard when called from a larger clinical workflow: charge posting may commit independently of the caller's broader state transition. Review atomicity before moving this service behind a shared command.
- Existing charge events cover RCM callers only. Direct invoice writers (OPD, discharge bed stay, diagnostics order, surgery operational path, blood bank and pharmacy) do not consistently create ChargeCaptureEvent rows.

## 4. Canonical source-event ownership proposal

| Source domain | Canonical billable source | Components to identify independently | One posting authority |
|---|---|---|---|
| OPD | Consultation occurrence | Consultation/provider/service, approved add-ons | Billing charge-commit command invoked by OPD transition |
| IPD | Bed occupancy interval / daily occupancy slice | Bed category, branch/ward, tariff interval, transfer, approved add-ons | One occupancy pricing/posting service; census and discharge are views/reconciliation, not competing writers |
| Diagnostics | Diagnostic order's billable composition | Parent package or component tests, quantities, repeats, special handling | One order-charge service; result verification only adds a charge if contract says so |
| Surgery | Completed surgery case | Procedure, OT duration, each implant, separately chargeable consumables | One surgery completion charge command |
| Blood bank | Issued blood component / processing event | Component, processing, cross-match or other separately approved services | One issue-charge command |
| Pharmacy | Dispense occurrence | Medication/product, dispensed quantity, sale-price snapshot, tax, return lineage | One dispense-charge command; acquisition ledger remains separate |
| Insurance | Claim adjudication/settlement | Payer responsibility per obligation, patient co-pay, adjustment, cash settlement | Payer workflow submits financial movements to Billing; does not mutate invoice totals directly |

The proposed Billing command must be idempotent and transactional, accept source identity and committed price snapshot references, validate tenant/branch/patient/encounter ownership, and return the existing result for an identical retry. Reuse current invoice and receipt records during migration.

## 5. Proposed priority register

| ID | Priority | Finding | Required decision / evidence |
|---|---|---|---|
| CHG-001 | P0 for billing rollout | IPD midnight census and discharge-time bed-stay billing overlap | Choose one occupancy charge authority and prove no double charge across transfer/discharge/census scenarios |
| CHG-002 | P0 for billing rollout | Surgery operational and RCM completion paths both bill procedure/OT | Select one path; prove component-level idempotency and partial retry behavior |
| CHG-003 | P1 | Pharmacy batch acquisition price is reused as patient invoice price | Finance approves separate acquisition-cost and patient-sale-price semantics; test returns against original sale snapshot |
| CHG-004 | P1 | Diagnostic parent/package charge can overlap generic task-level RCM charge | Define billable package composition and prohibit duplicate parent/component charging |
| CHG-005 | P1 | Direct invoice writers bypass ChargeCaptureEvent and shared pricing snapshot | Migrate all sources behind one Billing charge-commit contract |
| CHG-006 | P1 | Generic RCM API accepts caller-supplied unit price/tax rate | Restrict to a permissioned, reasoned, approved manual-price exception; normal path resolves server-side |
| CHG-007 | P1 | OPD consultation uses mutable DoctorProfile fee and description-based duplicate guard | Map provider/service tariff and stable consultation occurrence identity |
| CHG-008 | P1 | Blood bank and pharmacy direct writers lack common source-event ledger | Stable source identities and append-only financial correction links |
| CHG-009 | P1 | ChargeCaptureEvent is not immutable if parent invoice/encounter/patient is cascade-deleted | Define retention-safe FK/delete policy and DB-enforced audit/financial immutability |
| CHG-010 | P1 | Charge capture commits its own transaction inside helper | Define transaction ownership/outbox behavior and test atomic clinical + financial transition |
| CHG-011 | P1 | Diagnostic cancellation removes draft lines but no full issued-invoice correction path is established | Linked cancellation/credit/reversal behavior by invoice lifecycle |
| CHG-012 | P2 | IPD occupancy pricing uses differing rounding/time bases across paths | Hospital-approved timezone, cutoff, partial-day and transfer policy |
| CHG-013 | P2 | Surgery procedure/OT implementations use differing duration and rounding rules | One approved duration/minimum/rounding policy |
| CHG-014 | P2 | Implant and blood component price fields lack clear cost-versus-sale semantics | Confirm commercial meaning and approved charge mapping |

Priority is proposed engineering triage for the controlled pilot; it is not a claim of current production exposure or a compliance conclusion.

## 6. Required migration sequence

1. **Freeze this inventory** after reviewers confirm the exact code baseline and pilot workflow scope.
2. Obtain finance decisions for pharmacy sale price, implants, blood-bank components, bed occupancy rounding, diagnostic package composition, tax and post-commit returns/cancellations.
3. Choose exactly one charge authority for IPD occupancy and surgery completion.
4. Define canonical source-event/component identities and idempotency request semantics.
5. Finalize the charge-commit API and pricing snapshot linkage; preserve current Invoice and ChargeCaptureEvent IDs.
6. Implement a shadow comparison against legacy invoice-line totals before changing any writer.
7. Migrate one workflow at a time, with a compatibility adapter and reconciliation evidence.
8. Only after all charge sources use the same authority, introduce charge obligations/allocations and workflow payment gates.
9. Do not enable OPD/diagnostics enforcement until the hospital approves exact actions and clinical emergency/downtime exceptions.

## 7. Acceptance evidence required before implementation is considered safe

- IPD: multiple bed transfers, census reruns, discharge before/after census, backdated correction, tariff change, partial-day and concurrent census/discharge produce exactly one correct charge per approved occupancy interval.
- Surgery: duplicate completion request, partial failure/retry, both legacy endpoints called, implant added before completion and cancellation all produce no duplicate/missing component.
- Diagnostics: parent package, child tasks, repeated test, separate order, cancelled draft order and cancelled issued order follow explicit pricing/credit policy without duplicate charges.
- Pharmacy: acquisition cost differs from sale price; split-batch dispensing; partial retry; return of partial/full quantity; price change after dispense; refund approval and stock reversal reconcile exactly.
- OPD: repeated consultation occurrence, provider change, appointment retry and encounter correction do not suppress or duplicate a valid charge.
- Blood bank: issue retry, expired bag, reaction after issue and bag replacement preserve one processing charge per billable issue.
- Generic RCM: same idempotency key + same request replays safely; same key + different payload conflicts; caller cannot set an arbitrary price through ordinary permissions.
- Cross-workflow: all charges reconcile to invoice lines, price snapshots, source events and (when introduced) obligations; tenant/branch isolation and transaction rollback are proven.

## 8. Explicit non-goals

This document does not authorize code, migrations, production changes, universal payment gates, or a replacement billing ledger. It does not choose hospital tariff values, discount limits, payer contract rules, accounting treatment or clinical emergency exceptions. It does not change the approved database-per-tenant architecture.
