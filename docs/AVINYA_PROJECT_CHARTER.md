# Avinya HMS — Project Charter

**Document ID:** AVN-CHARTER-001  
**Version:** 1.0.0  
**Status:** Approved working baseline; scope changes require product-owner approval  
**Last verified:** 2026-12-06  
**Repository:** `Perseus37/avinya_hms_v2`

## 1. Mission

Avinya HMS is a multi-tenant Hospital Management System intended to help hospitals operate clinical, diagnostic, pharmacy, financial and administrative workflows through one dependable platform.

The mission is not to maximize feature count. The mission is to deliver correct, safe, auditable workflows that hospital staff can rely on, with strong tenant isolation and operational recovery.

## 2. Final product direction

The long-term product is an India-first, multi-tenant HMS for independent clinics and hospitals, with a deliberate path to hospital groups and future jurisdictional expansion. It should support:
- clinical and administrative workflows;
- diagnostics and laboratory operations;
- pharmacy and inventory;
- billing, payments and financial reconciliation;
- staff identity, roles and audit;
- tenant and branch administration;
- controlled interoperability and patient-data exchange;
- operational monitoring, backup, restore and support.

Long-term ambition is not permission to implement every advanced feature before the first pilot.

## 3. First-release goal (fixed planning baseline)

| Decision | First-release choice |
|---|---|
| First deployment | One small hospital |
| Commercial objective | One controlled pilot |
| Founder/technical-owner availability | Full-time |
| Delivery strategy | Stabilize existing implementation, remediate release blockers, validate workflows, then pilot |
| Initial operating model | Cost-conscious modular monolith |
| First market | India |
| Production launch | Not authorized by this document |

## 4. Pilot success definition

The pilot is successful only when all of the following are true:
1. The hospital's agreed departments, staff roles and workflows are configured and documented.
2. Patient identity and branch boundaries behave correctly.
3. OPD and agreed IPD workflows complete without bypassing required clinical or payment controls.
4. Lab orders, result entry, verification, critical-result notification and acknowledgment work with traceable failure handling.
5. Pharmacy dispensing and medication administration reconcile with inventory and patient/encounter records.
6. Billing, receipts, refunds and reconciliation preserve financial history and idempotency.
7. Unauthorized cross-tenant and cross-branch access is demonstrably denied.
8. Audit evidence is protected against unauthorized and privileged mutation according to the approved threat model.
9. Backup and restore are exercised on an isolated environment, with agreed RPO/RTO evidence.
10. Monitoring, incident response, support ownership, rollback and staff training are ready.
11. Clinical, hospital operational, privacy/security and product-owner sign-offs are recorded.
12. No unresolved P0 release blocker remains; all P1s are either closed or explicitly accepted as non-pilot-impacting by the authorized reviewers. Clinical safety, tenant isolation, privacy, audit and financial-integrity blockers cannot be waived for convenience.

A successful pilot is not equivalent to enterprise certification, universal regulatory compliance or readiness for a multi-hospital rollout.

## 5. Scope policy

### First-pilot candidate scope
Final department list must be agreed with the pilot hospital. Current candidate scope:
- patient registration, identity, UHID/MRN and demographics;
- OPD registration, queue, consultation and clinical notes;
- basic IPD admission, bed/ward assignment and transfers if used by the hospital;
- lab ordering, sample/result lifecycle, verification and critical alerts;
- pharmacy stock, dispensing, returns and medication administration controls;
- billing, receipts, payment methods, refunds and reconciliation;
- staff access, roles, audit and essential reports;
- tenant/branch administration, backup, monitoring and support operations.

### Explicitly not a prerequisite for the first pilot unless hospital requirements demand it
- patient-facing portal or patient login role;
- multi-hospital commercial onboarding;
- active-active multi-region deployment;
- Kubernetes or microservices;
- advanced AI diagnosis or autonomous clinical decision-making;
- broad payer/TPA automation;
- every possible HL7/analyzer/PACS partner integration;
- advanced enterprise BI and predictive analytics;
- US/EU launch and associated jurisdiction-specific certification.

Deferral is not deletion. Deferred items must be recorded in the backlog with a reason and revisit trigger.

## 6. Product principles

1. Patient safety before workflow speed.
2. Privacy and least privilege by default.
3. Tenant isolation is a security boundary, not a UI filter.
4. Clinical and financial history is traceable; corrections do not erase accountability.
5. No silent cross-branch data sharing.
6. Explicit consent/purpose and authorized access for sensitive operations.
7. Reliable failure handling is part of a workflow, not an optional enhancement.
8. Prefer simple, testable architecture over speculative scale.
9. Evidence over claims.
10. Human clinical judgment remains authoritative; the HMS is not a substitute for clinicians.

## 7. Jurisdiction and compliance posture

India-first design must consider applicable Indian data protection, healthcare, medical-record, GST, ABDM and other obligations relevant to the actual deployment. HIPAA, GDPR, NMC, NABH, JCI, ABDM and similar frameworks must not be described as satisfied merely because a feature or document exists. Applicability, scope and evidence require qualified review.

## 8. Product-owner authority

The product owner approves:
- product scope and priority;
- architecture changes and ADRs;
- risk acceptance and any P1 deferral;
- release, merge and deployment decisions;
- pilot hospital onboarding and go-live;
- budget, external reviewers and third-party services.

AI agents and contributors may recommend but may not make these decisions on the owner's behalf.

## 9. Delivery target

Planning target: approximately 4–7 weeks of focused full-time engineering for a controlled-pilot preparation path, subject to audit consolidation, implementation findings, external reviews and hospital availability. This is an estimate, not a promise or certification date. The project state document is the live record of actual progress.

## 10. Change control

Any change to first-release scope, tenant model, security boundaries, clinical safety invariants, financial ledger semantics or release criteria requires:
- a written proposal;
- impact and risk analysis;
- an ADR or approved scope decision;
- product-owner approval;
- updates to affected requirements, diagrams, tests and project state.
