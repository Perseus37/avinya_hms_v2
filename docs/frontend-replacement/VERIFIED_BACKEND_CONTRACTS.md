# Verified Backend Contracts (`main` / `backend/`)

This document records source-inspected behavior on the backend baseline after DEP-02A merge commit `0f5c68ac8eb891c61e4d4206343d5eb5d5c52a45`. Proposed contracts are tracked separately in `BACKEND_DEPENDENCY_REGISTER.md`; they are not existing endpoints unless explicitly identified as such.

## 1. IAM Roles, Sessions & Permissions

Sources: `backend/core/seed.py`, `backend/core/dependencies.py`, and identity domain routers.

- **Tenant & Branch Auth Authority (current implementation):** `get_current_user` verifies JWT tenant slug and branch code against the resolved `TenantContext`, and validates the active, unrevoked auth session. `X-Hospital-Subdomain` is a tenant routing hint, not authorization.
- **Module licensing:** `RequireLicensedModule` enforces licensed tenant modules server-side.
- **Permission checks:** `RequirePermission` checks exact permission codes and uses OR semantics when multiple codes are supplied; superusers bypass the check. Frontend roles and role labels are not authorization.
- **DEP-01 status:** the replacement frontend requires top-level backend `user.permissions[]`. DEP-01 is implemented on `fix/dep-01-auth-me-main-integration` and is in draft PR #113; it is not part of `main` yet. Until merged, the current main auth response does not satisfy the frontend's authoritative-permission contract.

### Current seeded role templates

The current seed path defines eight built-in roles:

| Role code | Verified baseline |
|---|---|
| `ROLE_ADMIN` | All seeded permissions except `break_glass:request`; existing-tenant additive upgrade ensures `config:read` and `config:write`. |
| `ROLE_DOCTOR` | Patient read/write, MDM read, OPD read/write, ADT read/write/discharge, ward read, diagnostics read/write, pharmacy read/write, break-glass request, and `clinical:read`. |
| `ROLE_NURSE` | Patient read, ward read/write, ADT read/write, break-glass request, `nursing:read`, and `nursing:write`. |
| `ROLE_RECEPTION` | Patient read, `patients:register`, OPD read/write. |
| `ROLE_LAB_TECH` | Patient read, diagnostics read/write. |
| `ROLE_PHARMACIST` | Patient read, pharmacy read/write/void, procurement read/write. |
| `ROLE_BILLING` | Patient read, billing read/write, procurement approve, finance read. No blanket `billing:pay` or `insurance:write` grant is added by DEP-02A. |
| `ROLE_AUDITOR_READONLY` | All permissions ending in `:read` except `payroll:read`; existing-tenant additive upgrade ensures `config:read`. |

### Permission catalog additions and important codes

- `patients:register` — patient registration without general chart editing.
- `config:read` — view tenant branding and application configuration.
- `nursing:read` / `nursing:write` — nursing chart and workflow access.
- `clinical:read` — view clinical records, notes and charting.
- `billing:pay`, `insurance:read`, `insurance:write` exist in the permission catalog, but their existence does not imply that a starter role receives them.
- Existing-tenant seed behavior is additive: it preserves local role customizations, adds approved missing grants, and creates Reception/Laboratory Technician roles only when absent. It does not overwrite existing role permission assignments.

## 2. Verified Router Prefixes & Critical Schema Enum Corrections

| Legacy Frontend Bug Found | Actual Verified Backend Endpoint / Enum |
|---|---|
| `encounterApi.ts` calls `/api/encounters/{id}/notes` & `/api/notes/{id}/sign` | `/api/clinical/encounters/{id}/notes` & `/api/clinical/notes/{id}/sign` (`backend/domains/clinical/router.py` prefix `/api/clinical`) |
| `encounterApi.ts` calls `/api/prescriptions` | `/api/pharmacy/prescriptions` (`backend/domains/pharmacy/router.py` prefix `/api/pharmacy`) |
| `encounterApi.ts` calls `/api/orders` | `/api/diagnostics/orders` (`backend/domains/diagnostics/router.py` prefix `/api/diagnostics`) |
| `nursingErApi.ts` sends `administered_dose`, `route`, `witness_user_id` | `eMARCreate` expects `{ prescription_item_id, status, dose_given, scheduled_time?, notes? }`; notes have minimum length requirements for held/refused/missed states. |
| Legacy UI sends `encounter_type: "EMERGENCY"` / `"DAYCARE"` | `EncounterTypeEnum` is `"OPD" | "IPD" | "ER"`. |
| Legacy UI sends `admission_type: "ELECTIVE"` / `"TRANSFER"` | `AdmissionTypeEnum` is `"ROUTINE" | "EMERGENCY" | "MATERNITY" | "TRANSFER_IN"`. |
| Legacy UI sends `payment_method: "CARD"` | `PaymentMethodEnum` is `"CASH" | "CREDIT_CARD" | "INSURANCE" | "UPI" | "BANK_TRANSFER" | "ADVANCE_ADJUSTMENT"`. |

## 3. Core Verified Operational Endpoints

- **Patients & MPI:** `POST /api/patients` (`PatientCreate` with six-digit pincode validation and exact MRN/ABHA duplicate rejection); `GET /api/patients`; pincode suggestions; UI quick search, summary card and patient timeline.
- **OPD:** `POST /api/opd/appointments`; appointment status update; appointment waitlist; UI queue summary and doctor queue.
- **ADT:** `POST /api/adt/encounters` supports direct IPD and ER encounter creation without an OPD appointment; `POST /api/adt/admissions` uses row locking and returns conflict on contention; transfers and discharge endpoints exist.
- **Clinical & ER:** clinical notes; signed-note medico-legal lock; vitals/NEWS2; CPOE allergy hard-stop; order sets; eMAR; fluid I/O; ER triage, MLC and police intimation.
- **Diagnostics:** categories, service catalog, bundles, diagnostic orders, task worklist, panic alerts and result entry.
- **Pharmacy:** formulations, inventory batches, DDI checks, prescriptions/dispense, BCMA verification and controlled-substance workflows.
- **Billing:** invoices, line items, finalization, discounts, payments, deposits, tariff resolution and cashier shifts. Invoice payment accepts an idempotency header, but the existing implementation is not equivalent to the full persisted key + payload-fingerprint contract in DEP-06.
- **Insurance:** providers, plans, plan tariffs, estimates, patient policies, pre-authorizations, claims and settlement.
- **Real-time:** WebSocket streams include panic labs, ER trauma, housekeeping and break-glass.

## 4. Known Architecture Boundary

The current backend runtime resolves a tenant database using a tenant context containing a single branch code. User, doctor and department models inspected to date do not yet provide the target clinic-wide user identity plus first-class branch membership/doctor affiliation model. This is a known gap against the approved clinic-as-tenant / multi-branch architecture; do not implement branch switching or branch-scoped directory assumptions in the frontend until DEP-02B is resolved.

