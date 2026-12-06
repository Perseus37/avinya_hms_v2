# Engineering Governance and Change Control

**Version:** 1.0.0

## Roles
- Product owner: scope, priorities, risk acceptance and release authorization.
- Technical/integration owner: architecture coherence, task boundaries and integration.
- Implementer: human or AI contributor responsible for a bounded task and its tests.
- Reviewer: independent correctness, security and maintainability review.
- Domain approver: qualified clinical, pharmacy, laboratory, privacy, legal or security reviewer when required.
- Release owner: coordinates evidence and deployment approval.

AI agents cannot be the sole approver of their own work or provide legal/clinical certification.

## Work item lifecycle
Every task records unique ID, reason, scope/non-goals, owner/reviewer, affected modules/files, dependencies/conflicts, acceptance criteria, test plan/evidence, risk and rollback/recovery notes.

Lifecycle: Proposed → Ready → In Progress → Review → Validation → Accepted → Released. Blocked tasks record blocker, owner and next action. Generated code is not completion evidence.

## Branch and PR policy
- Never commit directly to main.
- Use descriptive short-lived branches: feat/<area>-<task>, fix/<area>-<task>, security/<area>-<task>, docs/<area>-<task>.
- Each agent uses an isolated worktree.
- One coherent work package per PR; consolidate related changes.
- Keep PRs draft until implementation and evidence are ready.
- PR description includes problem, scope, design, risks, tests/results, migration notes, docs, limitations and screenshots where relevant.
- Do not merge without explicit product-owner approval.
- Never bypass branch protection or required review.
- No force push to shared branches.
- Do not close/replace an existing PR before reviewing its content and dependencies.

## Review requirements
Verify acceptance criteria; no unrelated churn; tenant/branch boundaries; auth/privacy across paths; clinical/financial invariants; errors/retries/concurrency/idempotency; PostgreSQL migrations; positive/negative/cross-tenant/failure tests; docs and observability; no secrets or patient data.

Tenancy, security, clinical and financial changes require independent review. Specialist sign-off is required where appropriate; AI review is not a substitute.

## Test policy
Test pyramid: unit; real PostgreSQL integration; API/contract; end-to-end workflows; negative unauthorized/cross-tenant/cross-branch/retry/failure tests; operational backup/restore/deploy/alert drills. SQLite-only success is insufficient for PostgreSQL-specific behavior. Record exact commands, environment, commit SHA and counts. Skipped tests are not passed tests.

## CI efficiency
Use fast checks for isolated changes and full release gate for meaningful integration batches and before merge/release. Do not weaken required gates to save Actions minutes. CI proves only the tested commit/environment.

## Risk severity
- P0/Critical: credible cross-tenant disclosure, unauthorized privileged access, serious patient-safety harm, unrecoverable data loss or material financial integrity failure. Blocks pilot.
- P1/High: significant security/privacy/clinical/financial/operational weakness. Blocks pilot unless fixed or formally accepted with compensating controls, owner and expiry; some risks are non-acceptable regardless of schedule.
- P2/Moderate: bounded meaningful weakness; fix before pilot if it affects pilot workflows, otherwise track owner/deadline.
- P3/Low: usability, maintainability or low-impact improvement.

Group findings by root cause; severity reflects impact/exploitability, not line count.

## Data handling
Use synthetic/de-identified data in development, tests, screenshots and AI prompts. Never paste production credentials, secrets, tokens or identifiable patient data into AI tools/issues/PRs. Do not copy production databases to agent workspaces. Use least-privilege revocable credentials and approved secret stores.

## Release authorization
Release requires evidence for all applicable gates, accountable risk dispositions, hospital workflow approval and explicit product-owner authorization. A green CI badge is not release authorization.
