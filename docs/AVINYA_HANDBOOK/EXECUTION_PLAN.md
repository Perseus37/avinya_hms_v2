# First-Pilot Execution Plan

**Version:** 1.2.0 | **Target:** One small hospital, controlled pilot | **Availability assumption:** Product owner full-time, AI agents assisting.

## Delivery estimate
Approximately 4–7 weeks focused engineering under favorable conditions; plan against 5–8 weeks as the safer range. This is not a guarantee. External clinical/security/privacy/legal/hospital reviews and partner work can extend it.

## Phases

### Phase 0 — Governance baseline and coordination
Create handbook, decision log, diagrams, task rules and release gates. Inventory current code, open PRs, audit findings, CI and existing docs. Confirm pilot hospital, branches, users, workflows, hardware/connectivity and data migration.
**Exit:** Owner-approved pilot scope, work packages, owners and dependencies.

### Phase 1 — Close bounded readiness audit (target 2–3 days)
Complete critical lab alert delivery/acknowledgement/escalation/failure review. Reconcile findings with source/tests; group by root cause; classify pilot blockers, pilot requirements and post-pilot work; identify independent reviewers.
**Exit:** Audit baseline frozen; reopen only for newly discovered critical risks.

### Phase 2 — Architecture/security blockers (target 8–12 days)
Prove DB-per-tenant isolation using separate credentials and disposable PostgreSQL DBs. Resolve database-level audit immutability including raw SQL. Close pilot-relevant privacy/consent gaps across reads, writes, exports, jobs and integrations. Resolve identity/session/provisioning/restore/key lifecycle risks. Add positive and negative tests.
**Exit:** Independent security evidence; no unresolved P0; P1 dispositions approved by accountable humans.

### Phase 3 — Small-hospital workflows (target 6–9 days)
Validate registration/identity, OPD, IPD/ADT, diagnostics, pharmacy/medication administration, billing/refunds and reports. Define the shared pricing contract before implementation: configurable tariff plans and versions, branch/department/service scope, time windows, selection modes, discount approvals, tax/rounding and immutable price snapshots. Review and approve PRICING_DATA_MODEL_AND_API.md, inventory legacy price sources and agree on a safe migration before writing pricing migrations or routes. Confirm pilot tariff and payment policies with the hospital; do not infer them from examples. Validate critical-result alerts and downtime/failure handling. Test branch isolation and explicit patient import provenance. Add PostgreSQL end-to-end tests.
**Exit:** Hospital-approved workflow and pricing policy configurations; acceptance evidence for pilot workflows; payment gates demonstrably reference the correct obligation and outstanding balance.

### Phase 4 — Staging and operations (target 5–8 days)
Reproducible installation and PostgreSQL migrations; DB plus attachment backup/restore; measured RPO/RTO; restore compatibility and session fencing; monitoring, alert routing, secrets/key recovery, incident procedures, representative load, deployment/rollback/downtime/support runbooks.
**Exit:** Staging release passes gates; restore and incident drills signed off.

### Phase 5 — Pilot preparation (target 3–5 engineering days)
Configure tenant with least privilege; configure and review the hospital's tariff, discount, tax and payment policies; train staff; test with synthetic data; confirm migration, support hours, incident contacts and escalation; obtain hospital, clinical, security/privacy and product-owner sign-offs.
**Exit:** Explicit written pilot authorization. No live patient use before approval.

## Scope guard
Baseline: registration/UHID/MRN, staff access/audit, OPD and agreed IPD, diagnostics/verification/critical results, pharmacy/inventory/medication safety, shared pricing/tariffs/concessions, billing/payments/refunds, essential reports, monitoring, backup/restore.
 
Defer unless hospital requires and approves: patient portal, large group management, advanced BI, broad analyzer integration, complex TPA automation, multi-region HA, autonomous AI clinical features and microservices.

## Pilot release gates

| Gate | Evidence | Accountable approval |
|---|---|---|
| Scope | Signed workflow list, roles and non-goals | Product owner + hospital |
| Tenant isolation | Disposable PostgreSQL negative tests, workload identities and routing/secret review | Independent security/DB reviewer |
| Privacy/access | Purpose/permission tests for read/write/export/job/integration | Privacy/security reviewer |
| Audit integrity | Raw SQL and privileged-path tamper tests | Security/DB reviewer |
| Clinical safety | Workflow tests, amendment lineage, critical alert acknowledgement/escalation, medication safeguards | Clinical lead |
| Financial integrity | Tariff/discount/tax snapshots, payment/refund/idempotency/reconciliation tests | Finance/hospital owner |
| Recovery | DB + attachment restore drill and measured RPO/RTO | Operations owner |
| Operations | Monitoring, alert, incident, downtime and rollback drills | Release owner |
| Hospital readiness | Training, support and operational sign-off | Hospital owner |
| Final release | All gates and residual risks reviewed | Product owner |

No P0 may be accepted for pilot. P1 requires written rationale, compensating controls, named owner, review/expiry date and explicit approval; some clinical/privacy/legal risks are non-acceptable.

## Workstream allocation
Product owner: scope/decisions/risk/release. Integration lead: contracts/dependencies/merge. Backend agent: bounded backend work. Frontend agent: screens after API contract freeze. QA agent: regression/E2E. Independent reviewers: PostgreSQL/security, clinical, pharmacy/lab, privacy/legal, operations.

Parallelize only independent work. Shared migrations, tenant routing, auth, ledgers and clinical state machines need one coordinated owner.

## Progress report format
Status; task IDs/PRs; base/head SHAs; acceptance criteria; tests/results; blockers/risk owner; next action; approval needed.

## After pilot
Prioritize hospital feedback; complete deferred P2s affecting operations; expand contracted integrations; reassess multi-hospital/residency/scale; commission independent penetration and legal/compliance reviews before wider commercialization; set HA/DR/support targets from measured usage and SLAs.
