# Canonical Charge-Event API Contract

**Document version:** 0.1.0  
**Status:** Proposed internal contract; not approved for application implementation.  
**Depends on:** Pricing data model/API, canonical Billing architecture, charge-event inventory and payment-obligation contract.  
**Architecture:** Existing Billing domain in the modular monolith; one PostgreSQL database per tenant/clinic; branch isolation inside each tenant database.

## 1. Purpose and non-goals

This contract defines how a clinical or operational source event becomes one or more billable components in the existing Billing domain. It closes the gap between direct invoice-line writers and the current RCM `ChargeCaptureEvent` path.

The target is one canonical charge-commit authority, not a second ledger. Existing Invoice, InvoiceLineItem and ChargeCaptureEvent identifiers must remain readable during migration.

This contract does not:
- Select hospital tariff amounts, tax classifications, discount limits, payer rules or payment gates.
- Decide IPD occupancy cutoffs, surgery duration rounding, diagnostic package composition, pharmacy sale prices, implant semantics or blood-bank component pricing.
- Authorize a schema migration, endpoint implementation, legacy endpoint removal, production data rewrite or pilot activation.
- Make clinical source events themselves owned by Billing.

Those decisions remain subject to product-owner and relevant hospital/finance/clinical approval.

## 2. Ownership and command boundary

**Source domain** owns the occurrence and lifecycle of the clinical/operational event:
- OPD owns consultation occurrence.
- ADT/IPD owns bed assignment and occupancy intervals.
- Diagnostics owns order and billable composition.
- Surgery owns completion and approved procedure components.
- Pharmacy owns dispense and return occurrences.
- Blood bank owns component issue/processing occurrence.
- Payer/RCM owns authorization and adjudication evidence.

**Pricing** resolves the applicable published tariff, discounts and tax policy and produces immutable, committed price snapshot(s).

**Billing** is the only authority that commits charge components to financial records. It validates ownership and scope, creates/reuses the invoice line and ChargeCaptureEvent compatibility record, and later creates obligations under the approved migration phase.

Proposed internal service boundary:

```text
commit_charge(command, actor_context, transaction)
    -> ChargeCommitResult
```

This is an internal domain contract first. A public HTTP endpoint is not required for every source domain. If an API is exposed, operational domains must not be allowed to bypass server-side source-event validation.

Billing must not decide whether a clinical event is clinically appropriate. It verifies that the source event exists, is in an allowed state for billing, and is within the authenticated tenant/branch scope.

## 3. Canonical identity

A charge is identified by a stable **source component occurrence**, not by a description, invoice number, UI-generated identifier or caller-supplied price.

Logical uniqueness key:

| Field | Meaning |
|---|---|
| tenant database | Implicit trusted tenant context; never trusted from request body |
| source_domain | Controlled domain identifier, e.g. OPD, ADT, DIAGNOSTICS, SURGERY, PHARMACY, BLOODBANK |
| source_type | Stable source aggregate/event type |
| source_id | Stable source record/event identifier |
| occurrence_key | Distinguishes legitimate repeated occurrences or revisions |
| component_code | Stable billable component identifier within the occurrence |

The unique identity is the complete tuple above. The branch, patient and encounter are validated attributes, not substitutes for the source identity. They must be copied from the authoritative source record or validated against it.

Rules:
1. A repeated consultation, repeated diagnostic test or separate dispense is a new occurrence and must have a distinct source occurrence identity.
2. A component retry retains the same identity.
3. A legitimate new component (for example an additional approved implant) has its own component code and identity.
4. Component codes are stable machine identifiers; display descriptions may change without changing identity.
5. Source IDs are tenant-local unless a globally unique ID scheme is proven. Never deduplicate across tenants.
6. Do not use mutable descriptions or timestamps alone as identities.
7. If a source event is corrected, preserve the original identity and create a linked correction/reversal or a formally versioned replacement occurrence. Never silently repurpose a committed identity.

Examples below are illustrative identity patterns, not final schema names:
- OPD: consultation occurrence + `CONSULTATION_FEE`.
- IPD: occupancy slice/interval identity + `BED_OCCUPANCY`.
- Diagnostics: order billable item identity + `PACKAGE` or component test code, according to approved composition.
- Surgery: completed case occurrence + `PROCEDURE`, `OT_TIME`, and one identity per approved implant/consumable.
- Pharmacy: dispense occurrence + prescription item/product component.
- Blood bank: issued component occurrence + approved processing/component charge code.

## 4. Command contract

The command must be constructed from trusted server-side source records. The following logical fields define the contract; final Python schema names should follow repository conventions.

| Field | Required | Rule |
|---|---:|---|
| source identity tuple | Yes | Canonical identity from section 3 |
| source event reference | Yes | Server-verifiable reference to the authoritative source occurrence |
| patient_id | Yes where patient-specific | Must match source event; never accept cross-patient reassignment |
| encounter_id | Conditional | Must match source event and tenant |
| branch_id | Yes | Resolved and checked against actor and source event |
| component_code | Yes | Stable catalog/contract code |
| price_snapshot_id | Yes | Immutable committed Pricing snapshot for this component |
| quantity | Yes | Positive fixed-precision quantity under an approved unit |
| currency | Yes | Pilot currency policy; INR expected for India pilot, subject to approved configuration |
| effective_at | Yes | Source event time from authoritative record, not arbitrary browser time |
| source_revision | Conditional | Required where the source aggregate supports revision semantics |
| correlation_id | Recommended | Trace across source workflow and Billing |
| idempotency_key | Yes for externally retried command | Scoped to tenant, caller/workload and operation |
| reason / approval reference | Conditional | Required for approved manual-price or exception paths |

The caller must not submit an authoritative unit price, discount, tax rate, invoice total, patient-wide paid flag or payer-covered boolean. Those values come from the committed Pricing snapshot or verified Billing/Payer records.

A manual-price exception is a distinct permissioned path. It requires a reason, configured approval when applicable, and a snapshot that records the exception and approver. It is not a generic optional price override on the normal command.

## 5. Pricing snapshot requirements

Each committed component must reference exactly one immutable price snapshot (or a clearly defined immutable snapshot component).

The snapshot must preserve:
- Selected tariff plan/version/rule and selection mode.
- Service/product/component identity and quantity/unit.
- Gross amount, approved discounts/concessions, taxable amount, tax breakdown and net amount.
- Currency and fixed-point precision.
- Pricing event timestamp and tenant timezone where relevant.
- Applicable pricing, discount and tax policy versions.
- Manual selection/override and approval evidence where applicable.
- Quote/commit reference and calculation explanation sufficient for audit.

Billing validates that the snapshot:
- Belongs to the same tenant database and permitted branch/scope.
- Matches the source component/service and quantity/unit.
- Is committed, not expired/uncommitted, and not already consumed incompatibly.
- Is valid for the source event and responsible-party context under Pricing rules.

A tariff change after commitment must not change the existing charge. A changed quantity or billable composition requires a new quote/snapshot and an explicit correction or additional component; it must not mutate the original snapshot.

## 6. Idempotency and replay semantics

There are two distinct protections:

**A. Business uniqueness** — the canonical source component identity prevents the same real-world billable component from being committed twice, even if a caller changes its request idempotency key.

**B. Request idempotency** — the idempotency key safely replays one command after network timeout, worker retry or client retry.

Required behavior:

| Condition | Required result |
|---|---|
| Same source identity + same normalized financial payload | Return the original committed result; create no new line/event |
| Same source identity + different snapshot, quantity, patient, branch or material payload | Conflict; do not overwrite the original |
| Same request idempotency key + same request hash | Return the original result |
| Same request idempotency key + different request hash | Conflict |
| Different request keys + same source identity and same payload | Return original business result |
| Different request keys + same source identity but different payload | Conflict |
| New legitimate occurrence/component identity | New charge may be committed after all validations |

The normalized request hash must include all material immutable facts, including source identity, component, source revision, snapshot ID, quantity/unit, patient/encounter/branch and currency. It must exclude volatile transport metadata such as trace headers.

The database must enforce business uniqueness and request-key uniqueness. Application-level pre-checks alone are insufficient under concurrency. Unique-constraint races must be caught and resolved by re-reading the winning committed result and comparing its normalized payload hash.

A replay must never recalculate the tariff or silently attach a new snapshot. If the original result cannot be safely reconstructed, return a retryable/unavailable error and preserve the original records.

## 7. Transaction and atomicity contract

For the synchronous first implementation, the following records must commit or roll back together in one tenant-database transaction:
1. Charge commit/business identity record.
2. Invoice line linkage or equivalent canonical financial line.
3. ChargeCaptureEvent compatibility record during the migration period.
4. Pricing snapshot consumption/linkage, if Pricing stores consumption state.
5. Charge obligation linkage when that phase is introduced.
6. Audit event/outbox record required for the financial transition.

Rules:
- The caller owns the transaction boundary or passes an explicit transaction/session; the Billing helper must not call `commit()` internally.
- Billing service functions must not unexpectedly commit a larger clinical workflow.
- If the clinical source transition and charge commit must be atomic, orchestrate both within one transaction only where they share the tenant database and transaction boundary safely.
- If a workflow must cross an asynchronous boundary, persist a durable outbox command in the source transaction. Delivery is at-least-once; Billing deduplicates using the canonical source identity. Do not rely on best-effort Pub/Sub for financial posting.
- On transaction rollback, neither a partial invoice line nor a success event may remain.
- On a retry after an ambiguous client timeout, replay semantics in section 6 determine the result.
- Audit/outbox failure for a financial commit must fail closed unless a separately approved, durable recovery design proves equivalent integrity.

## 8. Result and error contract

Successful result (logical shape):
- `status`: `COMMITTED` or `REPLAYED`.
- Canonical source identity.
- Charge commit ID.
- Invoice ID and invoice-line ID.
- ChargeCaptureEvent ID during compatibility period.
- Pricing snapshot ID.
- Amount/currency copied from the snapshot.
- Obligation ID when obligation migration is active.
- Correlation ID.

The response must not imply that the invoice is paid or that a payment gate is satisfied.

Suggested errors:

| HTTP / class | Code | Meaning |
|---|---|---|
| 400 | CHARGE_SOURCE_INVALID | Source event or component reference is malformed |
| 403 | CHARGE_ACTION_FORBIDDEN | Actor/workload lacks capability or scope |
| 404 | CHARGE_SOURCE_NOT_FOUND | Source is not available within this tenant |
| 409 | CHARGE_SOURCE_NOT_BILLABLE | Source state does not permit this charge |
| 409 | CHARGE_IDENTITY_CONFLICT | Same business identity submitted with different material facts |
| 409 | CHARGE_IDEMPOTENCY_CONFLICT | Same request key reused with a different request hash |
| 409 | CHARGE_SNAPSHOT_INVALID | Snapshot is stale, uncommitted, mismatched or already consumed incompatibly |
| 409 | CHARGE_COMPONENT_NOT_ALLOWED | Component is not in approved billable composition |
| 422 | CHARGE_AMOUNT_INVALID | Quantity/unit/currency or snapshot amount is invalid |
| 503 | CHARGE_COMMIT_UNAVAILABLE | Safe atomic commit cannot be completed |

Errors must not disclose whether another tenant owns a source, invoice or snapshot.

## 9. Invoice and legacy compatibility

The first migration phase must continue using the existing Billing domain and invoice records:
- Keep existing Invoice and InvoiceLineItem IDs.
- Link canonical charge identity to exactly one invoice line.
- Preserve ChargeCaptureEvent IDs and legacy source references while old RCM callers are adapted.
- Treat invoice totals and amount-paid fields as controlled compatibility projections; do not introduce a second independently editable balance.
- No direct operational router should create charge lines or update invoice totals once that workflow has migrated to the canonical command.
- Existing invoices without snapshots remain historically readable. Do not fabricate snapshots for old charges.
- Existing legacy APIs may delegate through a compatibility adapter with the same validation/idempotency contract. Retire only after caller inventory, tests and deprecation evidence are complete.

The current RCM `source_reference` can be mapped during transition, but a free-form string alone is not the final identity contract. Define a deterministic namespaced encoding or structured columns and preserve the original reference for compatibility.

## 10. Corrections, cancellation and reversal

A committed charge is immutable. Do not delete an invoice line or ChargeCaptureEvent to simulate cancellation or refund.

The correction workflow must:
1. Record the source-domain cancellation/correction event and its reason/actor/time.
2. Identify the exact original charge component and snapshot.
3. Determine invoice lifecycle and applicable finance-approved treatment.
4. Create a linked cancellation, credit, debit correction or reversal record as appropriate.
5. Reverse/adjust the obligation and allocations through explicit Billing movements when those are introduced.
6. Preserve the original invoice line, charge identity, snapshot and receipt history.
7. Reconcile any refund separately; a credit is not automatically a cash refund.

A pre-commit cancellation may cancel a quote or uncommitted command. A post-commit cancellation must use a linked financial correction. Whether an issued/settled invoice requires a credit note, refund, account credit or another statutory process is a hospital finance/legal decision, not a generic code default.

## 11. Workflow mapping and unresolved decisions

| Workflow | Proposed charge components | Critical rule still requiring approval |
|---|---|---|
| OPD | Consultation occurrence and approved add-ons | What constitutes a distinct repeat consultation; payment-gate action and exception policy |
| IPD | Bed occupancy slices/intervals and approved extras | Single census/discharge authority; cutoff, partial day, transfers, leave/hold and tariff changes |
| Diagnostics | Parent package or configured component tests | Catalog billable composition, repeat tests, cancellation and result-related charge policy |
| Surgery | Procedure, OT duration and each approved implant/consumable | One completion authority, duration rounding, implant cost-versus-sale semantics |
| Pharmacy | Prescription dispense and patient ward-indent issue, each with stable dispense/issue occurrence and product component | Separate acquisition cost from patient sale tariff; both paths use the same canonical charge command and sale-price snapshot; return/refund lineage |
| Blood bank | Issued component and separately approved processing services | Meaning of processing fee, component price and issue/reaction corrections |
| Insurance | Payer adjudication/settlement movements against obligations | Map approved/settled payer responsibility to exact obligations; authorization is not receipt |

No workflow should be migrated while two independent writers can post the same billable component. For IPD and surgery, select one authority before implementation. For diagnostics, freeze package/component composition at order commitment. For pharmacy, do not use acquisition cost as patient sale price by implication.

## 12. Acceptance test contract

Implementation is not accepted until the following are proven with real PostgreSQL integration tests:

**Identity and idempotency**
- Concurrent identical requests with the same key create one charge.
- Concurrent identical business identity with different request keys creates one charge.
- Same identity with a different snapshot/quantity/patient/branch returns conflict.
- Same request key with changed payload returns conflict.
- Legitimate repeat service with a new occurrence identity creates a separate charge.
- Partial component success followed by retry creates only missing components.

**Transaction and recovery**
- Failure after each write step rolls back all financial records.
- A lost response after commit safely replays the original result.
- No helper performs an unrequested internal commit.
- Outbox redelivery is safe and observable.
- Audit/outbox failure follows the approved fail-closed/recovery contract.

**Scope and authorization**
- Cross-tenant source/snapshot/invoice references are rejected without existence leakage.
- Cross-branch access is denied unless explicit policy permits it.
- Patient and encounter must match the authoritative source.
- Normal callers cannot submit unit price/tax/discount totals.
- Manual-price exception requires configured capability, reason and approval evidence.

**Pricing and financial lineage**
- Every new committed component references the exact immutable snapshot used.
- Price/tax/discount configuration changes do not rewrite committed charges.
- Invoice line amount equals the snapshot component amount under deterministic fixed-point arithmetic.
- When obligations are enabled, each charge maps to the exact obligation(s) without duplicate balances.
- Invoice aggregate projections reconcile to charge lines, adjustments and allocations.

**Workflow-specific**
- IPD census rerun/discharge/transfer cannot double-bill a period.
- Surgery duplicate completion and partial retry neither duplicate nor omit procedure/OT/implant components.
- Diagnostic package and child tasks follow one approved composition.
- Pharmacy acquisition and patient sale prices can differ; returns reverse original sale snapshot and separately update stock.
- OPD repeated consultation occurrences remain distinct.
- Blood-bank issue retry posts one approved component charge.
- Insurance settlement records payer movement/allocation, not a fabricated cash receipt or authorization-as-payment.

## 13. Migration sequence and implementation gate

1. Confirm this contract against the exact main commit and re-run exhaustive caller inventory, including routers, services, migrations, jobs, webhooks, integrations, UI, reports and tests.
2. Obtain owner/hospital decisions in section 11 and record them in the decision register.
3. Define additive schema and migration/backfill strategy; do not delete or rewrite historical billing evidence.
4. Implement the internal Billing command with PostgreSQL uniqueness, request hashes, snapshot linkage and transaction ownership.
5. Add compatibility adapter for RCM and migrate one source workflow at a time.
6. Run shadow comparisons and reconciliation; shadow mode must never create financial charges.
7. Remove direct writers only after the migrated path has parity and rollback/recovery evidence.
8. Introduce obligation linkage and payment gates only after their separate finance and workflow contracts are approved.
9. Obtain independent review for financial integrity, security, tenant isolation and clinical workflow impact.
10. Enable only with explicit product-owner and pilot-hospital authorization.

**No application code, migrations, endpoint changes or legacy-path removal are authorized by this document.**
