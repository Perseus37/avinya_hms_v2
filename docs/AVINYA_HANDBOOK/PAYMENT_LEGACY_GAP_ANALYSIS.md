# Payment Legacy Gap Analysis

**Document version:** 0.1.0  
**Status:** Source inventory and migration analysis; not an implementation approval.  
**Inspected baseline:** main at 41614d24f31f3b7ece9623c910ee0155b3312ee8 (2026-12-12 re-fetch).  
**Scope:** Billing invoice, receipt, deposit, discount and refund paths relevant to PAYMENT_OBLIGATIONS_AND_WORKFLOW_GATES.md.

## 1. Executive summary

The current billing domain already has useful foundations: invoice-level balances, partial payments, transaction-reference deduplication when a reference is supplied, row locking in selected mutations, patient advance deposits, deposit-to-invoice adjustment receipts, and manager-authorized deposit refund vouchers.

However, the current model is **invoice-centric rather than obligation/allocation-centric**. It does not yet provide the complete contract for workflow-specific payment gates, confirmed payment attempts, receipt allocation across obligations, append-only receipt reversals or a deposit transaction ledger. An InsurancePreAuth and InsuranceClaim workflow already exists; the gap is not absence of all payer authorization functionality, but the lack of a sufficiently scoped, versioned and gate-integrated authorization contract.

The existing code must be treated as a migration starting point, not as proof that the proposed payment contract is implemented.

## 2. Inspected source inventory

| Area | Current source | Observed responsibility |
|---|---|---|
| Invoice and receipt models | backend/domains/billing/models.py | Invoice, InvoiceLineItem, PaymentReceipt |
| Deposit/refund models | backend/domains/billing/models.py | PatientDeposit and RefundVoucher |
| Billing APIs | backend/domains/billing/router.py | Invoice lifecycle, discount, receipt, deposit and refund endpoints |
| Request/response contracts | backend/domains/billing/schemas.py | Invoice, payment, discount, deposit and refund payloads |
| RCM invoice helpers | backend/domains/billing/rcm_services.py | Draft invoice creation, invoice total recalculation and clinical charge posting |
| Insurance/payer models and APIs | backend/domains/insurance/models.py; backend/domains/insurance/router.py | Patient policy, plan tariffs, encounter/diagnosis-linked preauthorization, invoice-level claim and insurer settlement receipt |
| Payment tests | tests/test_06_pharmacy_and_billing.py | Receipt idempotency with header key, overpayment guard, receipt reversal |
| Insurance/discount/deposit tests | tests/test_09_insurance_and_auto_billing.py | Insurance method receipts, invoice discount, deposit apply/refund and reversal |
| Charge capture tests | tests/test_50_rcm_charge_master_and_tariffs.py | Clinical event charge idempotency; not payment-gate behavior |

This inventory covers the named files above. It is not an exhaustive proof that no other payment, provider, payer or workflow gate implementation exists elsewhere. Complete caller and route discovery is required before implementation.

## 3. Current behavior and gaps

### 3.1 Invoice and balance

Observed:
- Invoice has total, discount, tax, amount_paid and status fields.
- Net amount is computed as total + tax - discount.
- Invoice status vocabulary includes DRAFT, UNPAID, PARTIAL, PAID and VOID.
- A version_id optimistic concurrency field exists on Invoice.
- Invoice line items store service, description, quantity, unit price and GST/tax values.

Gaps:
- Amount paid is a denormalized invoice aggregate, not the sum of explicit allocations to charge obligations.
- Line items do not carry the pricing quote/snapshot or a distinct obligation identity in this model.
- No explicit responsible-party balance split is represented here.
- Existing invoice state must not be assumed to be the state machine for payment attempts, receipts, allocations or payer claims.

### 3.2 Receipt creation

Observed in router.py:
- POST /invoices/{invoice_id}/payments records a PaymentReceipt directly.
- The invoice row is selected with FOR UPDATE.
- Amount must be positive; DRAFT, VOID and PAID invoices reject payment.
- Overpayment against invoice net amount is rejected.
- The receipt is associated with one invoice.
- Effective transaction reference is payload.transaction_reference or Idempotency-Key.
- Duplicate lookup is scoped to invoice_id + effective transaction reference.
- Invoice amount_paid and status are updated in the same request transaction.

Gaps:
- Idempotency is optional: if both transaction_reference and Idempotency-Key are absent, the code has no deduplication reference.
- If a transaction_reference is supplied, it takes precedence over the header key; the key is not separately persisted.
- PaymentReceipt has a nullable transaction_reference and a uniqueness constraint on invoice_id + transaction_reference. Nullable references can permit multiple unkeyed rows under PostgreSQL uniqueness semantics.
- The current endpoint creates a receipt directly; a separate payment attempt/provider confirmation lifecycle was not found in these inspected files.
- Receipt model does not expose a provider, currency, settlement status, reconciliation status or reversal/refund state.
- One receipt cannot be allocated across multiple obligations/invoices through this model; it belongs to one invoice.
- The current API does not show a receipt allocation ledger.

Tests demonstrate duplicate-key behavior when the same Idempotency-Key is supplied, not universal idempotency for requests without a key or provider webhook replay safety.

### 3.3 Receipt reversal

Observed:
- DELETE /invoices/{invoice_id}/payments/{receipt_id} is the reversal endpoint.
- Insurance-method receipts are blocked from direct reversal and directed to insurance claims workflow.
- Advance-adjustment reversal restores the deposit balance.
- Invoice amount_paid/status is recalculated.
- The PaymentReceipt row is then deleted.

Gap / migration priority:
- Deleting the receipt destroys the original payment record rather than appending a linked reversal. This conflicts with the proposed immutable financial history contract and makes later reconciliation/audit weaker.
- Replace deletion with an append-only reversal event/record and preserve the original receipt. Do not silently change the endpoint semantics without a compatibility and migration plan.

### 3.4 Deposit / advance

Observed:
- PatientDeposit stores patient_id, optional encounter_id, original amount, remaining balance, payment method, transaction reference and ACTIVE/EXHAUSTED/REFUNDED status.
- Deposit collection rejects INSURANCE and ADVANCE_ADJUSTMENT as direct funding methods.
- Applying a deposit locks the invoice and deposit rows.
- It checks that deposit and invoice belong to the same patient.
- It checks deposit ACTIVE status and available balance.
- It creates an ADVANCE_ADJUSTMENT PaymentReceipt against the invoice and decreases remaining deposit balance.
- Reversing that adjustment receipt restores the deposit balance.
- Tests cover cross-patient deposit rejection and exhausted-deposit reuse rejection.

Gaps:
- Deposit balance is mutated in place; there is no separate immutable deposit-funding/application/reversal ledger in the inspected model.
- Applying a deposit is patient-wide: the route checks same patient, but does not require the optional deposit encounter_id to match invoice encounter_id or a configured cross-encounter permission. This may be valid policy, but it must be explicit.
- The deposit application request has no explicit idempotency key. A retry after an uncertain response needs stronger duplicate protection.
- Deposit application is represented as a payment receipt, which is useful for invoice settlement but must not double-count the same funds as both a deposit and a new cash receipt.
- No configurable deposit reservation, expiry, permitted scope, refund policy or gate integration is present in the inspected models/routes.

### 3.5 Refunds

Observed:
- RefundVoucher supports optional deposit_id and invoice_id, refund amount, method, transaction reference, reason and approving user.
- The inspected refund route refunds unused deposit balance only.
- It locks the deposit row, checks remaining balance and reduces it.
- The route creates a refund voucher and marks the deposit REFUNDED when the balance reaches zero.

Gaps:
- No invoice-receipt refund route was identified in the inspected billing router.
- RefundVoucher's docstring calls it immutable, but the inspected model does not itself establish database-enforced append-only behavior.
- The route creates a voucher record; provider/bank settlement confirmation and reconciliation are not demonstrated by this path.
- No explicit idempotency key is present on the deposit refund request.
- Refund lineage to the original funding receipt, individual deposit applications and provider settlement is not represented as a full transaction ledger.

### 3.6 Discounts

Observed:
- Invoice discount request contains amount and mandatory reason.
- Endpoint requires elevated billing reverse/void permission.
- Discount can be applied to DRAFT, UNPAID or PARTIAL invoices.
- The invoice stores one discount amount, reason and approving user.
- The endpoint prevents the revised net amount from falling below amount already paid.
- Tests verify a regular billing clerk is denied and an authorized manager can apply a discount; payment must then match the reduced net amount.

Gaps:
- The current path updates invoice discount fields in place, including after invoice finalization/payment has begun.
- There is no DiscountRequest/Decision record, published DiscountPolicyVersion reference, stacking/eligibility decision or separation-of-duties evidence in this model.
- The current endpoint does not demonstrate a link to a pricing quote/snapshot.
- The new contract requires post-commit concession changes to be represented as linked billing adjustment/credit/refund records, not mutation of historical pricing evidence.
- Existing behavior needs a carefully staged compatibility transition; do not simply disable current discount workflow without a replacement.

### 3.7 Insurance / payer

Observed:
- PaymentMethodEnum includes INSURANCE; tests record an INSURANCE receipt and a separate UPI co-pay receipt.
- InsurancePreAuth exists and is linked to an active encounter, patient insurance policy and billable primary diagnosis. It stores requested/approved amount, status and TPA reference.
- The preauthorization API validates patient-policy linkage, policy activity/expiry, requested amount against sum insured and billable diagnosis; an authorized billing user can update status and approved amount.
- InsuranceClaim is linked to one unique invoice, policy and optional preauthorization. Claim submission checks the policy/patient relationship and approved preauthorization when supplied, then calculates insurer payable and patient co-pay.
- Claim settlement creates a PaymentReceipt with INSURANCE method, increments invoice.amount_paid_paise and updates the claim's settled amount/reference in one transaction.
- Direct reversal of an INSURANCE receipt is blocked and directed to the insurance claims workflow.

Gaps:
- Preauthorization is encounter/diagnosis and amount scoped, but the inspected record does not identify covered service/component obligations, per-service conditions, a validity/expiry interval for the authorization itself, reserved/consumed amount or a gate-decision reference.
- Preauthorization status updates are direct status/amount changes; a complete immutable authorization amendment/revocation history and verified external evidence lifecycle were not established in the inspected model/routes.
- Claim is invoice-level (one claim per invoice) rather than obligation/allocation-level; patient and payer responsibility are stored as claim totals, not explicit responsibility allocations per charge obligation.
- Claim settlement is represented by an INSURANCE receipt, but the inspected settlement path does not show a provider/TPA webhook reconciliation lifecycle, explicit partial-adjudication state handling or a general allocation ledger.
- The PaymentReceipt itself has no authorization reference or distinct payer settlement/adjudication provenance fields; linkage is held on InsuranceClaim.
- Do not count an approved preauthorization as cash received or as patient-responsibility settlement. A claim's settled amount and its receipt/allocation evidence must reconcile.

### 3.8 OPD and diagnostics workflow gates

Previous source inspection recorded that appointment/token and diagnostic order paths do not currently check a payment obligation before their relevant workflow transitions. The billing files inspected here expose invoice payment and deposit operations but no general workflow gate evaluator.

Before implementation, revalidate all OPD, diagnostics, encounter, laboratory sample, result-release, pharmacy and RCM callers on the target implementation branch. A gate must be placed on the exact approved action and linked to exact obligations, not added as a generic patient-paid check.

## 4. Migration mapping to target contract

| Existing concept | Target contract | Migration treatment |
|---|---|---|
| Invoice | Invoice document plus one or more charge obligations | Preserve invoice IDs/status history; introduce obligation linkage without duplicate financial totals |
| InvoiceLineItem | Charge component with source event and price snapshot reference | Backfill only when provenance can be proven; otherwise mark legacy/unverified and retain original line |
| PaymentReceipt | Confirmed receipt plus one or more allocation entries | Preserve receipt identity; stop deleting on reversal; add append-only reversal lineage |
| Invoice.amount_paid_paise | Derived/reconciled aggregate of active allocations | Keep temporarily for compatibility; add reconciliation assertion before making derived balance authoritative |
| PatientDeposit.remaining_balance_paise | Deposit ledger available balance | Seed opening balance with migration provenance; all future movements append ledger entries |
| ADVANCE_ADJUSTMENT receipt | Deposit allocation to exact obligation/invoice | Preserve reference; ensure it cannot be counted twice as both funding and settlement |
| RefundVoucher | Refund request/settlement linked to receipt or deposit ledger movements | Preserve vouchers; add settlement/reconciliation state and original funding/allocation references |
| Invoice discount fields | Approved discount decision or post-commit billing adjustment | Retain historical fields; new workflow references policy version and immutable decision |
| InsurancePreAuth | Verified, scoped payer authorization evidence usable by a gate only when policy permits | Preserve existing preauth IDs/status; extend scope, validity, history and gate linkage only after contract approval |
| InsuranceClaim | Invoice-level payer claim/adjudication | Preserve claim IDs and invoice linkage; later add obligation-level responsibility/allocation linkage without treating authorization as settlement |
| PaymentMethodEnum.INSURANCE | Confirmed insurer settlement receipt | Preserve receipt and claim references; reconcile insurer receipt to claim settlement and exact obligations |
| Invoice status | Invoice document lifecycle | Do not reuse as workflow-gate decision or payment-attempt status |

## 5. Priority gap register

| ID | Priority | Gap | Required evidence before closure |
|---|---|---|---|
| PAY-001 | P1 | Receipt reversal deletes original receipt | Append-only reversal record, preserved original receipt, migration and reconciliation tests |
| PAY-002 | P1 | Payment idempotency is optional and reference semantics are overloaded | Mandatory idempotency identity per command; provider event dedupe; concurrency/retry tests |
| PAY-003 | P1 | No exact obligation/allocation model across service components | Source-event obligation linkage and allocation invariants, including split receipts |
| PAY-004 | P1 | No workflow-specific configurable payment gate identified | Published policy, immutable gate decisions and OPD/lab action integration tests |
| PAY-005 | P1 | Existing InsurancePreAuth/InsuranceClaim workflow is not yet integrated with obligation-level gates and payer allocations | Preserve current preauth/claim workflow; add service/obligation scope, validity/history, gate linkage and reconciled patient/payer responsibility |
| PAY-006 | P1 | Deposit balance lacks append-only movement ledger | Funding/application/reversal/refund ledger and concurrency/idempotency tests |
| PAY-007 | P1 | Deposit application is same-patient scoped, not explicitly encounter/service scoped | Approved cross-encounter policy and exact obligation allocation checks |
| PAY-008 | P1 | Invoice discount can mutate after finalization | Versioned discount decision and post-commit adjustment workflow |
| PAY-009 | P1 | Invoice refund/receipt settlement path not established by inspected router | Receipt refund lifecycle, provider reconciliation and original allocation linkage |
| PAY-010 | P2 | Payment attempt/provider settlement lifecycle not established by inspected files | Signed webhook verification, late callback handling and reconciliation |
| PAY-011 | P2 | Invoice aggregate paid amount may drift from receipt/allocation history | Ledger-to-invoice reconciliation and safe rebuild/repair procedure |
| PAY-012 | P2 | Accounting treatment of deposit, payer receivable, write-off and overpayment requires definition | Hospital finance-approved account mapping and reports |

Priority is a proposed engineering triage, not a claim of current production exposure. Reassess after full call-graph and pilot-scope verification.

## 6. Safe migration sequence

1. Re-run this inventory against the exact implementation branch and include every caller, webhook, background job, UI and external integration.
2. Obtain finance approval for invoice, patient advance liability, payer receivable, write-off, receipt, refund and reversal accounting.
3. Define obligation identity and allocation semantics; reuse existing invoice/receipt models where possible rather than introducing duplicate ledgers.
4. Add append-only receipt/deposit/refund movement records and reconciliation before changing existing reversal behavior.
5. Make idempotency mandatory for new payment/allocation/refund commands; retain legacy compatibility only with explicit sunset.
6. Introduce verified payer authorization separately from insurance receipt/adjudication.
7. Introduce configurable workflow gate policy and audit decisions.
8. Integrate OPD/diagnostics only after the pilot hospital approves exact actions and emergency exceptions.
9. Migrate UI to server-owned amounts and gate outcomes; remove client-side assumptions.
10. Shadow/reconcile old and new balance calculations before activating new enforcement.

## 7. Explicit non-goals

This analysis does not authorize code or schema changes, choose pilot payment thresholds, mandate full prepayment, approve an external payment provider, or declare a compliance finding closed. It does not replace the broader enterprise-readiness audit. Database-per-tenant remains the approved direction.
