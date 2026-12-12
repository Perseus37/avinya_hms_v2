## 1.20.0 — 2026-12-12
- Add a bounded Antigravity frontend workflow-audit assignment with required onboarding, source-grounded deliverables, architecture boundaries, acceptance criteria and owner approval gate before implementation.
- Record the observed `ui-redesign/v1` divergence from main (207 ahead / 77 behind at audit time) and require branch-preservation safeguards before frontend work.

## 1.19.0 — 2026-12-12
- Add a unified hospital workflow architecture and UX specification covering patient intake/appointment, direct service entry, OPD, diagnostics, pharmacy, direct IPD, emergency, billing, insurance, discharge, patient history and role-oriented workspaces.
- Explicitly separate patient identity from service confirmation/activation and define configurable payment-gate actions and collection locations without assuming universal prepayment.
- Add a mandatory field validation, formatting, provenance, security and test standard across frontend, APIs, domains, database, imports and integrations.
- Add cross-cutting requirements for workflow recovery, idempotency/concurrency, durable tasks/notifications, clinical safety, privacy/consent, master data, documents, integrations, reporting, observability, offline boundaries and release evidence.
- Keep hospital-specific operational/financial values and all implementation/migration decisions pending owner and relevant hospital/domain approval.

