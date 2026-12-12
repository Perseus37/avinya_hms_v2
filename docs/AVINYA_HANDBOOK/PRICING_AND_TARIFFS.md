# Pricing, Tariffs and Concessions

**Document version:** 0.1.0  
**Status:** Owner-directed design baseline; detailed pilot policy values remain configurable and pending hospital approval.  
**Scope:** Product and architecture contract. This document does not claim that the pricing engine is implemented. The proposed logical data model, HTTP API, lifecycle, migration and integration contracts are detailed in [PRICING_DATA_MODEL_AND_API.md](PRICING_DATA_MODEL_AND_API.md).

## 1. Purpose

Avinya HMS must support different hospitals without requiring developers to hardcode each hospital's tariffs, time periods, discount percentages, approval thresholds, patient categories or billing preferences.

Each tenant's authorized administrators configure the operational pricing policies appropriate to that hospital. The application supplies safe configuration primitives, deterministic evaluation, permission enforcement, audit history and consistent APIs.

The pricing capability is a shared platform domain. OPD, IPD, diagnostics, radiology, pharmacy and other chargeable services must not independently implement competing tariff, discount, tax or payable calculations.

## 2. Core principles

1. **Configuration over hospital-specific code.** Rates, effective periods, eligibility, priorities, selection modes and approval limits are tenant-configured data.
2. **Tenant isolation.** Pricing configuration and price history belong to the tenant database. A tenant must never read or apply another tenant's pricing.
3. **Branch-aware configuration.** A tenant can define defaults and branch-specific overrides. Branch context is explicit and validated server-side.
4. **Deterministic evaluation.** Given the same service context, policy version and pricing timestamp, evaluation returns the same result.
5. **Explainable selection.** The result identifies the selected tariff, matched rule, effective period, policy version and reason for selection.
6. **Immutable financial history.** Issued invoices and completed transactions retain the exact price, discount, tax treatment and policy references applied at the time.
7. **No silent fallback.** If no valid tariff applies, or multiple equally ranked rules conflict, the system must not silently invent or select a price. It must return a clear configuration error and follow the tenant's explicitly configured operational fallback, if one exists.
8. **Server authority.** The backend calculates and validates prices. Frontend-supplied totals are never trusted.
9. **Policy changes are prospective by default.** Editing or activating a tariff does not silently reprice an existing invoice, order or completed service.
10. **Safe extensibility.** Administrators compose supported rule types; they do not upload executable code, arbitrary SQL or unrestricted expressions as pricing rules.

## 3. Configuration model

The configuration interface should support the following concepts. These are logical concepts, not a final database schema.

### 3.1 Tariff plan and version

A tariff plan is a named collection of prices and rules, such as a hospital's standard, emergency, corporate or insurance tariff. Names are examples, not mandatory built-in plans.

Each plan has immutable published versions with:
- Tenant ownership and optional branch scope.
- Name, description and lifecycle status (draft, active/scheduled, retired).
- Effective start and end timestamps/dates.
- Currency and configured rounding policy.
- Creator, approver, publication timestamp and audit reference.
- Version identifier and change summary.

Draft changes must not affect live pricing until authorized publication. Published versions must remain available for historical explanation and audit.

### 3.2 Rule dimensions

Administrators may configure rules against supported dimensions, including:
- Branch and department.
- Service, procedure, test, item or service category.
- Patient category or eligibility group.
- Payer, corporate agreement or insurance/TPA contract where applicable.
- Day of week, holiday calendar and time window.
- Effective date range.
- Quantity, unit or package where the service supports it.
- Other explicitly supported, validated attributes introduced through versioned product changes.

The product must not assume every hospital uses the same departments, categories, calendars or payer arrangements.

### 3.3 Scope and inheritance

Support layered configuration:
1. Tenant default.
2. Branch override.
3. Department override.
4. Service-specific override.
5. More-specific eligibility or contract rule.

The evaluator must apply a documented precedence model. More-specific scope may override a general scope only where the policy explicitly permits it. A conflict between equally specific, equally prioritized rules is a configuration error, not a random tie-break.

Administrators must be able to inspect the effective configuration for a given branch/service before publishing changes.

### 3.4 Time-based tariffs

Time-based pricing is a first-class capability. Administrators can define named time windows and associate them with tariff rules, for example morning, evening, night, weekend or holiday rates. These labels and their boundaries are configurable, not hardcoded.

Required behavior:
- Support windows crossing midnight, such as 20:00 to 08:00.
- Use the tenant's configured IANA timezone for local tariff interpretation; store event timestamps in UTC and retain the timezone/policy context needed to explain the result.
- Define interval boundary behavior consistently (start inclusive, end exclusive) to prevent a boundary instant matching two windows.
- Support weekday, weekend and tenant-managed holiday calendars.
- Support effective-from/effective-until dates and future scheduling.
- Detect overlapping rules with equivalent scope and priority before activation.
- Handle daylight-saving transitions using the configured timezone database; do not assume every tenant uses the same offset year-round.
- Require an explicit pricing timestamp policy for each service/workflow. The applicable timestamp might be booking, registration, order placement, service start, sample collection, dispensing or another business event. The hospital configures the permitted basis for the service; the system must not silently choose whichever timestamp is convenient.
- If a service spans a tariff boundary, the service's configured pricing basis determines whether the initial price is fixed or a separately approved duration/quantity calculation applies. Do not split or reprice automatically without an explicit policy.

### 3.5 Selection modes

The system must support these configurable modes at an appropriate scope (for example tenant, branch, department or service):

- **Automatic only:** The evaluator selects the applicable tariff. Staff cannot choose a different tariff.
- **Manual selection:** Authorized staff choose from the eligible tariffs/rates exposed for that context. The backend still validates eligibility, dates, permissions and conflicts.
- **Automatic with authorized override:** The evaluator selects the default; authorized staff may select another eligible option under policy.

For every selection, retain the mode, selected tariff/version, matched rule, pricing timestamp, actor (where manual), and any override reason/approval. Do not expose ineligible tariffs to ordinary staff.

A manual selection must not be a way to bypass payer restrictions, branch scope, effective dates, discount controls or payment authorization.

### 3.6 Rule evaluation and precedence

The implementation must use a documented, deterministic evaluation algorithm. Recommended order:

1. Validate tenant, branch, service, patient eligibility and payer context from trusted server-side records.
2. Select published tariff-plan versions effective at the configured pricing timestamp.
3. Remove rules whose service, branch, department, patient category, payer, calendar or time-window conditions do not match.
4. Apply scope specificity in this order, unless an explicitly approved policy defines a narrower supported hierarchy: service-specific; department-specific; branch default; tenant default.
5. Within the same scope level, apply explicit administrator-configured priority.
6. If multiple rules remain tied at the highest applicable scope and priority, reject the evaluation as ambiguous. Never use insertion order, database row order or arbitrary "first match" behavior.
7. Apply explicit exclusions and eligibility constraints. A more-specific rule cannot expand eligibility beyond a higher-level hard restriction unless the policy model explicitly allows that override and records it.
8. Return the selected rule, all relevant policy/version identifiers and a human-readable explanation.

A rule must not be activated if static validation can identify an overlap or conflict for the same scope, priority and effective period. Runtime ambiguity checks remain necessary because dimensions such as patient category and payer may be dynamic.

### 3.7 Logical data model

The following logical records should be represented. Final table names, normalization and indexes are implementation decisions to be validated during the data-model contract.

| Logical record | Responsibility |
|---|---|
| TariffPlan | Tenant-owned named tariff collection and lifecycle |
| TariffPlanVersion | Immutable published version, effective dates, currency and publication approval |
| TariffRule | Scope, conditions, priority, selection eligibility and link to a price |
| ServicePrice | Amount, unit, quantity basis and service/item reference |
| TimeWindow | Local start/end, applicable weekdays and cross-midnight behavior |
| HolidayCalendar / Holiday | Tenant-managed calendar and dates |
| PricingPolicy | Timestamp basis, selection mode, fallback and quote-expiry behavior |
| DiscountPolicy | Eligibility, type, limits, stacking and approval requirements |
| DiscountRequest / DiscountDecision | Requested concession, reason, requester, approver and outcome |
| TaxRuleVersion | Applicable tax classification/rate and effective period |
| PriceQuote | Temporary calculation result and expiry, before financial commitment |
| PriceSnapshot | Immutable committed calculation inputs, outputs and policy references |
| PricingAuditEvent | Attributable configuration, publication, selection and override history |

Tenant-owned records must be stored in the tenant's database. Use stable identifiers and foreign-key or equivalent integrity rules within that tenant database. Do not create cross-tenant foreign keys or a global tariff table that can be queried by tenant runtime identities.

### 3.8 Illustrative configuration (not a default)

A hospital could configure a tenant default tariff, then define a branch-specific evening rule for a particular service, active only on selected weekdays and within a configured local-time window. The same service at another branch may use the tenant default. A manual selection mode may expose only eligible active tariff options to staff with the required permission.

Any example rates, time windows, branch names or roles used in UI demos and tests must be clearly synthetic. They must not become seeded production prices or universal defaults.

## 4. Discounts, concessions and adjustments

Discounts are separate from tariff selection and must be applied as an explicit, traceable adjustment after the eligible base tariff has been determined.

The configuration model should support:
- Fixed-amount and percentage discounts.
- Service-, department-, branch-, patient-category- and payer-specific eligibility.
- Configurable limits and approval tiers.
- Effective dates, usage limits and stacking/combination rules.
- Mandatory reason codes and optional explanatory notes.
- Requester, approver, timestamps and policy version.
- Rejection, cancellation and reversal history.

No universal percentage thresholds or approval hierarchy are hardcoded. Each hospital configures its own authority matrix. The system enforces separation of duties according to that matrix, including prevention of self-approval where required.

The evaluator must prevent discount stacking or splitting from bypassing configured limits. A non-zero concession must have an attributable reason and policy decision. Negative payable amounts are not allowed; excess value must use an explicit credit/refund process.

Keep these concepts distinct:
- Discretionary discount/concession.
- Contractual payer/TPA adjustment.
- Scheme or package pricing.
- Tax treatment.
- Refund, credit note and reversal.

They have different financial, audit and potentially tax consequences and must not be represented as one generic discount field.

A discount requested after payment must create the appropriate adjustment, credit or refund workflow. It must never rewrite or delete the original receipt.

## 5. Tax, rounding and final payable

Pricing evaluation must preserve separate amounts for:
- Base/gross tariff amount.
- Approved discount or concession.
- Contractual adjustment, where applicable.
- Taxable value and applicable tax components.
- Tax amount.
- Net payable.
- Currency and rounding policy.

Tax treatment must be determined from the applicable service/item and current legal/tax configuration, with qualified review. Do not assume all hospital services, medicines or supplies have identical GST treatment. Tax configuration is not a substitute for tax advice.

The system must record the tax rule/version and calculation inputs used for each issued financial document. Rounding must be deterministic and documented; it must not vary between UI, API, invoice and receipt calculations.

## 6. Pricing lifecycle and snapshots

A typical pricing lifecycle is:
1. Resolve authenticated tenant, branch and service context.
2. Determine the configured pricing timestamp and timezone.
3. Load the applicable published policy versions.
4. Evaluate eligible tariff rules and precedence.
5. Apply the configured selection mode.
6. Evaluate discounts/concessions and required approvals.
7. Apply the applicable tax and rounding rules.
8. Return an itemized quote with matched-rule explanations and policy references.
9. On the relevant financial commitment event, persist an immutable price snapshot.
10. Link subsequent invoice, payment, refund, credit and reconciliation records to that snapshot.

A snapshot should contain enough information to reproduce and explain the calculation without depending on mutable current configuration: source tariff/version, matched rule, service context, quantity/unit, pricing timestamp/timezone, gross amount, adjustment details, tax details, net amount, currency, rounding method and relevant actor/approval/audit references.

Quote expiry and repricing behavior must be configurable by workflow where appropriate. Expired quotes must be explicitly refreshed; the system must show any price difference before commitment.

A policy edit must not alter a previously committed snapshot. A permitted correction creates a new versioned adjustment with actor, reason and approval lineage.

## 7. Payment gates and workflow integration

OPD, diagnostics and other workflows consume the shared pricing result and shared financial state. They must not calculate a separate amount or infer payment eligibility from the existence of any payment against a patient or unrelated invoice.

A workflow gate must reference the exact charge/invoice/order obligation to which the payment applies and calculate outstanding payable after approved discounts and applicable adjustments.

The payment-gate policy itself remains configurable and requires explicit hospital/product-owner approval. Configuration may eventually distinguish full payment, deposit, partial payment, verified payer authorization, credit terms or an authorized exception. These options are capabilities to evaluate, not pre-approved pilot policy.

The gate must record:
- The obligation being checked.
- Amount due, amount settled and outstanding amount.
- Which payment/authorization states qualify under the configured policy.
- Policy version and decision timestamp.
- Any override, approver and reason.

Do not implement an assumed universal rule such as 100% prepayment for every OPD or laboratory workflow until the owner and pilot hospital approve it.

## 8. Permissions and governance

Pricing permissions must be granular and tenant/branch scoped. Candidate capabilities include:
- View tariff configuration.
- Create/edit draft tariff.
- Submit tariff for approval.
- Approve and publish tariff.
- Select a manual tariff.
- Request a discount.
- Approve a discount.
- Override a quote.
- View pricing audit/history.
- Configure tax and payer rules.

The hospital maps these capabilities to its own roles and approval structure. The product may provide safe permission primitives and sensible setup guidance, but must not assume one universal hospital hierarchy.

Material changes require audit events. The audit trail must identify actor/workload, tenant, branch, action, before/after policy versions or references, timestamp, reason, approval and outcome. Audit integrity must meet the platform's tamper-evident audit requirements.

## 9. Failure behavior and safety

- Missing or conflicting tariff: block finalization and present a clear configuration error; do not silently charge zero or a guessed rate.
- Pricing service unavailable: do not bypass financial controls. Any downtime/manual billing process must be explicitly approved, bounded, numbered, reconciled and audited.
- Stale frontend quote: require server-side revalidation before commitment.
- Concurrent policy publication: use versioned reads/optimistic concurrency so one transaction cannot combine incompatible policy versions.
- Unauthorized override: reject and audit the attempt.
- Cross-tenant or wrong-branch context: reject; never fall back to a global tariff.
- Duplicate requests: use idempotency for financial commitment and adjustment operations.
- Rounding or tax mismatch: fail closed for finalization and surface a reconciliation error.
- Historical invoice review: use the stored snapshot, not current tariff rules.

## 10. First-pilot scope recommendation

Keep the first release operationally small while preserving the shared architecture:
- Tenant default tariff with optional branch, department and service overrides.
- Effective dates and configurable time windows.
- Automatic selection as the normal path.
- Manual selection or override only where explicitly enabled and permissioned.
- Basic fixed/percentage concessions with configurable approval authority and mandatory reasons.
- Tax configuration reviewed for the pilot's actual services/items.
- Immutable price snapshots and audit history.
- Integration with the approved payment-gate policy.

Defer advanced promotion campaigns, complex rule scripting, dynamic demand pricing, elaborate loyalty programs and broad automated payer-contract adjudication unless the pilot hospital explicitly requires them.

## 11. Acceptance criteria before implementation

The detailed contract and test plan must prove:
1. Two tenants can configure different tariffs for the same service without cross-tenant visibility or leakage.
2. Tenant defaults and branch/department/service overrides resolve according to documented precedence.
3. Automatic, manual and authorized-override modes enforce the same eligibility and authorization rules.
4. Time windows work at exact start/end boundaries and across midnight.
5. Weekday, weekend, holiday, effective-date and timezone cases are deterministic.
6. Overlapping or ambiguous rules are rejected or explicitly resolved before publication.
7. A service uses only its configured pricing timestamp basis.
8. Unauthorized manual selection, discount approval and tariff publication are rejected.
9. Discount stacking, limits, self-approval and separation-of-duties policies are enforced.
10. Tax and rounding calculations are identical across quote, invoice and API.
11. A published tariff change does not mutate an existing committed snapshot.
12. Post-payment adjustments preserve the original receipt and create traceable entries.
13. Stale quotes, duplicate requests, concurrent publication and pricing-service failures are safely handled.
14. Payment gates check the correct obligation and outstanding amount, not unrelated patient-level payment history.
15. All important decisions can be explained from persisted policy versions and audit history.

## 12. Decisions still required

These are hospital/product policy decisions, not values developers should invent:
- Which workflows/services are in the first pilot and their pricing timestamp basis.
- Whether each service uses automatic-only, manual or automatic-with-override selection.
- Who may create, approve and publish tariffs.
- Discount request/approval authority and separation-of-duties limits.
- Whether discounts can be combined with packages, payer contracts or other concessions.
- Pilot tariff values, time windows, holiday calendar and branch/department differences.
- Tax treatment and rounding policy reviewed for actual pilot services/items.
- OPD, laboratory and other payment/deposit/credit/authorization gates.
- Quote expiry and repricing rules for each workflow.
- Whether manual downtime billing is permitted and how it is reconciled.

Until these are approved, implementation must use policy abstractions and tests with clearly labelled synthetic examples; it must not promote illustrative values into defaults or production rules.
