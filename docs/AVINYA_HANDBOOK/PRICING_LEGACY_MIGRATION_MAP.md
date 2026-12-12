# Legacy Pricing Migration Map

**Document version:** 0.1.0  
**Status:** Preliminary repository inventory and proposed migration sequence; not an implementation approval.  
**Code baseline inspected:** `main` at `41614d24f31f3b7ece9623c910ee0155b3312ee8` (2026-11-22).  
**Scope:** Pricing sources and charge-posting paths observed in the inspected files. This is not yet an exhaustive repository-wide call-site inventory.

## 1. Purpose and safety

This document maps observed legacy price fields and billing paths to the proposed shared pricing domain in [PRICING_DATA_MODEL_AND_API.md](PRICING_DATA_MODEL_AND_API.md).

The target remains the approved **database-per-tenant** architecture. This document does not authorize schema changes, application code, data backfills, pricing policy choices, migrations, or production behavior changes.

Important distinctions:

- A configured catalog/rate field is not automatically a legally or operationally approved hospital tariff.
- A payer's negotiated tariff, coverage/exclusion decision, copay, insurer disallowance and patient concession are different concepts. Do not collapse them into one discount.
- A historical amount already used for a financial document must remain historically readable. Do not reprice issued invoices or invent missing tariff snapshots.
- A field named `unit_price_paise` may represent a selling price, a locked historical rate, an implant charge, or an acquisition cost. Its meaning must be established before migration.
- No missing or zero value may silently become a new production default.

## 2. Observed legacy source and call-site map

| Legacy source / path | Observed behavior | Target concept | Migration treatment / unresolved point |
|---|---|---|---|
| `backend/domains/diagnostics/models.py` — `ServiceCatalog.base_price_paise` | Base price stored on the shared diagnostic/service catalog model. Used as the rack/base amount by billing paths. | `TariffPlanVersion`, `TariffRule`, `TariffPrice` | Treat as a legacy source value. Map each active service only after service-code, branch/department scope, currency, tax classification and effective date are reviewed. Preserve source ID/value in migration evidence. Do not assume all service types use the same tariff plan. |
| `backend/domains/insurance/models.py` — `InsurancePlanTariff`, `PatientInsurancePolicy`, `InsurancePlan.apply_tariff_automatically` | Plan/service negotiated amount and coverage flag; policy links patient to payer plan. | Payer contract / negotiated tariff and separate coverage policy | Preserve contract identity, service mapping, covered/excluded status and effective period. Model insurer contractual adjustment/coverage separately from discretionary discount. Existing table lacks an observed version history in the inspected model; do not overwrite its historical meaning. |
| `backend/domains/billing/rcm_services.py` — `resolve_service_tariff()` | Starts with catalog base price, optionally selects latest active policy's plan tariff, applies room/bed cap based on service code text, calculates GST and returns coverage metadata. | Canonical quote evaluator plus payer eligibility/coverage context | Replace algorithm only after parity/decision tests. Remove code-string heuristics in favor of explicit service classification and configured rules. Keep an adapter for the legacy response while callers migrate. |
| `backend/domains/billing/services.py` — `resolve_patient_service_price_paise()` | Separate resolver: uses a covered plan tariff only when `apply_tariff_automatically`; otherwise catalog base. Returns an integer amount only. | Same canonical quote evaluator | This is a second pricing algorithm with different behavior from `resolve_service_tariff()`. Consolidate; do not preserve two independent authorities. Explicitly define behavior for excluded services, inactive plans, multiple active policies and missing tariff rows. |
| `backend/domains/identity/models.py` — `DoctorProfile.consultation_fee_paise`; `backend/domains/billing/services.py` — `auto_bill_opd_consultation()`; caller in `backend/domains/encounters/opd_router.py` | Doctor profile stores a fee. The OPD status transition to `IN_CONSULTATION` creates a draft invoice line without a service catalog ID. | OPD consultation service + tariff quote/snapshot | Create an explicit service mapping for consultation type/provider/department as approved. Preserve the doctor profile fee as legacy source data until reconciliation. Do not infer that the current charge timing is the approved payment-gate policy. |
| `backend/domains/facility/models.py` — `Bed.base_daily_rate_paise`; `backend/domains/encounters/models.py` — `BedTransferLog.unit_price_paise`; `backend/domains/billing/services.py` — `auto_bill_ipd_bed_stay()` | Bed master has a daily rate. Transfer log can retain a historical rate; discharge billing falls back to the current bed rate when the logged value is zero. Duration is rounded up to at least one 24-hour day per segment. | Bed/room accommodation tariff, time/quantity rule, committed snapshot | Retain each transfer segment's historical rate and time evidence. Investigate zero-valued historical transfer logs before any fallback/backfill. Define charge event timestamp, day-boundary/rounding policy and transfer/proration rules with the hospital. |
| `backend/domains/billing/rcm_services.py` — `execute_midnight_census_charge_run()` | Separate daily charge path uses bed base rate and can apply an insurance room-rent cap; posts through `post_clinical_charge()`. | Same bed tariff evaluator + recurring charge event | Reconcile against discharge billing. Establish a single source of truth for charge periods and idempotency so midnight and discharge paths cannot double-charge the same stay. |
| `backend/domains/surgery/models.py` — `OperationTheatre.hourly_rate_paise`; billing services and RCM surgery completion services | OT rate is multiplied by a calculated duration. Two distinct completion paths are present: `auto_bill_completed_surgery()` in billing services and `post_surgery_completion_charges()` in RCM services. | OT facility service tariff + duration quantity rule | Determine which path is invoked in each workflow and prove there is no duplicate charge. Define rounding/minimum duration and actual-vs-scheduled time policy. Do not simply import the old hourly rate as a universal default. |
| `backend/domains/surgery/models.py` — `SurgicalImplantLog.unit_price_paise` | Implant log stores a per-unit amount and quantity; billing service creates a line from the recorded amount and serial/batch details. | Item/service tariff or controlled procurement-to-patient charge with immutable snapshot | Establish whether this value is acquisition cost, hospital selling price, or a negotiated patient charge. Preserve serial/lot provenance and quantity. Do not treat it as a generic service tariff without that decision. |
| `backend/domains/bloodbank/models.py` — `BloodBag.processing_fee_paise`; `auto_bill_blood_transfusion_issue()` | Processing fee is copied to a draft invoice when a blood component is issued. | Blood component/service tariff + issue event | Confirm the hospital's billing unit and whether component, processing, cross-match and other charges are separate services. Preserve bag/component traceability. |
| `backend/domains/billing/rcm_schemas.py` — `ClinicalChargePostRequest.unit_price_paise`, `gst_rate_percent`; `backend/domains/billing/router.py` — `/rcm/post-clinical-charge`; `rcm_services.post_clinical_charge()` | API accepts caller-supplied unit price and tax rate. If service ID is present and unit price is absent it resolves a tariff; if both are supplied, the supplied amount bypasses resolution. If neither is supplied, current code can fall back to zero. | Quote/snapshot reference; narrowly controlled manual-price exception | Normal callers must send service/workflow context and receive a quote. Manual amount entry requires separate capability, reason, configured approval and snapshot. Reject implicit zero pricing. Inventory all callers before contract change. |
| `backend/domains/billing/router.py` — `add_line_item()`; `InvoiceLineItemCreate` | Requires a service ID and resolves unit price through `resolve_patient_service_price_paise()`; caller supplies quantity, description and GST rate. | Quote/commit API + billing invoice line linked to snapshot | Migrate to quote/snapshot reference. Tax rate must come from approved versioned tax configuration, not an arbitrary client value. Keep billing responsible for invoice lifecycle. |
| `backend/domains/insurance/router.py` — claim adjudication | Compares invoice line amounts with plan tariff and room-rent cap to calculate insurer disallowance/eligible pool. | Payer contract adjudication / claim calculation | Keep this distinct from the price charged to the patient. Define contractual rules, copay and disallowance separately; do not rewrite invoice snapshots during claim adjudication. |
| `backend/domains/pharmacy/models.py` — `InventoryBatch.unit_price_paise`; `backend/domains/pharmacy/router.py` — `dispense_medication()`; `backend/domains/procurement/services.py` — `issue_patient_indent()` | Batch price is set from purchase-order/GRN data in the procurement receiving path. Both prescription dispensing and ward-issue fulfillment copy that batch amount directly to patient invoice lines. The pharmacy UI displays the batch amount as well. | Separate medicine selling tariff/price policy plus batch acquisition-cost/valuation record | **High-priority classification gap:** the observed data lineage looks like acquisition cost, yet it is used as patient selling price. Confirm intended hospital policy, tax and margin/markup treatment. Split cost from selling price; do not silently reinterpret existing batch values. Preserve batch and issue provenance.

### 2.1 Important observed duplication / consistency risks

1. Two service-price resolvers exist: `resolve_service_tariff()` and `resolve_patient_service_price_paise()`. They do not return the same contract and do not implement identical coverage behavior.
2. Bed pricing has both discharge-time segment billing and midnight census billing. Their cap, duration, fallback and idempotency rules must be reconciled.
3. Surgery has two separate completion charge implementations. Caller inventory and end-to-end tests must establish which is active and whether both can run.
4. OPD consultation billing is keyed to doctor profile fee and currently occurs at consultation start, not through a pre-appointment quote contract.
5. The RCM charge API allows caller-provided amount/tax to bypass the service tariff resolver; an omitted amount without service resolution can become zero.
6. Diagnostic order creation creates tasks and invokes auto-billing in the same workflow. The migration must preserve package-vs-child charging and avoid duplicate line items.
7. Existing invoice lines do not have a required reference to a versioned tariff quote/snapshot in the inspected model.
8. Pharmacy batch price flows from procurement purchase data into patient billing in both prescription dispense and ward indent issue paths; cost-versus-selling-price semantics need explicit correction before pilot pricing.
9. The cashier workspace contains local sample pricing and client-side totals/receipt generation; confirm whether it is a prototype or reachable pilot UI before relying on it.

These are source observations, not a complete runtime call graph. Search all callers and tests before selecting a migration order.

## 2.2 Frontend observations

| UI path | Observed behavior | Migration implication |
|---|---|---|
| `hospital-ui/src/workspaces/diagnostics/DiagnosticsWorkspace.tsx` | Displays `base_price_paise` from the diagnostic service catalog. | Replace display-only catalog amount with a permissioned quote/price preview; do not let UI calculate payable totals. |
| `hospital-ui/src/workspaces/pharmacy/PharmacyWorkspace.tsx` and `hospital-ui/src/api/pharmacyApi.ts` | Displays `batch.unit_price_paise` and posts dispense quantities; backend derives invoice value from the batch amount. | UI must distinguish acquisition cost from patient selling price and display the committed/quoted patient amount, not cost by default. |
| `hospital-ui/src/workspaces/adt/InpatientAdmissionWorkspace.tsx` | Displays bed daily tariff values. | Show configured quote/charge estimate from the pricing contract, with effective period and scope; avoid independent frontend tariff calculations. |
| `hospital-ui/src/workspaces/billing/CashierCounterWorkspace.tsx` | Contains local sample bill items, editable local unit prices, GST/discount arithmetic and locally generated invoice/receipt presentation. No backend billing API usage was observed in this file scan. | Treat as a prototype/demo surface until proven otherwise. It must not be used as a live financial workflow; migrate to server-owned quote, invoice, discount approval, payment and receipt APIs. Confirm whether this workspace is mounted in the pilot build. |

Frontend observations are based on selected files at the same main commit. A complete UI/API caller trace remains open.

## 3. Target ownership and mapping rules

- Pricing owns tariff plans/versions, rules, effective windows, payer tariff selection, discount policies/decisions, tax-rule versions, quotes and immutable price snapshots.
- Billing owns invoices, invoice lines, receipts, settlement, deposits, refunds, credit notes and reconciliation. Invoice lines should reference the committed pricing snapshot/item and retain display-safe historical amounts.
- Clinical/operational domains own workflow context and event facts: appointment, order, admission/bed segment, surgery, blood issue and dispensing.
- Payer contract coverage, exclusions, copay and insurer disallowance must remain distinct from a discretionary hospital concession.
- Procurement/inventory cost and patient-facing selling price are distinct concepts. Do not map cost fields to tariffs without evidence.
- A committed quote must be linked atomically or durably/idempotently to its billing obligation and invoice line.
- Historical invoices remain readable. Where no trustworthy legacy rule/version can be reconstructed, mark the financial record as legacy/unversioned in migration evidence; do not fabricate a quote or alter the original amount.

## 4. Proposed staged implementation and migration sequence

### Stage 0 — Complete inventory and freeze policy inputs

1. Search the entire repository (backend, frontend, jobs, tests, migrations, reports and integrations) for every price/rate/fee/tax/discount field and every invoice-line creation path.
2. Trace all callers of `resolve_service_tariff`, `resolve_patient_service_price_paise`, `post_clinical_charge`, `auto_bill_*`, invoice item APIs and surgery/bed charge jobs.
3. Identify active vs unused/duplicate paths with route, event, UI and test evidence.
4. Confirm pilot service catalog and hospital-approved rate ownership, tax classifications, event timestamp basis, payer contracts, concessions, manual selection/override and payment/deposit policies.
5. Produce a signed source-to-target mapping with unresolved rows explicitly blocked.

**Exit gate:** No unknown price source can reach a committed patient charge in the pilot scope; policy owners have approved the relevant decisions.

### Stage 1 — Build the shared pricing domain in isolation

1. Review and freeze the logical schema/API contract in `PRICING_DATA_MODEL_AND_API.md`.
2. Implement versioned tariff plans/rules/prices, time windows, payer scope, selection mode, discount and tax policy versions, quote lifecycle and immutable snapshots.
3. Add deterministic precedence, timezone handling, fixed-point calculations, approval workflow, idempotency and tenant/branch authorization.
4. Use synthetic fixtures only. Do not seed illustrative rates as tenant defaults.

**Exit gate:** Domain tests prove rule determinism, policy versioning, money math, authorization, audit and concurrency behavior.

### Stage 2 — Add billing snapshot linkage without repricing history

1. Add nullable pricing snapshot/item references for new invoice lines with appropriate tenant-local foreign keys and indexes.
2. Keep existing rows valid and readable; do not backfill fabricated snapshot IDs.
3. Define how legacy lines are identified and reported as legacy/unversioned.
4. Ensure invoice + line + snapshot linkage is atomic or durably recoverable and idempotent.
5. Test rollback and migration across representative disposable tenant databases before fleet rollout.

**Exit gate:** Existing invoices and receipts are byte-for-byte financially unchanged in test fixtures; new charges carry verifiable quote/snapshot provenance.

### Stage 3 — Migrate one workflow family at a time

Recommended order after Stage 0/1 contracts are approved:

1. Service catalog and diagnostic package pricing, preserving parent-package-only charging and cancellation/reversal behavior.
2. OPD consultation pricing, preserving appointment/encounter linkage and separately approved payment-gate policy.
3. IPD bed/room charging, first reconciling midnight vs discharge paths and historical transfer rates.
4. Surgery procedure, OT facility and implant charges, after duplicate-path and cost-vs-selling-price review.
5. Blood-bank issue charges after hospital confirms service decomposition.
6. Manual invoice and RCM charge APIs, removing arbitrary caller price/tax from the normal path.
7. Payer/TPA claim adjudication integration, preserving contract adjustment semantics.
8. Pharmacy only after a separate inventory cost vs patient selling price trace.

For every family: shadow-evaluate in tests/staging without committing or collecting money; compare against approved expected outcomes; explain every variance; switch the workflow to one canonical resolver; remove the old calculation only after all callers and tests migrate.

### Stage 4 — Retire legacy pricing paths safely

- Keep `POST /api/billing/rcm/resolve-tariff` as a compatibility adapter to the canonical evaluator while known callers migrate.
- Keep old internal helper names only as thin adapters if a short compatibility window is needed; they must not contain pricing logic.
- Publish deprecation and caller-migration evidence before removal.
- Remove legacy fields only in a separately approved later migration after no active code, integration, report or historical read depends on them.
- Do not delete historical source values or invoice evidence as part of a tariff migration.

## 5. Migration data rules

- Use integer minor units (INR paise) for money; no floating-point conversion for persisted financial values.
- Preserve original source table, primary key, raw amount, currency assumption, source update timestamp and migration batch reference.
- Do not infer missing effective dates, branch scope, tax treatment, payer contract validity or approval authority.
- Where source values are duplicated or conflicting, produce a reconciliation report and require owner resolution.
- Preserve historical bed transfer rates and the source event/time used to lock them.
- Preserve insurer tariff and coverage status separately; do not convert excluded services into zero-priced services.
- Do not map procurement/inventory cost to selling price without a verified business rule.
- Migration must be tenant-by-tenant under database-per-tenant controls, with per-tenant counts, checksums/reconciliation and retry-safe checkpoints.
- A failed tenant migration must not leave that tenant partially switched to a new pricing path. Use expand/validate/activate/contract sequencing and a tested rollback boundary.
- Never rewrite issued invoices, receipts, refunds or claim records to match current tariffs.

## 6. Required regression and safety tests

### Source mapping and parity
- Every active pilot charge source maps to exactly one target pricing concept or is explicitly excluded with owner approval.
- No service is silently priced at zero or falls back to an unapproved legacy amount after activation.
- The two current service resolvers produce documented, explained differences before consolidation.
- Multiple active policies, inactive plan, missing tariff, excluded tariff and payer eligibility cases have deterministic expected outcomes.

### Workflow integrity
- Diagnostic packages charge parent once, not exploded child tasks; cancellation/reversal affects only eligible draft charges.
- OPD consultation is charged once for the intended appointment/encounter and retains provider/service provenance.
- Bed transfer segments and midnight census cannot double-charge overlapping periods; rounding and historical rate are preserved.
- Surgery completion cannot double-post procedure or OT charges across the two observed paths.
- Implant, blood component and pharmacy amounts retain source/lot/serial/quantity provenance.
- Manual charge APIs reject caller-supplied prices unless explicit manual-price authority and approval policy are satisfied.

### Financial integrity
- New invoice lines reference immutable pricing snapshot/item; snapshot amount, tax and policy versions reconcile to the line.
- Existing invoice/receipt/refund/claim amounts remain unchanged and readable.
- Tax classification/rate and rounding are sourced from approved versioned policy, not caller input.
- Duplicate events and retries cannot create duplicate quotes, snapshots, invoice lines or charges.
- Audit failure, DB failure and partial-commit retries fail safely.

### Isolation and operations
- Tenant A cannot read, quote, publish or apply Tenant B tariff/payer data.
- Branch-scoped rules are not exposed or applied outside authorized branch scope.
- Migration runs and rollback are tested independently against disposable tenant databases.
- Counts, checksums, exceptions and per-tenant activation status are auditable.

## 7. Risks, dependencies and rollout controls

| Risk | Consequence | Required control |
|---|---|---|
| Incomplete call-site inventory | A legacy path continues charging outside the new engine | Repository-wide search plus runtime/route/job caller tracing before Stage 1 exit |
| Conflicting resolver behavior | Patients/payers receive inconsistent prices | Golden test matrix and one canonical evaluator |
| Bed/surgery duplicate paths | Duplicate or missed charges | Event-level idempotency and overlap tests across both paths |
| Misclassified cost field | Patient charged procurement cost or wrong selling price | Explicit domain-owner classification before mapping |
| Unversioned historical financial rows | False audit provenance | Preserve as legacy/unversioned; never fabricate snapshots |
| Tax rate supplied by client | Incorrect GST/tax amount | Versioned tax policy and server-side calculation |
| Tenant-by-tenant partial rollout | Mixed pricing behavior within a tenant | Explicit activation state, transactional checkpoints and per-tenant rollback plan |
| Unapproved hospital policy | Incorrect tariff/discount/payment behavior | Block implementation of policy-dependent behavior until owner/hospital approval |

Dependencies include a frozen pricing contract, pilot service catalog, finance/tax review, payer contract review, clinical workflow confirmation, tenant migration/backup evidence and a tested billing snapshot contract.

## 8. Current completion status

- [x] Inspected selected main-branch pricing models and core billing/OPD/diagnostic/insurance paths.
- [x] Identified multiple service pricing resolvers and separate bed/surgery charge paths.
- [x] Recorded the preliminary source-to-target map and proposed staged sequence.
- [ ] Exhaustive repository-wide search of all price fields and callers.
- [x] Selected frontend scan found catalog/bed/batch price displays and a cashier workspace with local sample pricing and client-side billing arithmetic.
- [ ] Trace every frontend billing action to live API routes and confirm prototype/demo components are excluded from the pilot.
- [x] Trace pharmacy prescription dispense and ward indent issue: both bill `InventoryBatch.unit_price_paise`; procurement receiving propagates PO unit price into the batch.
- [ ] Confirm whether the pharmacy batch amount is intended as acquisition cost or patient selling price; define separate patient-facing tariff and tax treatment.
- [ ] Confirm all callers of both surgery billing paths and bed charge paths.
- [ ] Reconcile legacy source values and active service catalog with pilot hospital.
- [ ] Approve workflow-specific timestamp, tax, payer, discount and payment policies.
- [ ] Freeze schema/API contract and implementation acceptance criteria.
- [ ] Approve application implementation and migration work.

**Next engineering action:** complete the remaining exhaustive call-site and field inventory across scheduled jobs, integration entry points and all invoice-line creation paths; trace every frontend billing action to live API routes. Resolve the pharmacy acquisition-cost versus patient-selling-price issue and confirm the cashier workspace is not a live billing path, plus all surgery/bed callers, before proposing a database migration.

**Approval boundary:** This document is a design/inventory artifact only. It does not authorize application code changes, database migrations, pricing defaults, payment gates, merges or deployment.


### 2.3 Additional repository-boundary and downstream findings

The following checks were made against the complete Git tree for `main` at the baseline SHA above (678 tracked paths; tree response was not truncated), followed by targeted source-file inspection. This improves coverage but does not prove a complete dynamic call graph.

| Area | Observed evidence | Migration implication |
|---|---|---|
| Control-plane commercial pricing | `backend/control_plane/services/pricing.py` computes SaaS module/bundle contract fees from control-plane catalogs; `backend/control_plane/api/routers/pricing.py` exposes `GET /api/pricing/catalog` using the control-plane database and control-plane secret. | Keep this separate from patient-facing hospital tariffs. Similar route naming does not make this the clinical pricing engine. Do not merge SaaS subscription prices into tenant tariff plans. |
| Background worker / scheduled work | `backend/worker.py` runs registered queue handlers and periodically enqueues `privacy.retention.scheduled_daily_sweep`; no patient tariff or invoice charge calculation appears in this worker loop. | Worker loop itself is not an observed tariff source. Still inspect the task registry and every registered handler before closing scheduled/background billing inventory; a handler may post charges indirectly. |
| Statutory/finance reports | `backend/domains/reports/registers_router.py` reads invoices, invoice status, payment receipts and balances for cashier closing and TPA outstanding reports. | These are downstream financial read models, not tariff authorities. Preserve report totals and historical invoice semantics; validate report parity after pricing migration. |
| Invoice-level discount and tax fields | `backend/domains/billing/models.py` stores invoice-level `discount_amount_paise`, `discount_reason`, `discount_approved_by_id`, tax totals and tax-exempt flag. `add_line_item()` resolves the service amount but accepts `gst_rate_percent` from the request. | Reconcile the existing invoice-level discount workflow with the new quote/item discount policy. Preserve legacy invoice totals and approval attribution. Tax classification/rate must move to approved server-side versioned configuration; do not assume invoice-level discount semantics equal per-line concessions. |
| Invoice line and receipt linkage | `InvoiceLineItem` stores service, quantity, unit price, total, GST rate and tax amount; `PaymentReceipt` is invoice-linked. The inspected line model has no tariff quote/snapshot reference. | Add provenance for new charges without fabricating references for historical lines. Keep receipt/payment history in Billing and do not reprice finalized invoices. |

**Inventory boundary:** The control-plane pricing API is SaaS commercial pricing; the worker loop is orchestration/retention; reports consume financial records. None should be treated as an additional tenant patient-tariff authority based on the inspected code. The queue handler registry, all handler implementations, every router caller and all frontend API callers remain to be exhaustively traced. The inspected `backend/core/queue.py` registry currently defines email dispatch and privacy-retention handlers; the scheduled sweep enqueues tenant retention work. No pricing or invoice-charge handler was observed in this registry file. This is a point-in-time handler inventory, not proof that no other module registers handlers at import time.


### 2.4 Charge-posting and frontend caller trace (additional pass)

The following observations are from direct inspection of the listed `main` baseline files. These are concrete call paths, not a claim that every dynamic caller has been found.

| Source path | Observed behavior | Target / migration requirement |
|---|---|---|
| `backend/domains/billing/services.py::auto_bill_opd_consultation` | Reads `DoctorProfile.consultation_fee_paise` and creates a consultation invoice line directly. | Resolve a consultation service tariff using patient/branch/department/payer/time context; snapshot the selected price and rule version. |
| `backend/domains/billing/services.py::auto_bill_ipd_bed_stay` | Uses a historical `BedTransferLog.unit_price_paise` where present, otherwise falls back to `Bed.base_daily_rate_paise`; charges by calculated billable days. | Preserve historical transfer rates; map bed/room accommodation to versioned service tariff and retain a per-stay/per-day immutable price snapshot. Avoid silently repricing existing stays. |
| `backend/domains/billing/services.py::resolve_patient_service_price_paise` | Resolves an active insurance plan's `InsurancePlanTariff` only when automatic tariff application and coverage are enabled; otherwise uses `ServiceCatalog.base_price_paise`. | Consolidate with RCM resolver. Preserve payer contractual pricing and coverage as distinct concepts; do not equate uncovered with zero price without an explicit policy. |
| `backend/domains/billing/services.py::auto_bill_diagnostic_order` | Bills the ordered service/package parent using the patient service resolver; comments state package price is charged once rather than exploded child tasks. | Keep package-vs-component pricing explicit in the tariff/service model. Ensure one charge per billable unit and no parent/child double billing. |
| `backend/domains/billing/services.py::auto_bill_completed_surgery` | Posts procedure tariff, OT hourly charge, and implant log amounts to draft invoice. | Procedure can use tariff resolver; OT facility needs configurable time/duration pricing; implant amount requires a governed supply/sale price source, not an unreviewed event value. |
| `backend/domains/billing/services.py::auto_bill_blood_transfusion_issue` | Copies `BloodBag.processing_fee_paise` to a patient invoice at issue. | Model processing/service fee as a tariff-backed charge; distinguish it from blood component acquisition/handling/cross-match costs and any payer-specific rules. |
| `backend/domains/billing/rcm_services.py::post_clinical_charge` | Accepts caller-supplied `unit_price_paise` and `gst_rate_percent`; when no unit price is passed and a service is provided it uses the RCM tariff resolver. Persists a `ChargeCaptureEvent` with the resolved/received amount and tariff label. | Replace direct event prices with a governed quote or explicit authorized manual-price exception. Preserve event idempotency/source reference; snapshot tax rule and price decision. |
| `backend/domains/billing/rcm_services.py::execute_midnight_census_charge_run` | Uses `Bed.base_daily_rate_paise`, optionally capped by an active insurance plan's room-rent cap, and posts one daily charge keyed by encounter/bed/date. | Migrate to same accommodation tariff engine as discharge billing. Reconcile midnight census and discharge path to prevent overlap, gaps or inconsistent partial-day rules. |
| `backend/domains/billing/rcm_services.py::post_surgery_completion_charges` | Separately posts OT duration charge and procedure fee via `post_clinical_charge`; OT amount is passed as an event price. | Consolidate with `auto_bill_completed_surgery`; select one authoritative event/handler path and prove duplicate prevention before rollout. |
| `backend/domains/pharmacy/router.py::receive_inventory_batch` | Accepts non-negative `unit_price_paise` on inventory receipt and stores it on `InventoryBatch`. | Treat as procurement/acquisition cost only if confirmed by business semantics; add explicit selling-price/tariff mapping rather than reusing acquisition cost for patient billing. |
| `backend/domains/pharmacy/router.py::dispense_medication` | On dispensing, uses `InventoryBatch.unit_price_paise` as invoice line unit price and total dispensed cost. | This is a high-priority cost-vs-selling-price issue. Patient charge must come from a pharmacy sale tariff/price policy; retain batch cost for inventory valuation and margin/audit. Define discount, expiry, returns and tax treatment separately. |
| `backend/domains/pharmacy/router.py` return workflow | Credits the same batch unit price against draft invoice lines or creates a refund voucher for finalized invoices. | Return credit must reverse the original patient selling-price snapshot, not recalculate from current tariff or procurement cost. Link return to original dispense/charge and preserve immutable reversal evidence. |

### 2.5 Frontend price presentation and mock billing

| Frontend path | Observed behavior | Migration requirement |
|---|---|---|
| `hospital-ui/src/workspaces/billing/CashierCounterWorkspace.tsx` | Contains hardcoded sample bill items/rates, locally entered charge prices, client-side concession percentage and GST calculations, generated invoice number and local print/settlement flow. This file's observed settlement handler does not establish a persisted server invoice/payment. | Treat as prototype/local workflow until confirmed otherwise. Replace with server quote, invoice, discount decision and payment APIs; UI must not calculate authoritative totals, create invoice IDs or claim settlement independently. |
| `hospital-ui/src/workspaces/diagnostics/DiagnosticsWorkspace.tsx` | Loads `base_price_paise` in service catalog and displays it in the UI. | Display a contextual server quote, not a generic base catalog amount, when the price is patient/payer/time dependent. |
| `hospital-ui/src/workspaces/pharmacy/PharmacyWorkspace.tsx` | Displays `InventoryBatch.unit_price_paise` in inventory view. | Label it explicitly as batch acquisition/unit cost if that is the confirmed meaning; do not expose it as the patient sale rate. |

**Critical billing integrity note:** The repository currently has multiple event-driven paths that can post equivalent charges (notably surgery, and bed accommodation via census versus discharge). Migration must first select a single authoritative charge event path per workflow, define stable source references and idempotency scope, and run shadow comparisons before enabling the new resolver. Merely redirecting each existing function to a new resolver is insufficient if duplicate handlers remain active.

**Frontend boundary:** The cashier workspace's locally calculated invoice is not an authoritative backend billing record based on the inspected file. Confirm whether this workspace is still active in the pilot before spending implementation effort; if active, it requires a complete server-backed billing integration rather than a visual tariff refactor.


### 2.6 Additional legacy price-bearing master data

| Model / API surface | Current field or behavior | Target treatment |
|---|---|---|
| `ServiceCatalog` / diagnostics catalog schemas | `base_price_paise` is persisted and can be updated through the diagnostic catalog update schema/router. | Preserve as a legacy migration input only. New patient quotes should use published tariff versions, with catalog price retained only as a clearly defined fallback during a controlled transition. |
| `DoctorProfile` | `consultation_fee_paise` is read by OPD auto-billing. | Map doctor/consultation-specific rates into service/department/provider-scoped tariff rules. Do not blindly copy a doctor profile fee into a universal consultation tariff. |
| `Bed` and `BedTransferLog` | `base_daily_rate_paise` is the current default; transfer log `unit_price_paise` locks a historical rate at transfer. | Map room class/bed type/branch/time/payer into accommodation tariff rules. Preserve every historical locked transfer amount and the exact effective interval. |
| `OperationTheatre` | `hourly_rate_paise` drives OT facility charges. | Map to duration-based facility tariff rules with configured rounding/minimum-duration policy. |
| `SurgicalImplantLog` | `unit_price_paise` is used when posting implant/prosthetic/stent charges. | Identify whether it represents procurement cost, charge price or an approved manual amount. Require traceable item master, batch/serial, supplier and patient-sale price semantics before migration. |
| `BloodBag` | `processing_fee_paise` is billed when a bag is issued. | Map as a separate processing service tariff; retain component, compatibility, traceability and statutory controls independently of the fee. |
| `InventoryBatch` | `unit_price_paise` is accepted at receipt and later reused as the patient invoice price. | Separate acquisition-cost valuation from patient-facing sale price; do not transform historical batch cost into a tariff without owner-approved interpretation. |

The RCM request schema explicitly permits optional `unit_price_paise` overrides and accepts a GST rate field. This is a public API contract risk, not merely an internal helper concern. The new API should make ordinary tariff selection explicit and expose manual price exceptions as a separate permissioned workflow with reason, approver, and immutable decision evidence.
