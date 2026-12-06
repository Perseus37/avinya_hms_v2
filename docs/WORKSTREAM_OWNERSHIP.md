# Avinya HMS — Workstream Ownership & Responsibility Matrix

**Version:** 1.0.0  
**Last verified:** 2026-12-06  
**Purpose:** Make ownership explicit when humans and multiple AI agents work in parallel.

## 1. Authority model

The human product owner is accountable for product scope, architecture approval, risk acceptance, merge and deployment decisions. AI agents are assigned contributors, not independent owners of product risk.

No role is considered staffed until a named person is recorded and has accepted the responsibility. The role descriptions below are required capabilities, not claims that those reviewers have already been appointed.

## 2. Workstream matrix

| Workstream | Accountable | Responsible | Required reviewer | Current assignment |
|---|---|---|---|---|
| Product scope and pilot requirements | Product owner | Product owner + architecture assistant | Hospital administrator | Product owner; hospital reviewer TBD |
| Architecture and ADRs | Product owner | Architecture assistant | Independent senior engineer | Product owner; reviewer TBD |
| Tenant isolation / PostgreSQL security | Product owner | Backend/security engineer | Independent PostgreSQL/security reviewer | Reviewer TBD |
| Backend domain remediation | Product owner | Assigned implementation agent(s) | Separate reviewer/test agent | Assign per work package |
| Frontend and workflow UI | Product owner | Assigned UI agent | Workflow owner / QA | Assign per work package |
| Test automation and regression | Product owner | Test agent / QA engineer | Separate implementation reviewer | Assign per work package |
| Clinical workflow validation | Hospital clinical lead | Doctor / nurse / clinical operations reviewer | Authorized clinical governance | Hospital reviewer TBD |
| Pharmacy and medication workflows | Hospital pharmacy lead | Pharmacist / pharmacy operations reviewer | Clinical safety reviewer | Reviewer TBD |
| Lab and critical-result workflows | Laboratory lead | Lab professional / pathologist delegate | Clinical safety reviewer | Reviewer TBD |
| Finance and billing | Product owner + hospital finance lead | Finance domain engineer | Accountant / finance operator | Hospital finance reviewer TBD |
| Privacy and regulatory applicability | Product owner | Privacy/legal specialist | Qualified independent counsel or DPO as applicable | Reviewer TBD |
| DevOps, backup and recovery | Product owner | DevOps/SRE engineer | Independent operations/security reviewer | Reviewer TBD |
| Release readiness and go/no-go | Product owner | Release coordinator | Clinical, security, operations and hospital approvers | Product owner; approvers TBD |

## 3. AI agent allocation

Use agents as temporary task workers with strict boundaries:

- **Architecture/review agent:** reads the full context, maps findings to modules, writes contracts and reviews cross-module effects. It does not approve its own architecture changes.
- **Backend agent:** receives one domain work package and an explicit file allowlist.
- **Frontend agent:** receives one UI/workflow work package and must not change backend contracts without coordination.
- **Test agent:** writes or executes tests against an agreed contract; for high-risk work it should not be the sole reviewer of the implementation it helped produce.
- **Documentation agent:** updates diagrams, runbooks and handover records; it must distinguish intended behavior from verified implementation.

Do not start agents with vague instructions such as "fix security" or "make the app production ready". Give them one work package with acceptance criteria.

## 4. RACI definitions

- **A — Accountable:** one role that owns the final decision.
- **R — Responsible:** performs the work.
- **C — Consulted:** provides domain input before the decision.
- **I — Informed:** receives status and evidence.

Each work package must have exactly one accountable owner. There may be multiple responsible contributors, but file ownership must not overlap.

## 5. Assignment protocol

Before work starts, update the work package with:
- named accountable owner;
- named implementation agent/person;
- named reviewer;
- branch/worktree;
- exact file/module ownership;
- acceptance criteria;
- test evidence required;
- dependency and integration sequence.

If no qualified reviewer is available for a high-risk clinical, security or privacy decision, mark the task BLOCKED rather than allowing an AI agent to self-approve.

## 6. Current staffing gaps to close

The first pilot should secure named review capacity for:
1. PostgreSQL and tenant-isolation security.
2. Clinical operations (doctor or hospital administrator).
3. Pharmacy and laboratory workflows.
4. QA automation and end-to-end workflow testing.
5. Privacy/regulatory applicability in India.
6. Backup, restore and deployment operations.

These can be part-time advisors or reviewers. They do not all need to be full-time hires.
