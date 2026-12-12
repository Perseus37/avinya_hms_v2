# `features/` — Task-Oriented Hospital Workflows (Stages 1–6)

Target module boundaries for replacement stages:
- Stage 1: Auth (`login`), Dashboard shell, User Settings (`#/settings`)
- Stage 2: `intake/` (unified registration, duplicate check, visit classification, appointment), `patient-chart/` (Patient 360)
- Stage 3: `opd-queue/`, `consultation/`, `emergency/`, `nursing/`
- Stage 4: `diagnostics/`, `pharmacy/`, `ipd/` (including direct IPD admission without mandatory OPD)
- Stage 5: `billing/`, `insurance/`
- Stage 6: `ot-blood/`, `quality-ancillary/`, `admin-settings/`

Rule: Feature screens must consume `src/services/*` only and never fabricate missing backend contracts or persisted statuses.
