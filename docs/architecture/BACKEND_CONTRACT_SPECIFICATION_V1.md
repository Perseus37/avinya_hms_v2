# Backend Contract Specification v1.0

**Status:** Owner-approved specification; implementation not authorized by this document alone  
**Scope:** DEP-02 through DEP-07  
**Repository:** `Perseus37/avinya_hms_v2`  
**Branch:** `docs/backend-contract-spec-v1`  
**Audience:** Backend, frontend, QA, security and hospital product stakeholders

This document defines the intended backend contracts and acceptance criteria for the Unified Intake and Patient 360 workstream. Endpoint paths and payloads below are proposals unless explicitly marked as existing. They must be reconciled against the current implementation before coding.

## 0.1 API route exposure and compatibility convention

The current application registers the domain routers on both the root ASGI app and the versioned `v1_app`, then mounts `v1_app` at `/v1`. Therefore, current router paths are exposed in both forms: `/api/...` and `/v1/api/...`. In this document, proposed paths use the router-local `/api/...` form; this does not mean the `/v1` mount should be added to each router prefix. Before implementation, inspect actual router registration and preserve the existing compatibility surface unless a separately approved API-versioning decision changes it. New clients should use the versioned `/v1/api/...` surface; legacy callers on `/api/...` must not be broken as part of DEP-02–07.

## 0.2 Source-reconciled baseline notes

The following are verified against the current `main` branch and are baseline facts, not proposed future behavior:

- Patient create, update and response schemas currently represent `date_of_birth` as a Python `datetime`. Moving to date-only DOB is a deliberate contract and persistence migration; implementation must define legacy timestamp interpretation, data migration, request/response compatibility, validation and rollback before changing the field. Do not silently truncate timestamps or shift dates through timezone conversion.
- The current hospital policy router is mounted at `/api/admin/policies` (also exposed under `/v1/api/admin/policies`) and reads/writes a `HospitalPolicySetting` record. It is not the proposed visit or payment evaluator. The new evaluation contracts must be separate from administrative policy CRUD and must not expose policy mutation to ordinary workflow callers.
- Current `AppointmentCreate` accepts patient, doctor, department, appointment time and reason; it does not carry visit classification, a visit-evaluation reference or encounter linkage. The appointment extension in DEP-07 is therefore a new contract, not a description of current behavior.
- Current admission creation requires an already-active IPD `PatientEncounter`; the caller first creates the encounter and then creates the admission. A direct-IPD workflow means it must not require an OPD appointment. If encounter creation and admission are presented as one user action, the backend must define an atomic orchestration/rollback boundary and idempotent replay semantics for that composite operation.
- Current invoice-payment handling accepts an optional `Idempotency-Key`, uses `transaction_reference` or that key as a receipt reference, and returns an existing receipt when the same invoice/reference is found. It does not implement the full persisted key + canonical payload fingerprint + mismatch-conflict contract defined here. It is a compatibility baseline to strengthen, not a reference implementation that already satisfies DEP-06.


## 1. Architectural invariants

1. **Tenant isolation:** Retain DB-per-tenant. Do not migrate to schema-per-tenant without a separately approved ADR.
2. **Branch isolation:** Records are branch-scoped by default. Cross-branch patient access requires an explicit authorized import/pull workflow with provenance and audit.
3. **Authorization:** Backend authorization is authoritative. Frontend route visibility is not a security boundary. Use effective permission codes, not role-name checks.
4. **Configurable policy:** Hospital administrators configure business policies within protected system constraints. Do not hardcode universal revisit periods, discounts, tariffs or payment gates.
5. **Money:** Use integer minor units (INR paise) for all calculations and persisted monetary values. Never use binary floating point for money.
6. **Policy versioning:** Published policy/tariff versions are immutable. Changes publish a new version with effective dates.
7. **Audit:** Policy decisions, overrides, concessions, payment exceptions, identity corrections and sensitive access must be attributable and tamper-evident.
8. **Idempotency:** Important workflow mutations require server-persisted idempotency. A client key alone is not protection.
9. **Clinical integrity:** Do not merge patient identities automatically or overwrite signed clinical records.
10. **Time:** Evaluate effective windows using explicit timestamps and the hospital/branch timezone. Persist unambiguous timestamps; DOB remains a date-only value.
11. **Compatibility:** Preserve existing contracts for unrelated callers. Use dedicated response/request schemas when extending a shared schema would unintentionally change admin or integration APIs.
12. **No compliance overclaim:** Implementing controls does not itself establish DPDP, ABDM, HIPAA, GDPR or other certification/compliance.

## 2. DEP-02 — Identity, permissions and operational directories

### Objective

Provide least-privilege system role templates and purpose-specific directory access, while allowing authorized hospital administrators to configure local roles.

### Current-source baseline for DEP-02

- The canonical `GRANULAR_PERMISSIONS` catalog already contains `nursing:read`, `nursing:write`, `billing:pay`, `insurance:read` and `insurance:write`. The observed gap is that the seeded `ROLE_NURSE` does not receive the nursing permissions and `ROLE_BILLING` does not receive `billing:pay` or the insurance permissions. Do not add duplicate permission codes before completing a full route-to-catalog reconciliation.
- `RequirePermission` checks exact permission codes and succeeds when the user holds at least one supplied code (OR semantics). Superusers bypass this permission check. New route guards must not rely on frontend role names or implicit aliases.
- The existing `GET /api/admin/departments` endpoint (also exposed under `/v1/api/admin/departments`) requires `mdm:read` OR `iam:read`. It is an administrative directory surface, not a least-privilege OPD scheduling contract. The inspected OPD router has no doctor-directory list endpoint; doctor provisioning exists under the IAM router.
- In the inspected identity models, `DoctorProfile` is linked to `User` and `Department`, while `UserRole` carries an optional `department_id`; neither model has a `branch_id`. Before promising branch-filtered doctor/dept results, implementation must identify the canonical branch-affiliation source used elsewhere in the repository. If none exists for these records, stop and propose the minimum data-model contract rather than silently returning tenant-wide results.
- When a tenant already has users, the current seed path ensures permission definitions exist, makes two narrow additions (`config:write` to `ROLE_ADMIN` and `finance:read` to `ROLE_BILLING`), then returns without creating/updating role templates. Any new role grants for existing tenants therefore need an explicit, reviewed migration/upgrade strategy that preserves local role customizations; do not broaden the seed's automatic permission grants.


### Contract requirements

- Review the permission catalog against every protected endpoint and frontend capability.
- Reconcile endpoint references to permissions that are absent from the canonical catalog. Prefer a consistent canonical permission such as `adt:read` over introducing redundant aliases such as `encounters:read` and `admissions:read`, unless domain boundaries justify them.
- Define sensible starter templates for the pilot roles (Hospital Administrator, Doctor, Reception/Front Desk, Nurse, Lab Technician, Pharmacist, Billing/Cashier and Auditor; add Insurance/TPA Coordinator or ADT Officer only if included in the pilot operating model). Templates are configurable starting points, not a requirement to create every possible role in P0.
- Templates are defaults, not immutable workflow definitions. Seed/upgrades must not silently overwrite hospital-customized role assignments.
- Do not grant broad IAM or MDM permissions merely to enable ordinary operational lookup.

### Proposed directory endpoints

- `GET /api/opd/directory/doctors`
- `GET /api/opd/directory/departments`

These are proposed paths. Final naming must align with router conventions. Responses should expose only scheduling-required fields (stable identifier, display name, department, active status and availability only if backed by a real availability contract). Do not expose administrative user fields.

### Acceptance criteria

1. Seeded role templates are repeatable/idempotent and do not overwrite customized assignments.
2. A receptionist with the intended operational permissions can list permitted doctors/departments without `iam:read` or broad `mdm:read`.
3. Directory endpoints enforce backend permission, tenant and branch scope.
4. Direct API calls by unauthorized users are denied even if frontend navigation is bypassed.
5. Permission revocation is reflected on subsequent authorized requests.
6. Custom roles work without frontend role-name conditionals.
7. Existing endpoint permission references all resolve to canonical permission codes.
8. Tests cover each default role's intended allow/deny matrix and compatibility with existing users.

## 3. DEP-03 — Patient identity, duplicate detection and registration safety

### Objective

Support patient search and safe registration without accidental duplicate creation or silent identity merging.

### Proposed duplicate-check endpoint

`POST /api/patients/duplicate-check`

Proposed input fields: name, date of birth, `is_dob_estimated`, phone, gender and branch context. The final schema must reuse existing canonical patient field names and validation.

The response should return candidate identifiers, privacy-filtered/masked display fields, match reasons and a confidence category. Matching may combine name similarity, DOB/age, phone and gender, but must not automatically merge records. A human must confirm the intended existing record or explicitly proceed with a new registration under the configured policy.

### DOB semantics

- Add `is_dob_estimated: bool` to patient create/read/update contracts.
- DOB is a date, not a timestamp.
- Estimated DOB must remain visibly distinguishable from confirmed DOB.
- Corrections require appropriate authorization and audit history.
- Reject impossible dates and validate any age-derived values consistently.

### Patient-create idempotency

`POST /api/patients` must support persisted `Idempotency-Key` handling.

Required behavior:
- First valid request creates one patient and stores the replayable outcome.
- Same key + same canonical request returns the same logical result.
- Same key + different request returns a conflict.
- Concurrent same-key requests create at most one patient.
- Retry after timeout or process restart does not create a second patient.
- Idempotency persistence and patient creation must be transactionally coordinated.

### Acceptance criteria

1. Standard registration supports duplicate checking before creation.
2. Similarity produces candidates, not automatic merges or unreviewable hard rejections.
3. Candidate data is masked according to permissions and privacy rules.
4. Explicit human selection is recorded; identity merges remain a separate controlled operation.
5. Estimated DOB survives create, read and update.
6. Idempotency is tenant/operation scoped, durable across restarts and concurrency-safe.
7. Patient creation remains branch-scoped; cross-branch import/pull requires explicit authorization, provenance and audit.
8. Tests cover false positives, no-match, multiple candidates, malformed input, privacy denial, key replay, key mismatch and concurrent retries.

## 4. DEP-04 — Visit classification, revisit policy and pricing evaluation

### Objective

Make visit classification, revisit eligibility and consultation quotes backend-authoritative and hospital-configurable.

### Proposed evaluator

`POST /api/policies/evaluate-visit`

The request may identify patient, branch, doctor, department, requested service, evaluation timestamp and an optional caller-intended classification. The backend determines the authoritative classification and eligibility.

The evaluator must consider, where configured and supported:
- Prior appointment and encounter history and their actual statuses.
- Prior doctor, specialty and department.
- Recheck/revisit period.
- Same-doctor and different-doctor rules.
- Department/specialty transfer rules.
- Service and branch scope.
- Effective tariff version and time window.
- Eligible discounts/concessions and stacking rules.
- Required approvals and authorized exceptions.

Proposed classifications: `NEW_CONSULTATION`, `REVISIT`, `FOLLOW_UP`, `WALK_IN`. Classification is distinct from appointment status. A walk-in must not be forced into an appointment-only workflow.

### Evaluation response

Return an evaluation identifier, authoritative classification, eligibility and reason, tariff/policy identifiers and versions, gross amount, discount/concession breakdown, payable amount, currency, validity timestamp and any required approval. All monetary amounts are integer paise. No example amount in this specification is a production tariff.

### Pricing and concessions

Hospital configuration should support service/branch/department scope, effective dates, time windows, weekdays/weekends/holidays, automatic or manual tariff selection, authorized override, approval and versioned publication.

Discount/concession configuration should support eligibility, fixed or percentage calculation, scope, stacking, limits, approval, reason and audit. A concession is not an insurance/TPA adjustment. No universal discount or threshold is assumed.

Published tariff/policy versions and committed quote snapshots are immutable. Manual overrides require permission, reason and audit. Expired evaluations must not be silently reused.

### Acceptance criteria

1. No hardcoded revisit grace period, fee or universal doctor-match rule remains in the authoritative path.
2. Backend determines classification and eligibility from configured policy and source records.
3. Same-doctor, different-doctor and specialty-transfer behavior is configurable.
4. The response contains integer-paise authoritative amounts and policy/tariff version references.
5. Discounts are eligibility- and approval-driven, not automatically universal.
6. Manual price/discount exceptions require appropriate authorization, reason and audit.
7. Effective dates, overnight windows, timezone and holiday boundaries are tested.
8. Evaluation expiry and quote snapshot behavior are deterministic and auditable.
9. Tests cover new, revisit, follow-up, walk-in, ineligible, exception, tariff boundary and discount stacking cases.

## 5. DEP-05 — Payment gates and service activation

### Objective

Allow hospitals to configure payment collection location independently from the stage at which payment is required for service activation.

### Proposed evaluator

`POST /api/policies/evaluate-payment-gate`

The request identifies patient, branch, service, workflow stage and the relevant quote/invoice/obligation. The evaluator reads authoritative current financial and policy state; callers cannot assert settlement by supplying a status.

The response should include decision (allow/block/exception-required), required amount, settled amount, outstanding amount, next action, policy version and reason. Amounts are integer paise.

### Independent configuration dimensions

**Collection location:** Central reception/billing, department cashier, pharmacy cashier, online payment or another configured collection point.

**Payment gate stage:** At booking, check-in, before order confirmation, before sample collection, before service activation, after completion or no mandatory upfront collection.

For example, lab payment may be collected centrally while the activation gate is evaluated before sample collection. These are separate settings.

### Financial invariants

Distinguish payment initiated, authorized, settled, partially settled, deposit received/allocated, insurance preauthorization, insurance settlement and approved exception. Insurance authorization is not settlement. A deposit is not a discount and must be allocated to an exact obligation. Partial payment is permitted only when policy explicitly allows it. The gate must use final payable after approved discounts and must not treat unapproved concessions as reductions.

Emergency exceptions must be backend-authorized, permission-checked, reasoned, attributed and audited, with subsequent review where configured. Frontend code cannot bypass a gate.

### Acceptance criteria

1. Collection point and gate stage can be configured independently.
2. OPD and diagnostics can have different payment policies.
3. Strict prepayment, no mandatory prepayment, central collection and department collection are representable without frontend branching.
4. Service activation is denied when the current applicable gate is unmet.
5. Gate evaluation uses current authoritative settlement and obligation state.
6. Insurance authorization alone does not satisfy a settlement requirement.
7. Deposits are allocated to exact obligations; partial payments obey policy.
8. Emergency exceptions require permission, reason and audit.
9. Policy version, evaluation result and decision reason are traceable.
10. Tests cover concurrent payment/gate evaluation, stale quotes, refunds/reversals, deposits, split payments and exception paths.

## 6. DEP-06 — Cross-domain mutation idempotency

### Objective

Prevent duplicate workflow resources and financial side effects caused by retries, timeouts, refreshes or concurrent requests.

### Initial mutation inventory

- `POST /api/patients`
- `POST /api/opd/appointments`
- `POST /api/adt/encounters`
- `POST /api/adt/admissions`
- `POST /api/diagnostics/orders`
- `POST /api/pharmacy/prescriptions`
- Existing invoice payment mutation (preserve compatibility while replacing its limited reference-based duplicate check with the full persisted idempotency contract).

This is an initial inventory, not a claim that other mutation endpoints do not need protection. Before implementation, inventory all workflow mutations and classify those requiring idempotency.

### Required semantics

- Persist key, operation/route scope, tenant, authenticated principal, canonical request fingerprint, processing state and replayable outcome.
- Same key + same canonical request returns the same logical outcome.
- Same key + different canonical request returns conflict.
- Concurrent requests with the same key execute the mutation at most once.
- Failed transactions must not leave a false successful replay record.
- Define retention, expiry and behavior after expiry.
- Re-check current authentication, authorization, tenant and branch access on every retry; idempotency must not bypass access control.
- Minimize stored payload data; do not unnecessarily persist PHI or secrets in idempotency records.
- Preserve backward compatibility for the existing billing payment contract while tightening it safely.

### Acceptance criteria

1. Concurrent duplicate requests create at most one logical resource/side effect.
2. Replay returns the original logical resource/result.
3. Payload mismatch returns a deterministic conflict.
4. Transaction rollback and crash/recovery behavior are tested.
5. Idempotency keys cannot collide across tenant/operation scopes.
6. Retention and expired-key semantics are documented and tested.
7. Existing billing payment behavior remains backward-compatible while the limited invoice/reference duplicate check is upgraded to durable key + request-fingerprint semantics; tests cover same-key replay, payload mismatch, concurrent retries and no duplicate settlement.
8. Authorization and tenant/branch checks run on replays.

## 7. DEP-07 — Appointment, encounter and patient timeline lineage

### Objective

Keep appointments, encounters and admissions distinct while maintaining a reliable longitudinal patient timeline.

### Appointment contract

Extend the appointment creation contract with visit classification and lineage only after defining requiredness and validation per classification. Candidate fields include:
- `visit_classification`
- `linked_encounter_id`
- `revisit_exception_reason`
- `visit_evaluation_id`

The backend must validate that linked records belong to the same patient and permitted tenant/branch context, and that the referenced visit evaluation is valid and unexpired. New consultations must not link to unrelated encounters. Revisit exceptions require authorization, reason and audit. Walk-ins must have a supported path that does not require a scheduled appointment.

### Domain distinction

An appointment is planned/scheduled care. An encounter is actual care initiated or delivered. An appointment may lead to an encounter; an encounter may also originate from direct admission or another authorized service path. These entities must not be treated as interchangeable.

### Patient timeline

The timeline should return actual source events, not synthetic appointment representations. Supported event types should include appointments, outpatient encounters, inpatient encounters, admissions, transfers, discharges and other domain events when their source contracts are available.

Each item should expose a stable event identifier/type, patient and branch context, linked appointment/encounter/admission identifiers where applicable, timestamp, status and privacy-authorized summary. Timeline ordering must be deterministic and timezone-aware. Preserve provenance and source-domain identity.

### Acceptance criteria

1. Appointment and encounter identifiers remain distinct.
2. Visit classification is persisted and returned.
3. Linked encounter and visit-evaluation references are validated.
4. Direct admission can create correct encounter lineage without a mandatory OPD appointment.
5. Standalone encounters appear as timeline events.
6. Admission, transfer and discharge events have consistent lineage.
7. Timeline ordering and pagination are deterministic.
8. Each event is filtered by tenant, branch, permission and patient privacy scope.
9. Tests cover mixed appointment/encounter/admission histories and invalid cross-patient or cross-branch links.

## 8. Cross-cutting test and release gates

A dependency is not complete merely because an endpoint returns success. Every implementation must provide evidence for:

- Tenant isolation and cross-tenant denial.
- Branch isolation and authorized patient import/pull.
- Permission allow/deny/revocation behavior.
- Schema validation and boundary cases.
- Concurrency and transaction rollback.
- Idempotency replay, mismatch and recovery.
- Financial arithmetic in paise, discounts, deposits, partial payment, refunds and reconciliation.
- Policy effective dates, timezones, versioning and override authorization.
- Audit actor, reason, timestamp and tamper-evident event.
- PostgreSQL integration and migration parity.
- Existing API caller compatibility.
- Documentation and dependency-register updates.

Required test layers: unit/domain tests, API tests, PostgreSQL integration tests, concurrency tests where relevant, and regression tests for existing callers. CI must execute the relevant suites on the supported runtime.

## 9. Proposed implementation sequence

1. **DEP-02:** permission catalog reconciliation, role templates and least-privilege directories.
2. **DEP-03 + patient-create DEP-06:** patient identity/duplicate-check/DOB/idempotency foundation.
3. **DEP-04 + DEP-07:** visit evaluation, appointment classification and encounter/timeline lineage.
4. **DEP-05:** payment gate evaluation and service activation policy.
5. **Remaining DEP-06:** appointment, encounter, admission, diagnostics and pharmacy mutation idempotency.
6. **Integrated validation:** end-to-end contract, security, financial, concurrency and compatibility tests.

Do not split these into unrelated micro-PRs. Use focused work packages with explicit review gates and avoid repeated CI runs on every small documentation adjustment.

## 10. Explicitly out of scope

- DEP-08 clinical addendum and ER worklist.
- DEP-09 operational projections and service-specific APIs.
- DEP-10 ancillary services and document integrations.
- Frontend Stage 2 implementation.
- Production deployment.
- Merging frontend or DEP-01 branches.
- DB-per-tenant architecture changes.
- Any compliance/certification claim.

## 11. Decisions to confirm during implementation planning

The approved design direction is a configurable policy hierarchy: hospital-wide defaults with optional branch, department, service and doctor overrides. Before implementation, define a deterministic precedence algorithm, conflict handling and authorization boundaries. A recommended starting precedence is:

**doctor + service + branch → doctor + service → department + service + branch → department + service → service + branch → service → branch → hospital default**

This is a proposal, not a fixed rule. The final hierarchy must be validated against real hospital operations and must not permit a lower-level configuration to weaken protected system controls.

Other policy choices (revisit period, same/different doctor eligibility, discounts, partial payments, collection points, gate stages and emergency exception review) remain hospital-configurable rather than universal constants.
