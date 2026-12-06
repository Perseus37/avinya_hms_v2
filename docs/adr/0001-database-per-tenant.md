# ADR-0001: Database-per-tenant isolation

- **Status:** ACCEPTED
- **Decision date:** 2026-12-06 (reaffirmation in this governance set; original user direction predates this record)
- **Decision owner:** Product owner
- **Scope:** Tenant data persistence and runtime database access

## Context

Avinya HMS serves multiple clinics/hospitals. Patient, clinical, diagnostic, pharmacy and financial records require strong tenant isolation. The project previously explored schema-per-tenant, but the product owner explicitly preferred database-per-tenant and objected to unapproved schema-per-tenant changes.

## Decision

Use **one dedicated PostgreSQL database per tenant**, plus a separate control-plane database. This is the selected architecture. Schema-per-tenant is not an acceptable silent substitution.

## Required properties

- Dedicated database per tenant.
- Dedicated least-privilege runtime identity per tenant, or an equivalently strong, independently verified credential boundary.
- Separate control-plane DB identity.
- Trusted server-side tenant routing; no arbitrary caller-selected DB.
- No cross-tenant DB sessions from tenant workloads.
- Explicit provisioning, rotation, suspension, revocation, restore and deprovision lifecycle.
- Connection pool draining and effective revocation semantics.
- Automated negative tests proving tenant A cannot read/write tenant B and tenant workloads cannot access control-plane data.
- Independent verification of effective PostgreSQL grants and runtime identities.

## Alternatives considered

- Shared database with tenant discriminator: rejected because it does not match the required isolation boundary.
- Schema-per-tenant: rejected as the selected direction; would require an explicit superseding ADR and product-owner approval.
- Separate database clusters per tenant: potentially stronger isolation but higher operational cost; not required as the baseline unless risk/scale/contract demands it.

## Consequences

Positive:
- Clear tenant data boundary and per-tenant backup/restore lifecycle.
- Tenant-specific database credentials and access policy can be independently managed.
- Reduces blast radius when combined with least privilege and independent workload identity.

Costs and risks:
- More database provisioning, connection pool and migration orchestration complexity.
- Requires robust fleet operations, backup/key management and observability.
- Database separation alone does not prove isolation if credentials, network paths or application routing are shared.

## Validation required

This ADR is an architectural decision, not an implementation claim. Validate:
- actual tenant DB inventory and Alembic migration parity;
- effective database roles/grants;
- runtime connection routing and pool lifecycle;
- tenant A/B negative access tests;
- control-plane separation;
- restore and credential rotation behavior;
- raw SQL and privileged access threat model.

## Change process

Only a new ADR explicitly approved by the product owner may supersede this decision. No agent may convert to schema-per-tenant or shared-table tenancy as a refactor.
