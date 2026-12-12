# Outstanding Backend Dependencies Register

This register tracks backend contracts required by the replacement frontend. It is reconciled against the merged backend baseline on `main` at DEP-02A merge commit `0f5c68ac8eb891c61e4d4206343d5eb5d5c52a45`.

Frontend code must not fabricate missing backend behavior, policy decisions, clinical facts, financial state, or authorization.

## Accepted Dependencies

| ID | Owning Backend Domain | Contract Resolution | Status |
|---|---|---|---|
| **DEP-01** | `identity` | Dedicated `AuthMeResponse` for `GET /api/auth/me` returns authoritative, DB-derived, sorted and deduplicated top-level `permissions: list[str]`; superuser authority remains the strict `is_superuser === true` flag and does not add a wildcard permission literal. Administrative `UserMeResponse` remains unchanged. | Implemented and previously fully validated on the original DEP-01 branch (run `48964122716`). Replayed onto current `main` in `fix/dep-01-auth-me-main-integration`; **draft PR #113 is open and mergeable, but not merged**. The integrated branch still requires fresh CI. Frontend auth integration remains blocked until merge and verification. |
| **DEP-02A** | `identity` / `seed.py` | Canonical permission catalog and starter role grants reconciled; adds `patients:register` and `config:read`, nurse clinical workflow grants, and Reception/Laboratory Technician starter roles. Existing tenant role customization is preserved by additive seeding. | **Merged** to `main` in PR #111, commit `0f5c68ac8eb891c61e4d4206343d5eb5d5c52a45`; required CI passed. |
| **DEP-02B** | `identity`, control plane, tenant/branch architecture | Clinic-as-tenant / branch-as-first-class-entity membership and affiliation model, branch-aware authorization and least-privilege doctor/department directories. Existing implementation binds one branch code to one tenant database and does not yet provide canonical user/doctor/department branch affiliations. | **Blocked by architecture and migration decisions.** Do not infer branch membership from department, subdomain, or naming. No branch selector or branch-scoped directory should be implemented until the contract is approved. |

## Current Starter Role Baseline (DEP-02A)

The current seed path defines these eight built-in roles:

- `ROLE_ADMIN`
- `ROLE_DOCTOR`
- `ROLE_NURSE`
- `ROLE_RECEPTION`
- `ROLE_LAB_TECH`
- `ROLE_PHARMACIST`
- `ROLE_BILLING`
- `ROLE_AUDITOR_READONLY`

Important boundaries:
- Reception receives patient registration and OPD scheduling permissions; it does not receive general chart-write permission.
- Laboratory Technician receives patient read and diagnostic read/write; independent verification remains separate.
- Nurse receives `nursing:read` and `nursing:write`.
- Doctor receives `clinical:read`.
- Admin receives `config:read` and `config:write`.
- Auditor receives `config:read`.
- Billing retains `billing:read`, `billing:write`, `procurement:approve`, and `finance:read`; DEP-02A deliberately does not grant `billing:pay` or `insurance:write` as blanket role permissions.
- Insurance/TPA Coordinator, Triage Nurse, and ADT Officer are not part of this pilot starter-role seed baseline. Do not treat those role templates as implemented.

## P0 Dependencies (Required for Safe Core Clinical, Financial & RBAC Operations)

| ID | Owning Backend Domain | Missing / Required Contract | Frontend Impact |
|---|---|---|---|
| **DEP-03** | `patients` | Duplicate-check endpoint with privacy-safe candidate matching; `is_dob_estimated` on patient create/response; persisted `Idempotency-Key` on patient creation. | Intake cannot safely present duplicate candidates or distinguish exact DOB from age-derived estimates without server support. |
| **DEP-04** | `policies`, `billing`, `encounters` | Versioned visit evaluator (proposed `POST /api/policies/evaluate-visit`) with integer paise, configurable revisit eligibility, doctor/department/specialty rules, encounter status, authorized exception reason and transparent quote. Replace hardcoded 7-day and rupee-float revisit behavior. | Frontend cannot determine New vs Revisit or quote consultation charges authoritatively. |
| **DEP-05** | `policies`, `diagnostics`, `encounters`, `billing` | Configurable payment-gate evaluator (proposed `POST /api/policies/evaluate-payment-gate`). Collection location and gate timing must be separate policy dimensions. Cover diagnostics, OPD, direct IPD deposits and pharmacy; enforce transitions server-side with audited emergency exceptions. | Frontend must not hardcode prepayment, collection desk, insurer authorization, deposit or emergency bypass rules. |
| **DEP-06** | `patients`, `encounters`, `clinical`, `adt`, `diagnostics`, `pharmacy`, `billing` | Persisted idempotency keys and canonical payload fingerprints across mutating workflow endpoints, with replay, mismatch conflict, concurrency and recovery semantics. Existing invoice-payment key behavior is only a compatibility baseline, not proof of the complete contract. | Network retries must not create duplicate patients, appointments, encounters, admissions, orders, prescriptions or payments. |

## P1 Dependencies (Required for Complete Lifecycle & Continuity)

| ID | Owning Backend Domain | Missing / Required Contract | Impact |
|---|---|---|---|
| **DEP-07** | `encounters`, `ui` | Appointment classification, encounter linkage and visit-evaluation references; patient timeline must include standalone encounters, admissions, transfers and discharges with correct category access. | Preserves Appointment vs Encounter lineage and complete longitudinal branch-local history. |
| **DEP-08** | `clinical`, `er` | Controlled signed-note addendum workflow; persisted ER worklist; unidentified emergency patient intake protocol. | Required for safe ED triage persistence and medico-legal amendments. |
| **DEP-09** | `opd`, `adt`, `surgery`, `bloodbank`, `policies` | Masked public display tokens; live discharge clearances; complete OT/blood-bank operational listings; versioned workflow policies. | Removes remaining operational placeholders and local policy fallbacks. |

## P2 Dependencies (Ancillary Completeness)

| ID | Owning Backend Domain | Missing / Required Contract | Impact |
|---|---|---|---|
| **DEP-10** | `service_ops`, `integrations`, `quality`, `documents` | Biomedical equipment lifecycle; blood-bank cold-chain; quality rounds and emergency drills; antibiogram; secure patient/insurance document upload and download. | Ancillary modules remain explicitly pending backend integration until their contracts exist. |

## Architecture and Implementation Guardrails

- One clinic is one tenant/database; a clinic may contain multiple branches. Current backend provisioning/runtime still treats a branch code as the tenant database boundary. DEP-02B must resolve this mismatch before branch-aware frontend behavior.
- Patient identity and clinical records are branch-specific. No tenant-wide MRN, hidden global patient identity, automatic cross-branch matching or automatic merge.
- Cross-branch patient import/pull is explicit, permissioned, provenance-preserving and audited; it creates a destination-branch identity and does not create live shared-chart access.
- Backend permissions and policy evaluations are authoritative. UI route visibility is not authorization.
- Monetary values use integer minor units (INR paise); never calculate rupee floats.
- Do not implement Stage 2 Unified Intake until DEP-01 is merged and verified, DEP-02B branch context is contractually resolved, and DEP-03 through DEP-07 contracts are available or explicitly scoped.
