# Canonical Billing Architecture and Migration Plan

**Document version:** 0.1.0  
**Status:** Proposed target architecture and staged migration plan; implementation requires product-owner and pilot-hospital approval.  
**Scope:** Patient billing, charge obligations, invoices, receipts, allocations, advances/deposits, payer responsibility, adjustments and workflow-gate integration.  
**Architecture constraint:** Modular monolith; one PostgreSQL database per tenant/clinic; branch isolation inside each tenant database.

## 1. Executive decision proposal

Avinya HMS should evolve the existing Billing domain into the **single authority for financial obligations and settlement facts**. It should not create a second billing subsystem beside the current invoice/receipt implementation.

Proposed ownership:
- **Clinical/operational domains** create chargeable source events and own whether the clinical/operational event occurred.
- **Pricing** calculates quotes and creates immutable committed price snapshots.
- **Billing** creates and maintains charge obligations, invoices, receipts, allocations, deposits, refunds, reversals and balances.
- **Payer/RCM workflows** maintain payer authorization, claim submission/adjudication and payer-specific adjustments, while Billing records their financial effect.
- **Workflow gate evaluator** is a Billing-owned policy service (or a small service module within the Billing domain) called by OPD/diagnostics/etc. It evaluates exact obligations and returns a durable decision; it does not independently collect or calculate money.
- **Reporting** reads reconciled billing projections; it does not become a second balance authority.

This is a modular-monolith design, not a proposal for microservices or a separate accounting platform.

## 2. Canonical financial model

### 2.1 One source of truth, separate responsibilities

The target separates the following concepts without creating duplicate balances:

| Record | Canonical responsibility | Must not be used as |
|---|---|---|
| Charge source event | Evidence that a billable service/product event occurred | A payment or amount due |
| Pricing snapshot | Historical proof of the committed price calculation | A mutable current tariff |
| Charge obligation | Exact amount owed by a responsible party for a source component | A patient-wide paid flag |
| Invoice / invoice line | Financial document and immutable presentation of billed obligations | A second independently mutable balance ledger |
| Payment attempt | Attempt to collect funds through a method/provider | Proof of receipt |
| Payment receipt | Confirmed funds received | A payer preauthorization or generic patient credit |
| Payment allocation | Application of receipt funds to exact obligation(s) | A new receipt |
| Deposit ledger | Funding, reservation, application and refund movements for advance funds | A discount or unallocated receipt |
| Payer authorization | Verified evidence of potential payer coverage | Cash or confirmed settlement |
| Payer adjudication/adjustment | Payer's final financial decision and contractual adjustment | A discretionary discount |
| Refund/reversal | Append-only correction linked to original financial event | Deletion or overwrite of history |
| Gate decision | Auditable permission decision for one action under one policy version | An invoice/payment state |

### 2.2 Recommended canonical relationship

- A chargeable source event may create one or more charge obligations (for example procedure fee, OT time and separately billable implant).
- Each obligation references exactly one committed pricing snapshot/component and a stable source-event identity.
- An invoice groups one or more obligations. Each invoice line is the immutable financial-document snapshot for its obligation (or a defined aggregation of equivalent obligations where traceability remains exact).
- A confirmed receipt may be allocated to one or more obligations. Multiple receipts may settle one obligation.
- A deposit is funded by confirmed receipts, then reserved/applied through explicit ledger movements to obligations. It must never be counted both as a deposit balance and as a fresh cash receipt.
- Payer authorization and payer adjudication are separate from receipt/allocation. Payer receivable and patient responsibility must remain separately identifiable.
- Refunds, credit adjustments, allocation reversals and deposit movements append new records linked to the original records.

Do not create both a generic "charge ledger" and a second independent "obligation ledger" that each maintain balances. The obligation is the receivable unit; payment/deposit/adjustment records are its evidence and movements.

### 2.3 Invoice and obligation balance authority

Recommended direction:
- Invoice line preserves the billed amount and tax/discount/pricing snapshot at invoice issue.
- Charge obligation owns the amount due and responsible-party split for settlement.
- Active allocations and approved financial adjustments determine outstanding balance.
- Invoice aggregate fields such as `amount_paid_paise` may remain as compatibility/read-optimized projections during migration, but must be reconcilable and must not be independently editable.
- The canonical outstanding amount is calculated from obligation amount plus/minus approved adjustments and active allocations under one documented accounting rule.
- Invoice document status (DRAFT/ISSUED/VOID etc.) remains distinct from obligation settlement state, payment attempt state, receipt state and payer claim state.

Whether an issued invoice can be amended, credited or voided must follow finance-approved legal/accounting rules. Preserve the original invoice and create linked credit/debit adjustments where required; do not silently rewrite historical totals.

### 2.4 Do not overbuild double-entry accounting in the first pilot

The pilot needs reliable financial subledgers, reconciliation and reports. It does not automatically require Avinya to become a general ledger/accounting ERP.

Before schema design, hospital finance must approve mappings for:
- Cash/bank/gateway clearing.
- Patient advance/deposit liability.
- Patient receivable.
- Payer/TPA receivable.
- Discounts/concessions.
- Contractual write-offs/adjustments.
- Tax payable.
- Refund payable and settlement.
- Pharmacy inventory acquisition cost versus patient sale revenue.

If the hospital requires a full double-entry ledger or external accounting integration for the pilot, record that as a separate scoped decision and design it explicitly. Do not approximate accounting treatment with overloaded invoice or receipt fields.

## 3. Domain boundaries and module contracts

### 3.1 Clinical and operational source domains

OPD, diagnostics, IPD, surgery/OT, pharmacy and blood bank:
- Own source-event identity, clinical status and service occurrence.
- Request a quote before commitment where required.
- Commit a charge through an idempotent command containing source event/component identity and pricing snapshot reference.
- Never submit a trusted final unit price from the browser.
- Never mark an invoice paid or calculate patient balance.
- Do not create duplicate charges for one source event/component.
- Emit cancellation/correction events that Billing processes as linked financial adjustments; cancellation does not imply an automatic refund.

### 3.2 Pricing

Pricing:
- Resolves tariff, time window, manual selection/override and approved discounts according to published versioned policy.
- Returns quote with expiry and complete calculation trace.
- Commits immutable price snapshot when the charge is accepted under the workflow contract.
- Does not own invoice, receipt, deposit, payment or refund lifecycle.
- Does not mutate a committed snapshot after billing.

### 3.3 Billing

Billing:
- Owns charge obligation, invoice, payment attempt, receipt, allocation, deposit movements, refund, reversal, balance and reconciliation.
- Validates tenant/branch, patient, encounter, source-event and price-snapshot relationships.
- Provides idempotent charge-commit and payment/allocation commands.
- Provides a single authoritative balance query for exact obligations.
- Provides a gate-evaluation contract based on the published tenant policy.
- Exposes stable read models to cashier, diagnostics, OPD and reports.
- Does not own clinical workflow state or decide clinical urgency.

### 3.4 Payer/RCM

Payer/RCM:
- Owns payer identity, policy/member verification, authorization evidence, claim submission, adjudication and denial lifecycle.
- Provides verified payer evidence to the gate evaluator when policy permits it.
- Records payer contractual adjustment/write-off through linked Billing adjustment commands.
- Does not fabricate receipts from an authorization or claim submission.
- Does not overwrite patient-responsibility or receipt records.

### 3.5 Gate evaluator

Keep the first implementation inside the modular monolith, with a narrow interface:
- Input: authenticated actor/workload, workflow action, stable source-event reference, exact server-resolved obligation IDs, policy version/effective time and optional exception evidence.
- Output: ALLOW, DENY, REVIEW_REQUIRED, OVERRIDE_ALLOWED or UNAVAILABLE, with policy version, evidence IDs, outstanding amount and safe next action.
- Persist decision evidence and link it to the action transition.
- OPD/diagnostics owns the action transition and revalidates/consumes the decision transactionally to prevent time-of-check/time-of-use races.
- No caller may supply a patient-wide paid boolean or arbitrary obligation list without server-side ownership validation.

## 4. Stable identities and idempotency

Every financial source component needs a deterministic identity, for example:
- tenant database identity (implicit from trusted routing, never caller authority),
- source domain,
- source event type and ID,
- charge component code,
- occurrence/revision key.

A unique constraint should prevent duplicate posting of the same source event/component occurrence. Legitimate repeated services must use distinct occurrence identities, not bypass deduplication.

Separate idempotency domains:
- Charge commit command.
- Invoice issue command.
- Payment intent creation.
- Provider webhook/event ingestion.
- Manual receipt creation.
- Receipt allocation.
- Deposit funding/application/reversal.
- Refund request/provider refund event.
- Gate exception approval and action consumption.

A reused key with a different request body must return a conflict, not silently reuse a result. Provider transaction/event identifiers must be stored and uniquely scoped to provider/merchant account. Legacy calls without idempotency keys require a compatibility period and sunset plan.

## 5. Financial state ownership

Do not reuse one status enum for unrelated lifecycles.

| Aggregate | Example lifecycle (final transitions require implementation contract) |
|---|---|
| Invoice | DRAFT -> ISSUED -> PARTIALLY_SETTLED/SETTLED projection -> VOID/CREDITED as legally permitted |
| Obligation | OPEN -> PARTIALLY_SETTLED -> SETTLED; or ON_HOLD/CANCELLED/WRITTEN_OFF via explicit event |
| Payment attempt | CREATED -> PENDING -> SUCCEEDED/FAILED/CANCELLED/EXPIRED |
| Receipt | CONFIRMED; linked allocation/refund/reversal movements preserve original receipt |
| Allocation | POSTED -> REVERSED through linked reversal |
| Deposit account | OPEN/AVAILABLE/EXHAUSTED/ON_HOLD; balance derived from ledger movements |
| Payer authorization | PENDING_VERIFICATION -> VERIFIED -> EXPIRED/REVOKED/AMENDED |
| Payer claim | DRAFT -> SUBMITTED -> ACKNOWLEDGED -> ADJUDICATED/DENIED/RECONCILIATION |
| Gate decision | ALLOW/DENY/REVIEW_REQUIRED/OVERRIDE_ALLOWED/UNAVAILABLE; immutable decision record |

Legacy invoice states must be mapped explicitly. A migration must not infer provider success, payer authorization or immutable settlement evidence from a legacy status alone.

## 6. Read models and performance

For the pilot:
- Keep transactional writes in the existing tenant PostgreSQL database.
- Use indexed relational queries and transactions for authoritative balances and gate decisions.
- Keep invoice totals/amount-paid as controlled projections during compatibility; reconcile them against obligation/allocation records.
- Reports and dashboards may use read models/materialized projections, but they must be rebuildable from authoritative records.
- Do not introduce Kafka, a distributed ledger, microservices or a separate event platform solely for this work.
- If asynchronous provider reconciliation is required, use the existing approved durable job/worker mechanism only after verifying its durability, retry, deduplication, tenant routing and observability; do not rely on best-effort Redis Pub/Sub for financial state transitions.

## 7. Migration plan: additive, observable, reversible

### Phase 0 — Freeze scope and baseline
- Choose pilot workflows/services and confirm which are in scope.
- Re-run full repository inventory against the exact implementation base: all models, migrations, routers, services, background jobs, provider callbacks, frontend callers, reports and tests.
- Confirm current production/pilot data state (if any) and backup/restore evidence before any migration.
- Approve accounting mappings, patient/payer responsibility, tax, discount and refund treatment with hospital finance.
- Freeze stable API contracts and compatibility window.

**Exit:** signed scope, source inventory, accounting decision record, migration rehearsal plan and named owners.

### Phase 1 — Introduce canonical charge obligations
- Add obligation identity and linkage to source event, branch, invoice line and pricing snapshot.
- Backfill existing invoice lines only where provenance is reliable.
- Mark uncertain legacy rows as legacy/unverified; preserve original values and source IDs.
- Do not alter existing invoice totals or payment behavior in this phase.
- Add dual-read comparison: legacy invoice balance versus proposed obligation balance.
- Add uniqueness/idempotency and tenant/branch authorization tests.

**Exit:** every in-scope new charge has one obligation; historical backfill has reconciliation report and no unexplained financial delta.

### Phase 2 — Add allocation and append-only movements
- Add payment allocation records linking confirmed receipts to exact obligations.
- Add append-only receipt reversal/refund and deposit funding/application/reversal movements.
- Keep existing PaymentReceipt and PatientDeposit IDs as stable compatibility references.
- Stop deleting receipt history only after the replacement reversal endpoint and migration are tested.
- Keep legacy invoice amount_paid and deposit remaining_balance as projections during transition.
- Add transactional constraints/locking to prevent over-allocation and deposit overspend.
- Reconcile legacy receipt amounts and deposit balances to opening ledger entries with migration provenance.

**Exit:** every in-scope receipt and deposit balance is explained by immutable movement history; replay/concurrency tests pass.

### Phase 3 — Make Billing balance authoritative
- Implement one balance service for exact obligation IDs.
- Reconcile invoice projections to obligation balances continuously.
- Move cashier and reports to server-owned balance/read APIs.
- Remove client-side balance calculations and local-only settlement assumptions in pilot paths.
- Keep compatibility adapters for existing API consumers; publish deprecation timeline.
- Run shadow calculations and compare old/new results before switching authority.

**Exit:** no unexplained balance differences; cashier, invoice, receipt and reports agree; rollback procedure is rehearsed.

### Phase 4 — Add payer evidence and configurable gate policies
- Add verified payer authorization separately from insurance-method receipts.
- Add versioned workflow payment policies and immutable gate decisions.
- Implement gate evaluator with exact source-event/obligation mapping.
- Pilot first with one selected workflow and synthetic/test payer data.
- Integrate OPD or diagnostics only after the hospital approves the exact action and clinical emergency/downtime pathway.
- Do not enable universal gates or assume full prepayment.

**Exit:** policy tests, payer scope/expiry tests, clinical safety approval, TOCTOU tests and authorized exception evidence pass.

### Phase 5 — Activate bounded pilot and retire legacy paths
- Enable only approved pilot services/branches/roles.
- Monitor payment reconciliation, duplicate events, failed callbacks, deposit discrepancies and gate denials.
- Maintain rollback switch that disables new gate enforcement without losing recorded financial events.
- Retire old invoice/receipt mutation paths only after all callers are migrated and compatibility window ends.
- Reconcile opening/closing balances daily during pilot.

**Exit:** named hospital finance/operations/clinical sign-off, stable reconciliation, tested restore, incident and downtime drill, documented residual risks.

## 8. Migration invariants

These must hold through every phase:
1. Never delete an original receipt, invoice, price snapshot or financial decision to correct it.
2. Every new charge links to exactly one source event/component identity and one committed pricing snapshot.
3. No payment counts toward an obligation without a confirmed receipt and posted allocation.
4. No deposit counts twice as both available deposit and applied settlement.
5. Payer authorization is never represented as cash received.
6. Approved discounts and payer adjustments remain separate, attributable and non-duplicated.
7. A refund/reversal references the original event and cannot exceed the remaining reversible/refundable amount.
8. Legacy invoice aggregates are reconciled projections, not a second authority.
9. A patient-wide payment total cannot unlock a specific order or consultation.
10. A workflow gate references exact obligations and a published policy version.
11. Tenant/branch isolation is enforced on every read, write, report and background job.
12. If billing, audit or policy evaluation fails, no ordinary financial commit or gated action is silently allowed.
13. Clinical urgent/emergency pathways follow approved clinical governance and are not inferred by engineers.
14. Migrations are additive where practical, rehearsed against backups and have a tested recovery/rollback strategy.

## 9. First implementation milestones (not yet authorized)

Keep implementation in coherent, reviewable batches rather than many tiny PRs.

| Milestone | Deliverable | Must not include |
|---|---|---|
| B0 | Complete code/caller inventory and signed accounting/pilot decisions | Schema or runtime changes |
| B1 | Final schema/API contract and migration rehearsal | Gate enforcement |
| B2 | Obligation linkage and legacy backfill in shadow mode | Changing existing collection behavior |
| B3 | Allocation and append-only reversal/deposit movement | Payer authorization or OPD/lab enforcement |
| B4 | Reconciliation and cashier/report migration | Broad workflow rollout |
| B5 | Payer authorization and policy evaluator | Unapproved default thresholds |
| B6 | One hospital-approved workflow gate with emergency/downtime tests | Global payment enforcement |

Each milestone requires one coordinated owner, migration plan, API contract, tests, evidence, rollback notes and explicit review. Shared schema/ledger changes must not be split across parallel agents.

## 10. Open decisions before schema implementation

| Decision | Required approver |
|---|---|
| Pilot workflow and chargeable services | Product owner + hospital operations |
| Invoice/obligation accounting and legal document semantics | Hospital finance/accounting + qualified advisor |
| Patient versus payer responsibility and co-pay | Hospital finance + payer/TPA contract owner |
| Deposit liability, scope, expiry and refund | Hospital finance |
| Discount timing and post-commit credit treatment | Hospital finance + product owner |
| Tax rounding/classification and invoice credit notes | Qualified tax/accounting reviewer |
| Payer authorization types accepted by each gate | Hospital insurance desk + operations |
| OPD token/consultation and lab sample/processing gate actions | Hospital operations + clinical leadership |
| Emergency, urgent and downtime exception | Clinical leadership |
| Retention, audit immutability and access control | Security/privacy owner |
| Compatibility window and API deprecation | Product owner + integration lead |

## 11. Explicit non-goals

This document does not approve a schema migration, code implementation, new payment provider, full general ledger, universal prepayment, payment percentage, hospital discount limit, payer contract or clinical gate policy. It does not claim that existing code satisfies this target. It does not change the accepted database-per-tenant architecture or authorize deployment.
