# Antigravity Assignment — Frontend Workflow Audit Before Redesign

**Task ID:** UX-AUDIT-001  
**Status:** Ready for owner/agent execution; audit only  
**Repository:** `Perseus37/avinya_hms_v2`  
**Frontend branch:** `ui-redesign/v1`  
**Handbook branch:** `docs/avinya-governance-and-handover-v1`  
**Handbook PR:** #109 — https://github.com/Perseus37/avinya_hms_v2/pull/109  
**Product owner:** Avinya HMS owner  
**Implementer:** Google Antigravity  
**Reviewer:** Product owner; specialist review where clinical, financial, privacy or security decisions arise

## 1. Objective

Audit the existing hospital frontend and produce a workflow-first redesign proposal. Avinya must be organized around actual hospital work, not disconnected CRUD pages. Consolidate related operations into continuous, context-aware journeys, reduce repeated data entry and navigation, and expose only the next permitted actions for the current user and workflow state.

**This assignment authorizes inspection and an audit/design proposal only. It does not authorize broad frontend implementation.** The owner must approve the first vertical slice before coding.

## 2. Mandatory onboarding

Fetch and read the handbook directly from `docs/avinya-governance-and-handover-v1`. At minimum read:

- `AGENTS.md`
- `docs/AVINYA_HANDBOOK/README.md`
- `AI_AGENT_RULES.md`
- `ARCHITECTURE.md`
- `GOVERNANCE.md`
- `DECISIONS.md`
- `WORKFLOW_ARCHITECTURE_AND_UX_SPEC.md`
- `FIELD_VALIDATION_STANDARD.md`
- `CROSS_CUTTING_ENGINEERING_AND_WORKFLOW_STANDARDS.md`
- `PAYMENT_OBLIGATIONS_AND_WORKFLOW_GATES.md`
- `PILOT_FINANCIAL_POLICY_DECISION_REGISTER.md`

Read these from the handbook branch itself. Do not assume PR #109 is merged. Do not merge, cherry-pick, rebase or copy handbook commits into the frontend branch.

## 3. Important frontend branch warning

A repository comparison performed on 2026-12-12 reported `ui-redesign/v1` versus `main` as **207 commits ahead and 77 commits behind**, with merge base `54afb3f33c9647bc10af59f4200c78d69d1ed44f`. The comparison includes backend source, Alembic migrations, tests, deployment/configuration and frontend files.

Therefore, before any work:
- Inspect current branch, exact HEAD SHA, working tree, recent commits, open PRs and CI.
- Do not merge, rebase, reset, force-push or rewrite `ui-redesign/v1`.
- Do not attempt to synchronize it with main as part of this task.
- Do not modify or revert pre-existing backend, migration, tests, CI or deployment changes.
- Preserve all existing work. If frontend-only isolation cannot be demonstrated, stop and report the blocker.
- Keep this task read-only wherever practical. If a proposed report artifact is needed, place it in an owner-approved documentation location and do not edit application code.

## 4. Existing frontend inventory starting point

The inspected frontend is under `hospital-ui`, using React 18, TypeScript, Vite and Tailwind. The current `hospital-ui/src/workspaces` tree includes:

- admin
- adt / inpatient admission
- billing / cashier
- biomedical
- blood bank
- diagnostics
- doctor
- infection control
- nursing
- OPD queue
- overview / hospital admin dashboard
- patient record
- pharmacy
- registration
- surgery
- emergency triage

The source also includes shared layout, auth, patient safety, active-patient context, permissions, hospital configuration, API clients and UI components. This is only a starting inventory: inspect the actual routes, source, role gates, API methods and tests. Do not infer implementation completeness from workspace names.

## 5. Product and workflow requirements

### 5.1 Unified patient intake and service entry

One entry point must identify an existing patient or register a new one, then continue into the selected service pathway without repeating patient data.

- Search possible matches using approved matching rules.
- Populate verified existing details.
- Ambiguous matches require human verification; mobile number alone must not silently identify or merge a clinical record.
- Create a new patient when no reliable match exists.
- Patient identity remains distinct from appointment, encounter, admission, order and service activation.
- A failed payment or abandoned service request must not erase a valid patient registration.
- New and existing patients may enter any enabled pathway; OPD is not mandatory.

Supported entry pathways include OPD appointment/walk-in, emergency, direct IPD admission, diagnostics through an authorized pathway, pharmacy where permitted, procedures and other configured services.

### 5.2 Registration and appointment in one continuous workflow

When appointment is the selected pathway, new-patient registration must flow directly into appointment creation.

For existing patients:
- Populate verified demographics and relevant history.
- Allow revisit/follow-up or new consultation classification.
- Let authorized staff select department, doctor, date/time or walk-in context.
- Show the server-authoritative classification, eligibility explanation and applicable charge.
- Do not assume a free revisit from a user selection.
- Revisit criteria may include the original encounter, doctor, specialty/department, service, encounter status, policy validity window and authorized exceptions.
- Different doctor/specialty classification and price must come from approved hospital policy, not frontend assumptions.
- Appointment and encounter remain distinct. Preserve cancellation, rescheduling, no-show, walk-in and follow-up history.

### 5.3 Configurable diagnostics and payment operating models

Do not assume one universal diagnostics collection flow. The UI must support policy-driven variants:

- Mandatory prepayment.
- No mandatory prepayment.
- Central reception/cashier collection.
- Department-level collection.
- Deposit, partial or full payment requirements where configured.
- Authorized credit/exception pathways.
- Insurance authorization and patient copayment pathways.

Collection location and payment gate are independent configuration dimensions. The configured gate may apply to order acceptance, sample collection, processing, verification or result release. Do not collapse these into one generic “diagnostics paid” status.

Show pending reason, exact next action and collection location. A request/estimate may exist while pending, but department work must not activate until the backend-authoritative policy permits it.

### 5.4 Direct admission and emergency

New or existing patients must be able to start direct IPD admission without an OPD detour. Coordinate admission reason/assessment, ward and bed availability, doctor assignment, quote/deposit, insurance/preauthorization and applicable payment or exception requirements.

Emergency pathways must not be obstructed by ordinary financial gates. Urgent exceptions require appropriate clinical governance, authorization and audit.

### 5.5 Insurance

Keep distinct:
- Eligibility.
- Coverage and exclusions.
- Preauthorization.
- Approved amount and validity.
- Patient copayment/deductible/non-covered amount.
- Claim submission and queries.
- Adjudication.
- Actual insurer payment and reconciliation.

Authorization is not a receipt or final insurer settlement.

### 5.6 Connected department workspaces

Design role-oriented workspaces and shared patient/workflow context for reception, doctors, nurses, lab/radiology, pharmacy, IPD/admission, cashier/billing, insurance and administration.

Orders/tasks should route to the relevant department only when activation requirements are satisfied. Durable work queues are the source of pending work; notifications supplement them and are not proof of acknowledgement.

### 5.7 History and corrections

Provide a longitudinal patient timeline with permission-aware access to appointments, encounters, clinical notes, diagnoses, allergies, prescriptions, investigations/results, admissions/transfers/discharges, procedures and financial references.

Do not overwrite finalized clinical or financial records. Corrections must preserve original values, actor, timestamp, reason and provenance.

### 5.8 Universal field validation

For every field, document applicable:
- Meaning and data type.
- Required/optional/conditional status.
- Format and normalization.
- Min/max length or value.
- Precision/scale and units.
- Allowed values/vocabulary.
- Uniqueness scope.
- Editability/immutability.
- Permissions and sensitivity.
- Cross-field and workflow constraints.
- Clear validation messages.

Validation must be consistent across frontend, API, domain and database. Support Unicode/regional names and Indian formats. Frontend validation is not a security boundary.

### 5.9 Cross-cutting behavior

Include draft/resume, interruption recovery, idempotency, duplicate prevention, concurrency/conflict handling, durable notifications, critical alert acknowledgement/escalation, role-aware actions, privacy/consent, secure document access, audit, accessibility, desktop/tablet usability, localization, explicit offline boundaries, and clear loading/empty/error/blocked/pending/retry states.

## 6. Architecture boundaries

- Database-per-tenant is approved. One clinic is one tenant; branch isolation is default.
- Cross-branch patient IMPORT/PULL must be explicit, authorized, provenance-preserving and audited.
- Do not silently merge identities or copy clinical history across branches.
- Patient, appointment, encounter, admission, order, prescription, invoice, payment obligation, payment attempt, receipt, allocation and result are distinct records.
- Pricing owns tariff evaluation and immutable price snapshots. Billing is the single patient-financial authority. Insurance/RCM owns payer authorization and claims. Clinical domains own clinical decisions and records.
- Frontend must never independently decide identity, revisit eligibility, tariff, discount approval, payment settlement, clinical completion or service-gate satisfaction.
- Hospital policies must be configurable, scoped and versioned. Do not hardcode tariffs, revisit windows, discounts, payment thresholds or approval hierarchies.
- Do not invent API behavior, fake success, or imply a backend capability exists without verifying the contract and implementation.

## 7. Required audit deliverables — before implementation

Produce a reviewable report containing:

1. **Current frontend inventory:** routes, pages, workspaces, components, role visibility, navigation, API client methods, validation patterns and tests.
2. **Current-versus-target workflow matrix:** current steps/screens, navigation hops, repeated data entry, redundant operations, missing transitions, exception gaps, API dependencies and risks.
3. **Unified workflow specifications:** actors, entry points, required data, conditional decisions, state transitions, handoffs, exceptions, cancellations, retries and completion criteria.
4. **Navigation/workspace proposal:** role-oriented workspaces, shared patient context, task queues and clear next actions.
5. **Field validation audit:** representative field catalogue by domain, missing limits, inconsistent rules and backend contract gaps.
6. **API dependency matrix:** existing endpoint/client method, verified behavior, missing capability, authoritative domain owner and whether backend work would be required.
7. **Representative patient intake/appointment design:** one continuous flow covering new patient, existing revisit, existing new consultation, walk-in, direct admission and service request, including identity ambiguity handling.
8. **Diagnostics policy examples:** strict prepayment, no-prepayment, centralized billing, department cashier and insured patient/copayment; show request/confirmation/activation distinctions.
9. **Phased implementation plan:** dependencies, risks, estimates, acceptance criteria and first vertical slice.
10. **Evidence:** source paths, relevant tests and exact commands/results. Synthetic data only. Screenshots or prototype may be included if useful; do not use real patient data.

Explicitly label each finding as observed in code, documented target, inferred gap or unresolved decision. A page/mock does not prove backend workflow support.

## 8. First implementation slice — requires owner approval

Recommend unified patient intake + appointment as the first representative vertical slice. Before coding, present route/component plan, API dependencies, field validation catalogue, state/exception paths and test scenarios. Wait for explicit owner approval.

No broad redesign or implementation is authorized by this assignment.

## 9. Scope restrictions

- Audit and propose only.
- Do not edit backend source, migrations, financial/clinical business rules, auth/tenant architecture, CI or deployment.
- Do not merge, deploy, publish, push to main or rewrite shared history.
- Do not alter or close PR #109.
- Use synthetic/de-identified data only.
- Do not weaken tests or introduce fake API outcomes.
- If scope expands or branch safety is unclear, stop and ask the owner.

## 10. Acceptance criteria

The audit is accepted only if it is grounded in inspected source/tests, avoids duplicate findings, accounts for branch divergence and protects pre-existing work, maps complete patient journeys and department handoffs, demonstrates configurable payment/insurance cases, includes field validation standards, separates frontend UX from backend contract gaps, and provides actionable phased recommendations.

## 11. Handover format

State:
- Branch and exact HEAD SHA.
- Files inspected and any files changed.
- Findings grouped by severity/root cause.
- Current-versus-target workflow matrix.
- API gaps and unresolved owner/domain decisions.
- Exact test commands and results; tests not run.
- Risks and next owner decision.

Do not claim completion, security, compliance or production readiness without defined evidence and scope.

**The product owner is the final approver. No implementation beyond the explicitly approved first slice is authorized.**
