# Verified Backend Contracts (`origin/main` / `backend/`)

All endpoints, schemas, enums, and permissions listed below were inspected directly in `backend/`.

## 1. IAM Roles, Sessions & Permissions (`backend/core/seed.py`, `backend/core/dependencies.py`)

- **Tenant & Branch Auth Authority:** `get_current_user` cryptographically verifies JWT claims `tenant_slug == tenant.subdomain_slug`, `branch_code == tenant.branch_code`, and active unrevoked `AuthSession` by `jti`. Frontend `X-Hospital-Subdomain` is strictly a tenant routing hint.
- **Module Licensing Gate:** `RequireLicensedModule` enforces licensed tenant modules server-side (`HTTP 403`).
- **Exact Seeded Role Codes (`backend/core/seed.py`):**
  1. `ROLE_ADMIN` — All seeded permissions except `break_glass:request`
  2. `ROLE_DOCTOR` — `patients:read/write`, `mdm:read`, `opd:read/write`, `adt:read/write/discharge`, `wards:read`, `diagnostics:read/write`, `pharmacy:read/write`, `break_glass:request`
  3. `ROLE_NURSE` — `patients:read`, `wards:read/write`, `adt:read/write`, `break_glass:request`
  4. `ROLE_PHARMACIST` — `patients:read`, `pharmacy:read/write/void`, `procurement:read/write`
  5. `ROLE_BILLING` — `patients:read`, `billing:read/write`, `procurement:approve`
  6. `ROLE_AUDITOR_READONLY` — All `*:read` permissions except `payroll:read`

## 2. Verified Router Prefixes & Critical Schema Enum Corrections

Several existing legacy frontend paths on `main` contained bugs uncovered during Stage 0 verification:

| Legacy Frontend Bug Found | Actual Verified Backend Endpoint / Enum |
|---|---|
| `encounterApi.ts` calls `/api/encounters/{id}/notes` & `/api/notes/{id}/sign` | **`/api/clinical/encounters/{id}/notes` & `/api/clinical/notes/{id}/sign`** (`backend/domains/clinical/router.py` prefix `/api/clinical`) |
| `encounterApi.ts` calls `/api/prescriptions` | **`/api/pharmacy/prescriptions`** (`backend/domains/pharmacy/router.py` prefix `/api/pharmacy`) |
| `encounterApi.ts` calls `/api/orders` | **`/api/diagnostics/orders`** (`backend/domains/diagnostics/router.py` prefix `/api/diagnostics`) |
| `nursingErApi.ts` sends `administered_dose`, `route`, `witness_user_id` | **`eMARCreate`** expects `{ prescription_item_id, status, dose_given, scheduled_time?, notes? }` with `notes >= 3` chars for `HELD`/`REFUSED`/`MISSED` |
| Legacy UI sends `encounter_type: "EMERGENCY"` / `"DAYCARE"` | **`EncounterTypeEnum`** is strictly `"OPD" \| "IPD" \| "ER"` (`backend/domains/encounters/models.py`) |
| Legacy UI sends `admission_type: "ELECTIVE"` / `"TRANSFER"` | **`AdmissionTypeEnum`** is strictly `"ROUTINE" \| "EMERGENCY" \| "MATERNITY" \| "TRANSFER_IN"` |
| Legacy UI sends `payment_method: "CARD"` | **`PaymentMethodEnum`** is strictly `"CASH" \| "CREDIT_CARD" \| "INSURANCE" \| "UPI" \| "BANK_TRANSFER" \| "ADVANCE_ADJUSTMENT"` |

## 3. Core Verified Operational Endpoints

- **Patients & MPI (`/api/patients`, `/api/ui/patients/*`):** `POST /api/patients` (`PatientCreate` with `pincode` `^[0-9]{6}$`, exact `mrn`/`abha_number` `409` duplicate rejection), `GET /api/patients`, `GET /api/patients/pincode-suggestions`, `GET /api/ui/patients/quick-search`, `GET /api/ui/patients/{id}/summary-card`, `GET /api/ui/patients/{id}/timeline`.
- **OPD (`/api/opd/*`, `/api/ui/opd/*`):** `POST /api/opd/appointments`, `PATCH /api/opd/appointments/{id}/status` (auto-bills OPD consultation at `IN_CONSULTATION`), `/api/opd/appointment-waitlist`, `GET /api/ui/opd/queue-summary`, `GET /api/ui/doctor/queue-today`.
- **ADT (`/api/adt/*`, `/api/ip/*`):** `POST /api/adt/encounters` (supports `IPD` and `ER` encounters directly without OPD), `POST /api/adt/admissions` (row-locked `with_for_update(nowait=True)` returning `409` on contention), `POST /api/adt/transfers`, `PATCH /api/adt/admissions/{id}/discharge`, `GET /api/ip/wards`, `GET /api/ui/wards/{ward_id}/bed-map-detailed`.
- **Clinical & ER (`/api/clinical/*`, `/api/er/*`, `/api/nursing/*`):** SOAP notes (`PUT` returns `HTTP 409 Medico-Legal Lock` once signed), vitals/NEWS2, CPOE allergy hard-stop, order sets, eMAR, fluid I/O, ER triage, MLC & police intimation.
- **Diagnostics (`/api/diagnostics/*`):** Categories, service catalog, bundles, `POST /api/diagnostics/orders`, `GET /api/diagnostics/tasks/worklist`, panic alerts, `PATCH /api/diagnostics/tasks/{id}/result`.
- **Pharmacy (`/api/pharmacy/*`):** Formulations, inventory batches, `/clinical-checks/ddi`, prescriptions & `/dispense`, `/bcma/verify-and-administer`, `/controlled-substances/{vault,receipt,dispense,return,waste,movements}`.
- **Billing (`/api/billing/*`, `/api/ui/billing/*`):** Invoices, line items, finalize, `/discount` (`discount_reason` `3–255` chars), `/payments` (`Idempotency-Key` supported, integer paise), `/deposits`, `/rcm/resolve-tariff`, cashier shifts.
- **Insurance (`/api/insurance/*`):** Providers, plans, plan tariffs, `/plan-comparison/estimate`, patient policies, pre-auths, claims, `/claims/{id}/settle`.
- **Real-Time WebSockets (`backend/domains/realtime/router.py`):** Streams `panic_labs`, `er_trauma`, `housekeeping`, `break_glass`.
