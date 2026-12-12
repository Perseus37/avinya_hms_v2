# Avinya HMS — Project Handbook

**Handbook version:** 1.20.0 | **Status:** Proposed baseline, pending review and merge | **First release:** Controlled pilot at one small hospital

This handbook is the durable source of truth for product intent, architecture constraints, engineering rules, delivery status and handover. Read it before making changes.

## Start here
1. [Product charter](PRODUCT_CHARTER.md)
2. [Architecture and boundaries](ARCHITECTURE.md)
3. [Engineering governance](GOVERNANCE.md)
4. [AI agent and contributor rules](AI_AGENT_RULES.md)
5. [Execution plan and release gates](EXECUTION_PLAN.md)
6. [Decision register](DECISIONS.md)
7. [Hospital workflow architecture and UX specification](WORKFLOW_ARCHITECTURE_AND_UX_SPEC.md)
8. [Universal field validation standard](FIELD_VALIDATION_STANDARD.md)
9. [Cross-cutting engineering and workflow standards](CROSS_CUTTING_ENGINEERING_AND_WORKFLOW_STANDARDS.md)
10. [Antigravity frontend workflow audit assignment](ANTIGRAVITY_FRONTEND_WORKFLOW_AUDIT_ASSIGNMENT.md)
11. [Pricing, tariffs and concessions](PRICING_AND_TARIFFS.md)
12. [Pricing data model and API contracts](PRICING_DATA_MODEL_AND_API.md)
13. [Legacy pricing migration map](PRICING_LEGACY_MIGRATION_MAP.md)
14. [Billing integrity and charge ownership matrix](BILLING_INTEGRITY_AND_CHARGE_OWNERSHIP.md)
15. [Payment obligations and workflow gates](PAYMENT_OBLIGATIONS_AND_WORKFLOW_GATES.md)
16. [Payment legacy gap analysis](PAYMENT_LEGACY_GAP_ANALYSIS.md)
17. [Canonical billing architecture and migration plan](CANONICAL_BILLING_ARCHITECTURE_AND_MIGRATION.md)
18. [Charge event and caller inventory](CHARGE_EVENT_AND_CALLER_INVENTORY.md)
19. [Canonical charge-event API contract](CANONICAL_CHARGE_EVENT_API_CONTRACT.md)
20. [Expanded charge-caller revalidation](EXPANDED_CHARGE_CALLER_REVALIDATION.md)
21. [Pilot financial policy decision register](PILOT_FINANCIAL_POLICY_DECISION_REGISTER.md)
22. [Financial implementation work packages](FINANCIAL_IMPLEMENTATION_WORK_PACKAGES.md)
23. [Architecture diagrams](DIAGRAMS.md)

## Current authoritative records
- Code reality: the checked-out target branch and its tests. Planned features are not implemented features.
- Product direction: this handbook, subject to explicit owner decisions recorded in the decision register.
- Enterprise-readiness audit PR #107 is open and unmerged at this baseline. Its report is on that PR branch; do not treat it as merged documentation.
- AUD-004 PR #71 remains open and blocked pending independent database isolation and audit immutability evidence.
- Monitoring PR #106 remains open and unmerged at this baseline.
- No pilot, production deployment, partner activation or certification is authorized by this handbook.

## Authority and conflict resolution
1. Security, privacy, patient safety and data integrity outrank convenience and speed.
2. The product owner approves product scope and material trade-offs.
3. Architecture decisions are recorded in DECISIONS.md. Agents cannot silently change them.
4. If code and docs disagree, stop, report the discrepancy and verify code/tests.
5. New approved decisions supersede old ones; preserve history.
6. This handbook does not override law, clinical governance, partner contracts or repository protections.

## New contributor / AI onboarding
Read all handbook documents; inspect current branch, open PRs/issues and CI; read relevant audit findings; claim one bounded task; use an isolated branch/worktree; use synthetic/de-identified data; deliver tests, evidence and handover. Never rely on chat history as the only project record.

## Versioning
Semantic documentation versions: MAJOR for incompatible policy/architecture change, MINOR for new approved policy/component/process, PATCH for clarification or correction. Record material decisions and change history. Handbook version is not the application release version.

A small-hospital pilot is the first release objective, not enterprise certification or unrestricted production readiness.
