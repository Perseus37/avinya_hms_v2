# Billing Integrity and Charge Ownership Matrix

**Document version:** 0.1.0  
**Status:** Proposed workflow contract. It does not authorize implementation or pilot policy.  
**Compatibility baseline:** Preliminary source inventory in PRICING_LEGACY_MIGRATION_MAP.md; revalidate the target branch and runtime call graph before coding.

## 1. Purpose

This matrix assigns one authoritative origin to each billable event and defines how it obtains a price, becomes financially committed, and is later corrected. It connects the shared pricing engine to operational workflows without embedding hospital-specific prices, discounts, approval thresholds or payment policies in code.

This is a design contract, not proof that the current application follows it. Existing source paths are migration observations, not endorsed architecture.

## 2. Non-negotiable ownership rules

1. **Clinical/operational domains own the fact that a service was requested or occurred.** They persist a stable source event; they do not calculate the payable amount.
2. **Pricing owns tariff evaluation and immutable price evidence.** It resolves configured tariff, time basis, selection mode, eligible concessions, tax inputs and rounding.
3. **Billing owns financial obligations and money movement.** It owns invoices, invoice lines, receipts, allocations, refunds, credit notes, reversals, settlement and reconciliation.
4. **One source event creates at most one obligation per defined charge component.** Retries return the original result. Distinct components require distinct component identities.
5. **No patient-level payment lookup can satisfy an unrelated obligation.** Payment and authorization must apply to the exact obligation.
6. **A committed price is not silently recalculated.** Later tariff changes apply prospectively. Corrections create linked adjustments/reversals.
7. **Discounts, payer contractual adjustments, package pricing, tax and refunds are distinct concepts.**
8. **Manual pricing is an exception capability, not a caller-supplied amount field.** It requires configured permission, reason, approval where required, and a snapshot.
9. **No universal hospital policy values are assumed.** Each tenant configures supported policies and maps capabilities to its own roles.
10. **No charge is silently dropped or guessed.** Missing/ambiguous pricing, unavailable pricing, invalid scope or failed audit/commit produces a safe failure or an explicitly approved downtime workflow.

## 3. Ownership matrix

| Workflow / component | Operational initiator and source event | Chargeable boundary | Pricing authority and timestamp | Selection | Discount / adjustment | Commitment point | Cancellation / reversal | Idempotency identity |
|---|---|---|---|---|---|---|---|---|
| OPD appointment fee, if configured | Appointment service accepts booking; appointment ID and booking-fee component | Booking fee is separate from consultation fee; not every hospital must charge one | Shared pricing engine; timestamp basis configured for booking fee | Tenant/branch/service policy: automatic, manual or authorized override | Eligible concession via pricing policy; payer contract separate | Billing creates booking-fee obligation and commits quote/snapshot | Cancellation/no-show fee, waiver or refund follows hospital policy; never delete settled receipt | tenant DB + appointment ID + booking-fee component + charge revision |
| OPD consultation | Encounter/consultation workflow emits chargeable consultation event; appointment alone is not proof consultation occurred | One consultation unit or configured follow-up/extended component; avoid duplicate appointment fee | Shared pricing engine; approved basis may be booking, registration, consultation start or completion | Configured per service/department | Approved concession changes final payable; payer authorization separate | Approved consultation billing event; snapshot links to encounter and event | No-show/cancel/void policy is explicit; after settlement use linked credit/refund/reversal | tenant DB + encounter ID + consultation event ID + component |
| Diagnostics / laboratory | Diagnostics domain accepts order; order ID is source event | Explicitly choose package-parent billing OR component/test billing. Add-ons separately identified. Never bill parent and included children twice | Shared pricing engine; order placement is a candidate timestamp, but hospital chooses order/collection/processing basis | Configured per service; manual selection cannot bypass test or payer eligibility | Eligible concession after tariff selection; package and payer adjustments distinct | When order is financially committed under approved workflow; link order, snapshot and invoice line | Rejected sample, recollection, add-on, cancellation and partial completion need explicit policy; reversal links original line | tenant DB + order ID + ordered service/component ID + charge revision |
| Radiology / imaging | Imaging workflow emits order/acquisition/report/procedure event as configured | Distinguish modality/procedure, contrast, consumables and professional/report components; avoid bundle duplication | Shared pricing engine; timestamp basis configured per component | Configured per service; override permissioned | Discounts only eligible components; payer adjustment separate | Configured service/financial event; each component snapshot links to source event | Distinguish cancellation before/after acquisition, contrast used and repeat scan; adjustment links original | tenant DB + imaging order ID + component + occurrence/revision |
| IPD bed / room | Admission/bed-management records authoritative occupancy interval and transfer events | Bed/room class for exact interval; define census, partial day, transfer overlap and discharge cut-off | Shared pricing engine; basis defines admission/transfer time and census/discharge policy; tenant timezone for time tariff | Configured by bed class/branch/payer | Concession and payer room-rent cap are distinct; insurer cap is not a staff discount | Each approved census interval or final discharge calculation; immutable interval snapshot | Correct interval by linked adjustment; do not overwrite transfer history or historical price | tenant DB + admission ID + occupancy interval ID + charge period + component |
| Surgery / procedure fee | Surgery workflow emits completed/cancelled procedure occurrence | Procedure fee separate from OT time, implants, consumables, anaesthesia and professional components only where configured | Shared pricing engine; approved procedure timestamp basis | Configured per procedure/component; manual exception only | Package/concession and payer terms remain distinct | One authoritative procedure completion/charge event | Cancelled/aborted case rules distinguish work and materials used; reverse components, never run competing charge paths | tenant DB + surgery case ID + procedure occurrence ID + component |
| Operation theatre time | OT record provides verified billable start/end | OT duration only; define grace, minimum duration, rounding increment and overlap policy | Shared pricing engine; duration and effective tariff follow configured policy | Automatic duration calculation; override requires reason and permission | Concession/contract adjustment separate from duration calculation | Verified OT interval approved for billing | Correct interval through linked amendment/reversal; preserve original timestamps | tenant DB + surgery case ID + OT session ID |
| Surgical implants / consumables | Inventory issue record linked to patient and procedure | Patient-issued quantity; distinguish sale, package inclusion and separately billable supply | Shared pricing engine for patient sale price; procurement cost and inventory valuation are separate | Automatic item tariff; manual exception controlled | Eligible concession on patient sale; payer adjustment separate | Verified issue/consumption event, not purchase receipt | Return references original issue and patient selling-price snapshot; inventory restock and financial credit are separate | tenant DB + issue transaction ID + item ID + line |
| Pharmacy dispensing | Pharmacy records actual dispense, quantity, batch and patient/encounter | Patient selling price per dispensed item/quantity. Batch procurement cost is not patient price. | Shared pricing engine using item, branch, payer and configured dispensing timestamp; inventory owns batch/FEFO | Automatic normal path; manual sale-price exception permissioned | Eligible discounts/contract rates after patient tariff; tax classification separately configured | Verified dispense/issue and financial commitment; link dispense line, snapshot and invoice line | Return/refund uses original dispense and selling-price snapshot; stock returnability and refund eligibility are separate | tenant DB + dispense transaction ID + dispense line ID |
| Pharmacy purchase / inventory receipt | Procurement/inventory receiving accepts goods | Acquisition/landed cost, supplier tax and inventory valuation; never a patient charge | Procurement and inventory valuation policy, not patient tariff engine | Procurement approval/receipt policy | Supplier credit note/purchase return is not a patient discount | Accepted goods receipt / supplier invoice match | Supplier return links original receipt and stock movement; no patient invoice mutation | tenant DB + goods receipt ID + receipt line |
| Blood-bank processing / issue | Blood-bank workflow records component issue/transfusion and processing event | Distinguish component, processing/cross-match, storage and other separately billable services | Shared pricing engine for service charges; inventory/component valuation and clinical controls separate | Configured per service; manual exception controlled | Payer adjustment/concession separate from clinical eligibility | Approved issue/processing event; retain traceability references | Reservation cancellation, unused return, wastage and transfused component have distinct outcomes | tenant DB + blood issue ID + component/service + event revision |
| Other clinical/bedside service | Owning clinical domain records completed service/procedure/consumable event | Typed service/component, stable source reference, quantity and unit | Shared pricing engine; each workflow registers approved timestamp basis | Configured policy; manual exception separately authorized | Shared concession/contract/tax separation | Owning domain's defined completed event and billing commit | Domain cancellation plus billing adjustment; preserve event and reversal lineage | tenant DB + source domain + event ID + component |
| Cashier / invoice assembly | Billing creates invoice from valid obligations and committed snapshots | Invoice aggregates charge lines; cashier UI does not invent service prices | Billing consumes pricing snapshots; pricing remains tariff authority | Cashier selects permitted outstanding obligations; no unrestricted unit price entry | Approved discount via pricing decision or billing adjustment, not browser calculation | Invoice issuance with line/snapshot linkage | Void/cancel follows invoice state machine; settled invoices use reversal/refund/credit note; never delete receipt | tenant DB + invoice idempotency key + source obligation IDs |
| Discretionary discount | Authorized staff request against a quote/obligation with reason | Adjustment on eligible service lines, not a new service charge | Shared discount policy; decision bound to exact policy version and quote | Request/approval capabilities and tiers tenant-configured; separation of duties enforced | Stacking, caps, eligibility and approval from policy; no universal percentage or role threshold | Approved quote commitment; post-invoice change uses billing adjustment/credit/refund | Reject/cancel before commit; post-commit correction is linked adjustment | tenant DB + discount request ID + quote/obligation + policy version |
| Insurance / TPA / corporate adjustment | Payer adjudication/contract workflow with authorized claim reference | Allowed amount, patient responsibility, payer adjustment and denial are distinct | Payer contract/coverage context integrated with pricing; not a discretionary discount | Contract resolution automatic where supported; manual adjudication permissioned | Never report contractual write-off as staff concession | Verified authorization/adjudication or contract-defined billing stage | Re-adjudication creates linked adjustment; refunds/recoupments are ledger entries | tenant DB + claim ID + invoice/claim line + adjudication version |
| Manual price exception / downtime | Authorized user invokes explicit exception linked to source service event | One identified component and quantity; no unrestricted invoice-total override | Pricing engine records exception amount/reason under dedicated policy; normal tariff remains visible | Exception only; actor, reason and configured approval; bounded offline reconciliation | Do not hide discount inside manual amount; record each adjustment distinctly | Controlled commit after required approval; offline entries reconciled idempotently | Correct with linked reversal/adjustment; preserve original exception and receipt | tenant DB + exception ID + source event + offline sequence |

## 4. Cross-workflow lifecycle contract

### 4.1 Event-to-obligation relationship

Every chargeable operational event must have a durable source reference containing source domain, event type and stable event ID; component code and occurrence/revision; branch/department context; event timestamp and approved pricing timestamp basis; service/item and quantity/unit; related encounter/admission/order/procedure; actor/workload and correlation ID. Tenant ownership is established by database routing/runtime identity, not a caller-supplied tenant ID.

Billing creates an obligation for that event/component. Pricing creates the quote and immutable snapshot used by that obligation. The relationship must be queryable in both directions for reconciliation.

### 4.2 Exactly-once financial effect

Assume requests and workers may retry. Use at-least-once delivery with a unique idempotency identity and transactionally enforced uniqueness to guarantee one financial effect. A retry returns the original result. A legitimate repeat service receives a new occurrence ID; do not use a broad patient/service/date key that suppresses valid repeat care.

If source-event creation and billing cannot share a transaction, use a transactional outbox or another durable recoverable hand-off. Best-effort Redis/in-memory publish is not sufficient evidence that a charge was created.

### 4.3 Snapshot and invoice linkage

Every committed charge preserves the exact quote/snapshot ID, tariff plan/version/rule, pricing timestamp/timezone, service/quantity, gross, discount, contractual adjustment, taxable value, tax, rounding and net payable. Preserve manual selection/override actor, reason and approval. Historical invoices render from stored snapshots, not current catalog values. Keep amounts and identifiers queryable for reconciliation; a JSON blob alone is insufficient.

### 4.4 Payment and authorization gates

A gate checks the exact obligation(s) required for the next workflow transition. Record obligation/workflow references; gross, approved discounts, contractual adjustments, tax, net payable, settled and outstanding amounts; qualifying receipt allocations and status; verified payer authorization/credit terms only if explicitly configured; policy version, timestamp, actor and override reason.

Full payment, deposit, partial payment, verified authorization, credit terms and authorized exceptions are capabilities to evaluate only where implemented and approved. This matrix does not choose one for the pilot. Patient-wide receipt totals, unrelated invoice payments or unverified insurance details must never unlock an obligation.

### 4.5 Corrections and reversals

- Never delete a posted receipt, settled invoice line or committed snapshot to correct an error.
- Use linked reversal, refund, credit note or adjustment with reason, actor, approval and source references.
- Refund from the original transaction snapshot and allocation, not today's tariff.
- Partial returns and partial completion require line/component quantity and amount lineage.
- Clinical cancellation and financial reversal are separate state transitions and must reconcile.
- Inventory stock movement and patient financial refund are separate but correlated operations.

## 5. Current-code migration hazards

The following observations come from the preliminary legacy inventory and must be revalidated on the implementation branch:

1. **OPD:** appointment token allocation and consultation billing are not tied to a verified payment obligation. DoctorProfile consultation fee is read directly by auto-billing. Define appointment/consultation event and payment policy before replacing price source.
2. **Diagnostics:** order creation can precede billing/payment checks. Existing auto-billing targets the ordered parent service/package; child tasks are not automatically separate billable lines. Preserve package-vs-component policy and prevent double billing.
3. **IPD:** bed transfer history may preserve historical unit price, while midnight census may use bed base daily rate. Define canonical occupancy interval and timestamp.
4. **Surgery:** procedure completion and RCM posting paths appear capable of overlapping procedure/OT charges. Select one orchestrator and prove duplicate prevention.
5. **Pharmacy:** batch unit price appears to flow from purchase receipt into patient invoice lines. Confirm semantics and separate acquisition cost, inventory valuation and patient selling tariff.
6. **Pharmacy returns:** reverse the original patient selling-price snapshot, not current batch cost.
7. **Blood bank:** processing fee, component value and issue/consumption events need distinct charge boundaries.
8. **RCM/manual charge API:** caller-supplied unit price and tax rate must not remain a general bypass. Retain only a separately permissioned manual-price exception if needed.
9. **Cashier UI:** local sample rates and browser-side concession/tax calculations are not authoritative. Confirm pilot scope; if active, migrate to persisted server invoices, obligations, receipts and snapshots.
10. **Diagnostics UI:** displaying catalog base price is insufficient for contextual tariffs. Display server-generated quote with expiry and explanation.
11. **Reports:** financial registers consume billing ledger/invoice/receipt facts and reversals; they must not independently re-derive tariff amounts.

These are migration blockers/investigation items, not claims that the target design is implemented.

## 6. Pilot workflow decisions required

| Decision | Required owner/hospital choice | Safe behavior until approved |
|---|---|---|
| Pilot workflows | Exact services/components and named operational owner | Exclude unapproved workflows from billing automation |
| OPD event | Appointment fee existence; consultation charge event; follow-up semantics | Do not infer consultation charge from appointment creation |
| OPD gate | Full payment, deposit, partial, payer authorization, credit or exception; exact obligation/transition | No new universal prepayment rule |
| Lab boundary | Package vs individual tests; add-ons, recollection, rejected sample, partial completion | Do not bill parent and included children twice |
| Lab gate | Which event is blocked and permitted payer/deposit exceptions | Do not assume 100% payment before every lab action |
| IPD bed policy | Per-day/partial-day, census cut-off, transfers, leave, discharge, room class and payer caps | No silent daily-rate fallback |
| Surgery | One authoritative charge orchestrator and component boundaries | Disable duplicate path until reconciled |
| Pharmacy | Selling tariff, batch-cost separation, tax and return/refund policy | Do not expose acquisition cost as patient price |
| Blood bank | Billable processing/component services and return/cancellation semantics | No ambiguous duplicate charge |
| Discounts | Eligibility, stacking, approval tiers, self-approval and reasons | No concession without configured policy |
| Payer/TPA | Authorization, allowed amount, patient responsibility, denial/write-off states | Do not treat payer adjustment as discretionary discount |
| Tax/rounding | Approved classification, rates, inclusive/exclusive and rounding per item | No guessed tax defaults |
| Manual/downtime | Actors, limits, offline numbering, reconciliation and expiry | No unrestricted client-side price entry |
| Quote expiry | Workflow-specific TTL and repricing confirmation | Expired quote requires explicit refresh |
| Corrections | Who can void/reverse/refund and approvals | Append-only linked correction |

## 7. Implementation sequence and acceptance evidence

1. Revalidate source paths and all callers on target branch, including dynamic task registration and API entry points.
2. Approve event/component identity and charge boundary for each pilot workflow.
3. Approve timestamp basis, selection, discount, payer, tax, quote-expiry and payment-gate policy.
4. Define canonical pricing/billing interfaces and transaction boundary; do not build another resolver in each workflow.
5. Define one charge orchestrator per workflow and identify the legacy path to disable/deprecate.
6. Specify source-event references, quote/snapshot linkage, idempotency and reversal lineage.
7. Prove invoice/line/snapshot atomicity or durable outbox recovery and unique idempotency constraints.
8. Test duplicate delivery, retry after partial failure, legitimate repeat occurrences and tenant/branch isolation.
9. Test package-vs-child billing, surgery duplicate prevention, bed intervals, pharmacy cost-vs-sale separation, partial returns and payer adjustments.
10. Test gates against exact obligation balance after approved concessions and valid allocations; unrelated patient payments must not unlock.
11. Reconcile operational events, pricing snapshots, invoice lines, receipts, refunds and inventory movements.
12. Enable only approved pilot workflows after finance, clinical and operational sign-off.

Minimum acceptance evidence:
- Every invoice line has one source event/component identity and one committed pricing snapshot.
- Replaying an event cannot duplicate a charge; legitimate repeat services are not collapsed.
- Package and included child tests are not billed twice.
- Surgery procedure/OT components have one authoritative posting path.
- Pharmacy patient price is demonstrably independent of procurement cost.
- Returns/refunds reference original selling-price snapshot and payment allocation.
- Payment gate checks exact obligation balance after approved concessions.
- Payer adjustments are not reported as discretionary discounts.
- Reversal/refund preserves original invoice and receipt history.
- Tenant/branch authorization and database-per-tenant boundaries are tested.
- Pricing/audit failure cannot silently permit financial commit.
- Reconciliation explains every charge, adjustment, receipt and reversal.

## 8. Explicit non-goals

This matrix does not approve tariff values, discount limits, role hierarchy, payment percentage, payer rules or tax classifications. It does not authorize implementation, migration, deployment or pilot activation. It does not claim current code meets this target. It does not replace clinical governance, accounting/tax review, payer contracts or hospital procedures. The approved database-per-tenant direction remains unchanged.
