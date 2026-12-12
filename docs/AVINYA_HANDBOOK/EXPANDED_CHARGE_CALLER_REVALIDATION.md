# Expanded Charge-Caller Revalidation

**Document version:** 0.5.0  
**Review date:** 2026-12-12  
**Status:** Focused repository revalidation; not an exhaustive dynamic call-graph proof.  
**Implementation baseline:** `main` at `41614d24f31f3b7ece9623c910ee0155b3312ee8`.  
**Purpose:** Extend the charge-event inventory by traversing the repository tree and inspecting additional finance, procurement, integration, worker and reporting paths before implementation planning.

## 1. Scope and method

The Git tree at the recorded main baseline contained 678 entries, including 417 Python/TypeScript/JavaScript source files. A path-based candidate set of 79 files was identified across billing, finance, procurement, insurance, pharmacy, diagnostics, encounters, surgery, blood bank, integrations, workers, reports, migrations, relevant UI workspaces and tests.

The following areas were specifically fetched and reviewed in addition to the earlier charge-event inventory:
- Billing router, Billing services and RCM services.
- Finance AP router/models.
- Procurement router, procurement services/models and bank reconciliation.
- Patient-indent issue and return workflows.
- Insurance router/models.
- Pharmacy dispense and return workflows.
- Integration router/service.
- Worker entrypoint and application router registration.
- Billing register/report consumers.

This review is source inspection, not execution. It does not prove the absence of dynamic imports, indirect calls, plugins, third-party callbacks, unregistered routers, runtime configuration paths or external integrations. GitHub code-search results were unavailable for the searched symbols; the tree/path traversal and direct file inspection were used instead. Re-run against the exact implementation base before any code change.

## 2. Additional charge writer discovered: patient ward indent issue

**Path:** `backend/domains/procurement/services.py::issue_patient_indent`  
**Route:** `POST /api/procurement/indents/patient/{indent_id}/issue` in `backend/domains/procurement/router.py`.

Observed behavior:
- The service finds or creates a DRAFT patient Invoice for the indent encounter.
- It locks the indent item and selected inventory batch, validates medication, expiry and available quantity, then reduces batch stock and increases issued quantity.
- For each issued item it creates an `InvoiceLineItem` with a `WARD ISSUE:` description and an `[IndentItem:<id>]` reference.
- The line's unit price is copied from `InventoryBatch.unit_price_paise`; the service increments the invoice total.
- A `PatientIndentIssueAllocation` records the exact indent item, batch, issued quantity and invoice-line ID.
- The route commits the whole operation after the service returns.

Implications:
1. This is a second pharmacy-to-patient-invoice posting path, separate from prescription dispensing in `backend/domains/pharmacy/router.py`.
2. It is another direct invoice writer that does not create a `ChargeCaptureEvent` or use the proposed canonical charge-commit contract.
3. It reuses the inventory batch unit price for the patient charge. Unless the hospital explicitly confirms that field is the patient selling tariff (rather than acquisition/valuation cost), this is a cost-versus-sale pricing risk.
4. The allocation row provides useful stock-to-invoice-line provenance, but it is not by itself proof of command-level idempotency. The reviewed route does not accept an explicit idempotency key. A lost response followed by a repeated partial issue request needs an explicit command identity and retry contract.
5. The ward indent path and prescription dispense path must converge on the same approved pharmacy sale-price snapshot and canonical Billing command, while retaining distinct clinical/stock provenance.

**Proposed priority:** CHG-015 — migrate patient ward indent issue to canonical component posting; separate acquisition valuation from patient sale tariff; test concurrent issue, response-loss replay, partial issue, return and invoice reconciliation. This is a proposed engineering priority, not a production-impact determination.

The patient-indent return path was inspected further. It requires the original issue allocation and, when an encounter invoice exists, the original linked invoice line. It currently requires a DRAFT invoice; if the invoice is no longer DRAFT it returns a conflict and directs staff to a credit-note/refund workflow. For a successful draft return it appends `PatientIndentReturnEvent`, restores stock, decrements issued quantity and reduces the exact original invoice line; a fully returned line is retained as a zero-value `RETURNED:` audit trace. This is stronger source-line provenance than a description-only lookup, but it is not a general issued-invoice credit/refund implementation. Existing `tests/test_25_procurement.py` covers issue from two batches, return against the exact allocation, exact batch-specific invoice-line quantity reduction, excessive-return rejection and rejection after invoice finalization. The inspected test does not establish request-level idempotency or response-loss replay. The event and stock/invoice changes commit in the route transaction. Do not infer that restoring stock alone reverses a patient receivable or creates a refund.

## 3. Finance and procurement separation

The repository has two distinct financial areas that must not be conflated with patient Billing:

### 3.1 Hospital accounts payable / expenses

- `backend/domains/finance/router.py` exposes `/api/finance/ap/expenses` for expense draft, adjudication and mark-paid.
- Expense approval has maker-checker enforcement.
- Mark-paid records an expense outflow reference and blocks expenses linked to a VendorInvoice, directing those to supplier-payment workflows.
- These records are hospital/vendor outflows, not patient receipts, patient deposits or patient invoice settlements.

### 3.2 Vendor invoices and supplier payments

- Procurement manages `VendorInvoice`, three-way matching, approval, linked AP `ExpenseRecord`, supplier payment requests/execution, supplier payment allocations, supplier credits and bank-statement reconciliation.
- `post_invoice_to_accounts_payable` creates an AP expense record and links it to the vendor invoice; it does not create a patient invoice.
- Bank reconciliation matches bank debit statement lines to supplier payment records and tracks remaining amounts.
- Keep this supplier payable subledger and its bank matching separate from patient invoice/receipt/obligation logic. Shared low-level money utilities may be reused, but IDs, states, authority and accounting meaning must remain distinct.

## 4. Expanded writer and consumer register

| Area | Observed path | Financial effect | Canonical migration note |
|---|---|---|---|
| Billing API | `POST /api/billing/invoices/{id}/items` | Directly adds invoice line and updates invoice totals using service resolver; caller supplies GST rate | Retain as compatibility/manual workflow only under approved permissions; normal path should require quote/snapshot and approved tax config |
| Billing API | Invoice finalize, discount, void | Changes invoice lifecycle or financial totals | Preserve legal/finance rules; finalized history needs linked adjustments, not silent mutation |
| Billing API | Payment receipt create/reverse | Updates invoice amount paid; reverse route deletes receipt | Replace destructive reversal with linked append-only movements under migration contract |
| Billing API | Deposit create/apply/refund | Creates deposit, applies advance as invoice receipt, refunds unused deposit | Preserve funding/application/refund lineage; deposit is not a discount or fresh receipt |
| RCM API | Clinical charge, midnight census, surgery completion, tariff resolution, event listing | Posts charge event/invoice lines or resolves legacy tariffs | Compatibility adapter to canonical command; remove competing writer paths only after parity evidence |
| OPD | Consultation auto-billing | Direct invoice line from doctor consultation fee | Stable consultation occurrence identity and quote snapshot |
| IPD | Discharge bed-stay and midnight census | Two overlapping bed-charge mechanisms | One occupancy source identity and one posting authority |
| Diagnostics | Diagnostic order billing and generic RCM | Parent/package and task/component overlap possible | Approved billable composition and one charge identity per billable component |
| Surgery | Operational completion and RCM completion | Competing procedure/OT paths; implant handling differs | One completion command with independently idempotent components |
| Pharmacy prescription | Prescription dispense | Direct invoice lines priced from inventory batch unit price | Patient sale tariff must be independent of acquisition cost |
| Pharmacy ward issue | Patient indent issue (newly identified) | Direct invoice lines priced from inventory batch unit price | Same sale-price and canonical command treatment as prescription dispense |
| Blood bank | Blood component issue | Direct invoice line for processing fee | Confirm processing fee vs component charge semantics |
| Insurance | Claim submission/adjudication/settlement | Invoice-level insurer/patient split; insurance receipt on settlement | Map payer financial effects to exact obligations; authorization remains distinct from receipt |
| Procurement | Vendor invoice approval and supplier payment | AP expense and supplier payment/credit/bank match | Separate from patient Billing |
| Finance | Expense approval and mark-paid | Hospital operating expense outflow | Separate from patient Billing |
| Reports | Cashier reconciliation, AR aging and registers | Reads patient receipts/invoices and computes reporting projections | Read-only downstream; must consume reconciled Billing projections |
| Integrations | HL7 ORU-R01, equipment mappings | Ingests diagnostic results and equipment integration data | No patient payment callback was observed in the inspected integration router; validate any external payment provider configuration separately |
| Worker | Worker entrypoint and queue dispatch | Worker file showed no direct patient charge/payment handler | No such handler observed in inspected entrypoint; inspect complete registry and dynamic registrations before asserting none exist |

## 5. Additional observations and boundaries

- `backend/main.py` registers the Billing router under the billing module license dependency. Router-level permission checks remain the action-level authorization boundary.
- The inspected integrations router handles HL7 ORU-R01 and equipment/test mapping. It did not expose a patient payment-provider webhook in the inspected file. This is not proof that no such integration exists elsewhere or in external deployment configuration.
- The inspected worker entrypoint did not contain a direct invoice/receipt/charge handler. Existing background job registration and dynamic imports still require a full registry/call-graph check.
- Reports such as cashier shift reconciliation and AR aging read `PaymentReceipt`, `Invoice` and `InsuranceClaim`; they are downstream consumers, not independent financial writers.
- Procurement's vendor invoice has a distinct model and AP linkage. Do not mistake it for the patient `Invoice` model simply because both are named invoice.

## 6. Updated risk register

| ID | Priority proposal | Finding | Required evidence before migration |
|---|---|---|---|
| CHG-001 | P0 | IPD census/discharge overlapping occupancy charge paths | One source interval model; replay, transfer and discharge reconciliation tests |
| CHG-002 | P0 | Surgery operational/RCM completion paths can duplicate procedure/OT | One componentized completion command; partial retry and duplicate completion tests |
| CHG-003 | P1 | Diagnostic package/task overlap and missing order-level identity guard | Approved package composition; retry and cancellation tests |
| CHG-004 | P1 | Direct invoice writers bypass common charge event contract | Caller inventory and one-by-one migration evidence |
| CHG-005 | P1 | RCM caller-supplied price/tax fields bypass canonical Pricing | Server-side snapshot validation and negative API tests |
| CHG-006 | P1 | OPD consultation identity relies on description-based deduplication | Distinct consultation occurrence identity and replay tests |
| CHG-007 | P1 | Blood bank issue and pharmacy dispense need source-event lineage | Stable source IDs, component identity and reversal tests |
| CHG-008 | P1 | ChargeCaptureEvent deletion/FK and internal commit boundaries | Restrictive history linkage, transaction ownership and rollback tests |
| CHG-009 | P1 | Pharmacy acquisition cost reused as patient sale price | Finance-approved cost/sale separation and price snapshot tests |
| CHG-010 | P1 | Cancellation/return paths can mutate or remove invoice lines | Append-only correction and exact original snapshot linkage |
| CHG-011 | P1 | Occupancy and OT duration rounding are inconsistent across writers | Approved units, timestamp basis and deterministic rounding tests |
| CHG-012 | P1 | Implant and blood component charge semantics need domain approval | Signed-off component catalog and price-source mapping |
| CHG-013 | P1 | Invoice payment/deposit/reversal remains invoice-centric and partially destructive | Receipt/allocation/deposit ledger migration and reconciliation |
| CHG-014 | P1 | Charge event helper commits internally and may break transaction ownership | Explicit transaction boundary and failure-injection tests |
| CHG-015 | P1 | Patient ward indent issue is an additional direct pharmacy invoice writer using batch unit price | Canonical command, separate sale tariff, partial issue/retry/return tests |

Priority labels are proposed triage. Final severity and pilot exposure require current deployment/configuration evidence and owner review.

## 7. Required next work

1. Re-run this inventory on the exact main commit selected for implementation; the recorded baseline may no longer be current.
2. Inspect every call site of `issue_patient_indent`, patient indent return and `PatientIndentIssueAllocation`, including tests and UI.
3. Verify all direct `InvoiceLineItem` creation/update/delete call sites across the full backend tree, including less obvious domains.
4. Verify all `PaymentReceipt`, `PatientDeposit`, `RefundVoucher`, `InsuranceClaim` and `ChargeCaptureEvent` writers, callbacks and scheduled tasks.
5. Confirm whether a payment provider is integrated outside the inspected HL7/equipment integration router.
6. Reconcile the expanded inventory with the canonical charge-event contract and update the final owner decision register.
7. Do not implement schema or application changes until the owner and pilot hospital approve the unresolved workflow/accounting decisions.

**No application code, migrations, runtime configuration or production behavior changed during this review.**


## 8. Additional payment-writer and cashier-UI revalidation

This addendum is based on direct inspection of the recorded implementation baseline `41614d24f31f3b7ece9623c910ee0155b3312ee8`. It extends, but does not replace, the earlier payment legacy gap analysis.

### 8.1 Patient receipt writers

| Source path | Observed behavior | Canonical migration requirement |
|---|---|---|
| `backend/domains/billing/router.py::record_payment` (`POST /invoices/{invoice_id}/payments`) | Locks the invoice, validates amount/status/overpayment and creates a `PaymentReceipt`; invoice paid amount/status are updated. The effective reference may come from `transaction_reference` or `Idempotency-Key`, with the payload reference taking precedence. | Preserve API compatibility during migration, but persist a distinct request-idempotency record and stable provider/transaction identity. Define exact replay and conflicting-payload behavior. |
| `backend/domains/insurance/router.py::settle_insurance_claim` (`PATCH /claims/{claim_id}/settle`) | Separately locks claim and invoice, creates an INSURANCE `PaymentReceipt`, updates invoice aggregate/status and marks the claim SETTLED. It rejects an already-settled claim, but this is a separate posting implementation from Billing's receipt endpoint. | Route insurer settlement through the same Billing receipt/allocation command; retain claim adjudication and payer evidence as separate source records. |
| `backend/domains/abdm/services.py::process_nhcx_adjudication_callback` (`POST /api/nhcx/claims/adjudication-callback`) | APPROVED/PARTIAL are treated as adjudication only. SETTLED is the financial event: it creates an INSURANCE `PaymentReceipt`, updates invoice balance/status and marks the claim SETTLED. It locks the NHCX log, claim and invoice. An already-settled claim accepts an exact amount/UTR replay without creating another receipt and rejects a conflicting replay. | Treat NHCX settlement as an external payer-settlement source event and post through the same Billing command as manual/ordinary insurance settlement. Preserve transaction ID, UTR, adjudication evidence and replay semantics. Do not treat approval/adjudication as cash. |

The model-level unique constraint on `(invoice_id, transaction_reference)` is useful but does not alone provide complete request idempotency. In PostgreSQL, multiple NULL values are permitted by an ordinary unique constraint, and provider event identity, payload fingerprint, replay response and conflicting reuse still need explicit contracts.

### 8.2 Control-plane subscription payment is not patient payment

`backend/control_plane/api/routers/saas_billing.py::stripe_subscription_webhook` handles Stripe subscription events against the control-plane database and updates tenant licensing/suspension state. This is Avinya platform subscription billing, not a patient payment integration and not a writer to the tenant patient Invoice/PaymentReceipt ledger.

No patient payment-provider webhook was identified in the inspected integration router, worker entrypoint or control-plane Stripe webhook. This is a bounded negative finding only; external deployment configuration, unregistered modules, provider SDK use elsewhere and dynamic registrations remain to be checked.

### 8.3 Cashier workspace is not a server-authoritative patient settlement

`hospital-ui/src/workspaces/billing/CashierCounterWorkspace.tsx` contains local sample bill items/rates, local charge entry, client-side concession and GST calculations, local tender/split-tender totals, a generated invoice number and a local paid/receipt/print state. The inspected handlers do not call a patient invoice, pricing quote, discount approval or patient payment API to persist that settlement.

The associated `hospital-ui/src/api/uiApi.ts` methods inspected here cover cashier shift status/open/close only. The component's local “paid” result must not be interpreted as a persisted patient receipt. If this workspace is in pilot scope, it requires a server-backed workflow using authoritative quotes, invoices, approved discounts, payment confirmation and receipt retrieval. Confirm whether this prototype is active before assigning implementation effort.

### 8.4 Direct manual invoice-line API

`backend/domains/billing/router.py::add_line_item` is an additional direct patient invoice-line writer. It requires an active ServiceCatalog item and resolves a server-side service price, then writes an invoice line and updates invoice totals. It is restricted to DRAFT invoices, which limits post-finalization mutation, but it does not create a canonical source-component event or request-idempotency record. The paired remove-line route deletes a DRAFT line and recalculates totals.

Treat this as a legacy/manual charge-entry path to migrate or explicitly classify as an authorized manual-charge command. It must not remain an untracked bypass around source identity, quote/snapshot linkage and idempotency.

### 8.5 Revised payment-writer inventory

The patient-side receipt writers observed in this focused review are:
1. Billing receipt API for ordinary/manual receipt entry.
2. Insurance claim settlement route.
3. NHCX SETTLED adjudication callback.

The separate Stripe SaaS subscription webhook is outside the patient ledger. Finance AP, procurement supplier payments and supplier credits remain separate authorities and must not be routed through patient Billing.

The patient-side charge/line writers additionally include the direct Billing manual line API, RCM charge capture, OPD/IPD/diagnostic/surgery/blood-bank direct writers, pharmacy prescription dispense and procurement patient ward-indent issue. The inventory remains provisional until every source file and dynamic call site is checked.

### 8.6 Additional required work

1. Trace all call sites and UI consumers of the three patient receipt writers, including NHCX callback delivery/retry and insurance settlement operations.
2. Inspect all remaining backend source files for direct `InvoiceLineItem`, `PaymentReceipt`, `PatientDeposit`, `RefundVoucher`, `InsuranceClaim` and `ChargeCaptureEvent` writes; do not rely on path names or symbol search alone.
3. Inspect the complete worker task registry, scheduled task handlers, startup imports and route mounts for indirect financial side effects.
4. Inspect all payment-related SDK imports, environment settings, deployment manifests and integration configuration to determine whether a patient payment provider exists outside the inspected paths.
5. Confirm whether the cashier prototype is active or out of pilot scope; if active, include its end-to-end server-backed integration in the pilot acceptance plan.
6. Add PostgreSQL tests for identical and conflicting NHCX/insurer settlement replays, duplicate event delivery, null/missing transaction references, concurrent settlements and invoice aggregate reconciliation.
7. Keep application implementation and migrations blocked on owner/hospital approval of the financial policy register and canonical Billing command.

**Scope note:** This addendum is a focused source inspection of named paths at the recorded baseline, not proof of an exhaustive dynamic call graph. No application code, schema, migration or runtime behavior changed.


### 8.7 Route registration, worker registry and read-only consumers

Additional checks at the same baseline:
- `backend/main.py` imports and mounts the Billing, Insurance, ABDM, Procurement, Pharmacy, Diagnostics, Finance AP, Analytics and Reports routers on both the root API and the versioned sub-application. The NHCX callback is therefore part of the registered ABDM API surface, not merely an unused service helper.
- `backend/core/queue.py` contains the inspected built-in registry handlers for email dispatch and privacy-retention execution/scheduled sweep. No patient charge, receipt, refund or payer-settlement handler was observed in that registry file. The worker entrypoint dispatches only registered task names; external/dynamic registration still needs to be ruled out.
- `backend/domains/reports/registers_router.py`, `backend/domains/reports/router.py` and `backend/domains/analytics/router.py` read payment receipts, invoices, deposits, refunds and insurance claims for registers, AR/collection and analytics. These are downstream consumers in the inspected paths, not independent writers. Analytics includes some estimates based on current doctor fees; those estimates must not be presented as reconciled billed revenue.
- Finance AP and Procurement supplier-payment/credit records remain separate from patient receipt records.

### 8.8 Provider configuration and NHCX callback trust boundary

The repository configuration review found:
- `requirements.txt` includes the Stripe SDK.
- `.env.example`, `.env.production.example` and `backend/core/config.py` expose Stripe secret/webhook settings.
- The inspected Stripe webhook is the control-plane SaaS subscription handler described above.
- No Razorpay, Cashfree, Paytm, PhonePe or other patient-payment SDK/configuration key was identified in the inspected dependency/configuration files. This is not a complete external deployment inventory.

The NHCX adjudication callback route is protected by the application's `RequirePermission("billing:write", "insurance:write", "integrations:write")` dependency. The inspected route/service code does not itself show partner signature/HMAC verification. Do not conclude that partner authentication is absent: verify the intended NHCX gateway trust model, API gateway/mTLS/signature validation and deployment routing before treating this endpoint as an externally callable partner callback. A user-authorized internal operation and an authenticated partner callback are different trust contracts.

### 8.9 Revalidation boundary

The added checks narrow the known writer and integration inventory but do not prove repository-wide completeness. GitHub's code-search endpoint returned no usable symbol matches for this repository, so conclusions are based on the recorded tree and direct file reads. The remaining audit must include an offline whole-repository source scan or local clone-based search, all dynamic registrations, UI call chains and deployment/secret configuration. No code or migrations were changed.


### 8.10 Existing payment-policy setting and remaining domain scan

The tenant policy model `backend/domains/policies/models.py` contains `allow_unfinalized_interim_payments` with a default of `true`; the policy router exposes it as an optional setting. In the inspected Billing, OPD and diagnostics charge/payment paths, no call to a general payment-gate evaluator consuming this setting was found. Treat it as a stored/configurable flag, not evidence that any clinical action is currently gated. Its intended scope, default, migration compatibility and enforcement points require owner/hospital clarification.

Additional domain source files inspected for financial writer references included audit, clinical observations, facility, federation, FHIR, identity, policies, quality, privacy, realtime, service operations and workforce. No additional direct `InvoiceLineItem`, `PaymentReceipt`, `PatientDeposit`, `RefundVoucher` or `ChargeCaptureEvent` writer was observed in those inspected files. The privacy retention service reads invoice dependencies to protect patient records from deletion; it is not a financial writer. This statement is limited to the files inspected and does not close the whole-repository/dynamic-call-graph gap.


### 8.11 Existing regression-test evidence and uncovered replay cases

Focused tests inspected at baseline `41614d24f31f3b7ece9623c910ee0155b3312ee8`:

- `tests/test_06_pharmacy_and_billing.py::test_10_idempotent_payment_prevents_double_charging` proves that an ordinary Billing payment with the same `Idempotency-Key` and identical amount/method returns the original receipt and leaves the aggregate unchanged. It does not test reuse of the same key with a different amount or method, simultaneous requests, missing key/reference, or a payload reference that overrides the header key.
- `tests/test_51_abdm_and_nhcx_gateways.py::test_nhcx_claim_bundle_submission_and_adjudication_callback` proves APPROVED adjudication does not create a receipt, a SETTLED callback posts one receipt, exact redelivery returns the same response, and a late settlement cannot revive a VOID invoice. The service also rejects a conflicting amount/UTR after a claim is settled. The test does not currently assert that conflicting replay case or concurrent duplicate callback delivery.
- `tests/test_09_insurance_and_auto_billing.py` proves the separate insurer settlement path and patient co-pay sequence, but does not establish a shared receipt-command implementation between insurer settlement, NHCX and ordinary Billing.
- The same insurance test file proves deposit creation, invoice application, unused-deposit refund, cross-patient application rejection and exhausted-deposit reuse. It does not establish request idempotency for deposit creation/application/refund, exact encounter/obligation allocation, concurrent retries or an immutable deposit movement ledger.
- `tests/test_25_procurement.py` covers patient ward-indent issue allocation and exact draft-line return, plus rejection after finalization. It does not prove issue-command idempotency after response loss or a general finalized-invoice credit/refund path.
- `tests/test_50_rcm_charge_master_and_tariffs.py` proves duplicate RCM `source_reference` rejection and midnight-census duplicate prevention for the tested scenarios. It does not establish all direct writer paths share that event identity contract.

#### Additional ordinary Billing idempotency weakness to preserve as a concrete migration requirement

The inspected `record_payment` handler looks up an existing receipt by `(invoice_id, effective_ref)` and returns it without comparing the new request's amount or payment method. `effective_ref` is `payload.transaction_reference or Idempotency-Key`, so a supplied payload transaction reference overrides the header key. Consequently:
- Exact replay is covered by a test.
- Same key/reference with a changed amount or method is not shown to produce a conflict; current code can return the earlier receipt as if the changed request had succeeded.
- Header-key and provider/business transaction identity are conflated into one reference field.
- Missing reference/key requests do not have request-level replay protection.
- The ordinary endpoint's duplicate response does not establish a persisted request fingerprint or original-response replay contract.

Required acceptance tests: same key + same payload replays; same key + changed amount/method conflicts; same provider transaction + changed invoice conflicts; absent key behavior is explicit; concurrent same-key calls create one receipt; transaction rollback leaves neither receipt nor aggregate drift; insurer and NHCX posting use the same Billing command while preserving source provenance.

#### Migration observations

- Migration `d4e6f8b0c293_rcm_charge_capture_events.py` defines `ChargeCaptureEvent.invoice_id` with `ON DELETE CASCADE` and its optional invoice-line link with `ON DELETE SET NULL`. This matches the previously recorded concern: deleting an invoice can cascade-delete the event, and deleting a line can erase its direct line linkage. Confirm retention and correction policy before changing constraints.
- Migration `e8a4c1d7f620_patient_indent_issue_provenance.py` uses `ON DELETE RESTRICT` for the issue-allocation invoice-line relationship, preserving stronger provenance for that workflow.
- Migration `e5f7a9c1b384_abdm_and_nhcx_gateways.py` gives the NHCX transaction ID a unique constraint, but the callback replay contract remains separate from uniqueness of the gateway log.
- The inspected schema migrations add GST breakdown and financial provenance structures; they do not by themselves prove application-level transaction/idempotency guarantees.

**Scope:** These are test and migration inspections, not a test execution. No tests were run and no application code or schema changed.


### 8.12 Cashier settlement handler and UI-to-server authority recheck

Source baseline: `main` at `41614d24f31f3b7ece9623c910ee0155b3312ee8`. Files fetched directly from that ref:
- `hospital-ui/src/workspaces/billing/CashierCounterWorkspace.tsx` (1,080 lines).
- `hospital-ui/src/api/uiApi.ts` (133 lines).

Confirmed behavior in `handleConfirmPayment`:
- It checks the locally calculated tender total against the locally calculated bill total.
- It generates an invoice number in the browser using a random number.
- It populates patient identity from the local summary, with hard-coded fallback patient name and MRN values.
- It creates local `lastSettledInvoice` state and opens the print/receipt modal.
- No patient invoice, pricing quote, discount approval, payment attempt, confirmed receipt or settlement API call occurs in this handler.
- The receipt print handlers render the locally created object, including a “PAID IN FULL” status; this is not evidence of server-side settlement.

The paired `uiApi.ts` exposes cashier shift status/open/close calls only. It has no patient invoice, quote, discount, payment, receipt or settlement method. This confirms the earlier UI integration finding and adds a concrete data-integrity/privacy concern: fallback patient identity and generated invoice number can create a plausible-looking local receipt detached from an authoritative patient/financial record. Treat the workspace as a prototype until its pilot status is confirmed; do not use it for real patient settlement. If included in pilot scope, server response IDs and persisted payment/receipt status must be the only source for invoice numbering and settlement display. Remove hard-coded patient fallbacks and local “paid” authority.

The component also labels the generated document a statutory GST tax invoice and includes a fixed GST exemption statement. No tax/legal conclusion is made by this audit; these claims must be reviewed by the qualified tax/legal approver and replaced by server-provided, approved tax classification and invoice text. The UI's local concession approver string is likewise not proof of a persisted approval decision.

### 8.13 NHCX callback transaction boundary and partner trust

Direct inspection of `backend/domains/abdm/router.py` and `backend/domains/abdm/services.py::process_nhcx_adjudication_callback` confirms:
- The route is mounted by `backend/main.py` and uses application-level `RequirePermission("billing:write", "insurance:write", "integrations:write")` authorization.
- The service locks the NHCX exchange log, claim and invoice; on SETTLED it creates a PaymentReceipt, updates invoice aggregate/status and claim settlement fields.
- The service calls `session.commit()` internally. This is an additional transaction-boundary exception beyond the previously recorded RCM helper internal commit. It prevents an outer orchestration layer from owning the full callback transaction and must be addressed or explicitly accepted in the canonical transaction contract.
- Exact replay of an already-settled claim checks amount and UTR and avoids a second receipt; conflicting amount/UTR returns conflict.
- The inspected route/service do not themselves verify an NHCX partner signature/HMAC or mTLS identity. The permission dependency authenticates/authorizes an application user; it does not, by itself, prove an external gateway callback identity. Confirm the deployment/API-gateway trust model before external partner exposure.

Required evidence: identify the actual callback caller, ingress route, gateway identity validation, signature/mTLS verification and replay protection; test duplicate/concurrent callbacks and rollback behavior. Do not expose this route to external partners solely on the basis of application permission checks.

### 8.14 Updated audit disposition

These focused checks strengthen two work-package requirements:
- WP-00 must include frontend settlement authority, fake/local receipt generation, fallback patient identity, tax wording and all service-level commits—not only ORM model writes.
- WP-02/WP-05 must include NHCX callback transaction ownership and partner-event trust/idempotency as explicit contracts.

This remains a bounded direct-file review at the recorded baseline. No whole-repository local clone/search, dynamic call-graph proof, test execution or deployment configuration verification was performed in this pass. No application source, schema or runtime behavior was changed.
