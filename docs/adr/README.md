# Architecture Decision Records (ADRs)

ADRs are the durable record of why important architecture decisions were made. They survive chat history, staff turnover and AI context resets.

## Status values

- **PROPOSED** — under discussion; not binding.
- **ACCEPTED** — approved by the product owner; binding until superseded.
- **REJECTED** — considered and not adopted.
- **SUPERSEDED** — replaced by a later accepted ADR; retain for history.

## Rules

1. Create an ADR for any change to tenancy, trust boundaries, database topology, identity, branch sharing, clinical/financial invariants, audit, privacy, interoperability architecture, deployment topology or major technology choice.
2. Write the ADR before implementation.
3. Include context, decision, alternatives, consequences, risks, migration/rollback and validation evidence.
4. The product owner must explicitly accept it.
5. Do not edit an accepted ADR to rewrite history. Create a superseding ADR.
6. Link the ADR from architecture docs, affected module docs and PRs.
7. Record implementation status separately from decision status. An accepted design is not proof it is implemented.

## Index

| ADR | Decision | Status |
|---|---|---|
| [ADR-0001](0001-database-per-tenant.md) | Database-per-tenant isolation | ACCEPTED baseline from prior project direction; reaffirmation recorded here |
| [ADR-0002](0002-modular-monolith.md) | Modular monolith and separate control plane | ACCEPTED baseline; implementation must be verified |
| [ADR-0003](0003-branch-and-patient-import-boundaries.md) | Branch isolation and explicit patient import | ACCEPTED product constraint; implementation must be verified |

## Template

Use [ADR_TEMPLATE.md](../templates/ADR_TEMPLATE.md). Number ADRs sequentially and never reuse an identifier.
