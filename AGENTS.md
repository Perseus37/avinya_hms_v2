# Avinya HMS — Mandatory Contributor Instructions

**Applies to:** every human contributor, AI assistant, autonomous agent, code-generation tool and reviewer working in this repository.
**Source of truth:** read this file, then `docs/AVINYA_PROJECT_CHARTER.md`, `docs/PROJECT_STATE.md`, and `docs/CONTRIBUTOR_PLAYBOOK.md` before taking action.

## 1. First actions for every new session

1. Read this file completely.
2. Read `docs/AVINYA_PROJECT_CHARTER.md` for product purpose, first-release scope and non-negotiable decisions.
3. Read `docs/PROJECT_STATE.md` for the latest verified branch, milestone, blockers, active work and handover.
4. Read `docs/CONTRIBUTOR_PLAYBOOK.md` for task, branch, worktree, testing, review and documentation rules.
5. Read relevant architecture documents and all applicable ADRs before changing a module.
6. Inspect the actual current repository, branch, git status, recent commits, open PRs and CI state. Documentation is context, not proof that code currently behaves as described.
7. If the documents disagree, stop and report the conflict. Do not silently choose whichever instruction is easiest.

## 2. Product goal

Build Avinya HMS into a safe, dependable, maintainable hospital management platform. The immediate release target is one **small-hospital controlled pilot**. Do not expand scope into a broad multi-hospital commercial launch until the pilot exit criteria are met.

The system is India-first, with future jurisdictional expansion only through deliberate architecture and compliance work. Do not claim regulatory certification or legal compliance without independent evidence and approval.

## 3. Non-negotiable architecture constraints

- **Database-per-tenant is the selected tenancy model.** Do not replace it with schema-per-tenant.
- One clinic is one tenant.
- Tenant data and credentials must be isolated. Control-plane data is separate from tenant clinical/financial data.
- Branch boundaries are enforced; no implicit cross-branch patient sharing.
- Patient IMPORT/PULL is an explicit, authorized, auditable clone/import with provenance.
- Preserve the modular-monolith direction unless an approved ADR justifies a change.
- Do not introduce microservices, Kubernetes, event streaming platforms or other operational complexity without an approved ADR and a concrete requirement.
- Preserve the hybrid relational + FHIR strategy; FHIR does not replace the operational relational model.
- Audit records must be tamper-evident and resistant to privileged/raw-SQL mutation, not merely protected by ORM conventions.
- Patient role is not part of first-release launch scope unless the product owner approves a change.
- Preserve branch-specific UHID and tenant-wide MRN semantics unless a superseding ADR is approved.
- Protect clinical, financial, identity, privacy and tenant lifecycle invariants before feature convenience.

The detailed decisions and caveats are in `docs/architecture/DECISIONS_AND_BOUNDARIES.md` and `docs/adr/`.

## 4. Safety and authority boundaries

Agents may inspect, plan, implement and test only within the explicitly assigned task.

Agents MUST NOT, without explicit human approval:
- merge a pull request;
- deploy, publish or release;
- access or change production infrastructure, secrets, credentials, live databases or patient data;
- perform destructive data operations, history rewrites, force pushes or branch deletion;
- alter tenant architecture, authentication trust boundaries, clinical safety rules, financial ledger semantics, privacy policy or audit guarantees;
- close, supersede or waive an audit finding;
- claim a control is production-ready, compliant, certified or independently validated without evidence.

Use synthetic data only. Never put secrets, tokens, personal patient information or production configuration in commits, prompts, logs or screenshots.

## 5. Task discipline

- One task must have one owner, one branch/worktree, explicit scope and acceptance criteria.
- Parallel agents must have disjoint file ownership. Do not allow concurrent edits to the same files or shared migration/model contracts.
- For cross-cutting work, first agree on interfaces, invariants and migration plan. Then divide implementation.
- Prefer a few coherent PRs over many tiny PRs. Do not combine unrelated changes just to reduce PR count.
- Do not edit `main` directly. Work from a fresh branch based on the agreed current base.
- Do not assume a branch is current; fetch and compare it.
- Do not overwrite another contributor's work. Inspect git status and diffs before any checkout, reset, rebase or cherry-pick.
- If scope expands, stop and request approval rather than silently doing extra work.

## 6. Evidence rules

A task is not complete because code was generated or an agent reports success.

Every implementation PR must state:
- problem and linked requirement/finding;
- design and files/modules changed;
- tests added or changed;
- exact commands executed and their actual results;
- migrations, data compatibility and rollback implications;
- security/privacy/clinical/financial risks;
- known limitations and evidence still missing.

Distinguish **not run**, **failed**, **passed locally**, **passed in CI**, **validated in staging**, and **independently reviewed**. Never turn one into another.

## 7. Required documentation maintenance

Update the relevant records in the same PR:
- `docs/PROJECT_STATE.md`: milestone, status, blockers, completed work and next action when project-level state changes;
- `docs/architecture/` and `docs/adr/`: architecture changes and decisions;
- `docs/requirements/` or module specifications: requirement/contract changes;
- `docs/runbooks/` or existing operations docs: operational changes;
- audit register/report: finding status only when evidence supports the change.

Do not rewrite the whole project state from memory. Preserve history and cite PRs, commits, tests and evidence. Update the `Last verified` date and commit/PR references.

## 8. Definition of done

A task is done only when its acceptance criteria are met, relevant tests pass, review is complete, documentation is updated, security/clinical/financial implications are addressed, and the PR is ready for human approval.

A milestone is done only when its exit criteria and evidence are recorded. A green CI run alone is not a release approval.

## 9. If context is lost or instructions conflict

Do not guess. Reconstruct state from Git:
1. current branch and commit;
2. `docs/PROJECT_STATE.md`;
3. open PRs and their latest commits/reviews/checks;
4. relevant ADRs, audit reports and task records;
5. source code and tests.

Write a concise handover note before stopping. Record what changed, what did not change, evidence, blockers, next exact action and branch/PR. The next contributor must be able to resume without relying on private chat history.

## 10. Required final response from every agent

Report: **Status / Branch / PR / Files changed / Tests and evidence / Risks / Documentation updated / Next action / Approval needed**.

Acknowledge that the human product owner retains final authority.
