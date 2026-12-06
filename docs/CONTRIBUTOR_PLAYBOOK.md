# Avinya HMS — Contributor & AI Agent Playbook

**Version:** 1.0.0  
**Applies to:** humans, ChatGPT, Google Antigravity, Claude, Cursor, Codex and any future agent.

## 1. Operating model

The human product owner is accountable for product direction, architecture approval, risk acceptance, merge and deployment authorization.

AI agents are engineering assistants. They may inspect, plan, code, test, document and review within assigned scope. They do not own clinical decisions, regulatory conclusions, production approvals or risk acceptance.

### Recommended responsibility split

| Role | Responsibility |
|---|---|
| Product owner | Requirements, priorities, scope, architecture approvals, risk acceptance, PR merge and go/no-go |
| Architecture/review assistant | Cross-module reasoning, contracts, audit mapping, independent review and release evidence |
| Implementation agent | One bounded code or documentation work package in an isolated worktree |
| Test agent | Test design, regression gaps, test execution and evidence; no self-certification of its own implementation |
| Domain reviewer | Clinician, pharmacist, lab professional, finance or security specialist validates domain-specific correctness |
| Release owner | Integrates evidence, checks release gates and prepares go/no-go; deployment still requires explicit approval |

The same person or model may assist in multiple roles, but high-risk changes require a separate reviewer.

## 2. Mandatory onboarding sequence

Before work:
1. Read root `AGENTS.md`.
2. Read `docs/AVINYA_PROJECT_CHARTER.md`.
3. Read `docs/PROJECT_STATE.md`.
4. Read this playbook.
5. Read relevant architecture boundaries and ADRs.
6. Inspect source code and tests for the assigned module.
7. Check current GitHub main SHA, open PRs, reviews and workflow status.
8. Confirm assigned scope, owner, branch/worktree, acceptance criteria and files owned.

If any required document is missing, stale or contradictory, report it before coding.

## 3. Task contract

Every task must be written with:
- ID and title;
- business reason and requirement/audit finding;
- priority and release milestone;
- owner and reviewer;
- allowed file/module scope;
- explicitly excluded scope;
- preconditions and dependencies;
- architectural invariants;
- acceptance criteria;
- tests and evidence required;
- migration/data compatibility and rollback notes;
- documentation to update;
- target PR and status.

Use `docs/templates/WORK_PACKAGE_TEMPLATE.md`.

## 4. Git, branch and worktree rules

- Use a unique branch per coherent task or work package.
- Start from the current approved base commit.
- Use isolated worktrees for parallel agents.
- One active writer per file. Declare file ownership before agents start.
- Never use `main` as a working branch.
- Never force-push, rewrite history, reset shared work or delete another person's branch without explicit approval.
- Before rebasing or cherry-picking, inspect all local changes and confirm ownership.
- Keep commits focused and explain intent.
- Do not create a PR until scope, tests and documentation are ready.
- Prefer a few coherent PRs per bounded workstream; avoid one-issue-per-PR fragmentation.
- Do not merge without explicit product-owner approval.

Suggested branch naming:
- `docs/<topic>`
- `fix/<domain>-<root-cause>`
- `feat/<domain>-<capability>`
- `test/<domain>-<coverage>`
- `security/<control-or-finding>`

## 5. Parallelization protocol

Parallel work is allowed only after shared contracts are agreed.

Safe parallel examples:
- backend domain remediation in separate modules;
- frontend view changes isolated from backend models;
- test additions for stable API contracts;
- documentation and runbook updates.

Do not parallelize without a design freeze:
- tenant routing, database identity, session/authorization boundaries;
- shared SQLAlchemy models and Alembic migrations;
- common patient identity and branch semantics;
- financial ledger/payment/refund contracts;
- medication inventory and administration semantics;
- shared audit event schema;
- shared API schemas or generated clients.

Before starting parallel tasks, publish a work allocation table listing branch, owner, files allowed, files prohibited, contract dependencies and integration order.

## 6. Engineering standards

- Follow existing project language, framework, formatting and testing conventions.
- Prefer modular-monolith boundaries and explicit domain services.
- Keep tenant and control-plane database sessions distinct.
- Enforce authorization and tenant scope server-side on every sensitive path.
- Do not rely on frontend hiding or caller-supplied tenant IDs as security controls.
- Make financial writes transactional and retry-safe; preserve immutable transaction history.
- Treat clinical state transitions as explicit and validated.
- Corrections to clinical results/notes must preserve version history, reason, actor and timestamps where required.
- Never silently bypass verification, consent, payment, inventory or clinical safeguards.
- Use parameterized SQL and safe migration patterns.
- Do not log secrets or unnecessary patient data.
- Use synthetic fixtures for tests.
- Avoid speculative abstractions and unnecessary infrastructure.

## 7. Testing and evidence

Select tests based on risk:
- unit tests for domain rules;
- API tests for authorization and response privacy;
- PostgreSQL integration tests for constraints, triggers, transaction behavior and migrations;
- cross-tenant and cross-branch negative tests;
- idempotency and retry tests;
- end-to-end workflow tests;
- UI tests for critical user journeys;
- restore/recovery and operational drills;
- security scanning and dependency review.

For every test, report exact command, environment, result and limitations. SQLite-only tests do not prove PostgreSQL behavior. Mocked tests do not prove external partner interoperability. CI does not prove live production routing or operational readiness.

## 8. Healthcare-specific review gates

Changes affecting clinical workflow require an appropriate clinical reviewer:
- prescribing, medication administration, allergy, diagnosis, clinical notes;
- lab results, critical values, verification and alert escalation;
- admission, transfer, discharge and bed allocation;
- patient identity, consent and clinical data exchange.

Changes affecting money require finance/accounting review:
- invoice, receipt, payment, refund, split payment, tax, credit note, reconciliation and stock valuation.

Changes affecting security/privacy require security/privacy review:
- tenant isolation, authentication, authorization, consent, export, retention, audit, keys, backup, restore, federation and external integrations.

AI output alone is not independent domain validation.

## 9. Documentation obligations

Update documentation in the same PR:
- requirements and acceptance criteria when behavior changes;
- architecture/ADR when boundaries or decisions change;
- diagrams when topology, trust boundaries or data flows change;
- API contracts when endpoints or schemas change;
- runbooks when operational behavior changes;
- `docs/PROJECT_STATE.md` when milestone, blocker or next action changes;
- audit records only with evidence.

Use Mermaid diagrams in Markdown for versionable architecture diagrams. Prefer source diagrams over screenshots. For UI screenshots, use synthetic data, scrub secrets and patient identifiers, include date/build context and keep source files in the repository.

## 10. Pull request requirements

A PR must include:
1. Why this change is needed.
2. Requirement, task or audit finding reference.
3. Design summary and affected modules.
4. Scope and explicit non-goals.
5. Tests executed and exact results.
6. Migration and rollback implications.
7. Security, privacy, clinical and financial impact.
8. Documentation updated.
9. Remaining risks and evidence not yet available.
10. A checklist confirming no production data/secrets and no unrelated changes.

Keep PRs draft until they are ready for review. Request a domain reviewer for high-risk changes. A passing check is necessary but not sufficient for merge.

## 11. Completion statuses

Use these statuses consistently:
- `PROPOSED`: not approved;
- `APPROVED`: authorized to begin;
- `IN_PROGRESS`: work underway;
- `BLOCKED`: dependency or risk prevents progress;
- `READY_FOR_REVIEW`: implementation and evidence prepared;
- `VERIFIED`: acceptance criteria and required independent evidence satisfied;
- `MERGED`: merged by an authorized human;
- `RELEASED`: released under an approved release record;
- `DEFERRED`: explicitly deferred with reason, owner and revisit trigger;
- `REJECTED`: not proceeding, with rationale.

Do not use `DONE` without stating what was actually verified.

## 12. Mandatory handover

At the end of every work session, update the task record and, if project-level state changed, `docs/PROJECT_STATE.md`.

Handover format:
- date/time and contributor/agent;
- current branch and commit;
- PR and review/check status;
- files changed;
- work completed;
- exact tests and evidence;
- unresolved questions and risks;
- next action;
- approval required;
- explicit statement of what was not changed.

The next agent must start by verifying the handover against Git, not trusting it blindly.
