# Pilot Financial and Charge-Policy Decision Register

**Document version:** 0.1.0  
**Status:** Decision worksheet; all items below are pending unless explicitly marked accepted in DECISIONS.md.  
**Applies to:** First small-hospital controlled pilot.  
**Purpose:** Turn the pricing, billing, payment and charge-caller design into explicit hospital/product-owner decisions before database or application implementation.

## 1. Non-negotiable design constraints already established

These are architecture/product requirements, not open hospital policy values:

1. One tenant is one clinic; database-per-tenant remains the accepted isolation direction.
2. Existing Billing domain remains the single patient financial authority. Do not create a parallel patient billing ledger.
3. Clinical/operational domains own source events; Pricing owns quotes and immutable committed price snapshots; Billing owns patient invoices, obligations, receipts, allocations, deposits, refunds, reversals and balances; payer workflows own authorization/claim evidence.
4. Hospital administrators configure their own policies. Avinya must not hardcode hospital-specific tariffs, time windows, discount limits, approval tiers, payment thresholds, rounding preferences or workflow gates.
5. Published policy versions and committed financial snapshots are immutable. Policy changes are prospective unless a separately approved correction process applies.
6. Every charge is traceable to a stable source-event component and exact price snapshot. Retries must not duplicate financial effects.
7. A confirmed payment receipt, payer authorization, deposit, discount and credit adjustment are different concepts.
8. Patient sale price must not be inferred from inventory acquisition/valuation cost.
9. Corrections preserve original financial history; no destructive receipt reversal or silent mutation of committed financial facts.
10. No implementation, schema migration, production configuration or pilot activation is approved by this worksheet.

## 2. Decision ownership

| Decision area | Required approver(s) |
|---|---|
| Pilot scope and commercial workflow | Product owner + hospital owner |
| Patient billing, deposits, refunds, tax and reconciliation | Hospital finance lead + product owner |
| OPD/IPD/diagnostics/surgery workflow semantics | Relevant clinical/operations lead + product owner |
| Pharmacy pricing, issue, returns and stock controls | Pharmacy lead + finance lead |
| Blood component and processing charges | Blood bank lead + finance lead |
| Payer/TPA contract and authorization | Insurance/TPA owner + finance lead |
| Permissions, audit and exception controls | Hospital admin/security owner + product owner |
| Legal/statutory invoice, credit-note and GST treatment | Qualified hospital finance/tax/legal reviewer |

AI agents and software engineers may explain consequences and prepare implementation proposals; they cannot approve clinical, accounting, tax or legal policy.

## 3. Decision register

### FIN-001 — Pilot chargeable workflow scope
**Status:** PENDING

Choose which charge-generating workflows are actually used in the pilot:
- OPD consultation and approved add-ons.
- IPD bed occupancy and approved daily/one-time services.
- Diagnostics packages and individual tests.
- Surgery/procedure and OT.
- Pharmacy prescription dispensing.
- Pharmacy patient ward indent issue.
- Blood bank component issue and processing.
- Insurance/TPA claim and settlement.

**Recommended direction:** Pilot only workflows that the hospital can configure, train, reconcile and support. Do not enable unused modules merely because they exist in the codebase.

**Evidence:** Signed workflow list, departments, responsible staff, source event and billing owner for each.

### FIN-002 — IPD occupancy charging authority and time rules
**Status:** PENDING — blocks IPD charge migration

Decide:
- Whether occupancy is charged by calendar day, 24-hour interval, fixed census time or another unit.
- Which event timestamp controls tariff selection.
- Admission and discharge boundary inclusion.
- Partial-day rounding and minimum charge.
- Bed transfer effective-time boundary and how one interval is split across beds.
- Leave, temporary bed hold, ICU/ward transfer and bed unavailability treatment.
- Tariff change during an occupied interval.
- How midnight census is reconciled at discharge and how a failed census run is recovered.

**Recommended technical direction:** One occupancy interval/slice identity and one posting authority. Census creates/advances interval charges; discharge reconciles remaining intervals and must not bill the same period again. Do not choose the hospital's day-count or rounding policy in code.

**Evidence:** Finance + ADT sign-off and examples covering admission/discharge around cutoff, same-day stay, transfer, leave and failed/replayed census.

### FIN-003 — Surgery, procedure, OT and implant composition
**Status:** PENDING — blocks surgery charge migration

Decide:
- Which procedure catalogue item is the billable procedure component.
- Whether multiple procedures in one case are separate charge components.
- OT duration source (scheduled vs actual), start/stop event and authorized correction.
- Duration unit, rounding interval, minimum duration and maximum cap.
- Whether anaesthesia, surgeon, assistant, consumables and implants are separate charge components.
- Whether each implant/consumable amount is acquisition cost, patient sale price or a separately configured charge.
- What happens when a case is cancelled, aborted, reopened or completed in stages.

**Recommended technical direction:** One surgery completion command with separate stable identities for each approved component. Partial retry must resume missing components without suppressing or duplicating already committed ones.

**Evidence:** Clinical/OT + finance approved billable component catalogue and worked examples.

### FIN-004 — Diagnostics billable composition
**Status:** PENDING — blocks diagnostics charge migration

Decide for each diagnostic catalogue item whether billing is:
- Parent package only.
- Individual component tests only.
- Parent package plus explicitly configured extras.
- A separately priced repeat/recollection/re-run.

Also decide order-time versus collection-time pricing, cancellation cutoff, sample rejection/recollection treatment, urgent/emergency exceptions and whether any result-stage action is billable.

**Recommended technical direction:** Freeze the approved package/component composition at order commitment. A result verification or release action must not create another charge unless it is a separately configured billable service.

**Evidence:** Lab-approved catalogue composition and test cases for package, child task, repeat, cancellation and recollection.

### FIN-005 — Pharmacy patient sale price and return treatment
**Status:** PENDING — blocks pharmacy patient-charge migration

Decide:
- Patient sale tariff source and who publishes it.
- Whether pricing varies by branch, patient category, payer, batch, expiry/near-expiry or dispensing context.
- Whether a legally/contractually required ceiling or tax rule applies.
- Whether ward indent and prescription dispensing share the same patient sale tariff policy.
- Partial dispense, substitution, return-to-stock eligibility and damaged/temperature-excursion stock treatment.
- Whether return credit is applied to an open invoice, issued as a credit note, retained as patient account credit or refunded.
- Maker/checker authority for a cash/UPI/card refund.

**Recommended technical direction:** Separate acquisition cost, inventory valuation and patient selling tariff. Both prescription dispense and ward indent issue must use the same Pricing snapshot contract while preserving separate stock provenance. Return must reverse the original sale snapshot, not recalculate today's price.

**Evidence:** Pharmacy + finance approval, with examples where purchase cost differs from patient sale price.

### FIN-006 — Blood bank charge components
**Status:** PENDING — blocks blood bank charge migration

Decide:
- Whether a processing fee, component price, compatibility testing, cross-match, storage or other service is billable.
- Which amounts are regulated/contractual and who maintains them.
- Whether fees vary by component type, processing pathway or payer.
- Cancellation, discard, reaction, recall and replacement treatment.
- Whether patient charge is separate from acquisition/collection/processing cost.

**Recommended technical direction:** Separate each approved billable service/component and never assume the current `processing_fee_paise` represents the entire patient charge.

**Evidence:** Blood bank lead + finance approval and charge/refund scenarios.

### FIN-007 — OPD charge occurrence and payment-gate action
**Status:** PENDING

Decide:
- What creates a distinct consultation occurrence (appointment, token, check-in, consultation start or completed consultation).
- Whether follow-up, repeat consultation, multiple specialists or same-day review are separately billable.
- Which action, if any, requires payment clearance: token issuance, check-in, consultation start or another step.
- Whether the policy differs by patient category, service, payer or emergency status.

**Recommended technical direction:** One stable identity per real consultation occurrence. A payment gate evaluates exact obligations for the configured action; it does not use a patient-wide paid flag.

**Evidence:** OPD operations + finance sign-off and exception workflow.

### FIN-008 — Diagnostics payment-gate actions
**Status:** PENDING

Decide separately for:
- Order acceptance.
- Sample collection.
- Processing/test execution.
- Result verification.
- Result release.

For each action decide whether payment, deposit, partial payment, payer authorization, credit or an approved exception is sufficient. Define emergency/urgent clinical exception and post-event reconciliation.

**Recommended technical direction:** Gate only the actions explicitly approved by hospital policy. A clinical urgency exception must be authorized by clinical governance and audited; do not let payment policy delay clinically necessary emergency care.

**Evidence:** Lab + clinical + finance approval for each gated action and emergency path.

### FIN-009 — IPD discharge and no-dues policy
**Status:** PENDING

Decide:
- Whether discharge is blocked, review-required or allowed under outstanding patient/payer balances.
- How verified payer authorization and approved-but-unsettled claims affect discharge.
- Treatment of deposits, credit terms, disputed amounts, pending claims and financial hardship.
- Who can approve a discharge exception and what evidence/reason is recorded.

**Recommended technical direction:** Separate clinical discharge readiness from financial clearance. Financial policy may create a review/approval step, but must not misrepresent preauthorization as cash or settlement.

**Evidence:** Hospital clinical leadership + finance + insurance owner sign-off.

### FIN-010 — Payment modes, partial settlement, deposits and credit
**Status:** PENDING

For each pilot workflow decide whether the hospital permits:
- Full settlement.
- Partial/minimum amount.
- Fixed or percentage deposit.
- Split tender across methods.
- Approved credit terms.
- Verified payer authorization for a defined amount/scope.
- Authorized exception with reason and approver.

Define whether deposits are encounter-scoped or patient-scoped, expiry, reservation, transfer, refund and cross-encounter application rules. Define which payment methods require provider confirmation and how cash/cheque/manual entries are verified.

**Recommended technical direction:** Configure each workflow/action independently. Never count a deposit twice, never treat an authorization as a receipt, and allocate every receipt to exact obligations. No universal full-prepayment or partial-payment threshold is assumed.

**Evidence:** Finance-approved matrix and reconciliation examples for split/partial/deposit/payer cases.

### FIN-011 — Discount and concession policy
**Status:** PENDING

Decide:
- Eligibility criteria and evidence.
- Fixed amount versus percentage and calculation base.
- Whether multiple discounts stack and in what order.
- Maximum limits and approval tiers.
- Self-approval restrictions and separation of duties.
- Reason codes, supporting documents, expiry and revocation.
- Whether concessions apply before tax, after tax or through another approved tax treatment.
- Difference between discretionary concession, charity/financial assistance and payer/TPA contractual adjustment.

**Recommended technical direction:** All eligibility, limits, roles and approval tiers are versioned tenant configuration. A discount decision applies to an exact quote version. Do not hardcode thresholds or merge payer adjustments into discretionary discounts.

**Evidence:** Hospital finance-approved policy table and positive/negative authorization tests.

### FIN-012 — GST, tax classification and rounding
**Status:** PENDING

Decide per service/product class:
- Taxable/exempt classification and statutory basis.
- Applicable rates and effective dates.
- Intra-state versus inter-state treatment.
- Tax-inclusive/exclusive price behavior.
- Line-level versus invoice-level rounding and precision.
- Credit-note/refund tax adjustment behavior.
- Invoice numbering and statutory document requirements.

**Recommended direction:** Qualified finance/tax reviewer approves the configuration. Store money in integer minor units and rates at fixed precision. Published tax versions are immutable and copied into the committed price snapshot.

**Evidence:** Tax reviewer sign-off and representative invoice/credit-note examples.

### FIN-013 — Quote expiry and tariff change
**Status:** PENDING

Decide quote lifetime and repricing trigger by workflow; whether an existing appointment/order/admission retains its quoted tariff; treatment of a tariff change between order and service occurrence; and how a patient is informed before accepting a higher amount.

**Recommended technical direction:** Never silently reprice a committed quote. A changed quote requires an explicit new quote and confirmation under the approved workflow.

**Evidence:** Finance + operations approved examples for future appointments, urgent orders, overnight tariffs and long-running admissions.

### FIN-014 — Manual tariff selection and override authority
**Status:** PENDING

Decide which workflows allow manual choice, who can select among eligible options, who can override automatic selection, required reason codes, approval tiers, separation of duties and audit visibility.

**Recommended technical direction:** Tenant-configured capabilities, not fixed role names. Manual override produces a new immutable snapshot with actor, reason and approval evidence. It cannot accept arbitrary browser-supplied amounts.

**Evidence:** Role/capability matrix and negative tests for unauthorized/self-approved override.

### FIN-015 — Cancellation, credit note, reversal and refund
**Status:** PENDING

Decide finance/legal treatment for:
- Pre-issue cancellation.
- Cancellation after invoice issue.
- Partial service delivery.
- Return after invoice finalization.
- Return after partial/full payment.
- Provider refund failure or timeout.
- Receipt error and settlement dispute.
- Credit balance carried forward versus cash refund.

Define maker/checker roles, approval evidence, timelines and statutory document requirements.

**Recommended technical direction:** Preserve original charge, invoice, receipt and snapshot; append linked correction/allocation-reversal/refund movements. Credit and cash refund are distinct. No destructive receipt deletion.

**Evidence:** Finance/tax/legal approved state-transition examples and reconciliation.

### FIN-016 — Insurance/TPA authorization, claim and settlement
**Status:** PENDING

Decide:
- Pilot payer/TPA list and eligibility verification.
- Authorization required actions, amount/scope, expiry and verification evidence.
- Patient co-pay/deductible and non-covered component responsibility.
- Claim submission and adjudication stages.
- Payer denial, short settlement, contractual write-off and patient recovery.
- Whether any payer evidence can satisfy a particular gate and who verifies it.

**Recommended technical direction:** Authorization is evidence, not a receipt. Claim/adjudication must map to exact obligations and payer responsibility. Patient responsibility remains separately visible.

**Evidence:** Payer contract/TPA workflow and finance reconciliation sign-off.

### FIN-017 — Downtime and manual billing
**Status:** PENDING

Decide permitted offline/manual charge and receipt process, approved forms, unique temporary references, authorized staff, cash custody, duplicate prevention, timestamp basis, reconciliation deadline and exception escalation.

**Recommended technical direction:** No uncontrolled spreadsheet/WhatsApp price authority. Use bounded offline references and reconcile them into the canonical charge/receipt workflow with provenance. Never backdate or overwrite committed history silently.

**Evidence:** Hospital-approved downtime runbook and drill.

## 4. Decision capture format

For every pending item, record:
- Decision ID and selected policy.
- Effective date/time and tenant/branch/service scope.
- Responsible approver(s) and approval date.
- Policy version and authorized roles/capabilities.
- Example cases and expected outcomes.
- Exceptions and escalation path.
- Tax/accounting/clinical/legal review where applicable.
- Evidence and test cases.
- Review/expiry date where the policy is temporary.

A verbal preference or illustrative amount is not a production configuration approval.

## 5. Implementation gate

The minimum pre-implementation set is:
1. FIN-001 pilot workflow scope.
2. Decisions for every workflow included in that scope.
3. FIN-012 tax/rounding treatment for included services.
4. FIN-015 correction/refund treatment for included financial events.
5. Finance-approved patient/payer responsibility and receipt/deposit semantics.
6. Owner approval of canonical charge-event contract and additive migration plan.
7. Independent review of tenant/branch, audit, concurrency and PostgreSQL integrity controls.

A decision may be deferred only if the corresponding workflow is explicitly excluded from the pilot. Do not ship an unapproved policy as a hidden default.
