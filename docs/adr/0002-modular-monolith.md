# ADR-0002: Modular monolith with separate SaaS control plane

- **Status:** ACCEPTED
- **Decision date:** 2026-12-06
- **Decision owner:** Product owner

## Context

The product needs a broad set of clinical and administrative capabilities but must remain cost-conscious and operationally manageable for a small-hospital pilot. Distributed microservices would add deployment, networking, observability, consistency and staffing costs before they are justified.

## Decision

Use a modular monolith for the hospital application, with clear domain boundaries and a separately composed SaaS control plane for fleet/tenant management. Use asynchronous workers and Redis only where a defined workload requires them. Do not introduce microservices or Kubernetes by default.

## Consequences

- Domain modules own their rules and persistence behavior.
- Shared core code is limited to stable infrastructure primitives.
- Cross-domain contracts must be explicit.
- The control plane must not become an unrestricted clinical-data access layer.
- A future service extraction requires evidence of independent scaling, security boundary, deployment ownership or reliability need, plus an accepted ADR and migration plan.

## Validation

Review imports, DB session boundaries, domain ownership, background task routing, API composition and deployment topology against this intended architecture. This ADR does not certify that all current modules already satisfy the boundaries.
