# Avinya HMS — Versioning & Change Control

**Version:** 1.0.0  
**Last verified:** 2026-12-06

## 1. Version types

Avinya HMS has several independent version streams. Do not use one version number to imply all aspects are aligned.

| Version stream | Format | Purpose |
|---|---|---|
| Product release | SemVer: MAJOR.MINOR.PATCH, optionally prerelease | User-visible product release |
| API contract | Explicit API version (currently route-level versioning such as v1) | Backward compatibility of API clients |
| Database schema | Alembic revision IDs per database domain | Ordered schema migration history |
| Architecture decision | ADR-NNNN plus status | Immutable decision history |
| Governance document | MAJOR.MINOR.PATCH in document metadata | Meaningful policy/document revisions |
| Project state | Dated living snapshot plus commit/PR references | Operational handover, not a product release |

## 2. Product SemVer

- **MAJOR:** incompatible API/data behavior or a release requiring a coordinated breaking migration.
- **MINOR:** backward-compatible product capability.
- **PATCH:** backward-compatible bug/security fix.
- Use prerelease labels such as `0.x.y-alpha.N`, `0.x.y-beta.N` or `1.0.0-rc.N` while validating.
- Do not claim a release is production-ready because a Git tag exists.
- A release tag must point to an approved commit and have a release record with checksums, build provenance, migration notes, known risks and rollback instructions.
- Only the product owner/release owner may authorize publication.

## 3. Document versioning

- Start a new governance document at 1.0.0 when first approved as the working baseline.
- PATCH: clarification, typo, link or evidence correction without changing policy.
- MINOR: additive section, process, requirement or non-breaking scope refinement.
- MAJOR: changed policy, architecture direction, scope, safety rule or compatibility expectation.
- Keep a short revision history for documents with meaningful operational impact.
- Never rewrite an accepted ADR. Supersede it with a new ADR.
- `docs/PROJECT_STATE.md` is a living snapshot: update its last-verified date and handover log; do not bump its version for every status edit.

## 4. Database migrations

- Each tenant DB and the control-plane DB have independently managed Alembic histories.
- Never edit an already deployed migration in place; add a new migration.
- Migration changes require PostgreSQL testing, compatibility analysis, backup/restore plan and rollback/forward-fix strategy.
- State whether migration is additive, destructive, data-transforming, lock-sensitive or irreversible.
- No production migration or fleet rollout without explicit approval.

## 5. API and event contracts

- Preserve existing versioned API compatibility.
- Breaking changes require a new version or an explicitly approved deprecation plan.
- Document request/response schemas, authorization, tenant/branch context, idempotency, errors and privacy classification.
- Background job payloads and integration messages are contracts too; version and validate them.

## 6. Change control

Every material change must reference one of:
- approved work package;
- requirement or user story;
- audit finding;
- accepted ADR.

Changes to architecture, security boundaries, clinical workflows, financial ledger behavior, privacy policy or release scope require explicit product-owner approval before implementation.

## 7. Release record

For each candidate release, record:
- semantic version and exact Git commit;
- build artifact identifier and checksum;
- migration revisions;
- CI and security scan evidence;
- staging workflow evidence;
- backup/restore result;
- known issues and risk disposition;
- reviewer and approval;
- deployment/rollback plan;
- post-release monitoring owner.

## 8. No false status

A version number, tag, green build, document badge or PR merge does not equal clinical validation, regulatory compliance, security certification or production authorization.
