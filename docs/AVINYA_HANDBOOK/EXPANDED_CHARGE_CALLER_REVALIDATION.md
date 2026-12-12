# Expanded Charge-Caller Revalidation

**Document version:** 0.1.0  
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
