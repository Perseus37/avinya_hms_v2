# Product Charter

**Version:** 1.0.0 | **Status:** Approved direction; detailed workflows require hospital validation.

## Mission
Avinya HMS is a secure, reliable and maintainable hospital management system for core patient, clinical, diagnostic, pharmacy and financial workflows, with appropriate access controls, traceability and operational resilience.

## First-release goal
Deliver a controlled pilot for **one small hospital**. Validate agreed real operational workflows in a bounded environment; do not claim readiness for a large hospital group or every jurisdiction.

### Success means
- Agreed hospital workflows complete correctly end to end.
- Tenant and branch boundaries are enforced and tested.
- Clinical and financial transitions are correct, traceable and recoverable.
- Patient information access is authorized, purpose-appropriate and auditable.
- Database and required attachments can be restored in a rehearsed drill.
- Staff training, support and downtime procedures exist.
- Known limitations have owners and accountable dispositions.
- Rollback, containment and incident ownership are defined.

### Success does not mean
- Every enterprise feature is implemented.
- NABH, JCI, ABDM, HIPAA or other certification is achieved.
- Every external integration is production-conformant.
- Broad multi-hospital commercial rollout is authorized.
- Green CI alone proves clinical, security or regulatory readiness.

## Product principles
1. Patient safety first.
2. Privacy by design and minimum necessary access.
3. Tenant isolation by construction.
4. Branch isolation by default.
5. Cross-branch patient IMPORT/PULL is explicit, authorized, provenance-preserving and audited.
6. Financial transactions and stock movements preserve immutable history.
7. Backup is not complete until restore is demonstrated.
8. Prefer a modular monolith over premature microservices.
9. Evidence over assertion.
10. Cost-aware delivery without weakening safety.

## Users and scope
Expected roles must be confirmed with the pilot hospital: reception, doctors, nurses, laboratory, pharmacy, billing, administrators and support. Do not assume a role or permission exists without an approved user story and tests. Patient self-service is out of launch scope unless separately approved.

Expected pilot baseline:
- Tenant and branch setup; staff identity, roles and access.
- Patient registration, identity matching, branch-specific UHID and approved tenant-wide MRN.
- OPD queue, consultation and configured payment gates.
- IPD admission, bed/ward allocation, transfer and discharge.
- Clinical documentation and relevant observations.
- Lab orders, sample/task lifecycle, result entry, independent verification and critical-result communication.
- Pharmacy catalog, stock/batch movements, dispensing and medication-administration controls.
- Billing, receipts, payment methods, partial payments, refunds and reconciliation.
- Essential reports, audit trails, monitoring, backup and restore.

Every workflow needs a hospital-approved process map, permissions, failure paths, acceptance criteria and test evidence.

## Deferred unless required and approved
Patient portal; multi-hospital group operations; multi-region active-active; broad analyzer/HL7 integrations; advanced AI diagnosis; advanced BI; complex TPA automation; data warehouse; microservices.

India is the first market. ABDM/ABHA, NHCX, GST, DPDP and other obligations must be assessed for the actual service and deployment. Do not claim compliance from feature presence. Future US/EU support requires separate residency, legal, security and interoperability decisions.

## Approval
The product owner approves scope, material architecture changes, residual risk acceptance, pilot entry, deployment and release. Clinical, privacy, legal and security approvals must come from qualified accountable reviewers; an AI agent cannot provide them.

## Change history
- 1.0.0 — Initial small-hospital pilot charter.
