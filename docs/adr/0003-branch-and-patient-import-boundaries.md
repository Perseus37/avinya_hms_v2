# ADR-0003: Branch isolation and explicit patient import

- **Status:** ACCEPTED
- **Decision date:** 2026-12-06
- **Decision owner:** Product owner

## Context

A tenant may operate multiple branches. Operational convenience must not create silent access to another branch's patient records. Patient data exchange needs provenance and accountability.

## Decision

- Enforce branch authorization server-side for all branch-owned resources.
- No automatic cross-branch patient visibility, mutation or shared record access.
- A user must explicitly invoke an authorized patient IMPORT/PULL operation.
- Import creates a target-side clone/snapshot with source identity reference, provenance, purpose, actor, timestamp, authorization/consent decision and audit record.
- Target branch changes do not silently mutate the source branch record.
- UHID is branch-specific; MRN is tenant-wide, subject to the canonical identity specification.

## Consequences

- Import must be idempotent and handle retries/partial failure.
- Source and target access must both be authorized.
- Data minimization and consent/purpose rules apply.
- Imported data must clearly identify its source and import time.
- Tests must prove default denial and explicit authorized import behavior.

## Validation

Inspect patient identity models, API routes, background jobs, exports, search and federation paths. Add cross-branch negative tests and provenance/authorization tests. The accepted decision is not proof of implementation.
