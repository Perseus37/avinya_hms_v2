# Repository-wide contributor instructions

Before performing any work in this repository, read [the Avinya HMS Project Handbook](docs/AVINYA_HANDBOOK/README.md), especially AI_AGENT_RULES.md, ARCHITECTURE.md, GOVERNANCE.md and DECISIONS.md.

Mandatory constraints:
- First release target is one small hospital controlled pilot.
- Database-per-tenant is approved; do not switch to schema-per-tenant.
- One clinic is one tenant; branch isolation is default.
- Cross-branch patient IMPORT/PULL must be explicit, authorized, provenance-preserving and audited.
- Preserve clinical safety, financial integrity, privacy and tamper-evident audit requirements.
- Use isolated branches/worktrees and bounded tasks. Never edit another agent's owned files.
- Read existing audit findings and open PRs before raising duplicate findings or changing related code.
- Do not commit directly to main, merge PRs, deploy, publish releases, access real patient data or change production without explicit human authorization.
- Every PR needs acceptance criteria, regression tests, exact test evidence, docs updates and a handover.
- If context is lost, re-read Git state and handbook; do not invent prior decisions.
