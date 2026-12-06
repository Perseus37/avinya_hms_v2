# Pricing Data Model and API Contracts

**Document version:** 0.1.0  
**Status:** Proposed technical contract; owner-directed pricing principles are accepted, but schema/API details require engineering review before implementation.  
**Compatibility baseline inspected:** `main` at `41614d24f31f3b7ece9623c910ee0155b3312ee8`. Re-check code before implementation because this is a moving branch.

## 1. Purpose and boundaries

This document turns the product-level pricing requirements into a proposed logical data model and API contract. It is a design artifact, not evidence that these tables or endpoints exist.

The pricing domain is the single authority for tariff selection, concessions, tax calculation inputs, quote calculation and price snapshots. Billing remains the authority for invoices, receipts, settlement, refunds, credit notes and reconciliation. Clinical/operational domains identify the service and the event context; they must not calculate payable amounts themselves.

All pricing records are tenant-owned and stored in that tenant's PostgreSQL database under the approved database-per-tenant architecture. Branch and department access is validated against trusted server-side identity and membership. Do not accept a caller-supplied tenant identifier as authority.

## 2. Current-code compatibility observations

The inspected main-branch code currently has multiple pricing sources and paths:

- `ServiceCatalog.base_price_paise` stores a base price.
- `InsurancePlanTariff` and `PatientInsurancePolicy` are consulted by existing billing RCM resolution.
- `POST /api/billing/rcm/resolve-tariff` calls `resolve_service_tariff()`, which chooses an insurance tariff or catalog base price and calculates GST.
- `resolve_patient_service_price_paise()` separately resolves a patient service price for diagnostics using insurance policy and catalog base price.
- OPD auto-billing reads `DoctorProfile.consultation_fee_paise` directly.
- The clinical charge-posting request accepts a caller-supplied `unit_price_paise` and tax rate.
- Invoice line items currently retain basic unit price, quantity, GST rate and tax amount, but not a complete tariff version/rule/quote snapshot.

These are important migration constraints. They are not endorsed as the final architecture. Before rollout, inventory all reads/writes of these fields and functions. Introduce the pricing domain as the canonical resolver, migrate existing insurance and consultation pricing into supported tariff configuration, then route OPD, diagnostics, IPD/RCM and manual billing through it. Keep a temporary compatibility adapter only while callers migrate. Do not run old and new pricing resolvers in parallel for the same charge.

Direct price input must not remain a general-purpose bypass. If an operational exception requires manually entered pricing, it must be a separately permissioned, reasoned and audited workflow that creates a snapshot and follows configured approval policy.

## 3. Data-model conventions

### 3.1 Identifiers and tenant ownership

- Use generated stable primary keys (UUID is preferred for new pricing-domain entities; existing integer IDs remain valid references during migration).
- Every record is physically scoped to the tenant database. A tenant_id column is not a substitute for database-per-tenant isolation.
- Store branch_id and department_id only where scope or audit context requires them; validate references and actor access server-side.
- Do not add cross-tenant foreign keys.
- Use foreign keys within the tenant DB for service catalog, branch, department, users and related records.
- Preserve source identifiers when migrating legacy pricing records.

### 3.2 Money, rates and time

- Store monetary amounts as integer minor units, never binary floating point. For the India-first pilot, INR amounts are represented in paise; persist an explicit ISO 4217 currency code on plan/version/quote/snapshot.
- Store percentages as integer basis points (1% = 100 bps) or a fixed-precision decimal with an explicit scale. Do not use floating point for discounts or tax rates.
- Store quantity using an appropriate fixed-precision numeric type where fractional units are valid; otherwise enforce positive integers for that service.
- Store instants in UTC using timezone-aware timestamps. Resolve local time windows using the tenant's configured IANA timezone.
- Store local time-window boundaries as local time values and explicit weekday/holiday rules; document daylight-saving behavior.
- Use database constraints for non-negative amounts, valid ranges, uniqueness and valid lifecycle transitions wherever practical.

### 3.3 Versioning and immutability

- Mutable draft configuration is separate from published versions.
- Publishing creates an immutable version; editing a published version means creating a new draft/version.
- Every quote references the exact published versions used in evaluation.
- Every committed snapshot preserves the calculation inputs and outputs even if configuration or catalog labels later change.
- Do not hard-delete published plans, versions, rules, discounts, tax rules, quotes referenced by financial records or snapshots. Retire/archive them with actor, timestamp and reason.
- Use optimistic concurrency on mutable drafts and transactional locking/validation during publication.
- Enforce append-only snapshot/audit behavior at the database boundary, not only through ORM conventions.

## 4. Proposed logical entities

These names are logical names; final SQLAlchemy class/table names may follow repository naming conventions after an approved migration plan.

| Entity | Key fields and relationships | Purpose |
|---|---|---|
| TariffPlan | id, code, name, description, status, created_by, retired_at | Tenant-owned named collection of tariffs |
| TariffPlanVersion | id, plan_id, version_number, status, effective_from, effective_until, currency_code, timezone, rounding_policy_id, created_by, approved_by, published_at, change_reason, row_version | Immutable published configuration set |
| TariffRule | id, plan_version_id, service_id/category_id, branch_id?, department_id?, patient_category_id?, payer_contract_id?, priority, enabled, eligibility_mode, time_window_id?, holiday_calendar_id?, effective_from/until? | Typed match criteria and selected scope |
| TariffPrice | id, tariff_rule_id, amount_minor, currency_code, unit_code, quantity_basis, minimum_quantity?, maximum_quantity? | Price and unit basis selected by a rule |
| TimeWindow | id, plan_version_id, name, local_start, local_end, weekdays, crosses_midnight, boundary_policy | Local-time selection window |
| HolidayCalendar | id, plan_version_id, name, timezone, status | Named tenant calendar |
| HolidayDate | id, calendar_id, local_date, label, recurrence_rule? | Calendar date/holiday definition |
| PricingPolicyVersion | id, scope, branch_id?, department_id?, service_id?, pricing_timestamp_basis, selection_mode, quote_ttl_seconds, fallback_mode, published_at | Workflow pricing behavior and selection policy |
| DiscountPolicyVersion | id, scope, eligibility, discount_type, max_value, stacking_policy, approval_policy, effective dates, published_at | Configurable concession rules |
| DiscountRequest | id, quote_id, requested_type/value, reason_code, reason_text, requester_id, status, created_at | Concession request |
| DiscountDecision | id, request_id, decision, approver_id, decided_at, reason, policy_version_id | Immutable approval/rejection decision |
| TaxRuleVersion | id, tax_category, jurisdiction, rate_bps, effective_from/until, tax_inclusive, classification_code, published_at | Versioned tax calculation rule |
| PriceQuote | id, quote_number, context_hash, pricing_at, timezone, status, expires_at, actor_id, idempotency_key, policy_version references | Temporary itemized calculation |
| PriceQuoteItem | id, quote_id, service_id, description_snapshot, quantity, unit_price_minor, gross_minor, adjustments, taxable_minor, tax_minor, net_minor, selected_rule_id | Itemized quote and explanation |
| PriceSnapshot | id, source_quote_id, obligation_reference, committed_at, calculation_payload, content_hash, created_by | Immutable committed price evidence |
| PricingAuditEvent | id, actor_id, action, entity_type/id, before_version, after_version, reason, outcome, occurred_at, correlation_id | Attributable pricing audit record |

### 4.1 Important modeling notes

- `TariffRule` should use typed columns for the dimensions the product supports. If a constrained extension payload is needed, validate it against a versioned allow-list schema; never evaluate arbitrary administrator-supplied code, SQL or unrestricted expressions.
- A tariff rule may reference one or more service IDs or a service category, but the data model must prevent accidental double matches and package/child double charging.
- A service price is not the same as payer coverage. Store coverage/authorization eligibility and price adjustment as distinct concepts.
- Payer contract adjustments must not be silently represented as discretionary discounts.
- `PricingPolicyVersion` resolves workflow-specific timestamp basis and selection mode. It must not be inferred from UI behavior.
- A quote may include multiple lines and multiple services; each line must preserve its own tariff rule, tax classification and adjustments.
- A snapshot is immutable evidence. Invoice/line-item references should point to it; a JSON payload may be used for reproducibility, but important amounts and identifiers should also be queryable/indexable where operational reporting requires them.
- A snapshot must not contain unnecessary patient clinical data. Use opaque references and the minimum context required for pricing and audit.

## 5. Lifecycle and state contracts

### 5.1 Tariff plan/version

Plan lifecycle: `DRAFT` -> `ACTIVE` (published version effective now or scheduled) -> `RETIRED`. A plan can have future versions; version lifecycle is independently tracked.

Draft version lifecycle: `DRAFT` -> `VALIDATED` -> `SUBMITTED` -> `PUBLISHED` -> `SUPERSEDED` or `RETIRED`.

- Validation does not publish.
- Submission captures a draft version and its checksum/version.
- Approval must apply to the exact submitted version. Any subsequent edit invalidates the approval and requires resubmission.
- Publication validates effective-date overlap, scope precedence, time-window overlap, currency, service references, tax mappings and approver authority.
- Publication is atomic. A partial publication must never be visible.
- A scheduled version becomes effective at its configured instant without a background job changing its content; evaluation selects the version by effective dates.
- A rollback is a new version with a new audit event, not mutation of old history.

### 5.2 Quote

Quote lifecycle: `DRAFT` -> `CALCULATED` -> `SELECTED` (when manual selection is configured) -> `APPROVED` (if concession approval is required) -> `COMMITTED`; alternatively `EXPIRED`, `CANCELLED` or `SUPERSEDED`.

A quote is not a receipt, invoice or proof of payment. It is a priced offer valid only for its expiry and referenced policy versions.

### 5.3 Discount

Discount request lifecycle: `REQUESTED` -> `APPROVED` or `REJECTED`; an approved request can be `APPLIED` when its quote/obligation is committed. A post-commit concession must use the billing adjustment/credit/refund process, not edit the old snapshot or receipt.

## 6. Rule evaluation contract

The evaluator accepts trusted service context and an explicit pricing timestamp basis. It must:

1. Resolve tenant and actor from authentication; validate branch/department membership.
2. Resolve patient, encounter, payer and eligibility from authorized server-side records, not caller-asserted labels.
3. Determine the configured pricing timestamp for this workflow and record both the source event timestamp and resolved UTC/local representation.
4. Load the published policy and tariff versions effective at that instant.
5. Filter rules by supported service, branch, department, patient category, payer, calendar, time window, quantity and eligibility conditions.
6. Apply documented scope specificity and explicit rule priority.
7. Reject unresolved ties or conflicting eligible rules.
8. Apply selection mode. Manual selection can choose only from the eligible options returned by the evaluator; the server revalidates the selected option.
9. Evaluate discount eligibility and approval requirements separately.
10. Apply tax classification, tax rule version and deterministic rounding.
11. Return an itemized quote with a human-readable explanation and all policy/version references.
12. On commitment, revalidate quote expiry, policy references, service context and obligation linkage; persist immutable snapshot atomically with the financial transaction boundary.

The evaluator must not silently fall back to `ServiceCatalog.base_price_paise` if no active tariff matches. A legacy fallback is permitted only during a controlled migration window with an explicit, tenant-visible policy and an expiry date. Missing or ambiguous tariff after migration is a configuration error.

## 7. Proposed HTTP API surface

All paths below are proposed under `/api/pricing`; they are not implemented routes. They use the repository's authenticated API conventions, with tenant resolution from the authenticated request context.

### 7.1 Administration: tariff plans and versions

| Method and path | Permission capability | Purpose |
|---|---|---|
| GET `/api/pricing/plans` | pricing:read | List tenant plans with branch/scope filters |
| POST `/api/pricing/plans` | pricing:configure | Create a draft plan |
| GET `/api/pricing/plans/{plan_id}` | pricing:read | Read plan and current version metadata |
| POST `/api/pricing/plans/{plan_id}/versions` | pricing:configure | Create a new draft from empty or copied version |
| GET `/api/pricing/plans/{plan_id}/versions/{version_id}` | pricing:read | Read a version and its rules |
| PATCH `/api/pricing/plans/{plan_id}/versions/{version_id}` | pricing:configure | Edit draft only; requires If-Match/version |
| POST `/api/pricing/plans/{plan_id}/versions/{version_id}/validate` | pricing:configure | Return validation errors/warnings and conflict report |
| POST `/api/pricing/plans/{plan_id}/versions/{version_id}/submit` | pricing:submit | Freeze submitted draft for approval |
| POST `/api/pricing/plans/{plan_id}/versions/{version_id}/publish` | pricing:publish | Approve and publish exact submitted version |
| POST `/api/pricing/plans/{plan_id}/retire` | pricing:publish | Retire plan prospectively with reason |

Draft mutation endpoints must reject published versions. Publication endpoints must enforce configured separation of duties and approval policy.

### 7.2 Administration: pricing policy, time windows and discounts

| Method and path | Permission capability | Purpose |
|---|---|---|
| GET `/api/pricing/policies` | pricing:read | List effective workflow pricing policies |
| POST `/api/pricing/policies` | pricing:configure | Create policy draft |
| POST `/api/pricing/policies/{policy_id}/validate` | pricing:configure | Validate timestamp basis, scope and selection mode |
| POST `/api/pricing/policies/{policy_id}/publish` | pricing:publish | Publish immutable policy version |
| GET `/api/pricing/time-windows` | pricing:read | List configured windows |
| POST `/api/pricing/time-windows` | pricing:configure | Create/edit time-window draft within a plan version |
| GET `/api/pricing/discount-policies` | pricing:read | List effective concession policies |
| POST `/api/pricing/discount-policies` | pricing:configure | Create discount policy draft |
| POST `/api/pricing/discount-policies/{id}/publish` | pricing:publish | Publish immutable discount policy |
| GET `/api/pricing/effective-configuration` | pricing:read | Explain effective configuration for branch/service/context at a timestamp |

The API should avoid a separate CRUD route for every nested condition if a versioned aggregate update is simpler and transactionally safer. The final shape must be consistent with repository API conventions and OpenAPI schemas.

### 7.3 Quotes and manual selection

| Method and path | Permission capability | Purpose |
|---|---|---|
| POST `/api/pricing/quotes` | pricing:quote | Evaluate context and create a quote |
| GET `/api/pricing/quotes/{quote_id}` | pricing:quote | Retrieve quote and selection explanation |
| POST `/api/pricing/quotes/{quote_id}/select` | pricing:select | Select one eligible tariff option in manual/override mode |
| POST `/api/pricing/quotes/{quote_id}/discount-requests` | pricing:discount:request | Request a concession with reason |
| POST `/api/pricing/discount-requests/{request_id}/approve` | pricing:discount:approve | Approve/reject under policy; record decision |
| POST `/api/pricing/quotes/{quote_id}/commit` | pricing:commit or trusted billing workload | Commit an eligible quote to an obligation and create immutable snapshot |
| GET `/api/pricing/snapshots/{snapshot_id}` | pricing:read or billing:read | Read immutable price evidence |

The quote-creation request should contain only context identifiers and workflow facts, not authoritative monetary totals. Proposed request fields:

- `service_id` or a validated list of service/quantity items.
- `branch_id` and optional `department_id`, checked against authenticated scope.
- A workflow reference (such as appointment, encounter, diagnostic order or admission) where available.
- A pricing event reference and event timestamp; server validates the event and allowed timestamp basis.
- Optional payer/coverage reference resolved server-side.
- Optional requested tariff option only for manual mode; server checks it against eligible options.
- Optional quote idempotency key.

The response should include:

- `quote_id`, status, `expires_at`, `pricing_at`, timezone and currency.
- Selected tariff plan/version/rule IDs and display names.
- Selection mode and whether a manual selection/override occurred.
- Per-line quantity, unit, gross, adjustments, taxable value, tax breakdown and net amount.
- Eligible manual choices, only when the actor is authorized and policy allows selection.
- Discount request/approval state.
- A calculation explanation, warnings and policy-version references.
- No internal secrets, hidden eligibility details or unrelated patient data.

### 7.4 Billing integration

Billing owns invoice and payment APIs. The pricing domain should expose an internal service contract as well as authenticated endpoints where operationally needed:

- `evaluate_quote(context) -> PriceQuote`
- `select_quote_option(quote_id, option_id, actor) -> PriceQuote`
- `request_discount(quote_id, request, actor) -> DiscountRequest`
- `decide_discount(request_id, decision, actor) -> DiscountDecision`
- `commit_quote(quote_id, obligation_reference, actor/workload, idempotency_key) -> PriceSnapshot`
- `get_snapshot(snapshot_id) -> PriceSnapshot`

Invoice line items reference the committed snapshot/quote item and copy display-safe historical amounts for invoice rendering. The billing transaction must atomically create/link the invoice line and snapshot, or use a durable, idempotent transaction/outbox design if they cannot share one DB transaction. Do not create a committed snapshot that is orphaned from the obligation or a billed line without pricing evidence.

The existing `/api/billing/rcm/resolve-tariff` endpoint should temporarily delegate to the new evaluator through a compatibility adapter. Its current response shape can be maintained during migration, but it must not continue to own a separate pricing algorithm. Publish a deprecation window and remove it only after all known callers and tests migrate.

The RCM charge-posting API must not trust arbitrary caller-supplied unit price/tax as the normal path. It should accept a quote/snapshot reference or a service/workflow context. A manual price exception must require a distinct capability, reason, configured approval and immutable snapshot.

## 8. Example payload shapes (illustrative, not production defaults)

Quote request:

~~~json
{
  "branch_id": "branch-reference",
  "department_id": "department-reference",
  "workflow_type": "DIAGNOSTIC_ORDER",
  "workflow_reference": "order-reference",
  "pricing_event": {
    "type": "ORDER_PLACED",
    "occurred_at": "2026-12-06T14:20:00Z"
  },
  "items": [
    {
      "service_id": "service-reference",
      "quantity": "1",
      "unit_code": "EACH"
    }
  ],
  "payer_reference": "optional-authorized-payer-reference"
}
~~~

Quote response (amounts and IDs are synthetic placeholders):

~~~json
{
  "quote_id": "quote-reference",
  "status": "CALCULATED",
  "currency": "INR",
  "pricing_at": "2026-12-06T14:20:00Z",
  "timezone": "Asia/Kolkata",
  "expires_at": "2026-12-06T14:35:00Z",
  "selection": {
    "mode": "AUTOMATIC",
    "tariff_plan_version_id": "plan-version-reference",
    "rule_id": "rule-reference",
    "explanation": "Matched the active service and branch tariff for the configured pricing event."
  },
  "items": [
    {
      "service_id": "service-reference",
      "quantity": "1",
      "unit_code": "EACH",
      "gross_amount_minor": 100000,
      "discount_amount_minor": 0,
      "taxable_amount_minor": 100000,
      "tax_amount_minor": 0,
      "net_amount_minor": 100000
    }
  ],
  "total_net_amount_minor": 100000,
  "policy_versions": {
    "pricing_policy": "policy-version-reference",
    "discount_policy": "discount-policy-version-reference",
    "tax_rules": ["tax-rule-version-reference"]
  }
}
~~~

The example does not imply that a particular service is taxable/exempt or that a tariff of this amount is a default. Production tax classification and rates require approved configuration and review.

## 9. Error contract

Use consistent HTTP status and structured error codes. Suggested codes:

| HTTP | Code | Meaning |
|---|---|---|
| 400 | PRICING_CONTEXT_INVALID | Invalid service/workflow/time context |
| 403 | PRICING_ACTION_FORBIDDEN | Actor lacks required tenant/branch capability |
| 404 | PRICING_RESOURCE_NOT_FOUND | Plan, quote, rule or snapshot not found in this tenant |
| 409 | PRICING_RULE_AMBIGUOUS | More than one equally ranked rule remains |
| 409 | PRICING_CONFIGURATION_MISSING | No valid published tariff/policy applies |
| 409 | PRICING_QUOTE_EXPIRED | Quote expired; caller must request recalculation |
| 409 | PRICING_VERSION_CONFLICT | Draft changed or approval no longer matches submitted version |
| 409 | PRICING_SELECTION_NOT_ELIGIBLE | Manual option is not eligible for the quote context |
| 409 | PRICING_APPROVAL_REQUIRED | Discount/override requires approval |
| 422 | PRICING_AMOUNT_INVALID | Invalid quantity, amount, rate or currency |
| 503 | PRICING_UNAVAILABLE | Safe pricing evaluation cannot be completed |

Errors must not leak another tenant's resource existence or pricing data. Validation responses may include safe conflict details for authorized administrators.

## 10. Security, authorization and audit

Proposed capabilities are permission identifiers, not fixed roles:

- `pricing:read`
- `pricing:configure`
- `pricing:submit`
- `pricing:publish`
- `pricing:quote`
- `pricing:select`
- `pricing:discount:request`
- `pricing:discount:approve`
- `pricing:commit`
- `pricing:manual-price`
- `pricing:audit:read`

Tenant administrators map capabilities to their own role model. The system must enforce tenant and branch scope server-side. High-impact publication, manual pricing and discount approval must honor configured separation of duties; the requester cannot self-approve where policy prohibits it.

Audit at minimum: draft create/update, validation, submission, approval/rejection, publication, retirement, quote calculation, manual selection, override, discount request/decision, quote commitment, manual-price exception and failed authorization. Include actor/workload identity, tenant/branch context, entity/version references, timestamp, correlation/idempotency key, reason and outcome. Do not place patient clinical details or secrets in audit payloads.

## 11. Idempotency, concurrency and transaction behavior

- Mutating endpoints that create quotes, discount decisions or commitments accept an idempotency key. Scope keys to tenant, actor/workload and operation; persist request hash and response reference.
- Reuse of the same key with a different request body returns a conflict.
- Publication and quote commitment use row/version checks and transactional locks where necessary.
- Commitment revalidates expiry and selected versions, but must not silently recalculate to a different price. If a policy has changed, return a conflict and require a new quote/explicit user confirmation.
- Concurrent invoice/payment operations must use the billing domain's financial locking/version strategy.
- A committed snapshot and its financial obligation linkage must be atomic or durably recoverable and idempotent.
- Retry must return the original committed result, not create a second charge/snapshot.
- Audit failure must fail closed for publication, discount approval, manual price override and financial commitment.

## 12. Migration and rollout sequence

1. Inventory every use of `ServiceCatalog.base_price_paise`, `InsurancePlanTariff`, patient insurance tariff lookup, `DoctorProfile.consultation_fee_paise`, `resolve_service_tariff`, `resolve_patient_service_price_paise`, direct `unit_price_paise` input, invoice line-item creation and RCM charge posting.
2. Produce a mapping of each legacy price source to a tariff plan/rule/price or another explicitly approved pricing concept. Do not silently migrate uncovered services to zero or arbitrary defaults.
3. Build schema migrations with PostgreSQL constraints, tenant-database migration coverage and reversible rollout where safe.
4. Add domain services and unit/property tests for precedence, time boundaries, currency, rounding, eligibility and discount approval.
5. Add API schemas/routes and authorization/audit tests.
6. Add invoice/line-item snapshot references and ensure historical existing invoices remain readable without fabricated snapshots.
7. Migrate diagnostic and OPD charge generation to the pricing service; then migrate RCM/IPD/manual workflows. Keep one canonical evaluator.
8. Convert legacy RCM tariff endpoint to adapter and deprecate only after caller inventory and contract tests pass.
9. Run shadow comparisons only in non-committing test/staging contexts. Differences require explanation; do not charge based on a shadow result.
10. Enable per tenant/branch after configuration validation, finance review and explicit pilot approval. Retain a bounded rollback plan that does not mutate committed financial history.

## 13. Required test matrix before implementation is accepted

- Tenant A/B cannot read, preview, publish, quote or apply each other's tariff configuration.
- A user with branch A scope cannot inspect or apply branch B-only tariff rules.
- Tenant default, branch, department and service-specific precedence is deterministic.
- Same-scope/same-priority overlap is rejected at publication and guarded at runtime.
- Time windows cover inclusive start, exclusive end, cross-midnight, weekday, weekend, holiday, timezone and daylight-saving transitions.
- Timestamp basis uses the configured event timestamp and rejects caller-forged or missing event evidence.
- Automatic, manual and automatic-with-override modes expose and accept only eligible options.
- Future-effective and expired versions are selected correctly without mutating old quotes/snapshots.
- Discount limits, stacking, reason codes, approval tiers, self-approval restrictions and requester/approver separation are enforced.
- Fixed-point money/rate math and rounding are deterministic at boundaries and across API/invoice rendering.
- Tax rule versions are preserved; tax configuration changes do not rewrite old snapshots.
- Quote expiry, stale quote, policy publication race and quote selection race fail safely.
- Duplicate idempotency keys do not duplicate quotes, approvals, snapshots or financial charges.
- RCM direct-price injection is rejected unless explicit manual-price authority/policy is satisfied.
- Existing invoices and receipts remain historically readable during and after migration.
- Missing pricing configuration blocks finalization; no implicit zero/base-price fallback after migration.
- Snapshot immutability is enforced against ordinary application SQL paths and tested against privileged/raw-SQL threat assumptions consistent with platform audit requirements.
- Failure injection covers DB outage, audit failure and partial financial commit/retry.

## 14. Decisions required before implementation

The following remain owner/hospital policy choices:
- Pilot service catalog and branch/department scope.
- Timestamp basis for OPD, diagnostics, IPD/bed charges, pharmacy and manual charges.
- Selection mode per workflow/service and who receives manual selection/override capabilities.
- Who can create, submit, approve and publish tariff versions.
- Discount eligibility, limits, stacking and approval authority.
- Payer/TPA contract behavior and whether coverage authorization is required.
- Tax classifications/rates and rounding rules reviewed for pilot services/items.
- Quote expiry and repricing policy per workflow.
- Payment/deposit/credit/authorization gate for each pilot workflow.
- Manual downtime pricing process and reconciliation controls.

Until these are approved, implement only the generic configuration and evaluation machinery with synthetic test data. Do not seed illustrative values as hospital defaults or decide policy in code.
