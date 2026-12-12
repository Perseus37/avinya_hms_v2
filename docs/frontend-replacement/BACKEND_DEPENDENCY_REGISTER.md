# Outstanding Backend Dependencies Register

All items below are **documented dependencies** for backend domain owners. Frontend code on `frontend/replacement-v1` must never fabricate or simulate missing backend behavior.

## Accepted Dependencies (Pending Main Merge)

| ID | Owning Backend Domain | Contract Resolution | Status |
|---|---|---|---|
| **DEP-01** | `identity` | Dedicated `AuthMeResponse` on `GET /api/auth/me` returns authoritative, DB-derived, sorted, deduplicated top-level `permissions: list[str]` (without `"*"` literals; `is_superuser: True` preserved strictly). Preserves shared `UserMeResponse` for `/api/auth/users*`. | **Accepted / Closed in Frontend Spec** — implemented and CI-verified on backend branch `fix/dep-01-auth-me-permissions` (`1cb4580fead052d7f10dc98b347032cc7cedff12`, run `48964122716`). **Note:** The backend `DEP-01` commit remains on its separate branch and is pending separate merge authorization into `main`. |

## P0 Dependencies (Required for Safe Core Clinical, Financial & RBAC Operations)

| ID | Owning Backend Domain | Missing / Broken Contract | Why Blocked / Impact on Frontend |
|---|---|---|---|
| **DEP-02** | `identity` (`seed.py`) | Add default seeded system roles for **Reception / Front Desk**, **Lab Technician / Pathologist**, **Insurance / TPA Coordinator**, **Triage Nurse**, and **ADT Officer**, and review `ROLE_NURSE` (`nursing:read/write`) & `ROLE_BILLING` (`insurance:read/write`, `billing:pay`) permission attachments. | Only 6 roles exist in `seed.py` (`ROLE_ADMIN`, `ROLE_DOCTOR`, `ROLE_NURSE`, `ROLE_PHARMACIST`, `ROLE_BILLING`, `ROLE_AUDITOR_READONLY`). Non-superuser custom/unseeded accounts must be explicitly granted backend permissions. |
| **DEP-03** | `patients` | `POST /api/patients/duplicate-check` (fuzzy Name + DOB/Age + Phone + Gender candidates) + `is_dob_estimated: bool` on `PatientCreate`/`PatientResponse` + `Idempotency-Key` persistence on `POST /api/patients`. | Intake cannot reliably prevent duplicate patient records prior to insert without silent client guessing, and age-only registration resolves silently to `YYYY-01-01`. |
| **DEP-04** | `policies`, `billing`, `encounters` | Replace hardcoded `/api/ui/patients/{id}/revisit-eligibility` (`7` days, floats `800.0`/`400.0`, exact same doctor only) with versioned `POST /api/policies/evaluate-visit` (integer paise, department/specialty transfer rules, encounter status, authorized waiver reason, transparent quote). | Frontend cannot display authoritative New vs Revisit consultation charges before encounter creation. |
| **DEP-05** | `policies`, `diagnostics`, `encounters`, `billing` | Unified configurable payment-gate evaluator (`POST /api/policies/evaluate-payment-gate`) across Diagnostics, OPD prepay (configurable invoice generation on booking/check-in rather than solely `IN_CONSULTATION`), Direct IPD admission deposit, and Pharmacy; enforce gate transitions server-side (plus audited emergency bypass). | Currently `POST /api/diagnostics/orders` creates `PENDING` collection tasks regardless of hospital prepayment/insurer rules, and OPD invoice is missing at reception check-in. |
| **DEP-06** | `encounters`, `clinical`, `adt`, `diagnostics`, `pharmacy` | Persist and deduplicate `Idempotency-Key` across mutating workflow endpoints (currently only verified on `/api/billing/invoices/{id}/payments`). | Retries on transient network failure during intake, booking, admission, or lab orders lack backend idempotency safety. |

## P1 Dependencies (Required for Complete Lifecycle & Continuity)

| ID | Owning Backend Domain | Missing / Broken Contract | Impact |
|---|---|---|---|
| **DEP-07** | `encounters`, `ui` | Extend `AppointmentCreate` with `visit_classification` (`NEW_CONSULTATION` \| `REVISIT` \| `WALK_IN`), `linked_encounter_id`, `revisit_exception_reason`; update `/api/ui/patients/{id}/timeline` to emit standalone `PatientEncounter` records distinct from `Appointment` events and add `ADMISSION` parity in `category_access`. | Preserves clean Appointment vs Encounter lineage and prevents timeline redaction inconsistencies. |
| **DEP-08** | `clinical` | `POST /api/clinical/notes/{note_id}/addendum` (controlled amendment workflow after `is_signed=true` medico-legal lock); `GET /api/er/worklist`; minimal-field protocol for unidentified/unknown Emergency arrivals (`ER`). | Required for Stage 3 ED Triage persistence and signed clinical record amendments. |
| **DEP-09** | `opd`, `adt`, `surgery`, `bloodbank`, `policies` | Masked public `/api/opd/display-tokens` (no full PHI on waiting TV); live DB-computed clearances on `/api/ui/admissions/discharge-pipeline`; enriched `/api/ot/surgeries` names; `/api/blood-bank/cross-matches` listing; versioned hospital workflow policies under `/api/admin/policies`. | Eliminates remaining manual placeholders and local policy fallbacks cleanly. |

## P2 Dependencies (Ancillary Completeness)

| ID | Owning Backend Domain | Missing Contract | Impact |
|---|---|---|---|
| **DEP-10** | `service_ops` / `integrations` / `quality` / `documents` | `/api/bme/*` (Biomedical assets, calibration, LOTO breakdown tickets); `/api/blood-bank/cold-chain`; `/api/quality/{hand-hygiene-rounds,emergency-drills}`; `/api/diagnostics/antibiogram`; secure patient/insurance document attachment upload & download (`/api/documents/*`). | Ancillary modules without backend contracts will remain explicitly marked pending backend integration. |
