# Hospital Workflow Architecture and UX Specification

**Document version:** 0.1.0  
**Status:** Proposed product/workflow baseline; pilot-hospital validation and owner approval required.  
**Scope:** Cross-module workflow and frontend experience for the first small-hospital pilot.  
**Authority:** Read with PRODUCT_CHARTER.md, ARCHITECTURE.md, PRICING_AND_TARIFFS.md, PAYMENT_OBLIGATIONS_AND_WORKFLOW_GATES.md and PILOT_FINANCIAL_POLICY_DECISION_REGISTER.md.

## 1. Purpose and design principle

Avinya is designed around the work a hospital performs, not around database tables or isolated CRUD modules.

**Core UX principle:** one task entry point, reuse verified context, automatically classify when safe, ask only for missing information or a human decision, and guide the user through the next permitted action.

Consolidate related operations into continuous task-oriented workspaces. Do not create unnecessary screens or require repeated navigation. Do not turn every workflow into one oversized form: use progressive disclosure, contextual panels, tabs and role-specific actions.

This document defines a target design. It does not prove that current code implements it or approve clinical, financial, legal or hospital-specific policies.

## 2. Non-negotiable boundaries

- Patient, appointment, encounter, admission, order, prescription, invoice, obligation, payment attempt, receipt, allocation and result are distinct domain records.
- Patient identity is independent of appointment, admission or service activation. A failed payment must never erase or prevent retaining a valid patient registration.
- A tenant is one clinic and uses a separate PostgreSQL database. A tenant may have branches; branch data is isolated by default.
- UHID is branch-specific. MRN may be tenant-wide as approved. Cross-branch patient IMPORT/PULL is explicit, authorized, provenance-preserving and audited.
- Never silently merge patient identities or copy clinical history across branches.
- Clinical domains own clinical decisions and records; operational domains own work execution; Pricing owns tariff evaluation and immutable price snapshots; Billing remains the single patient financial authority; payer workflows own authorization and claims.
- Payment authorization is not a receipt. A deposit is not a discount. A payment attempt is not a confirmed receipt.
- Frontend state never proves identity, authorization, clinical completion, payment settlement or service-gate satisfaction.
- Emergency care must have clinically governed urgent pathways and documented exceptions; financial policy must not obstruct necessary emergency treatment.
- Hospital configuration is versioned and scoped. No hospital-specific tariffs, revisit windows, payment thresholds, discount limits or approval hierarchies are hardcoded.

## 3. Unified patient intake and service entry

### 3.1 One patient identification and intake capability

Provide a unified **Register Patient / Start Service** entry point. Staff should not have to choose between separate "new patient", "search patient" and "book existing patient" applications.

1. Capture the minimum configured identity details.
2. Search for possible existing matches using approved matching rules.
3. Where a reliable match is established, display the existing verified profile and populate known details.
4. Where no match exists, collect required registration details and create the patient.
5. Where multiple or ambiguous matches exist, stop automatic selection and request verification/review; do not merge.
6. Continue in the same workflow to the requested service entry.

Mobile number alone is not sufficient proof to merge records or select a clinically consequential identity. Support corrected contact details and identity verification. Preserve source and verification provenance.

### 3.2 Patient entry pathways

A new or existing patient may enter through any enabled pathway; OPD is not a mandatory prerequisite.

- OPD consultation / appointment / walk-in.
- Direct IPD admission.
- Emergency.
- Diagnostics requested by an authorized clinician or permitted external referral pathway.
- Pharmacy sale/dispensing where permitted.
- Procedure or other configured service.
- Referral or other hospital-approved entry point.

The selected pathway determines the required clinical/operational information and next actions. Patient registration is not the same event as appointment booking, admission confirmation or service activation.

### 3.3 Unified appointment creation

Patient registration and appointment creation are one continuous user journey. On new-patient creation, proceed directly to appointment details when appointment is the selected pathway. For an existing patient, populate verified details and allow the user to select revisit/follow-up or new consultation.

Appointment details may include department, doctor, date/time, visit reason, channel (scheduled or walk-in), priority and required supporting information. Only ask for fields relevant to the selected pathway.

Existing-patient classification must be server-authoritative and consider the published hospital policy, relevant previous encounter, doctor/department/service, original encounter status and any configured eligibility criteria. A free revisit is never inferred solely from the user's selection. A different doctor or specialty is not automatically a free revisit; the hospital's approved policy determines classification and price.

Create a new appointment and, when the patient actually attends and clinical interaction begins, a distinct encounter. Link revisits to the relevant prior encounter without modifying it. Reschedules, cancellations, no-shows and walk-ins must preserve history.

### 3.4 Unified service request

After patient identification/registration, let authorized staff choose the intended service pathway without repeating patient entry. The service request may be provisional while clinical, scheduling, pricing, payer or payment conditions are resolved.

Do not create an active operational task before its activation requirements are met. Retain a safe pending request/quote where policy allows. A patient record remains valid even if the service request is abandoned or payment fails.

## 4. Workflow lifecycle and task coordination

Use a common conceptual lifecycle, mapped to domain-specific state machines rather than imposing one generic status column:

- Draft: editable work not yet submitted.
- Requested: submitted intent awaiting evaluation or action.
- Pending information/approval/payment/authorization: a specific dependency remains.
- Confirmed: required confirmation conditions are met.
- Activated/queued: the responsible department may perform the work.
- In progress: execution has begun.
- Completed: domain-specific completion criteria are met.
- Cancelled/declined/expired: terminal or recoverable outcome with reason and history.
- Corrected/reversed: a new linked event preserves the original record.

A shared task/work-queue capability should coordinate actionable work across departments. A task has a stable identity, source reference, task type, assignee/team/queue, priority, due/escalation policy, status, required capability, timestamps and audit lineage. Work queues must not expose tasks that the department is not permitted to execute.

Task creation and domain state transitions must be durable and idempotent. Notifications supplement queues; they are not the source of truth. Completion of a task must update the owning domain through an authorized command.

## 5. Configurable payment collection and service activation

Hospitals have different operating models. Avinya must not assume one universal collection location or one universal prepayment rule.

Support policy configuration by tenant, branch, department, service, payer and workflow action, with explicit precedence and versioning. Collection location is independent of the gate rule.

Possible collection locations:
- Central reception / central cashier.
- Department cashier.
- Assigned billing desk.
- Another configured collection point.

Possible timing and gate policies:
- No mandatory prepayment.
- Payment before confirmation.
- Payment before a specified action (for example token issuance, consultation start, sample collection or processing).
- Deposit, partial/minimum amount or full settlement.
- Verified payer authorization for a defined scope where policy accepts it.
- Approved credit terms or authorized exception.

For diagnostics, configure separately whether the gate applies to order acceptance, sample collection, processing, verification or result release. A hospital may collect centrally before lab activation; another may collect at the department; another may allow work without prepayment. Do not collapse these actions into one universal "diagnostics paid" flag.

The gate evaluator must evaluate exact obligations and approved adjustments/allocations for the requested action. It returns an explainable outcome, missing condition, next action and audit reference. The frontend displays the result and routes the patient/staff to the configured collection point.

Insurance is a separate payer pathway. Eligibility is not authorization; authorization is not receipt or final claim settlement. Check payer, scope, validity, approved amount, exclusions, patient share and any required copayment. Only verified in-scope authorization accepted by the effective gate policy can count toward activation. Rejection, pending authorization, expiry and scope changes require explicit pathways.

Emergency and urgent clinical exceptions require clinical governance, authorized actors, reason, audit and post-event reconciliation.

See PAYMENT_OBLIGATIONS_AND_WORKFLOW_GATES.md and FIN-007 through FIN-010. All pilot policy values remain pending until approved.

## 6. End-to-end workflow patterns

### 6.1 OPD

Patient intake/appointment or walk-in -> check-in -> configured queue/token policy -> clinician workspace -> encounter -> diagnosis/notes/orders/prescriptions/referrals -> service-specific gates and departmental tasks -> result review/follow-up/admission/disposition -> encounter completion.

Do not force clinicians to recreate patient data or navigate through separate CRUD pages for each action. Preserve encounter context and clinical history.

### 6.2 Diagnostics (laboratory and radiology)

Authorized request -> quote/committed order composition -> configured gate for the relevant action -> department work queue when activated -> collection/acquisition -> processing -> verification/report -> authorized release -> ordering clinician review and patient communication as permitted.

Lab and radiology share order/task concepts but retain their own workflows. Support package versus component pricing, repeat/recollection, rejected sample, cancellation, urgent work, outsourced service, corrected report and critical-result escalation. A result or verification event must not accidentally create a duplicate charge.

### 6.3 Pharmacy

Prescription/direct-sale request -> pharmacist verification -> stock/batch/expiry validation -> pricing and applicable gate -> payment/authorization according to policy -> dispense/partial dispense/substitution where authorized -> inventory movement and patient history. Returns, refunds, recalls and damaged stock must preserve original sale and batch provenance.

### 6.4 IPD and direct admission

Patient intake -> direct admission request (OPD not required) -> clinical reason/assessment -> ward/bed/doctor selection -> availability and admission checks -> quote/deposit/payer evaluation -> configured admission gate or approved exception -> admission confirmation -> IPD workspace.

Emergency admission must not be blocked by a normal elective prepayment rule. Bed allocation must be concurrency-safe. Admission, transfer, occupancy charge intervals and discharge must have traceable event identities.

### 6.5 Emergency

Emergency intake -> identity capture (unknown identity supported under controlled temporary identity policy) -> triage and immediate clinical care -> clinical assessment/orders -> admission, referral, discharge or other disposition. Identity completion and financial documentation may continue in parallel when clinically necessary. Temporary identity reconciliation must preserve provenance and avoid unsafe automatic merging.

### 6.6 Billing and cashier

Bring together eligible obligations in a role-appropriate financial workspace. Show source service, committed price snapshot, discounts/adjustments, payer split, deposit allocations, confirmed receipts, outstanding balances, payment attempts and next reconciliation action. Central cashier can collect for multiple departments; department cashier can collect within assigned scope. Clinical departments retain ownership of their clinical orders.

Do not generate invoice numbers, receipts, settled statuses or tax determinations in browser-only state. Payment failure/retry must not duplicate charge, receipt or allocation. Corrections use linked adjustments, reversals, refunds and credit notes.

### 6.7 Discharge

Coordinate clinical readiness, nursing/handover, pending results, discharge medication, patient instructions, follow-up and financial review. Clinical discharge readiness and financial clearance are distinct. Hospital policy defines which financial conditions block, require review or allow an authorized exception. Do not imply that payer preauthorization is cash settlement.

### 6.8 Insurance and claims

Eligibility -> preauthorization request -> verified response -> scoped authorization -> patient-share evaluation -> service activation under policy -> claim preparation/submission -> query/adjudication -> payer receipt/reconciliation. Keep each state and evidence distinct; callbacks require authenticated partner identity, signature/trust validation, replay protection and audit.

## 7. Patient longitudinal history

Provide one authorized patient timeline across appointments, encounters, diagnoses, clinical notes, observations, allergies, medication history, orders, results, procedures, admissions, transfers, discharge documents, referrals and financial references.

History must be chronological, filterable and provenance-aware. Clinical and financial records are linked but permissions and ownership remain separate. Distinguish planned appointment from actual encounter, requested order from performed service, preliminary from verified result, and receipt from payer authorization. Corrected records show prior and amended versions with actor, timestamp and reason. Historical records remain available according to access and retention policy.

## 8. Role-oriented workspaces

Design around staff tasks, not database entities. Candidate workspaces (pilot roles must be confirmed with hospital):
- Reception: patient intake, appointments, walk-ins, check-in and payment routing.
- Doctor: queue, patient context, encounter, clinical notes, orders, results and follow-up.
- Nurse: assigned patients, observations, medication administration, care tasks and handover.
- Laboratory: order queue, collection, sample processing, verification and critical-result workflow.
- Radiology: imaging worklist, acquisition, reporting and verification.
- Pharmacy: prescription queue, stock/batch, dispensing and returns.
- Cashier/billing: obligations, estimates, collection, allocation, refund and reconciliation.
- IPD coordinator: admission, bed board, transfers and discharge coordination.
- Administrator: staff/access, master data, workflow and policy configuration, audit and operational oversight.

Navigation is permission-aware and task-oriented. A role sees only authorized patient context and actions. Tenant/branch context is always clear.

## 9. Field and form behavior

Every field follows FIELD_VALIDATION_STANDARD.md. Forms must:
- Reuse verified patient and workflow context.
- Ask only for relevant missing information.
- Explain format, units, limits and whether a field is required.
- Validate at frontend and backend; domain and database enforce invariants.
- Preserve valid input on error and support safe drafts where appropriate.
- Distinguish user-entered, imported, calculated and system-generated values.
- Clearly mark read-only/generated fields.
- Avoid defaulting clinically meaningful values without an approved rule.
- Support Unicode and relevant Indian formats.
- Provide accessible labels, keyboard navigation and clear error summaries.

## 10. Failure, interruption and concurrency paths

Design and test:
- Patient leaves before completion.
- Network interruption during save or payment.
- Provider timeout followed by late callback.
- Duplicate submit, browser refresh and retry.
- Concurrent patient registration/appointment creation.
- Doctor modifies an order while department work has started.
- Sample rejection/recollection and order cancellation.
- Bed or stock contention.
- Payment reversal after service activation.
- Payer authorization expiry or scope reduction.
- Staff reassignment, shift handover and user session expiry.
- Corrected clinical/financial record.
- Notification failure and escalation.

Use idempotency for harmful repeated commands, optimistic concurrency/version checks and transactional domain operations. Do not silently overwrite or auto-retry an irreversible action without safe idempotency.

## 11. UX quality requirements

- Calm, professional, accessible healthcare interface; consistent design system.
- Desktop/tablet first for staff workflows, responsive where appropriate.
- Clear patient and encounter context without excessive repetition.
- Visible workflow status, owner, pending dependency and next permitted action.
- Fast keyboard-friendly common tasks and sensible tab order.
- Search and filtering with safe identity matching.
- Tables support relevant sorting, filtering, pagination and empty/error/loading states.
- Avoid oversized dashboards, decorative charts, modal-heavy journeys and generic CRUD navigation.
- No fake success, fake financial settlement, fabricated patient data or placeholder API behavior in production paths.
- Use synthetic data in design demonstrations and tests.

## 12. Frontend implementation boundary for Antigravity

Antigravity's assigned frontend work remains on ui-redesign/v1 only. It may inspect backend contracts but must not modify backend source, database migrations, financial rules, tenant/auth architecture, CI/deployment or protected branches.

Read the handbook branch directly; do not merge/cherry-pick it into the UX branch merely to access docs. Reuse existing APIs only when verified. Record missing APIs and required backend contracts as gaps; do not invent mock success.

Before broad implementation, deliver:
1. Repository-backed route/module inventory.
2. Current versus target workflow maps and redundant-step findings.
3. Actors, permissions, state transitions and exception paths.
4. Proposed navigation and workspace model.
5. API dependencies and unavailable contracts.
6. Design system and representative intake/OPD workspace prototype.
7. Files to change, risks, test plan and realistic estimate.

Owner reviews the workflow model and representative prototype before the agent expands the redesign.

## 13. Acceptance evidence

Demonstrate end-to-end, using synthetic data and configured policy profiles:
- New patient registration followed by appointment creation in one journey.
- Existing patient revisit and new consultation choices with server-evaluated eligibility.
- Existing patient details auto-populated without unsafe matching.
- Direct IPD admission without an OPD prerequisite.
- Emergency entry without payment obstruction.
- Diagnostics with strict prepayment, no mandatory prepayment, central collection and department collection profiles.
- Insured diagnostics with pending, approved, insufficient and rejected authorization.
- Pharmacy dispense linked to prescription and stock movement.
- Central cashier collection for multiple departments and department cashier collection.
- Failed payment and safe retry without duplicates.
- Cancelled, corrected and interrupted workflows with preserved history.
- Critical result acknowledgement/escalation and notification failure recovery.
- Role/branch/tenant access denials and audit evidence.

Each scenario must state the policy profile, API contract, test evidence and limitations. UI-only simulations are not proof of backend behavior.

## 14. Decisions still required

Hospital/product owner must approve actual pilot pathways, departments, roles, revisit rules, payment gate actions, collection locations, insurance requirements, emergency exceptions, discharge rules, service catalogue, pricing and operational priorities. Use the existing FIN decision register and add workflow decisions there; do not infer policy from these examples.

## 15. Status vocabulary

Report each workflow as: Proposed, Hospital-validated, Contract-approved, Implemented, Tested, Independently-reviewed, Pilot-approved. Do not collapse these into a generic "complete" status.
