# Avinya HMS — Live Project State & Handover

**State record version:** 1.0.0  
**Last verified:** 2026-12-06  
**Repository:** `Perseus37/avinya_hms_v2`  
**Default branch:** `main`  
**Last verified main commit:** `41614d24f31f3b7ece9623c910ee0155b3312ee8`  
**Owner:** Product owner (human); technical authority remains with the owner.

> This file is a living operational record. Update it in the same PR whenever milestone, priority, blocker, architecture, release or handover state changes. Do not treat this snapshot as live GitHub truth; verify current GitHub state before acting.

## 1. Current objective

Prepare one small-hospital controlled pilot in India. Full-time founder availability is the planning assumption. Do not expand to a broad commercial launch before pilot exit criteria are met.

## 2. Current stage

**Stage: Audit consolidation / release definition.**

The repository contains a substantial implementation and existing architecture, operations and readiness documentation. The immediate work is to reconcile those documents with the current source, finish the bounded audit, group findings into root-cause work packages and move into controlled remediation. Do not describe the system as production-ready based solely on existing feature breadth or CI status.

## 3. Verified repository baseline

| Item | Last known verified value |
|---|---|
| Main commit | `41614d24f31f3b7ece9623c910ee0155b3312ee8` |
| Main commit date | 2026-11-22 |
| Stack documented in README | FastAPI/Python, React, PostgreSQL, Redis, Alembic |
| Architecture direction | Modular monolith + separate SaaS control plane |
| Tenant model decision | Database-per-tenant |
| First release | One small-hospital controlled pilot |
| Deployment authorization | None |
| Production patient data | Not authorized for agent testing |

**Important freshness rule:** before beginning work, fetch main and inspect the current open PRs, reviews, workflows and source. If the main SHA has changed, update this table only after verifying the new commit.

## 4. Existing workstreams and known open gates

The following are the last recorded project references. Verify current status before relying on them.

| Reference | Last recorded purpose/status | Next responsibility |
|---|---|---|
| PR #107 | Enterprise-readiness audit; draft/open in last recorded state; audit report tracks ER findings through ER-079 | Finish bounded audit; consolidate root causes; do not add duplicate findings |
| PR #106 | Monitoring/Prometheus/Alertmanager fixes; draft/open in last recorded state | Recheck latest diff and CI; separate CI evidence from live routing proof |
| PR #71 | AUD-004 disposable PostgreSQL proof; blocked on DB-level isolation and raw-SQL audit immutability evidence | Keep blocked until independent evidence and approval gates are met |

The audit count previously recorded was 79 findings: 4 P0, 53 P1 and 22 P2. Treat these counts as a historical snapshot until the current audit report is fetched and reconciled. Findings overlap; group by root cause, do not turn each into a separate tiny PR.

## 5. Release blockers / critical themes

The last audit baseline identified these themes as requiring explicit evidence:
- runtime database identity and credential separation across tenant databases and control plane;
- end-to-end privacy/consent enforcement;
- raw-SQL-resistant audit immutability and privileged access model;
- OPD/lab payment gates and clinical/financial integrity;
- diagnostic result amendment history and critical-result notification lifecycle;
- backup, restore, attachments and key recovery;
- tenant provisioning, suspension, restoration and session revocation lifecycle;
- operational availability, monitoring, security event coverage and independent review.

This is a theme list, not a substitute for the detailed audit register. Use the audit report for exact finding IDs, evidence and remediation.

## 6. Approved architectural constraints

- Database-per-tenant; do not convert to schema-per-tenant.
- Single clinic = tenant.
- Branch isolation; no automatic cross-branch patient sharing.
- Explicit IMPORT/PULL patient clone with provenance and audit.
- Hybrid relational + FHIR.
- India-first, with future jurisdictional expansion through deliberate review.
- Branch-specific UHID and tenant-wide MRN.
- No patient role at first launch.
- GST-aware financial workflows.
- Immutable/tamper-evident audit.
- Modular monolith; no Kubernetes/microservices without an approved ADR.

See `docs/architecture/DECISIONS_AND_BOUNDARIES.md` and `docs/adr/`.

## 7. Execution stages and exit gates

| Stage | Outcome | Exit evidence |
|---|---|---|
| S0 — Governance and scope | Charter, contributor rules, pilot scope and state tracker | Owner-approved documents and no unresolved scope conflict |
| S1 — Audit consolidation | Root-cause work packages and pilot blocker mapping | Reviewed audit disposition; no duplicate tasks |
| S2 — Architecture/security remediation | Tenant, privacy, audit, identity, key and lifecycle controls | Automated positive/negative tests and independent review where required |
| S3 — Workflow remediation | Pilot-critical clinical, lab, pharmacy, billing and identity workflows | End-to-end tests with failure/unauthorized cases |
| S4 — Staging readiness | Reproducible build, migrations, backup/restore, monitoring, load and runbooks | Recorded staging evidence and rollback plan |
| S5 — Pilot authorization | Hospital training, clinical/privacy sign-offs, support and incident process | Explicit go/no-go record signed by authorized humans |

No stage is considered complete because a task was merged. Evidence must be recorded.

## 8. Immediate next actions

1. Reconcile this new governance baseline with the actual current main and open PR state.
2. Finish the bounded critical laboratory alert delivery/acknowledgment/escalation/failure-recovery audit without duplicating existing findings.
3. Consolidate the enterprise audit into a small number of root-cause work packages with P0/P1/P2 pilot disposition.
4. Freeze the hospital-specific pilot workflow list with a clinical/operations reviewer.
5. Prepare architecture/security contracts before parallel implementation.
6. Assign disjoint work packages to Antigravity agents and/or human contributors using isolated worktrees.
7. Start implementation only after the work package plan is approved.

## 9. Current approvals and restrictions

- No PR merge is authorized by this document.
- No deployment, release publication, production infrastructure change or live-patient-data use is authorized.
- No architecture change is authorized by an AI agent.
- No audit finding may be closed without evidence and owner/reviewer disposition.
- No P1 risk may be silently deferred; document the reason, compensating controls, approver and revisit date.

## 10. Handover log

Append newest entries first. Keep entries short and evidence-based.

| Date | Branch / PR / commit | Completed | Remaining / next action | Owner |
|---|---|---|---|---|
| 2026-12-06 | [PR #108](https://github.com/Perseus37/avinya_hms_v2/pull/108), branch `docs/project-constitution-and-ai-handoff-v1` | Created project constitution, agent rules, live state, architecture boundaries and Mermaid diagrams, ADR framework, AI tool entry points, work package/ADR templates, versioning rules, RACI ownership matrix and PR evidence template; documentation-only; PR remains draft/open/unmerged | Product owner review; reconcile older architecture docs; after approval, use the playbook to finish audit and create root-cause work packages | AI-assisted; product owner approval pending |

## 11. How to update this file

- Update only facts that changed.
- Keep old milestone decisions in the handover log.
- Always include exact branch/PR/commit references.
- Distinguish proposed, in progress, blocked, complete and verified.
- Link evidence rather than paraphrasing test claims.
- Never store credentials, patient information or private contact data here.
