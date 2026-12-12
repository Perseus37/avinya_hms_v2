# Financial Implementation Work Packages

**Document version:** 0.2.0  
**Status:** Proposed planning baseline — not implementation approval; audit requirements updated after focused source revalidation  
**Date:** 2026-12-12  
**Related handbook:** 1.18.0  
**Scope:** Patient pricing, charges, billing, payments, payer settlement and workflow gates for the first controlled pilot.

## 1. Purpose

Convert the existing pricing, billing-integrity, payment-gate, caller-audit and financial-policy documents into bounded delivery packages with dependencies, accountable approvers and testable exit criteria.

This document does not authorize application changes. FIN-001–FIN-017 and ADR-011 remain pending unless the product owner records an explicit decision. Pilot workflow scope must be selected before packages are sized or implementation begins.

## 2. Non-negotiable constraints

1. Existing Billing domain remains the single patient-financial posting authority; do not create a parallel patient ledger.
2. Pricing owns quote calculation and immutable committed price snapshots. Billing owns patient charge obligations, invoices, receipts, allocations, deposits, reversals/refunds and reconciliation.
3. Clinical/operational domains own source occurrences and clinical state transitions.
4. Every billable source component has stable business identity; retries must replay an identical request and reject conflicting reuse.
5. Do not allow hidden commits inside reusable Billing helpers. The orchestration boundary owns transaction commit/rollback.
6. Published pricing/policy versions and committed price snapshots are immutable. Corrections append linked events; do not rewrite historical financial facts.
7. Do not conflate patient payment, insurer authorization/adjudication, insurer settlement, deposit/advance, discount or supplier payment.
8. No universal full-prepayment rule, fixed discount threshold, sample production tariff, or implicit manual-price override.
9. Keep database-per-tenant and branch isolation; no schema-per-tenant change without owner-approved ADR.
10. No merge, deployment, partner activation or production action without the required explicit approvals.

## 3. Dependency order

`WP-00 Audit closure` → `WP-01 Policy decisions` → `WP-02 Contract and migration approval` → parallel `WP-03 Pricing` and `WP-04 Canonical charge command` → `WP-05 Financial movements and idempotency` → selected workflow adapters `WP-06` → `WP-07 Gate enforcement` and `WP-08 Cashier integration` → `WP-09 Reconciliation and pilot readiness`.

Parallel work is permitted only after interfaces and ownership contracts are approved. UX work can proceed against documented contracts and mock data, but must not invent backend semantics or claim a payment is persisted.

## 4. Work packages

### WP-00 — Audit closure and baseline freeze

**Priority:** P0, prerequisite  
**Accountable:** Backend lead / technical lead  
**Consulted:** QA, security reviewer, product owner

**Work**
- Run an exhaustive local whole-repository search on the exact implementation baseline for every create/update/delete of InvoiceLineItem, PaymentReceipt, PatientDeposit, RefundVoucher, InsuranceClaim and ChargeCaptureEvent, including aliases, helper abstractions, raw SQL, callbacks, scheduled tasks, event handlers and indirect imports. Also inventory service-level commits/rollbacks and all UI-generated invoice/receipt/settlement state.
- Trace every direct writer to route/UI/worker/provider entry point; identify unregistered routes and dynamic task registration.
- Reconcile patient-facing writers separately from Finance AP, Procurement supplier payments and control-plane SaaS billing.
- Verify provider SDK/configuration, secret names, webhook routes, gateway signatures, mTLS/API gateway assumptions and deployment routing without exposing secret values.
- Confirm cashier prototype pilot status and map every active cashier UI action to server APIs. The current CashierCounterWorkspace handler generates a local invoice number and local paid/receipt state, has fallback patient identity, and its uiApi exposes shift APIs only; it is not safe as a live settlement path until replaced by server-authoritative APIs.
- Trace all service-level transaction commits, including the NHCX adjudication callback service's internal commit, and establish whether partner callback authentication is performed by a verified gateway/mTLS/signature layer.
- Re-run the audit on the exact commit selected for implementation; preserve the baseline SHA and search evidence.

**Exit criteria**
- Every financial writer has an owner, source identity, transaction boundary, permission boundary, idempotency behavior and migration disposition.
- Every financial reader/report is classified as read-only or identified as a hidden writer.
- Patient payment-provider status is either verified with evidence or explicitly recorded as absent/not in pilot scope.
- NHCX partner callback authentication contract is documented and independently reviewed; application user permissions alone are not accepted as proof of partner identity.
- All local invoice/receipt generation and tax/concession display claims in cashier UI are removed or backed by server-persisted, approved records.
- No unresolved unexplained financial writer remains. Any accepted exception has an owner and risk disposition.

### WP-01 — Pilot financial policy decisions

**Priority:** P0, owner/hospital decision gate  
**Accountable:** Product owner and pilot hospital owner  
**Approvers by subject:** Finance lead, clinical/operations lead, pharmacy lead, blood-bank lead, payer/TPA owner, hospital admin/security, qualified tax/legal reviewer.

**Work**
- Resolve FIN-001–FIN-017 for the workflows actually included in the pilot.
- Explicitly choose charge composition and event occurrence for OPD, diagnostics, IPD occupancy, surgery/OT/implants, pharmacy, blood bank and any other included workflow.
- Define patient vs payer responsibility, co-pay, deposits, partial payments, credit terms, refunds/reversals and reconciliation treatment.
- Define discount eligibility, stacking, approval roles/limits, reasons, time validity and whether concessions apply before/after tax as approved by qualified finance/tax review.
- Define tariff selection timestamp and timezone, automatic/manual selection permissions, overnight/holiday rules, override approvals and quote expiry.
- Define action-specific payment gates and clinically governed emergency/downtime exceptions.
- Decide whether cashier workspace is in pilot scope and whether patient payment provider integration is required.

**Exit criteria**
- Each in-scope FIN decision has an explicit value/rule, named approver, effective date, scope and audit requirement.
- Out-of-scope workflows are explicitly disabled or excluded from the pilot.
- No agent or developer invents missing policy values.

### WP-02 — Canonical contracts, ownership and migration approval

**Priority:** P0, design gate  
**Accountable:** Technical lead  
**Approvers:** Product owner, finance lead, security reviewer; clinical owners for clinical event contracts.

**Work**
- Review and accept/revise ADR-011 and the canonical charge-event API contract.
- Freeze source-component identity format, business uniqueness scope, request-idempotency semantics, payload fingerprint, replay response and conflicting-reuse behavior.
- Define transaction ownership, atomicity, outbox/recovery where cross-domain workflows cannot share a database transaction, and retry boundaries.
- Define exact invoice/obligation/line/price-snapshot/receipt/allocation relationships.
- Define append-only reversal, credit-note and refund lineage; retention, FK deletion and archival rules.
- Produce additive migration plan preserving existing invoice/receipt IDs and compatibility APIs.
- Define authorization matrix, tenant/branch checks, audit events and privacy minimization.

**Exit criteria**
- Versioned API/event contracts and state-transition tables are approved.
- Migration plan has rollback/forward-repair strategy and data reconciliation queries.
- PostgreSQL constraints and concurrency invariants are specified.
- No parallel ledger or destructive big-bang replacement is proposed.

### WP-03 — Shared configurable pricing and tariff engine

**Priority:** P1 after WP-01/WP-02  
**Accountable:** Backend pricing lead  
**Consulted:** Finance, tax reviewer, hospital admin, QA

**Work**
- Implement tenant/branch scoped tariff plans and immutable published versions.
- Implement service/category/payer/patient-category scope, explicit precedence and ambiguity rejection.
- Implement automatic, manual and authorized-override selection with auditable actor/reason.
- Implement time windows, overnight boundaries, tenant IANA timezone, holiday calendars and effective dates.
- Implement configurable discount/concession policies, eligibility, stacking, approval and immutable decision records.
- Implement tax classification/rules and approved rounding using integer paise; no float money arithmetic.
- Create expiring quotes and immutable committed price snapshots.
- Provide a preview/validation experience before publication; no seeded rates as production defaults.

**Exit criteria**
- Deterministic evaluation for equivalent inputs; ambiguous rules fail closed.
- Published versions and committed snapshots cannot be silently edited.
- Scope isolation, time-boundary, holiday, override, discount and tax tests pass on PostgreSQL.
- All displayed/committed amounts reconcile exactly in paise.

### WP-04 — Canonical patient charge command

**Priority:** P1 after WP-02  
**Accountable:** Backend Billing lead  
**Consulted:** Clinical domain owners, QA, security

**Work**
- Add a single Billing-owned command to commit a billable source component against a committed pricing snapshot.
- Validate tenant, branch, patient, encounter, source state, service, quantity, tax snapshot and payer responsibility.
- Enforce business uniqueness and request idempotency separately.
- Reject same identity with changed payload; replay the original result for exact retries.
- Keep all database changes in caller-owned transaction; no helper-level commits.
- Add correction/reversal commands that preserve original source and financial history.
- Retain existing invoice and ChargeCaptureEvent identifiers through additive migration and compatibility adapters.

**Exit criteria**
- Concurrent same-event submissions create one charge.
- Conflicting source identity/payload returns deterministic conflict.
- Transaction failure leaves no partial charge/event/invoice aggregate.
- Cross-tenant/branch references are rejected.
- Every committed charge links to one immutable price snapshot and exact source component.

### WP-05 — Receipts, allocations, deposits and financial idempotency

**Priority:** P1 after WP-02; required before gate enforcement  
**Accountable:** Backend Billing lead  
**Approver:** Finance lead

**Work**
- Separate payment intent/attempt from confirmed receipt.
- Define provider transaction identity, internal request key, provider event ID and payload fingerprint.
- Route ordinary patient receipt, insurer settlement and NHCX settlement through one Billing-owned receipt/allocation command.
- Add exact allocation to charge obligation/invoice lines; distinguish payer and patient allocations.
- Model deposits/advances as liability movements with explicit scope and allocation; do not mutate a single remaining-balance field as the only history.
- Replace destructive receipt deletion with linked append-only reversal events.
- Define refund, credit note, charge correction, reconciliation and settlement evidence.
- Preserve compatibility endpoints with adapters and observability until callers migrate.

**Exit criteria**
- Same idempotency key + same payload replays; changed payload conflicts.
- Concurrent provider callback delivery creates one financial movement.
- Missing provider/request identity follows an explicitly approved policy.
- Deposit cannot cross patient/encounter/obligation scope unless explicitly authorized.
- Every receipt/reversal/refund is traceable to original source, actor, approval, provider reference and allocation.
- Invoice aggregates reconcile from underlying movements.

### WP-06 — Clinical and operational source adapters

**Priority:** P1, only for workflows approved in FIN-001  
**Accountable:** Each domain lead; Billing owns posting API  
**Sequence:** Remove duplicate paths before enforcing new gates.

**Adapters**
- **OPD:** stable consultation charge occurrence and retry identity; replace description-prefix duplicate detection.
- **IPD occupancy:** one canonical occupancy segment/event model; census and discharge reconcile the same identities; approve cutoff, partial-day, transfer, leave/hold and tariff-change rules.
- **Diagnostics:** explicit parent package vs child test billable composition; order retry identity; cancellation and post-finalization credit behavior.
- **Surgery/OT:** one completion command with stable procedure, OT and per-implant component identities; partial retry resumes missing components; no duplicate operational/RCM completion.
- **Pharmacy prescription dispense:** patient sale tariff snapshot distinct from batch acquisition valuation.
- **Pharmacy ward indent:** converge on same sale-price snapshot and canonical Billing command while preserving batch/indent provenance and return lineage.
- **Blood bank:** approved charge-component semantics and stable bag/issue event identity.
- **Insurance/NHCX:** adjudication remains non-cash; settlement posts through WP-05 with authenticated callback and replay/conflict handling.
- **Cashier:** if in scope, remove local-only financial authority; server quote, invoice, discount approval, confirmed payment and receipt retrieval drive UI state.

**Exit criteria**
- Each included source event has one authoritative posting path.
- Legacy duplicate paths are disabled/delegated with compatibility tests.
- Response-loss retries, partial failure, cancellation, return, reversal and concurrent events are tested.
- No operational state is reported as financially settled without a confirmed server-side movement.

### WP-07 — Configurable action-specific payment gates

**Priority:** P1 after WP-01, WP-05 and each relevant WP-06 adapter  
**Accountable:** Backend workflow lead  
**Approvers:** Product owner, finance lead and clinical governance for clinical exceptions

**Work**
- Define versioned tenant/branch/action policy; never rely on a stored flag alone.
- Evaluate exact obligation set, confirmed non-reversed allocations, permitted deposits and verified payer authorization only where policy permits.
- Return explicit ALLOW, DENY, REVIEW_REQUIRED, OVERRIDE_ALLOWED or UNAVAILABLE decision with policy version and audit evidence.
- Revalidate at the action's transaction boundary to prevent TOCTOU races.
- Add authorized override with reason, actor, scope, expiry and immutable audit.
- Keep emergency/clinical exception semantics under clinical governance; technical failure must not invent a clinical rule.

**Exit criteria**
- Every configured gate is exercised end-to-end from saved policy through action enforcement.
- Tests cover full, partial, deposit, payer authorization, split tender, reversal, concurrent payment, policy version change, override and unavailable evaluator.
- No hidden universal prepayment threshold exists.

### WP-08 — Cashier and staff workflow integration

**Priority:** P1 if cashier is in pilot scope  
**Accountable:** Frontend lead  
**Backend dependency:** WP-03, WP-05, WP-07

**Work**
- Replace client-only sample rates, concessions, GST and tender calculations with server-authoritative quote/invoice/payment APIs.
- Present tariff source, effective window, discount decision and payer/patient responsibility clearly.
- Support configured split tender and payment methods without treating an unconfirmed attempt as paid.
- Retrieve persisted receipt and printable record from server.
- Handle offline/downtime mode only under an approved manual-billing and reconciliation policy.

**Exit criteria**
- Reloading or using another terminal shows the same server-authoritative state.
- A failed/unconfirmed payment never displays as settled.
- UI actions enforce permissions and show approval/rejection provenance.
- Offline entries reconcile without duplicate financial posting.

### WP-09 — Reconciliation, security validation and pilot readiness

**Priority:** P0 release gate after all in-scope packages  
**Accountable:** Release owner / QA lead  
**Approvers:** Product owner, hospital owner, finance lead, security reviewer, clinical operations owner

**Work**
- Reconcile invoice totals, charge events, receipts, allocations, deposits, refunds, payer settlements and general-ledger/export totals.
- Run tenant/branch isolation, authorization, immutable audit, PostgreSQL concurrency, failure injection and migration rollback/repair tests.
- Test backup and restore with financial lineage and audit evidence.
- Verify monitoring/alerts for duplicate conflicts, unallocated receipts, aggregate drift, callback failures and reconciliation exceptions.
- Validate downtime procedures, staff training, named support contacts, rollback and pilot risk owners.
- Conduct a limited end-to-end pilot rehearsal with synthetic data.

**Exit criteria**
- Zero unexplained financial reconciliation variance.
- All critical security, tenant isolation, privacy and audit findings closed or formally accepted by the accountable owner.
- Restore rehearsal and rollback plan pass.
- Staff, clinical and finance sign-offs recorded.
- Explicit pilot go/no-go approval recorded; this document itself does not authorize deployment.

## 5. Work ownership matrix

| Role | Owns | Does not approve |
|---|---|---|
| Product owner | Product scope, priorities, cross-domain trade-offs, ADRs | Clinical/accounting/tax decisions outside their authority |
| Hospital owner/admin | Local policy configuration, staff roles, pilot readiness | Technical security exceptions without review |
| Finance lead | Tariffs, discount controls, payer responsibility, receipt/deposit/refund accounting | Clinical emergency policy |
| Clinical/operations lead | Charge occurrence and clinical action workflow, emergency exceptions | Accounting/tax treatment |
| Pharmacy lead | Dispense/ward issue/return workflow and pharmacy charge composition | General ledger treatment |
| Payer/TPA owner | Claim/adjudication/settlement evidence and partner process | Patient cash settlement controls |
| Security reviewer | Tenant isolation, callback trust, permissions, audit and privacy controls | Hospital pricing policy |
| Backend lead | Contracts, transaction boundaries, implementation and technical evidence | Owner/hospital policy |
| Frontend lead | Server-driven staff UX and usability | Financial authority or payment settlement |
| QA/release owner | Test evidence, reconciliation and release gate evidence | Product/hospital go-live approval |
| AI agents | Research, proposals, code/tests within assigned scope | Any product, clinical, accounting, tax, security-risk or release approval |

## 6. Pilot scope rule

Do not implement every adapter by default. First select the smallest safe pilot workflow set in FIN-001. Each workflow added expands the required financial policy, integration, test, training and support burden. Excluded workflows must be visibly unavailable or routed through a separately approved manual process; they must not silently create untracked charges.

## 7. Definition of ready for application implementation

Application implementation may begin only when all are true:
- WP-00 audit closure has sufficient evidence for the selected baseline.
- FIN decisions relevant to the selected pilot workflows are approved.
- ADR-011 and the canonical pricing/charge/payment contracts are accepted.
- Migration and rollback plan is reviewed.
- Each implementation package has a named human owner and acceptance tests.
- Branch isolation, transaction ownership, idempotency and audit requirements are testable.

## 8. Current status

- WP-00: **In progress** — focused review recorded in `EXPANDED_CHARGE_CALLER_REVALIDATION.md`; exhaustive local scan and dynamic call-graph verification remain open.
- WP-01: **Blocked on owner/hospital decisions** — FIN-001–FIN-017 pending.
- WP-02: **Proposed** — ADR-011 and contracts not yet approved.
- WP-03–WP-09: **Not started** — implementation is intentionally gated.
- No application code, database migration or production configuration is authorized by this plan.
