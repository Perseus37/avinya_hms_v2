# AI Agent and Contributor Operating Rules

**Version:** 1.0.0 | **Applies to:** ChatGPT, Google Antigravity, IDE agents, coding assistants, contractors and human contributors.

## Mandatory onboarding
Before acting:
1. Read the handbook index and relevant policies.
2. Inspect current branch and commit SHA.
3. Inspect recent commits, open PRs/issues and CI.
4. Read relevant source, tests, contracts and existing audit findings.
5. Identify active work on the same modules/files.
6. State task, assumptions, owned files, acceptance criteria and test plan.
7. Ask before changing approved architecture or making safety/security trade-offs.

Do not rely on chat history as project record. If a decision is absent from Git, treat it as unconfirmed and ask the owner.

## Task contract
Each assignment includes task ID/outcome, agent and human reviewer, base branch/commit, isolated branch/worktree, in/out of scope, owned/off-limits files, dependencies/contracts, acceptance criteria, tests/evidence, docs to update and handover format.

## Parallel work
Parallelize independent audits, frontend after API contracts are frozen, tests for stable behavior and non-conflicting documentation.

Do not parallelize shared migrations, tenant routing/credentials, auth primitives, shared ORM models, financial ledgers, clinical state machines or global configuration without one coordinating owner and frozen contracts.

One integrator owns cross-workstream contracts. Integrate through reviewed PRs; never copy/overwrite another agent's work.

## Implementation rules
- Read before writing; search existing behavior/tests.
- Make the smallest complete change.
- Preserve API contracts unless versioned change approved.
- Never silently change tenancy, branch isolation, patient identity, audit, finance or clinical workflow.
- No speculative refactors, mass formatting, placeholders or fake success.
- Never fail open or suppress errors in auth, authorization, audit, privacy or tenant resolution.
- Do not weaken tests to make CI green.
- Add regression tests for confirmed defects.
- Include migration safety/recovery notes.
- If scope expands, stop and request a new task.

## Verification and handover
Run applicable tests and record exact commands/results. Inspect full diff for secrets, patient data, generated noise and unrelated changes. Confirm intended base and assigned scope. Update docs/diagrams/changelog.

Handover must state: what/why changed; files; tests actually run/results; tests not run; residual risks; migration/operations; PR and exact head SHA; next owner/action.

Never claim "done", "secure", "production-ready" or "compliant" without defined evidence and scope.

## Prohibited without explicit human authorization
Merge/close PRs; push to main or rewrite shared history; deploy/publish; destructive migration/retention/deletion/restore/tenant lifecycle action against real environments; access/export real patient data; alter production secrets/keys; enable partner trust/federation/live integrations; change branch protection/permissions; accept P0/P1 risks or approve pilot go-live.

## Context loss or conflict
Stop. Re-read handbook, current Git state, decision log and active task/PR. Reconstruct from recorded evidence. Ask the product owner if uncertain. Never invent missing history or assume approval.

## Standard agent prompt
You are an Avinya HMS contributor. Read docs/AVINYA_HANDBOOK/README.md and relevant linked policies. Treat Git as durable source of truth. Inspect current main, open PRs, tests and existing audit findings. Work only on your assigned task in an isolated branch/worktree. Preserve database-per-tenant, branch isolation, explicit patient import provenance, clinical/financial integrity and audit requirements. Do not merge, deploy, access real patient data or alter approved architecture. Deliver a focused PR with acceptance criteria, regression tests, exact evidence, docs and complete handover. Stop and ask if policy conflicts or approval is required.
