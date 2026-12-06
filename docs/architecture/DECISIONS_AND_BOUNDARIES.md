# Avinya HMS — Architecture Boundaries & System Map

**Version:** 1.0.0  
**Status:** Architecture baseline; details must be reconciled with source and ADRs  
**Last verified:** 2026-12-06

## 1. Architecture at a glance

Avinya HMS follows a cost-conscious **modular monolith** for hospital application domains, with a separate SaaS control plane for tenant provisioning and fleet-level operations. PostgreSQL is the transactional persistence layer. Redis is used only where the current implementation and operational need justify it.

The following is the intended logical topology, not proof that every production control is implemented or deployed.

```mermaid
flowchart TB
  Staff[Hospital staff and operators] --> Edge[Ingress / TLS / request boundary]
  Edge --> TenantAPI[Hospital API - FastAPI modular monolith]
  Edge --> ControlAPI[SaaS Control Plane API]
  TenantAPI --> Domains[Clinical, diagnostics, pharmacy, finance, admin domains]
  Domains --> TenantDB[(Dedicated PostgreSQL database per tenant)]
  ControlAPI --> CPServices[Provisioning, tenant lifecycle, fleet operations]
  CPServices --> CPDB[(Separate Control Plane PostgreSQL database)]
  TenantAPI --> Audit[Audit and security event services]
  ControlAPI --> Audit
  Audit --> AppendOnly[Database-enforced append-only / tamper-evident store]
  TenantAPI --> Queue[Background jobs / Redis where required]
  Queue --> Workers[Bounded workers]
  Workers --> TenantDB
  TenantAPI --> Files[Encrypted tenant document/object storage]
  ControlAPI --> Ops[Monitoring, backup, restore and release operations]
```

### Trust and data boundaries

- Tenant clinical/financial data belongs to its tenant database and tenant-owned storage namespace.
- Control-plane data is separate and should contain only platform/fleet data needed to operate tenants.
- A control-plane operator is not automatically authorized to read clinical records.
- A tenant's credentials must not be reused as a fleet-wide shared database identity.
- Background jobs must carry authenticated tenant context and must not accept arbitrary caller-selected tenant routing.
- External integrations must be scoped to tenant, purpose, endpoint, credentials and audit trail.

## 2. Tenancy and identity

**Selected model: database-per-tenant.** This is a binding architectural decision unless superseded through an approved ADR.

- One clinic is one tenant.
- Each tenant has a dedicated PostgreSQL database and isolated workload identity/credentials.
- The control plane has its own database and credentials.
- Tenant database routing is resolved from trusted, authenticated server-side tenant context.
- No request may select an arbitrary database by supplying a tenant ID alone.
- Pool lifecycle, credential rotation, suspension, revocation and restore must be designed as security-critical operations.
- A test proving different database names is insufficient; prove effective database role privileges, connection routing and inability to cross-connect.

## 3. Branch and patient identity

- A tenant may contain multiple branches.
- Branch scope is enforced server-side for all branch-owned clinical/operational records.
- No implicit cross-branch patient visibility or mutation.
- Cross-branch patient sharing uses an explicit IMPORT/PULL operation that creates a target-side clone/import with source reference, provenance, purpose, actor, consent/authority, timestamp and audit evidence.
- The source patient record is not silently shared or mutated by target branch actions.
- UHID is branch-specific; MRN is tenant-wide, subject to the canonical identity contract and uniqueness constraints.
- Identity matching must not silently merge patients based only on weak demographic similarity.

## 4. Application module boundaries

The repository's current code organization is the source for actual module inventory. The intended domain groupings include:
- identity, patient administration and registration;
- OPD, encounters and clinical documentation;
- IPD, admissions, transfers, beds and discharge;
- orders, diagnostics, laboratory and results;
- pharmacy, medication, dispensing and inventory;
- billing, payments, refunds, procurement and finance;
- staff, roles, scheduling and administration;
- interoperability and patient-data exchange;
- SaaS control plane, tenant provisioning and lifecycle;
- audit, privacy, security and operational infrastructure.

A module owns its domain rules and persistence behavior. Shared core code should provide infrastructure primitives, not become a dumping ground for cross-domain business logic.

## 5. Data architecture

- PostgreSQL is the operational relational source of truth for transactional workflows.
- FHIR is an interoperability representation/contract, not a reason to weaken relational constraints or make every operation an unbounded JSON document.
- Use explicit transactions and constraints for financial, inventory, admission and clinical state transitions.
- Use append-only events/revisions where history and correction lineage matter.
- Document data ownership, retention, classification, encryption and export paths.
- Attachments and documents require tenant isolation, integrity, backup and restore coverage equivalent to database records.

## 6. Security and privacy boundaries

- Authentication identifies the actor; authorization decides what the actor may do.
- Tenant and branch scope must be established by trusted server-side policy.
- Least privilege applies to staff, operators, services, jobs, database roles and integrations.
- Privacy/consent decisions must cover relevant reads, writes, exports, jobs, APIs and integrations, not only UI entry points.
- Audit must record meaningful actor, subject, purpose, tenant/branch, action, time and outcome without leaking unnecessary sensitive content.
- ORM hooks alone are not a sufficient immutability boundary against raw SQL or privileged database users.
- Backup encryption and key recovery are part of availability and confidentiality.
- Break-glass access requires explicit policy, reason, time limit, alerting, audit and retrospective review.

## 7. Clinical and financial invariants

Clinical:
- Explicit state transitions and verification.
- Result corrections preserve old/new versions, correction reason, actor, timestamps and version-specific verification.
- Critical results require durable delivery, acknowledgment, escalation and failed-delivery handling.
- Medication administration must reconcile with a valid medication order and inventory/dispense lifecycle.
- Clinical history is not silently hard-deleted when it has downstream or legal significance.

Financial:
- Receipts and ledger entries are not deleted to represent reversal; use immutable reversal/adjustment entries.
- Payment and webhook operations are idempotent.
- Partial payments, refunds, split tenders, tax and reconciliation have explicit states and transaction boundaries.
- Stock issue, return and dispense counters must reconcile with inventory movement records.

## 8. Deployment and operations

- Prefer the simplest deployment that meets the pilot's verified availability and recovery requirements.
- A single-host Compose deployment is not high availability by itself.
- Monitoring must cover application health, DB health, backup freshness, restore outcomes, queue backlog, failed integrations and critical alert delivery.
- Backup success is not proven until restore is tested and data integrity checked.
- Deployment, rollback and recovery must be repeatable and documented.
- Do not introduce Kubernetes or microservices without an approved ADR, operational owner and cost/benefit analysis.

## 9. Mermaid sequence: explicit patient import

```mermaid
sequenceDiagram
  actor User as Authorized staff
  participant Source as Source branch/tenant
  participant Policy as Authorization and consent policy
  participant Target as Target branch/tenant
  participant Audit as Audit service
  User->>Policy: Request patient import with purpose
  Policy->>Source: Verify source access and permitted fields
  Policy->>Target: Verify target authority and branch scope
  Policy-->>User: Allow or deny with decision reference
  User->>Target: Confirm explicit import
  Target->>Source: Read permitted source snapshot
  Target->>Target: Create target-side patient clone
  Target->>Audit: Record source, target, actor, purpose, fields and provenance
  Audit-->>User: Return auditable import reference
```

## 10. Source-of-truth hierarchy

When documentation conflicts:
1. Product owner-approved charter and accepted ADRs govern intent.
2. Current source code, migrations and tests show actual implementation.
3. Current audit reports record verified gaps.
4. Architecture and module docs explain intended design.
5. Historical reports and old PR descriptions are context only.

If intent and implementation differ, record the gap; do not silently edit one to make them appear aligned.

## 11. Existing documentation reconciliation warning

The repository contains older architecture and enterprise documentation that may include stale repository names, version labels, dates, test counts, certification-style claims or aspirational controls. Those statements must not be repeated as current fact without verification. This document does not automatically supersede every technical detail in existing module specifications; conflicts must be logged and resolved through ADR/documentation reconciliation.
