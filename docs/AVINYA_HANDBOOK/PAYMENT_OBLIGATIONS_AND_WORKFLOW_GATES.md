# Payment Obligations, Allocation and Workflow Gate Contract

**Document version:** 0.1.0  
**Status:** Proposed technical/product contract. Hospital policy and implementation require separate approval.  
**Depends on:** PRICING_AND_TARIFFS.md, PRICING_DATA_MODEL_AND_API.md and BILLING_INTEGRITY_AND_CHARGE_OWNERSHIP.md.  
**Architecture:** Tenant database per clinic; no schema-per-tenant change is proposed.

## 1. Purpose

Define how Avinya HMS represents amounts due, receipts, deposits, payer authorizations, allocations, refunds and workflow permissions. The contract must support different hospital policies without hardcoding one payment percentage or one universal gate.

This document does not decide that OPD must be prepaid, that laboratory work always requires full payment, or that insurance authorization is equivalent to cash. Those are workflow- and tenant-configured decisions.

## 2. Core concepts and ownership

| Concept | Meaning | Authority |
|---|---|---|
| Price quote | Temporary calculated price, including eligible approved concessions and tax | Pricing |
| Price snapshot | Immutable evidence of the committed price and calculation | Pricing |
| Charge obligation | Amount a patient/payer is responsible for under an identified service/invoice line | Billing |
| Invoice | Financial document grouping charge obligations and adjustments | Billing |
| Receipt/payment | Money actually received or confirmed as settled through an accepted payment channel | Billing/payment integration |
| Payment allocation | Application of a receipt amount to one or more specific obligations | Billing |
| Patient deposit/advance | Unapplied or partially applied funds held for the patient, subject to configured rules and accounting controls | Billing |
| Payer authorization | Evidence that a payer approved or guaranteed a defined amount/service under stated terms; not proof that funds were received | Payer/RCM workflow |
| Contractual adjustment | Payer-agreed reduction/write-off or adjudication outcome | Payer/RCM + Billing |
| Discretionary discount | Approved concession granted under the hospital's discount policy | Pricing |
| Workflow gate decision | Auditable determination whether a specific action may proceed under its configured policy | Owning workflow, using Billing facts |

The operational domain owns the service event and next action. Pricing determines the committed price. Billing determines financial balance and settlement facts. The workflow gate evaluates those facts against its configured policy. No frontend or clinical domain independently calculates an amount due.

## 3. Required logical model

These are logical entities; final names and migration shape must follow a source-code and database inventory.

### 3.1 Charge obligation

A charge obligation represents financial responsibility created by one committed charge component. It links to:
- Stable obligation ID.
- Tenant database context and validated branch.
- Patient/account reference and responsible party.
- Encounter/admission/order/procedure/dispense reference as appropriate.
- Source domain, source event ID, component code and occurrence/revision.
- Invoice and invoice-line reference, where invoiced.
- Pricing quote and immutable price snapshot reference.
- Currency and gross, approved discretionary discount, payer contractual adjustment, tax, net payable.
- Responsible-party split (patient, payer, corporate/other) where applicable.
- Due date/terms, lifecycle status and timestamps.
- Idempotency identity and correlation ID.

The obligation's net payable derives from committed pricing and valid adjustments, not a browser-supplied amount. Avoid double-subtracting payer contractual adjustments if the approved accounting model treats them as separate settlement/write-off entries rather than price reductions.

### 3.2 Payment and receipt

Represent payment intent/attempt separately from a confirmed receipt:
- Payment intent/attempt: channel, provider, amount, currency, idempotency key, provider reference, status, expiry and retry lineage.
- Receipt: confirmed amount received, method, provider/transaction reference, received/settled timestamp, reconciliation status, and immutable audit lineage.
- A failed, pending, cancelled or timed-out attempt is not a receipt.
- Provider webhooks must be authenticated, signature-validated, replay-safe and idempotent.
- A success response from a client redirect alone is not authoritative settlement evidence.
- Manual cash/card/UPI entries require configured permissions and reconciliation controls.

Payment methods may include cash, card, UPI, bank transfer, payment gateway and split tender. The hospital configures enabled methods and reconciliation requirements.

### 3.3 Payment allocation

An allocation applies part or all of a confirmed receipt to one specific obligation or invoice line:
- Receipt ID, obligation ID, amount, currency, allocation status and timestamp.
- Actor/workload, reason and correlation ID.
- Original allocation reference for any unallocation/reversal.
- Unique/idempotent allocation command identity.

A receipt can be split across several obligations only through explicit allocations. One obligation can be settled by multiple receipts and methods. Enforce that total active allocations cannot exceed the receipt's available amount or the obligation's outstanding amount, except through an explicitly modelled overpayment/deposit workflow.

Do not treat an unallocated receipt as payment against every invoice for that patient.

### 3.4 Deposit / advance ledger

A deposit is a liability/credit balance, not a discount and not automatically a payment against every future service. Track:
- Deposit account/ledger ID, patient/responsible party and currency.
- Funding receipts and source transactions.
- Available, reserved, applied and refunded amounts.
- Each reservation/application linked to exact obligation(s), with actor, policy and timestamps.
- Expiry/forfeiture/refund terms only where legally and contractually approved.
- Reversal and reconciliation references.

Deposit use must be explicitly permitted by tenant policy and, where required, patient consent/authorization. Applying a deposit creates an allocation; it must not create a new receipt or duplicate cash collection. Prevent simultaneous use of the same available deposit balance.

### 3.5 Payer authorization

Authorization is separate evidence:
- Payer/TPA/corporate identity and verified policy/claim/member reference.
- Authorized patient, encounter/service/component, quantity and validity period.
- Authorized amount, currency, scope, exclusions, conditions and remaining authorized amount.
- Verification source, reference number, evidence/document pointer, status and timestamp.
- Actor/workload, decision reason and audit lineage.
- Revocation, expiry, amendment and re-verification history.

An authorization may satisfy a configured workflow gate only if policy explicitly accepts that authorization type and it is verified, in-scope, unexpired and has sufficient remaining coverage. It does not create a receipt or mark an invoice paid. Final adjudication may differ from authorization; patient responsibility and payer receivable remain separately visible.

### 3.6 Workflow payment policy and gate decision

A published, versioned tenant policy defines:
- Workflow and action being gated (for example token issuance, consultation start, sample collection, test processing or result release).
- Scope: branch, department, service/category, patient category and payer class.
- Required obligation set and whether the gate applies per item, order, encounter or aggregate.
- Permitted settlement modes: full settlement, minimum amount, configured deposit, partial payment, verified payer authorization, credit terms or approved exception.
- How patient and payer portions count; whether multiple methods/receipts can combine.
- Discount and adjustment treatment; only committed/approved adjustments affect the balance.
- Grace period, expiry and re-evaluation triggers.
- Exception roles/capabilities, reason codes, approval/separation-of-duties rules and emergency/downtime process.
- Policy effective dates, version, approver and audit record.

Each gate decision records policy version, exact action, workflow/source reference, obligation IDs and balance evidence, allocations/authorization evidence, outcome, reason, timestamp and actor/workload. Store a decision snapshot so later policy edits do not rewrite history.

## 4. Amount calculation and balance rules

Use integer minor units (INR paise for India-first pilot) and explicit currency. Never use binary floating-point money arithmetic.

For an obligation, calculate and preserve distinct components:
- Gross charge from committed tariff and quantity.
- Approved discretionary concession.
- Taxable value and tax breakdown under committed tax rules.
- Net amount payable by each responsible party.
- Payer contractual adjustment/write-off separately, according to approved accounting model.
- Confirmed receipt allocations.
- Valid deposit allocations.
- Reversals, refunds and credit adjustments.
- Remaining patient and payer balances.

Do not subtract the same discount, payer adjustment, tax component or refund twice. A quote with a pending discount request is not discounted until approved and applied. A post-commit discount must be a linked billing adjustment/credit/refund; never edit the original snapshot.

The gate evaluates current outstanding amount of the exact obligation set after committed adjustments and active allocations. It must not use patient-wide totals or unrelated receipts.

## 5. Payment and allocation lifecycle

### 5.1 Payment attempt

Suggested lifecycle:
CREATED -> PENDING -> SUCCEEDED | FAILED | CANCELLED | EXPIRED

A provider callback may arrive more than once or out of order. Validate provider transaction and allowed state transition. A late success after local expiry enters reconciliation; do not silently discard it or unlock a workflow until authenticity and settlement status are resolved.

### 5.2 Receipt

A receipt is recorded only after accepted settlement evidence. Suggested lifecycle:
CONFIRMED -> PARTIALLY_ALLOCATED -> FULLY_ALLOCATED

Separate linked events/states handle REVERSED, REFUNDED or UNDER_RECONCILIATION. Do not mutate or delete the original confirmed receipt to correct it. Reversal/refund entries reference it.

### 5.3 Allocation

Suggested lifecycle:
PROPOSED -> POSTED -> REVERSED

Posting must be transactional and concurrency-safe. Concurrent attempts to allocate the same receipt/deposit balance must not overspend it. Reversal restores availability only through a linked, authorized ledger entry.

### 5.4 Obligation

An obligation may be OPEN, PARTIALLY_SETTLED, SETTLED, ON_HOLD, CANCELLED or WRITTEN_OFF, with exact transitions defined by billing state machine. Do not conflate:
- Invoice document status.
- Obligation settlement status.
- Payment provider attempt status.
- Receipt allocation status.
- Payer claim/adjudication status.

The repository has legacy invoice states; migration must map them explicitly and preserve history. Do not reinterpret live states without a compatibility plan.

## 6. Configurable workflow gate evaluation

A gate evaluates a specific requested action, not a generic patient-level "paid" flag.

Input:
- Authenticated actor/workload and tenant DB context.
- Workflow/action and stable source event reference.
- Exact obligation IDs or server-resolved required obligations.
- Published gate-policy version.
- Current committed obligation balances and eligible allocations.
- Verified payer authorization/credit terms if policy accepts them.
- Exception request, reason and approval evidence if applicable.

Evaluation:
1. Resolve tenant and actor from trusted authentication/database routing.
2. Verify branch, department, patient and source-event access.
3. Load effective policy for this workflow/action and timestamp.
4. Resolve exact obligations required for the action; reject missing or ambiguous linkage.
5. Recalculate outstanding amounts from billing ledger in a consistent transaction/read snapshot.
6. Count only confirmed, non-reversed receipt allocations and valid deposit allocations.
7. Count payer authorization/credit only when policy permits it and evidence is verified, scoped, unexpired and sufficient.
8. Apply policy thresholds and permitted combinations. Do not infer a default threshold.
9. Evaluate approved exceptions and separation of duties.
10. Persist immutable gate decision with evidence and return allow/deny plus actionable reason.

The action must revalidate or consume the gate decision atomically enough to prevent a time-of-check/time-of-use race. If balance changes, authorization is revoked, policy expires or obligation is cancelled before the action commits, re-evaluate.

### 6.1 Supported policy patterns (capabilities, not defaults)

| Pattern | Gate condition | Important safeguard |
|---|---|---|
| Full settlement | Exact required obligation set has zero outstanding patient amount and any required payer settlement condition is met | Full means final payable after approved discounts and adjustments, not gross tariff |
| Minimum amount / partial | Qualifying allocated amount reaches configured threshold or percentage | Threshold is tenant policy; define whether per line or aggregate |
| Deposit | Valid deposit allocation meets configured amount/percentage | Reserve/allocate atomically; never count same deposit twice |
| Split tender | Multiple confirmed methods/receipts together meet configured requirement | Only posted allocations count; pending gateway attempts do not |
| Verified payer authorization | Verified in-scope authorization covers configured payer portion | Authorization is not cash and cannot settle patient responsibility |
| Credit terms | Responsible party has active, authorized credit facility/terms for workflow | Check approval, limit, expiry and exposure |
| Authorized exception | Authorized actor approves specific action with reason and expiry | Audited, bounded, non-reusable; never silently convert to paid |

A hospital may combine patterns (for example patient deposit plus verified payer authorization). Combination and precedence must be explicit in published policy.

## 7. OPD and diagnostics gate boundaries

These are configurable examples to approve with the pilot hospital, not product-wide defaults.

### 7.1 OPD

Potential distinct actions:
- Appointment confirmation.
- Token issuance.
- Patient check-in.
- Consultation start.
- Follow-up consultation.

The hospital specifies which action, if any, requires a financial gate. If token issuance is gated, identify exact appointment/consultation obligation and whether appointment fee is separate. Do not infer consultation fee solely from appointment creation. A consultation charge event must link to the approved operational event and must not be billed again at consultation completion.

Possible policies include no prepayment, configured booking deposit, full settlement, verified payer authorization, credit terms or permissioned exception. The system supports only patterns actually implemented and approved.

### 7.2 Laboratory / diagnostics

Potential distinct actions:
- Order acceptance.
- Sample collection.
- Sample processing.
- Test execution.
- Result verification.
- Result release.

The hospital and clinical governance decide which action is gated for each service class. Clinical urgency and patient safety must not be compromised by an indiscriminate financial block; emergency/urgent workflow and retrospective billing require explicit clinical and operational approval.

For a package, the gate resolves the package obligation or configured component obligations consistently. It must not demand payment for both parent and included children. Add-on tests and recollection may create new obligations or adjustments according to policy.

### 7.3 Gate outcomes

Use explicit outcomes:
- ALLOW: policy conditions satisfied.
- DENY: conditions not satisfied; return outstanding amount and permitted next steps without exposing unrelated financial data.
- REVIEW_REQUIRED: ambiguous obligation, pending payer verification, reconciliation hold or manual review.
- OVERRIDE_ALLOWED: policy permits an authorized exception workflow; this is not equivalent to payment.
- UNAVAILABLE: billing/policy service cannot safely evaluate; fail closed for ordinary gated actions, with only separately approved downtime procedure.

Do not let a cache-only or stale patient-level paid flag grant access. Cache may accelerate reads, but authoritative evaluation must be sufficiently fresh and backed by durable records.

## 8. Refunds, reversals, cancellations and charge corrections

- Refunds are bounded by original confirmed receipt and its remaining refundable amount.
- Refunds reference original receipt, allocation, obligation, invoice line, price snapshot and provider transaction where relevant.
- Partial refund records amount, reason, actor, approval and provider reference; original receipt remains intact.
- Reversed allocations restore available receipt/deposit balance only through a linked ledger transaction.
- Refund to original payment method where supported; alternative method requires configured audited exception.
- Charge cancellation is not automatically a refund. Determine whether service was performed, materials consumed, payer claim submitted or settlement occurred.
- Deposit refunds use deposit ledger and funding/allocation lineage.
- Payer recoupment/denial is not a patient cash refund; update payer receivable/adjudication and patient responsibility through linked adjustments.
- Never use today's tariff to compute a refund for a historical service.
- Reconciliation detects provider refunds without local records, local refunds without provider confirmation and duplicate webhook delivery.

## 9. API/service contract (proposed)

Billing owns these operations; pricing does not own receipt/payment APIs.

| Operation | Purpose |
|---|---|
| Create payment intent | Initiate payment attempt for a defined invoice/obligation amount |
| Confirm/reconcile payment | Verify provider evidence and create receipt idempotently |
| Read receipt | Retrieve receipt and current allocation/refund summary |
| Allocate receipt | Apply confirmed funds to exact obligation(s) |
| Reverse allocation | Append reversal with reason/approval |
| Create deposit | Record funding receipt into deposit ledger |
| Reserve/apply deposit | Atomically allocate deposit to exact obligation(s) |
| Refund receipt | Initiate and reconcile bounded refund against original receipt |
| Record payer authorization | Persist verified authorization evidence and scope |
| Amend/revoke authorization | Append state change and invalidate future gate use |
| Evaluate workflow gate | Return decision and evidence references for exact action |
| Approve gate exception | Record authorized, scoped, expiring exception |

All mutating commands require idempotency keys and concurrency control. Provider callbacks require provider-specific signature verification, replay protection and transaction reconciliation. Never accept client-supplied paid=true, settled amount, payer authorization status or receipt identity as proof.

## 10. Security, privacy and audit requirements

- Resolve tenant by trusted database routing/runtime identity; no caller-supplied tenant ID authority.
- Enforce branch/department access for invoice, obligation, receipt, deposit, authorization and gate records.
- Apply least-privilege capabilities for collect, allocate, refund, discount approve, payer adjudicate and gate override.
- Separate duties where configured; requester cannot approve own exception when policy prohibits it.
- Audit every receipt, allocation, reversal, refund, deposit movement, authorization decision and gate decision.
- Preserve before/after references, actor/workload, reason, timestamps, correlation/idempotency IDs and policy versions.
- Avoid unnecessary clinical data in payment provider metadata; use opaque references.
- Do not log card secrets, UPI credentials, gateway signing secrets or unnecessary patient identifiers.
- Raw SQL and direct DB access must not bypass financial immutability controls; ORM hooks alone are insufficient.
- Payment service outage must not silently mark an obligation paid or let an ordinary gated action proceed.

## 11. Failure, concurrency and reconciliation scenarios

Required tests:
1. Duplicate payment request with same idempotency key returns one attempt/result.
2. Duplicate success webhook creates one receipt.
3. Out-of-order pending/failure/success callbacks cannot regress confirmed receipt.
4. Client redirect claims success but provider verification fails: no receipt, no gate unlock.
5. Gateway timeout followed by late success enters reconciliation safely.
6. Two concurrent allocations cannot overspend one receipt.
7. Two concurrent deposit applications cannot spend same balance.
8. Receipt allocated across several obligations sums exactly to confirmed funds.
9. One obligation settled by multiple payment methods works without duplicate receipt.
10. Partial payment unlocks only when effective policy threshold is met.
11. Pending/unapproved discount does not reduce amount due; approved discount does.
12. Post-commit concession uses adjustment/credit/refund and preserves original snapshot.
13. Patient's unrelated invoice payment cannot unlock target order/consultation.
14. Payer authorization covers only verified scope and does not settle patient responsibility.
15. Revoked/expired authorization cannot unlock a new action.
16. Deposit is not counted both as deposit and receipt allocation.
17. Refund cannot exceed refundable amount and duplicate refund callback is idempotent.
18. Reversed allocation restores balance exactly once.
19. Policy version change does not rewrite prior gate decisions.
20. Cross-branch and cross-tenant access attempts are denied and audited.
21. Billing/policy outage returns UNAVAILABLE, not fabricated paid/allowed decision.
22. Urgent clinical pathway and downtime behavior match approved clinical governance.
23. Gate evaluation and action transition handle concurrent balance/policy changes (TOCTOU).
24. Reconciliation identifies orphan payment attempts, receipts, allocations, refunds and payer authorizations.

## 12. Pilot decisions still required

| Decision | Owner/hospital input required |
|---|---|
| OPD | Which action is gated; appointment fee versus consultation fee; follow-up rules |
| Diagnostics | Which actions are gated by service class; emergency/urgent exception and retrospective billing |
| Payment modes | Which of cash/card/UPI/bank transfer/gateway/split tender are enabled |
| Partial payments | Whether supported, thresholds and whether evaluated per line/order/encounter |
| Deposits | Whether accepted, who may apply them, scope, refund and expiry terms |
| Insurance/TPA | Which authorization types count at which gate; patient co-pay/deposit and denial handling |
| Credit | Whether corporate/approved patient credit exists and who authorizes limits |
| Discounts | Approval must be committed before payable/gate calculation; policy and role mapping |
| Overpayment | Refund versus deposit-credit handling |
| Refunds | Approval, method, time limits and reconciliation responsibility |
| Exceptions | Roles, reasons, approval separation, expiry and emergency workflow |
| Downtime | Paper/offline numbering, limits, clinical safety and later reconciliation |
| Accounting | Invoice, receipt, advance/deposit, payer receivable, write-off and refund ledger mapping |
| Quote expiry | Whether repricing is required before payment or action after quote expiry |

Until these decisions are approved, do not enforce a new OPD or laboratory payment gate.

## 13. Implementation sequence and release criteria

1. Re-inventory current invoice, receipt, payment, deposit, payer authorization, refund and gate code paths on implementation branch.
2. Map existing financial states and migrations; preserve legacy history and references.
3. Approve pilot workflow gates and accounting treatment with hospital finance, clinical and operations owners.
4. Define obligation and allocation interfaces against existing invoice/receipt models; avoid duplicating same ledger concept in two domains.
5. Implement transactional receipt, allocation, deposit and refund invariants with database constraints.
6. Implement versioned gate policy and immutable gate-decision evidence.
7. Integrate payment providers with signed webhook verification, idempotency and reconciliation.
8. Add workflow integration only after exact source-event/obligation mapping and concurrency behavior are proven.
9. Run reconciliation and failure-injection tests; prove tenant/branch isolation and immutable audit controls.
10. Pilot with bounded services and explicit downtime/rollback procedures.

Release criteria:
- Every gate decision references exact obligations and a published policy version.
- Every counted payment is a confirmed receipt with valid allocation to those obligations.
- Deposit and payer authorization are separately represented and cannot masquerade as cash.
- Discounts alter amount due only after valid approval/commitment.
- Split/partial payments follow tenant policy and are concurrency-safe.
- No patient-wide payment balance or unrelated invoice can unlock a workflow.
- Refunds/reversals preserve original records and are idempotent.
- Payment-provider retries and delayed callbacks reconcile safely.
- Urgent clinical and downtime behavior is explicitly approved and tested.
- All relevant actions are attributable, auditable and tenant/branch isolated.

## 14. Explicit non-goals

This contract does not set universal payment percentages, approve 100% prepayment, decide hospital discount thresholds, define payer contracts, establish legal/accounting policy, authorize new payment-gateway integration, or approve code/schema changes. It does not claim existing application behavior satisfies these requirements. It does not alter the approved database-per-tenant architecture.
