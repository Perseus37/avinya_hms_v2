# Avinya HMS — Enterprise Readiness Audit

**Audit status:** Initial repository-wide evidence review; remediation backlog opened  
**Baseline:** `main` at `41614d24f31f3b7ece9623c910ee0155b3312ee8`  
**Audit date:** 2026-11-24  
**Scope:** Source code, migrations, automated tests, CI workflows, deployment manifests, and project documentation  
**Data boundary:** No production credentials, production database, patient data, or live hospital environment accessed.

> **Conclusion: NOT READY for production hospital workloads or real patient data.** The repository has substantial implementation breadth and useful automated controls, but critical runtime identity/isolation, privacy enforcement, audit integrity, and clinical/financial workflow gates remain unproven or incomplete. Passing CI is not a production-readiness certification.

This report is an evidence-based engineering assessment, not a legal opinion, penetration-test report, clinical validation, regulatory certification, or independent deployment audit. Findings marked “unverified” require evidence from an approved staging or production-like environment.

## 1. Executive assessment

| Readiness area | Current assessment | Main reason |
|---|---|---|
| Product/domain breadth | Strong implementation breadth | Many clinical, operational, finance, integration, and administration domains exist |
| Tenant isolation | **Critical gap** | Tenant DB routing changes database name but retains one global DB username/password |
| Authentication and authorization | Partial | Tenant sessions, MFA and permission dependencies exist; control-plane rate-limit failure mode needs correction |
| Privacy and data governance | **Critical gap** | Consent policy is not a universal authorization gate; production enforcement and data lifecycle remain incomplete |
| Audit integrity | **Critical gap** | ORM guards do not prove raw-SQL append-only behavior for every ledger |
| Clinical and financial workflows | Partial | Many state machines and billing controls exist; required consultation/lab payment gates are absent |
| PostgreSQL/migrations | Good foundation, incomplete operational proof | PostgreSQL 17 CI coverage exists, while most workflow tests use SQLite |
| Backup and disaster recovery | Partial | Backup/restore code and tests exist; host/off-host/attachment recovery exercise remains unverified |
| Deployment and availability | Not enterprise-HA proven | Production Compose is a single-host starting point; capacity and failover evidence is absent |
| Frontend quality | Buildable, weak workflow-test evidence | UI builds and narrow unit tests exist; no browser-driven clinical workflow suite found |
| External interoperability | Implementation foundation only | Synthetic tests exist; live partner sandbox/conformance evidence is absent |
| Compliance claims | **Documentation risk** | Some documents state “100% certified” / “certified production-ready” without evidence of certification |

## 2. Evidence baseline and review limits

### Verified repository/CI facts

- The reviewed `main` commit is `41614d24f31f3b7ece9623c910ee0155b3312ee8`.
- Mainline workflow run [#45147254991](https://github.com/Perseus37/avinya_hms_v2/actions/runs/45147254991) completed successfully for that commit.
- Monitoring PR #106 head `69280129fe26ad8a9cb8f039bdf25bfbac168c55` has a successful full release-gate run [#45243900552](https://github.com/Perseus37/avinya_hms_v2/actions/runs/45243900552). The publish/attest job was skipped for the pull-request event, as expected. PR #106 remains draft and unmerged.
- AUD-004 PR #71 remains open and draft. Its unresolved database-identity, source-boundary, and raw-SQL evidence requirements remain release blockers. This audit does not close or modify that work.
- The repository contains 26+ domain packages, separate tenant and control-plane migration histories, a hospital UI, an onboarding UI, and a broad pytest suite.
- The core pytest fixtures create SQLite databases. The opt-in PostgreSQL 17 integration file currently contains three focused tests.
- The two UI packages have narrow test files for role mapping and onboarding constants. No Playwright/Cypress/browser E2E suite was found in the repository tree.
- The restore-drill test in `tests/test_45_offhost_backups_and_restore_drills.py` mocks database engine, subprocess, and inspection calls. It is not an actual host-level recovery exercise.

### Not inspected or proven

No live infrastructure, cloud account, secret manager, network ACL, external ABDM/NHCX sandbox, hospital analyzer, real mail/webhook destination, production restore, penetration test, or independent clinical/legal sign-off was inspected. No statement in this report should be read as evidence that these exercises have occurred.

## 3. Prioritized findings

Severity:
- **P0 / Critical:** Blocks real patient-data production use or a safe hospital pilot.
- **P1 / High:** Must be closed before production rollout or before enabling the affected capability.
- **P2 / Medium:** Required for accurate product contracts, supportability, or planned scale.

### ER-001 — Runtime database identity is shared across tenants and services

**Severity: P0 / Critical**  
**Evidence:**
- `backend/core/config.py`: `DATABASE_URL` is constructed from global `POSTGRES_USER` and `POSTGRES_PASSWORD`.
- `backend/core/database.py`: `build_db_url(db_name)` changes only the database component of that same URL; `get_db()` selects the tenant DB name from the control-plane registry and reuses the shared credentials.
- `backend/scripts/bootstrap.py`: provisioning and migration paths use the same global PostgreSQL identity.
- `docker-compose.prod.yml`: API, worker, HL7 listener, onboarding portal, db-init, and DB services receive the broad `.env.production` environment file.
- `deployments/postgres-roles.sql` defines `hms_app`, but the inspected runtime connection path does not select that role. The grants shown in that file are not a complete per-tenant identity/CONNECT policy.

**Impact:** Database-per-tenant currently describes the storage layout, but the runtime credential boundary is not tenant-specific. A compromised runtime component can potentially authenticate to databases beyond the tenant it is serving. Control-plane and tenant services also receive a broad shared credential set. This is the central AUD-004 identity issue.

**Required closure evidence:**
1. Separate control-plane, tenant API, worker, HL7, migration, backup, restore, and monitoring identities.
2. Tenant runtime credentials are source-bound and can connect only to the intended tenant database; no fleet-wide tenant credential bundle is available to normal runtime services.
3. Database ownership, CONNECT, schema, table, sequence, and default-privilege inventories are reviewed from PostgreSQL catalogs.
4. Negative tests prove Tenant A runtime identity cannot connect to Tenant B or control-plane DB; control-plane identity cannot query tenant clinical data; normal runtime identities cannot perform DDL or privileged role changes.
5. Secret bootstrap, rotation, revocation, connection invalidation, and recovery are exercised.
6. Independent review approves the effective privilege oracle and evidence set.

**Disposition:** Keep AUD-004 blocked. Do not replace this with application-only tenant filters.

### ER-002 — Consent/privacy policy is not end-to-end production enforcement

**Severity: P0 / Critical**  
**Evidence:**
- `backend/domains/privacy/runtime.py`: when no active consent policy revision exists, evaluation uses mode `OFF`.
- `backend/domains/privacy/data_use_points.py` defines registered data-use points, and CI checks route coverage for GET paths.
- `docs/PRODUCTION_READINESS_ROADMAP.md` explicitly states that the consent ledger is not a universal authorization gate, POST/PUT/PATCH response coverage and non-GET exports need review, ENFORCE is not activatable, and no deletion/anonymisation path exists.
- The same roadmap states legal holds are not consumed by a purge workflow and no tenant inventory adapters are configured.

**Impact:** Consent capture and policy evaluation scaffolding must not be represented as complete DPDP enforcement. A consent record does not automatically govern every clinical, administrative, export, background, integration, or federation use.

**Required closure evidence:**
1. Inventory every patient-data read, write, response, print, export, background job, integration, analytics, and federation disclosure.
2. Define and implement the production authorization policy for each purpose/action/scope, including default-deny behavior where required.
3. Add negative tests for absent, expired, withdrawn, mismatched-scope, invalid, and revoked consent across all relevant routes and non-HTTP paths.
4. Implement approved data-principal access/correction/grievance/erasure workflows with retention, legal-hold, backup, export, and integration semantics.
5. Obtain jurisdiction-specific legal/privacy review and record accountable hospital data-protection ownership.

### ER-003 — OPD consultation prepayment and lab payment gates are absent

**Severity: P1 / High**  
**Evidence:**
- `backend/domains/encounters/opd_router.py`, `book_appointment()`: assigns a daily queue token and creates a SCHEDULED appointment without checking payment state.
- The OPD transition to `IN_CONSULTATION` calls `auto_bill_opd_consultation()`; it does not require a paid consultation.
- `backend/domains/diagnostics/router.py`, `place_diagnostic_order()`: creates an ACTIVE diagnostic order and PENDING tasks, then adds charges to a draft invoice without checking payment.
- `tests/test_04_wards_opd_and_adt.py` and `tests/test_05_diagnostics_and_lis.py` exercise appointment/token and lab-order creation without a payment prerequisite.

**Impact:** The current behavior conflicts with the product requirement that consultation payment precede OPD token issuance and lab payment precede lab order execution.

**Required closure evidence:**
1. Define the exact paid/partial/advance/insurance/split-payment rules for each workflow.
2. Enforce payment authorization atomically before token issuance and before lab task activation/collection.
3. Prevent race conditions, duplicate payment callbacks, and stale invoice-state reads from bypassing the gate.
4. Define documented emergency/exception policy with actor, reason, expiry, and audit trail if exceptions are permitted.
5. Add negative tests for unpaid, partial, reversed, refunded, cancelled, concurrent, and duplicate payment scenarios.

### ER-004 — Control-plane authentication rate limits fail open on Redis errors

**Severity: P1 / High**  
**Evidence:**
- `backend/core/dependencies.py`, `RateLimiter._check()`: sensitive behavior is selected using `self.scope.startswith(("auth_login", "auth_mfa"))`.
- `backend/control_plane/services/auth.py` uses scopes `control_plane_auth_login` and `control_plane_auth_mfa`, which do not match those prefixes.
- `tests/test_33_control_plane_operator_auth.py` covers named operator MFA login/logout, but does not test Redis outage behavior for these scopes.

**Impact:** Redis failure can bypass the intended fail-closed rate-limit behavior on control-plane login/MFA routes. Database account lockout is a separate safeguard, not a substitute for correct rate-limit outage handling.

**Required closure evidence:**
1. Replace fragile name-prefix classification with an explicit fail-closed policy/flag for sensitive authentication limiters.
2. Add tests for missing Redis, Redis connection errors, pipeline errors, malformed counters, and TTL recovery for tenant and control-plane login/MFA paths.
3. Prove 503/fail-closed behavior and that no authentication attempt proceeds without the required limiter.

### ER-005 — Audit immutability is not proven against raw SQL across all ledgers

**Severity: P0 / Critical**  
**Evidence:**
- `backend/control_plane/models.py` protects `ControlPlaneAuditLog` with SQLAlchemy before-update/delete listeners.
- `backend/domains/audit/models.py` includes database triggers for the security export register.
- ORM listeners do not prevent a sufficiently privileged database session from issuing direct SQL.
- AUD-004 review artifacts identify the control-plane audit table as lacking database triggers/functions and require a complete append-only inventory plus raw-SQL negative tests.

**Impact:** “Immutable” or “tamper-proof” cannot be claimed for every audit stream based only on ORM hooks. Privileged SQL access, migration/owner roles, and raw-SQL paths must be considered.

**Required closure evidence:**
1. Approved inventory of every append-only or tamper-evident table, its owner, grants, triggers, functions, and privileged exceptions.
2. Disposable PostgreSQL raw-SQL UPDATE/DELETE/TRUNCATE/ALTER/owner-change negative tests across all inventoried ledgers.
3. Independent effective-privilege review and controlled break-glass/retention exception model.
4. Verified external export/retention, integrity verification, and recovery procedures.

**Disposition:** Remains coupled to AUD-004; do not mark cleared based on ORM tests.

### ER-006 — Production backup, restore, and attachment recovery are not demonstrated

**Severity: P1 / High**  
**Evidence:**
- `deployments/backup-postgres.sh` and `deployments/restore-postgres.sh` implement host-level backup/restore flows.
- `tests/test_45_offhost_backups_and_restore_drills.py` mocks database/process inspection in its restore-drill test.
- `docs/PRODUCTION_READINESS_ROADMAP.md` states that host backup/restore on attached storage, off-host copy, attachments, and production restore remain unverified.

**Impact:** Backup code and synthetic tests do not establish recoverability, RPO/RTO, off-host retention, or complete patient-document restoration.

**Required closure evidence:**
1. Run a scheduled backup against a disposable production-like PostgreSQL 17 deployment with attached backup storage.
2. Verify encryption, checksums, off-host copy, access separation, retention, and restore into a new isolated database.
3. Restore attachments and prove database-to-file references resolve correctly.
4. Verify schema revisions, representative records, application login, and clinical/financial workflows after restore.
5. Record measured RPO/RTO, operator steps, failure alerts, and independent sign-off.

### ER-007 — Clinical UI end-to-end workflow evidence is insufficient

**Severity: P1 / High**  
**Evidence:**
- `hospital-ui/package.json` and `onboarding-ui/package.json` expose build/test scripts.
- The UI test tree contains only `hospital-ui/tests/roleMapping.test.js` and `onboarding-ui/tests/constants.test.js`.
- CI builds both UIs and runs those narrow tests; no browser E2E framework or clinical user-journey suite was found.
- `tests/test_67_branch_isolation.py` currently contains three focused cases: tenant-token branch-claim mismatch (401), procurement invoice/document list-detail-download isolation (empty/404), and insurance-provider catalog isolation (not listed/404). It does not exercise cross-tenant patient, encounter, medication, diagnostic, pharmacy, or billing records.
- The authentication implementation has positive controls: `get_current_user()` checks tenant slug and branch claims plus the server-side `AuthSession` owner, revocation, and expiry; production header-based tenant override defaults to disabled; `tests/test_33_control_plane_operator_auth.py` verifies a named operator's logout revokes the session. These focused checks do not substitute for clinical workflow-level cross-tenant denial tests.

**Impact:** TypeScript/Vite builds do not prove that registration, OPD, ADT, clinical notes, nursing/eMAR, pharmacy, LIS, billing, and discharge workflows work end to end for each role.

**Required closure evidence:**
1. Add browser-driven synthetic-data workflows for each frontline workspace and key role.
2. Test permission denial, session expiry/revocation, tenant switching, patient-context switching, and safe failure states.
3. Add accessibility, keyboard, responsive, print/PDF, and browser compatibility checks for critical screens.
4. Run a supervised hospital-user acceptance test with documented outcomes.

### ER-008 — External interoperability is not partner-conformance evidence

**Severity: P1 / High**  
**Evidence:**
- `tests/test_51_abdm_and_nhcx_gateways.py` tests local API behavior with synthetic payloads.
- `tests/test_52_hl7_mllp_analyzer_interface.py` tests parser/task workflows locally.
- `docs/PRODUCTION_READINESS_ROADMAP.md` states official ABDM/NHCX sandbox credentials and physical analyzer network configuration remain deployment tasks.

**Impact:** Internal serialization, callback handling, or parser tests do not establish certification, partner connectivity, consent-manager interoperability, production cryptographic trust, or device compatibility.

**Required closure evidence:**
1. Approved official sandbox credentials and partner test plans.
2. Protocol/profile conformance tests, negative signature/consent/replay cases, retry/idempotency, timeout, and outage handling.
3. End-to-end tests with a real test partner/analyzer on an approved isolated network.
4. Operational ownership, key rotation, incident handling, and monitoring for each enabled integration.

### ER-009 — Compliance and production-readiness documentation overstates assurance

**Severity: P1 / High**  
**Evidence:**
- `docs/complete_guide/06_SECURITY_PRIVACY_AND_COMPLIANCE.md` states “100% Certified” for DPDP, ABDM, NHCX, and NABH/JCI.
- `docs/SYSTEM_INVENTORY_AND_BOUNDARIES.md` labels multiple domains “CERTIFIED PRODUCTION-READY”.
- `docs/SYSTEM_ARCHITECTURE_AND_DESIGN.md` and `docs/SYSTEM_INVENTORY_AND_BOUNDARIES.md` contain stale repository identity, commit, and test-count references.
- The current readiness roadmap records privacy enforcement, live integration, production restore, and legal/privacy sign-off as outstanding.

**Impact:** These claims could mislead hospitals, partners, procurement, auditors, and internal release decisions. Software implementation and automated tests do not confer legal compliance or hospital accreditation.

**Required closure evidence:**
1. Replace unsupported “certified” and “production-ready” claims with precise implemented/tested/deployment-pending/externally-certified labels.
2. Add a dated evidence source and accountable owner to every assurance claim.
3. Reconcile documentation with current mainline code and remove stale repo/commit/test baselines.
4. Obtain formal external certification or accreditation evidence before using those terms.

### ER-010 — Availability and representative capacity are not proven

**Severity: P1 / High**  
**Evidence:**
- `docker-compose.prod.yml` is a single-host deployment topology.
- `docs/PRODUCTION_READINESS_ROADMAP.md` says the included k6 read baseline has not been run and is single-tenant/read-only rather than representative clinical/billing/reporting load.
- No live failover or host-loss exercise was found in the reviewed evidence.

**Impact:** There is no demonstrated high availability, multi-host recovery, capacity envelope, or agreed SLO/RPO/RTO.

**Required closure evidence:**
1. Define service SLOs, RPO/RTO, maintenance windows, and downtime procedures with hospital owners.
2. Run approved synthetic multi-tenant load covering clinical reads/writes, billing, reports, queues, integrations, and background work.
3. Exercise host loss, DB unavailability, Redis outage, certificate expiry, disk exhaustion, and backup failure.
4. Document the supported deployment topology and accepted single-host risk before the first live hospital.

### ER-011 — Financial state vocabulary needs reconciliation with product requirements

**Severity: P2 / Medium**  
**Evidence:** `backend/domains/billing/models.py` defines invoice states `DRAFT`, `UNPAID`, `PARTIAL`, `PAID`, and `VOID`. Refunds are represented separately through `RefundVoucher`; the invoice enum does not contain explicit `REFUNDED` or `CANCELLED` states.

**Impact:** Reporting, reconciliation, integrations, and operator workflows need an unambiguous distinction between void, cancellation, payment reversal, credit note, and refund.

**Required closure evidence:** Approve a financial state-transition matrix, map it to ledger entries and GST/credit-note rules, and test full/partial refund, reversal, cancellation, insurance settlement, and reconciliation outcomes.

### ER-012 — FHIR documentation is inconsistent with the current API surface

**Severity: P2 / Medium**  
**Evidence:** `backend/domains/fhir/router.py` implements read/search routes for Patient, Encounter, Observation, and Condition. `docs/OPERATIONS_RUNBOOK.md` describes a Patient-only read/search scope.

**Impact:** API consumers and operators may rely on incorrect resource support information.

**Required closure evidence:** Reconcile CapabilityStatement, implementation, API guide, supported search parameters, authorization, consent behavior, and conformance tests.

## 4. Positive controls worth preserving

The audit found meaningful engineering work that should be retained and expanded:

- Database-per-tenant routing exists, with tenant registry lookup and tenant/branch claims in the access token.
- Tenant access sessions are server-tracked and revocable; tenant MFA and control-plane MFA flows exist.
- Permission dependencies are used throughout domain routers.
- The code has clinical state machines, concurrency guards, independent diagnostic result verification, BCMA/controlled-substance workflows, and discharge controls.
- Billing uses integer paise, invoice/payment constraints, idempotency, overpayment guards, and payment reversal handling.
- Migration histories are separated for tenant and control-plane databases; PostgreSQL 17 migration tests run in CI.
- Dependency and container scanning, SBOM generation, Compose validation, and UI builds are part of the release-gate workflow.
- Monitoring PR #106 adds important scrape-secret, exporter credential, alert-rendering, and isolated webhook-delivery validation. It remains a draft and does not prove live production monitoring.

## 5. Remediation order

### Gate A — Before any real patient data or hospital pilot

1. ER-001: tenant/control-plane database identity and effective privilege isolation.
2. ER-002: production privacy policy enforcement and complete patient-data-use inventory.
3. ER-005: append-only audit integrity against raw SQL and privileged database paths.
4. ER-003: required OPD and lab payment gates, including approved exception handling.
5. Complete independent security review of AUD-004 before any federation trust or cross-branch disclosure is enabled.

### Gate B — Before production rollout

6. ER-004: control-plane authentication rate-limit fail-closed behavior.
7. ER-006: actual off-host database and attachment restore exercise with measured RPO/RTO.
8. ER-007: browser-driven end-to-end clinical workflows and hospital-user acceptance.
9. ER-008: external sandbox/partner conformance for each enabled integration.
10. ER-009: remove unsupported certification and production-readiness claims.
11. ER-010: capacity, failure, and downtime exercises with approved service objectives.

### Gate C — Before broad enterprise scale

12. ER-011: financial state/reconciliation vocabulary.
13. ER-012: FHIR documentation and conformance alignment.
14. Multi-tenant capacity, operational access review, periodic penetration testing, incident exercises, and recurring independent assurance.

## 6. Release decision

**Current decision: NO-GO for production PHI, live hospital onboarding, or federation activation.**

Synthetic-data development, local demonstrations, and controlled engineering validation may continue. This audit does not authorize production deployment, pilot use, partner onboarding, trust provisioning, or patient-data migration.

AUD-004 PR #71 remains blocked. Monitoring PR #106 remains draft/unmerged pending independent review. No code, production environment, secrets, database, or deployment state was changed as part of this audit report.

## 7. Supplemental findings — clinical and operational pass

### ER-013 — Direct eMAR endpoint can record administration without BCMA verification

**Severity: P0 / Critical if barcode verification is the approved bedside standard; otherwise P1 / High until an explicit clinical exception policy exists.**

**Evidence:**
- `backend/domains/clinical/nursing_er_router.py`, `record_emar_administration()`: accepts `status=ADMINISTERED`, rechecks allergy only, and inserts a `MedicationAdministrationLog` directly.
- `backend/domains/clinical/schemas.py`, `eMARCreate`: defaults status to `ADMINISTERED`; it has no BCMA verification token or reference.
- The separate `backend/domains/pharmacy/router.py` `/bcma/verify-and-administer` endpoint invokes `execute_bcma_administration()`, which validates patient, medication, dose, route, timing, allergy, and duplicate administration, then creates both eMAR and BCMA audit records.
- `tests/test_10_nursing_emar_and_er_mlc.py` explicitly treats direct eMAR POST as a successful administration path without wristband or medication barcode scans.
- `tests/test_49_bcma_and_controlled_substances.py` separately validates the BCMA route and its hard stops.

**Impact:** A client with the eMAR permission can record an administered dose without invoking the five-rights verification and duplicate-dose controls. The direct route also does not serialize on the prescription item or check for an already administered dose. This creates two different bedside administration safety paths, and the safer path is not enforced by the API.

**Required closure evidence:**
1. Clinical governance explicitly decides which wards, medication classes, and scenarios require BCMA.
2. If mandatory, make the direct endpoint incapable of creating `ADMINISTERED` records without a server-verifiable BCMA result; avoid trusting a client-supplied boolean.
3. If non-BCMA administration is allowed, implement a distinct exception workflow with qualified role, reason, second check where required, timestamp, and immutable audit attribution.
4. Add concurrent and repeated-dose negative tests against every administration endpoint.
5. Ensure the UI does not expose a weaker route as an equivalent bedside administration action.

### ER-014 — Admission cancellation hard-deletes the admission and cascades transfer history

**Severity: P1 / High**

**Evidence:**
- `backend/domains/encounters/adt_router.py`, `cancel_admission()`: releases the current bed and calls `db.delete(admission)`.
- `backend/domains/encounters/models.py`: `BedTransferLog.admission_id` has `ondelete="CASCADE"`; `InpatientAdmission.transfer_logs` is linked to that admission.
- The cancellation handler does not create a cancellation event or reason-bearing audit record before deletion.

**Impact:** Cancelling an admission can permanently remove its bed-transfer history. In a hospital record system, cancellation should normally preserve the admission attempt and its operational history rather than erase it. This can weaken auditability and incident reconstruction.

**Required closure evidence:**
1. Replace hard delete with a terminal cancelled/void state and mandatory reason, actor, and timestamp.
2. Preserve bed-transfer history and all related clinical/operational evidence.
3. Add a controlled correction/void workflow with authorization and audit event.
4. Test cancellation before/after bed assignment and after one or more transfers, proving historical records remain queryable and bed occupancy is reconciled.

### ER-015 — Pharmacy FEFO override is advertised but not representable by the request schema

**Severity: P2 / Medium**

**Evidence:**
- `backend/domains/pharmacy/router.py`, `dispense_medication()`: checks `getattr(disp_item, "override_fefo", False)` and tells callers to pass `override_fefo=True`.
- `backend/domains/pharmacy/schemas.py`, `DispenseItem`: declares only `prescription_item_id`, `batch_id`, and `quantity_to_dispense`; no `override_fefo` field or override reason exists.
- Pydantic's default extra-field behavior means the undeclared field is not a supported contract for the request.

**Impact:** The documented FEFO override cannot be used through the declared API contract. If strict FEFO is intentional, the error text is misleading; if a clinical/pharmacy exception is intended, the API has no controlled, attributable way to request it.

**Required closure evidence:**
1. Decide whether FEFO is absolute or allows an exception.
2. If absolute, remove the unreachable override branch and return actionable instructions.
3. If exceptions are allowed, add a typed override field, mandatory reason, permission check, actor attribution, and audit event.
4. Add API contract tests for both normal FEFO and authorized exception behavior.

### ER-016 — Payment reversal deletes the original receipt instead of preserving a reversal ledger

**Severity: P1 / High**

**Evidence:**
- `backend/domains/billing/router.py`, `reverse_payment()`: after reducing invoice paid balance and restoring an advance deposit where applicable, it calls `db.delete(receipt)`.
- `PaymentReceipt` has no reversal status, reversal timestamp, reversing actor, or reference to a compensating reversal record in `backend/domains/billing/models.py`.
- The current payment reversal test verifies balance restoration and subsequent invoice voiding, but does not assert preservation of the original receipt or a reversal ledger entry.

**Impact:** The original receipt is removed from the operational payment table. A financial audit trail should preserve the original receipt and record a compensating reversal with actor, reason, time, and external bank/provider reference. This is especially important for disputes, reconciliation, GST/accounting evidence, and incident reconstruction.

**Required closure evidence:**
1. Make payment receipts immutable after posting.
2. Represent reversals as separate linked records/events; do not delete the original receipt.
3. Require reversal reason, actor, timestamp, approval policy, and external reversal reference where applicable.
4. Ensure invoice balances are derived or reconciled from posted receipts and reversal entries.
5. Add tests proving original receipt retention, repeated-reversal rejection, and exact ledger/balance reconciliation.

### ER-017 — Payment idempotency is optional, so retry safety is caller-dependent

**Severity: P1 / High for online payment methods; P2 / Medium for manually entered cash receipts.**

**Evidence:**
- `backend/domains/billing/router.py`, `record_payment()`: `Idempotency-Key` is optional and `payload.transaction_reference` is also optional.
- `backend/domains/billing/schemas.py`, `PaymentReceiptCreate`: transaction reference is optional.
- `PaymentReceipt` has a unique constraint on `(invoice_id, transaction_reference)`; SQL databases permit multiple NULL values in this composite uniqueness constraint.
- `tests/test_06_pharmacy_and_billing.py` verifies duplicate prevention when the same idempotency key is supplied, but does not verify behavior when a retry omits both identifiers.

**Impact:** The API prevents duplicate recording only when the caller supplies a stable key/reference. A network retry or repeated request without one can create a second receipt and increase the paid balance. This is not a safe default for UPI/card/provider callbacks.

**Required closure evidence:**
1. Require an idempotency key for retryable payment submissions and provider callbacks, with a documented retention window and request-payload consistency check.
2. Enforce uniqueness for provider transaction references and define behavior for missing/duplicate references by payment method.
3. Persist request outcome so exact retries return the original result while mismatched payload reuse is rejected.
4. Add concurrent duplicate-request tests and retry tests for UPI, card, cash, insurance, and advance adjustment, as applicable.

### ER-018 — Federation discovery purpose is caller-asserted, not bound to an authorization scope

**Severity: P1 / High**

**Evidence:**
- `backend/domains/federation/router.py`, `discover_and_aggregate_patient_across_branches()`: `purpose` is accepted as a free-text query parameter with only length constraints (3–255 characters).
- The endpoint rejects a fixed list of emergency-purpose strings, but routine discovery does not validate `purpose` against an approved purpose vocabulary or bind it to a node-/scope-specific capability.
- Source-side `FederationTransferLog` stores the supplied `purpose` as audit metadata. The source data-use decision is evaluated against the fixed `federation.patient.discover` data-use point; it does not authorize the requested purpose value.
- `get_federated_node()` authenticates an active hospital node using its API key. That credential does not identify the individual clinician or staff member initiating the request.
- The route comments explicitly defer remote emergency disclosure until a node-bound, purpose/scope-bound capability and verifiable human actor assertion exist. The same authorization-binding gap remains relevant to routine disclosure, even though emergency labels are blocked.
- Existing federation security tests cover payload tampering, missing receipts, stale identifiers, allergy-sharing settings, and import retry recovery; the reviewed test file does not demonstrate rejection of an unapproved routine purpose or enforcement of purpose-specific disclosure scopes.

**Impact:** The source audit log can record a caller-selected purpose that is not independently authorized or verified. A compromised or misused partner key may request routine demographic disclosure under a purpose label chosen by the caller, while the source policy evaluates only the general discovery data-use point. The audit record therefore proves what the caller supplied, not that the purpose was permitted or that a named clinician initiated the request.

**Required closure evidence:**
1. Define an approved purpose vocabulary and the permitted data categories/actions for each purpose.
2. Bind each request to a server-verifiable, short-lived capability scoped to the authenticated partner node, purpose, patient/selector, destination, and allowed data categories; reject unknown or mismatched scopes.
3. Introduce a verifiable human actor assertion for workflows that require clinician-level attribution; do not trust an unsigned identity header.
4. Preserve source-side audit events with both the authenticated node identity and verified actor/capability identifiers, while minimizing patient identifiers.
5. Add negative tests for unknown purposes, purpose/scope mismatch, cross-destination replay, revoked capability, expired capability, and attempts to obtain demographics/allergies outside the authorized category.
6. Keep remote emergency disclosure disabled until its stronger actor, purpose, and emergency authorization protocol is independently validated.

### ER-019 — CPOE allergy pre-check can disclose patient allergy details without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/clinical/router.py`, `run_cpoe_allergy_check()` (POST `/api/clinical/cpoe/allergy-check`, also aliased as `/api/clinical/orders/check-allergy`): accepts `patient_id` and `allergen_keywords`; its only dependency is `RequirePermission("patients:read", "pharmacy:write")`.
- The handler calls `check_allergy_hard_stop()` directly. It does not load/validate an active patient, call `evaluate_tenant_data_use()`, or attach a registered `x-privacy-data-use-point`.
- `backend/domains/clinical/services.py`, `check_allergy_hard_stop()`: queries active severe/anaphylactic `PatientAllergy` rows for the supplied patient ID. On a match it raises HTTP 409 with the allergy name, severity, reaction description, and an order-blocked message. A non-match returns `{"status":"SAFE"}`.
- `backend/domains/privacy/data_use_points.py` has no data-use point for either CPOE allergy-check route. Existing points cover patient MPI/allergy reads and pharmacy prescription reads, but not this pre-check disclosure.
- The existing general permission check does not establish that the caller is permitted to access the selected patient's allergy record under the active privacy policy.

**Impact:** A user with either broad `patients:read` or `pharmacy:write` permission can submit arbitrary patient IDs and medication keywords to test for severe allergies. The response can disclose allergy names and reaction details, or confirm absence of a matching severe allergy, without a patient-specific privacy decision. This is a concrete disclosure path, not merely missing test coverage.

**Required closure evidence:**
1. Resolve the patient from the tenant database and return a consistent not-found response for missing/inactive patients.
2. Add a dedicated registered data-use point for CPOE allergy safety checks and evaluate the active patient privacy policy before returning allergy-dependent results.
3. Define the clinical safety behavior when privacy policy denies a pre-check; do not silently return `SAFE` or bypass an allergy hard-stop. Use a clinically governed denial/exception workflow.
4. Minimize response details to the authorized clinical need; avoid exposing reaction text to callers who only need a hard-stop result.
5. Add negative tests for denied consent/policy, inactive/nonexistent patient, unauthorized role, no matching allergy, matching severe allergy, and both route aliases.
6. Verify audit events identify the actor, patient, data-use point, decision, and time without unnecessarily duplicating sensitive reaction text.

### ER-020 — Direct nursing eMAR administration exposes detailed allergy data through an unscoped hard-stop response

**Severity: P1 / High**

**Evidence:**
- `backend/domains/clinical/nursing_er_router.py`, `record_emar_administration()` (POST `/api/nursing/encounters/{encounter_id}/emar`): accepts callers with `adt:write` OR `pharmacy:dispense`, validates the encounter and prescription-item relationship, then calls `check_allergy_hard_stop(db, enc.patient_id, [...])` when the requested status is `ADMINISTERED`.
- This write endpoint does not evaluate a patient privacy decision before invoking the allergy lookup. Its corresponding GET endpoint has a registered `nursing.emar.read` data-use point and evaluates patient policy; the POST path has no equivalent allergy-check data-use point.
- `backend/domains/clinical/services.py`, `check_allergy_hard_stop()`: on a severe/anaphylactic match, raises HTTP 409 containing allergy name, severity, and reaction description. The same helper is used by the CPOE allergy-check routes documented in ER-019.
- The separate pharmacy BCMA `/bcma/verify-and-administer` workflow has stronger bedside verification controls (see ER-013), but the direct eMAR route remains independently callable under its own permission dependency.

**Impact:** A caller permitted to record eMAR entries can use a medication-administration request to trigger a patient-specific allergy lookup and receive detailed allergy/reaction data without a patient-specific privacy decision. In addition, the endpoint remains a distinct direct administration path and must not be treated as equivalent to the BCMA-verified workflow.

**Required closure evidence:**
1. Decide through clinical governance whether direct eMAR administration is permitted at all, and define explicit ward/medication exceptions if BCMA is mandatory.
2. Ensure allergy hard-stop decisions are enforced without exposing unnecessary reaction details to callers; use a clinically safe, privacy-aware response that does not convert a denied privacy decision into an apparent safe-to-administer result.
3. Add a registered data-use point or equivalent approved authorization mechanism for the allergy lookup performed during administration, with actor/patient attribution and auditable decision.
4. Add negative tests for policy denial, unauthorized roles, patient/encounter mismatch, severe allergy match, and direct-vs-BCMA path parity; include repeated/concurrent dose safety checks.
5. Ensure UI and API clients cannot present the direct endpoint as a BCMA-equivalent path where bedside barcode verification is required.

### ER-021 — MLC police-intimation mutation returns sensitive case details without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/clinical/nursing_er_router.py`, `register_medico_legal_case()` (POST `/api/er/mlc`): permits `opd:write`, resolves an active encounter, creates the MLC with patient-linked medico-legal details, and returns the complete `MLCResponse` without a patient privacy decision.
- The same file's `record_mlc_police_intimation()` (PATCH `/api/er/mlc/{mlc_id}/police-intimation`): permits `opd:write` OR `adt:write`, loads and locks the MLC by ID, updates police-intimation fields, and returns the complete `MLCResponse`.
- `backend/domains/clinical/schemas.py`, `MLCResponse`: response includes patient ID, alleged history, identification marks, brought-by name/relation/phone, injury cause, police station, FIR number, and other case identifiers.
- Neither the POST registration nor PATCH police-intimation handler evaluates a patient privacy decision. By contrast, the MLC print endpoint in the same router resolves the patient and evaluates the registered `registry.mlc.print` data-use point before disclosure.
- `tests/test_10_nursing_emar_and_er_mlc.py` exercises successful MLC registration and police-intimation PATCH and asserts returned fields, but does not test privacy-policy denial or role-specific minimization.

**Impact:** A caller with either broad write permission can receive sensitive medico-legal and identifying patient details in the mutation response without the patient-specific privacy gate applied by the print workflow. The write operation may be legitimate, but its response is also a PHI disclosure and needs an explicit policy decision.

**Required closure evidence:**
1. Resolve the MLC's patient and evaluate an approved MLC police-intimation data-use point before returning patient-linked details.
2. Separate permission to record the police-intimation event from permission to receive the full MLC payload; return a minimal mutation acknowledgement where full case details are not required.
3. Preserve forensic locking and audit attribution for both registration and police-intimation; do not weaken duplicate-case or duplicate-intimation protection.
4. Add negative tests for privacy-policy denial, roles with write but no read permission, patient/case mismatch, and response-field minimization for both POST and PATCH; retain positive tests for registration, first intimation, and duplicate intimation.

### ER-022 — Birth/death registry creation responses disclose patient-linked certificate data without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/clinical/vital_registries_router.py`, `register_maternity_birth()` (POST `/api/registries/births`): requires `adt:write` OR `opd:write`, creates a birth record and (for live births) a linked newborn patient, then returns `BirthRecordResponse` without evaluating a patient privacy decision.
- `backend/domains/clinical/schemas.py`, `BirthRecordResponse`: includes mother/newborn patient IDs, newborn MRN, certificate number, attending doctor ID, birth time, delivery mode, weight, APGAR scores, and clinical notes.
- `certify_patient_death_mccd()` (POST `/api/registries/deaths`): requires `opd:write`, records death and closes the encounter/admission, then returns `DeathRecordResponse` without evaluating a patient privacy decision.
- `DeathRecordResponse` includes patient ID, certificate number, cause-of-death diagnosis ID, death time/manner, antecedent-cause notes, autopsy flag, and body handover recipient.
- The corresponding birth-list, birth-print, and death-print read paths explicitly evaluate registered patient data-use points. The creation responses do not.
- `tests/test_15_birth_death_registries_and_discharge_gate.py` asserts both POST operations return 201 and consumes the full response to obtain registry and newborn identifiers; it does not exercise privacy-policy denial or response minimization.

**Impact:** A caller authorized to perform a registry write also receives a full patient-linked clinical registry representation without an explicit patient privacy decision. This is a response disclosure issue; it does not imply that the underlying birth/death clinical write should be blocked.

**Required closure evidence:**
1. Separate permission to perform a statutory clinical registry action from permission to receive the full patient-linked response.
2. Evaluate an approved patient data-use point before returning patient-linked fields, or return a minimal creation acknowledgement containing only the record identifier and non-sensitive workflow status.
3. Preserve statutory record creation, newborn MPI linkage, encounter closure, bed release, and transaction integrity if the response is minimized or policy denies readback.
4. Add tests for policy denial, minimal response shape, authorized readback, and both stillbirth/live-birth and death-registration paths.

### ER-023 — Diagnostic result mutation response discloses prior patient result values without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/diagnostics/router.py`, `submit_task_result()` (PATCH `/api/diagnostics/tasks/{task_id}/result`): accepts `diagnostics:write` OR `diagnostics:verify`, loads the task and its order, and can evaluate prior results for the same patient through `evaluate_lab_delta_check()`.
- The delta-check helper's result is persisted on the task as `previous_result_value`, `delta_percentage`, and a delta flag. The handler then returns `previous_result_value`, `delta_percentage`, and `result_notes` in its JSON response.
- This mutation handler does not call `evaluate_tenant_patient_data_uses()` and has no registered privacy data-use point in `backend/domains/privacy/data_use_points.py`. Read endpoints for diagnostic orders, tasks, worklists, and panic alerts do evaluate patient data-use decisions.
- The delta-check lookup uses the order's patient ID, so the prior result is patient-linked historical clinical information, not merely metadata about the current task.

**Impact:** A user authorized to enter or verify a laboratory result can receive historical patient result values and clinical notes in the mutation response without a patient-specific privacy decision. The result-entry action may be valid while the historical comparison fields are not necessarily authorized for disclosure to that actor.

**Required closure evidence:**
1. Define whether diagnostic result entry/verification permission inherently includes access to prior patient results; if so, encode and audit that as an explicit purpose-specific policy rather than relying on the write permission alone.
2. Evaluate the patient privacy decision for the delta-check/history access and response before returning prior result values or notes.
3. Minimize mutation responses for actors who may update a task but are not authorized to read the patient's historical results.
4. Add negative tests for policy denial, write-only/verify-only roles, prior-result presence, and response minimization; preserve positive delta-check and critical-result workflows.

### ER-024 — Statutory financial registers export patient identifiers without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/reports/registers_router.py`, `get_cashier_shift_reconciliation()` (GET `/api/registers/cashier-shift-reconciliation`): permission is `billing:read` OR `finance:read`; it joins each payment receipt to its invoice and patient, then includes `patient_mrn` and `patient_name` in the transaction rows returned in JSON and in the optional CSV export.
- `get_ar_aging_ledger()` (GET `/api/registers/ar-aging`): permission is `billing:read` OR `finance:read`; it loads outstanding invoices with their patients and includes patient MRN/name, invoice number, payer source, and outstanding balance in the JSON sample and optional CSV export.
- Neither handler evaluates `evaluate_tenant_patient_data_uses()`, and neither route declares a patient-data-use point. The privacy data-use registry contains billing invoice read/search points, but no corresponding statutory-register disclosure points for these two endpoints.
- The same handlers return the patient-linked rows regardless of whether the caller requests JSON or CSV; changing the representation does not change the disclosure.
- The inspected handlers do not include a patient-policy denial path or tests proving that export is denied/minimized when patient disclosure is not permitted.

**Impact:** A caller with broad billing/finance read permission can retrieve or bulk-export identifiable patient financial records without a patient-specific privacy decision. This exposes MRNs, names, invoice/payment references, and financial balances through a reporting surface that is separate from the guarded invoice read/print routes.

**Required closure evidence:**
1. Define and register purpose-specific data-use points for cashier reconciliation and AR aging, including both JSON and CSV output modes.
2. Evaluate patient disclosure decisions for the exact patient set included in each response/export; do not authorize a whole unbounded export based solely on the caller's broad billing permission.
3. Where operational reconciliation does not require patient identity, provide a minimized/aggregated export; where identity is required, enforce an approved role, purpose, and patient-policy decision.
4. Add negative tests for denied policy, billing-read versus finance-read roles, JSON versus CSV parity, and multi-patient exports containing mixed policy outcomes.
5. Verify export audit records capture actor, purpose, filters/time window, record count, and export format without duplicating sensitive row contents in the audit event.

### ER-025 — CSV exports bypass patient privacy decisions enforced by the corresponding list endpoints

**Severity: P1 / High**

**Evidence:**
- `backend/domains/encounters/opd_router.py`, `list_appointments()` (GET `/api/opd/appointments?format=csv`): the CSV branch streams appointment rows containing patient MRN, patient name, and reason for visit, then returns before the JSON path's `evaluate_tenant_patient_data_uses()` call for `opd.appointments.search`.
- `backend/domains/encounters/adt_router.py`, `list_admissions()` (GET `/api/adt/admissions?format=csv`): the CSV branch streams patient MRN/name and admission details, then returns before the JSON path's `adt.admissions.search` privacy decision.
- `backend/domains/billing/router.py`, `list_invoices()` (GET `/api/billing/invoices?format=csv`): the CSV branch streams patient MRN/name and invoice financial details, then returns before the JSON path's `billing.invoices.search` privacy decision.
- In each route, the non-CSV paginated branch evaluates patient-specific decisions and returns 403 if any returned patient is denied. The corresponding CSV branch does not call that evaluator at all.
- `backend/domains/patients/router.py`, `list_patients()`, is an important contrast: its CSV row generator evaluates patient data-use decisions batch-by-batch and omits denied rows. It is not included as a bypass in this finding.
- `tests/test_61_streaming_export_and_registers.py` verifies that the CSV exports return successfully and contain expected columns, but does not test privacy-policy denial or JSON/CSV authorization parity for appointments, admissions, or invoices.

**Impact:** A caller with the route's ordinary read permission can bypass the patient-specific privacy gate by adding `format=csv`. The same patient-linked data that is denied by the paginated JSON endpoint can be bulk-exported through the alternate representation. The exposure includes appointment context, admission details, patient identifiers, and invoice balances.

**Required closure evidence:**
1. Apply the same patient-specific data-use decision to every row/batch streamed by these CSV endpoints before emitting that row; do not rely on OpenAPI metadata or the JSON branch's enforcement.
2. Define safe behavior for mixed authorization results in a stream (for example, omit denied rows with auditable decisions or reject the export before response headers are sent); ensure the chosen behavior is deterministic and documented.
3. Add paired JSON/CSV negative tests for denied policy, mixed allowed/denied patient sets, empty exports, pagination/filter parity, and large multi-batch exports.
4. Verify the streaming generator does not disclose rows before the relevant authorization decision and that policy evaluation/audit persistence works throughout stream iteration.
5. Add a route-level coverage assertion that every patient-linked export path enforces an approved data-use point, including future export formats.

### ER-026 — Insurance claims list exposes patient-linked financial and insurance data without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/insurance/router.py`, `list_insurance_claims()` (GET `/api/insurance/claims`): the endpoint requires `billing:read`, joins each claim to its invoice and patient, and returns `InsuranceClaimResponse` rows in the paginated JSON response.
- Its optional CSV branch additionally emits patient MRN/name, provider, claim status, claimed amount, insurer payable, patient copay, settled amount, and settlement UTR reference.
- Neither JSON nor CSV branch calls `evaluate_tenant_patient_data_uses()`; the endpoint has no `x-privacy-data-use-point` annotation.
- `backend/domains/privacy/data_use_points.py` defines patient insurance-policy read and insurance preauthorization/claim-document print points, but no list/search point for the claims collection.
- `tests/test_09_insurance_and_auto_billing.py` covers claim creation, settlement, and supporting-document PDF behavior; no patient privacy-denial test for the claims list or CSV export was found.

**Impact:** A billing-read caller can enumerate patient-linked insurance claims and financial responsibility data without a patient-specific disclosure decision. The separate guarded claim-document endpoint does not protect this collection/list route.

**Required closure evidence:**
1. Register an insurance-claims search/list data-use point and evaluate it for the exact patient IDs in the JSON page and every CSV batch.
2. Define mixed-policy export behavior and ensure no rows are emitted before their decisions are available.
3. Minimize identifiers/financial fields according to role and purpose; ensure settlement UTR and other payment references are not exposed to roles that do not need them.
4. Add negative tests for denied policy, mixed patient decisions, JSON/CSV parity, pagination, and multi-batch exports.

### ER-027 — Surgery schedule list exposes patient identifiers and procedure context without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/surgery/router.py`, `list_surgeries()` (GET `/api/ot/surgeries`): the endpoint requires either `adt:read` or `opd:read`, joins each schedule to its patient, and returns `SurgicalScheduleResponse` records in JSON.
- Its CSV branch explicitly emits case number, patient MRN, patient name, theatre, procedure name, lead surgeon, scheduled/actual times, and surgery status.
- Neither JSON nor CSV branch calls `evaluate_tenant_patient_data_uses()`; no patient-data-use point is declared for the list route.
- The separate completed-operative-note print route does enforce `ot.surgery.print`, demonstrating that a privacy gate exists for one surgical disclosure surface but not this schedule list.
- `tests/test_11_operation_theatre_and_surgery.py` verifies surgery scheduling, status transitions, and operative-note printing; no patient privacy-denial test for list or CSV output was found.

**Impact:** A user with broad OPD/ADT read permission can enumerate identifiable surgical schedules and associated procedure context without a patient-specific privacy decision. This exposes sensitive planned or completed care information beyond the guarded operative-note print flow.

**Required closure evidence:**
1. Register an OT surgery list/search data-use point and enforce it for both JSON pages and every CSV batch.
2. Define role- and purpose-based minimization for patient identifiers, procedure details, and schedule timestamps.
3. Add negative tests for denied/mixed decisions, JSON/CSV parity, pagination, and large exports.
4. Preserve operational access for authorized perioperative teams through explicit policy rather than relying on broad OPD/ADT permission alone.

### ER-028 — NHCX transaction retrieval returns patient-linked claim bundle without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/abdm/router.py`, `get_nhcx_transaction_log()` (GET `/api/nhcx/transactions/{transaction_id}`): permission is any of `billing:read`, `insurance:read`, or `auditor:read`.
- The handler returns `patient_id`, `encounter_id`, `claim_id`, adjudication metadata, rejection reason, and the complete parsed `bundle_json` stored in `NHCXClaimExchangeLog`.
- `backend/domains/abdm/models.py` defines the log as patient- and encounter-linked and stores the raw FHIR claim bundle and response bundle JSON.
- The handler does not load/evaluate the patient privacy decision, check an NHCX-specific data-use point, or validate the current consent artefact before returning the stored bundle. The route has no patient-data-use-point annotation.
- `backend/domains/abdm/services.py` does generate the initial claim bundle from internal insurance data, but the retrieval handler is a separate read path and does not repeat a consent/policy check.
- `tests/test_51_abdm_and_nhcx_gateways.py` validates claim submission, adjudication callbacks, and transaction-log retrieval, but does not test retrieval denial after consent revocation/expiry or patient-policy denial.

**Impact:** A caller with broad billing, insurance, or auditor read permission and a transaction identifier can retrieve stored patient-linked claim data without a patient-specific disclosure decision. Because the bundle is returned in full, the exposure may exceed the minimum transaction metadata needed for reconciliation or audit.

**Required closure evidence:**
1. Define a distinct NHCX transaction-read data-use point and evaluate it against the patient linked to the transaction.
2. Enforce current consent/authority semantics for the requested operation, including revocation and expiry behavior; distinguish a lawful retained audit record from permission to disclose its full payload.
3. Return minimal transaction metadata by default; require a separately authorized purpose and role for full bundle retrieval, with field minimization where possible.
4. Add negative tests for patient-policy denial, revoked/expired consent, wrong patient/transaction scope, each permitted role, and attempts to retrieve full bundle versus metadata.
5. Audit actor, purpose, transaction ID, decision, and whether a full payload was disclosed without copying the raw bundle into audit metadata.

### ER-029 — Clinical quality incident records expose patient-linked safety narratives without a patient privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/quality/router.py` exposes GET `/api/quality/incidents` and GET `/api/quality/incidents/{incident_id}` to callers with broad `clinical:read`, `nursing:read`, or `opd:read` permissions (detail also accepts `ipd:read` and `emr:read`).
- Both routes return `ClinicalIncidentResponse`, which includes `patient_id`, `encounter_id`, incident description, root-cause analysis, CAPA plan, severity, and lifecycle timestamps. These free-text fields can contain sensitive patient-safety, infection, adverse-drug-event, or treatment details.
- The same router's POST and PATCH mutation handlers return the same patient-linked response model without evaluating a patient privacy decision.
- `backend/domains/quality/models.py` links incidents to patient and encounter records; `backend/domains/quality/schemas.py` confirms the response exposes the identifiers and narrative fields.
- `backend/domains/privacy/data_use_points.py` contains no clinical-quality incident read/list/detail point, and the inspected quality routes do not call `evaluate_tenant_patient_data_uses()`.
- `tests/test_53_nabh_quality_indicators.py` exercises incident reporting, listing, detail retrieval, and CAPA lifecycle, but contains no patient privacy-denial or response-minimization tests.

**Impact:** A broadly read-authorized quality or clinical user can retrieve patient-linked incident narratives and investigation/CAPA details without a patient-specific disclosure decision. This is not merely an aggregate quality metric: the response contains case-level identifiers and free-text clinical narratives.

**Required closure evidence:**
1. Define a governed quality-incident data-use point and enforce it for list/detail and any mutation response that includes patient-linked data.
2. Separate authority to manage safety investigations from authority to disclose patient identity; provide minimized/redacted case responses where identity is not required.
3. Define mixed-patient list behavior and ensure filters/pagination cannot be used to infer denied cases.
4. Add negative tests for denied patient policy, roles with write-but-not-read authority, incident with no patient link, response minimization, and list/detail/mutation-response parity.
5. Audit actor, purpose, incident ID, patient decision, and disclosed field class without duplicating sensitive narrative text into audit metadata.

### ER-030 — Clinical chart mutation responses disclose patient-linked observations and narratives without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/clinical/router.py` defines `_evaluate_patient_read()` and `_evaluate_encounter_read()`; the corresponding GET endpoints for encounter vitals, SOAP notes, diagnoses, patient comorbidities, and physical examinations invoke those helpers with purpose-specific points.
- The mutation endpoints return patient-linked clinical response models without an equivalent privacy decision:
  - `record_encounter_vitals()` POST `/api/clinical/encounters/{encounter_id}/vitals` requires `adt:write` and returns `EncounterVitalResponse` (vital measurements, BMI, notes, encounter ID).
  - `create_soap_clinical_note()` POST `/api/clinical/encounters/{encounter_id}/notes`, `update_soap_clinical_note()` PUT `/api/clinical/notes/{note_id}`, and `sign_off_clinical_note()` PATCH `/api/clinical/notes/{note_id}/sign` require `opd:write` and return `ClinicalNoteResponse` with subjective, objective, assessment, and plan narratives.
  - `attach_encounter_diagnosis()` POST `/api/clinical/encounters/{encounter_id}/diagnoses` requires `opd:write` and returns the diagnosis plus clinical remarks.
  - `chart_patient_comorbidity()` POST `/api/clinical/patients/{patient_id}/comorbidities` accepts any of `patients:write`, `opd:write`, or `adt:write` and returns the comorbidity and clinical remarks.
  - `record_encounter_physical_exam()` POST `/api/clinical/encounters/{encounter_id}/physical-exams` accepts `opd:write` or `adt:write` and returns exam findings and notes.
  - `evaluate_encounter_news2()` POST `/api/clinical/encounters/{encounter_id}/vitals/news2` accepts `clinical:write`, `opd:write`, or `adt:write` and returns patient-linked NEWS2/qSOFA scores, deterioration risk, RRT trigger state, sub-scores, and clinical recommendation. Its paired historical-score GET endpoint invokes the encounter privacy helper using `clinical.encounter.vitals.read`; the POST handler does not.
- The corresponding list/read handlers call the privacy helper using `clinical.encounter.vitals.read`, `clinical.encounter.notes.read`, `clinical.encounter.diagnoses.read`, `clinical.patient.comorbidities.read`, and `clinical.encounter.physical_exams.read`; the mutation handlers above do not call it or declare a mutation-response data-use point.
- `backend/domains/clinical/schemas.py` confirms these response models contain clinical measurements, free-text notes, diagnosis remarks, comorbidity remarks, and physical-exam findings.
- `tests/test_08_emr_vitals_and_reports.py` exercises clinical note creation/edit/sign behavior, including concurrent edit/sign locking, but the inspected coverage does not test privacy-policy denial or mutation-response minimization for these endpoints.

**Impact:** A caller with a clinical write permission can receive the full clinical record representation as a side effect of charting or signing, even where the corresponding read path would deny disclosure under patient-specific policy. This finding concerns response disclosure; it does not imply that valid clinical documentation actions should be blocked.

**Required closure evidence:**
1. Separate authority to create/update/sign clinical documentation from authority to receive the full patient-linked representation in the response.
2. Apply the matching patient data-use decision before returning clinical fields, or return a minimal acknowledgement and require a separately authorized read for full details.
3. Preserve clinical write integrity, note signature locking, and urgent bedside workflows when response disclosure is denied or minimized.
4. Add negative tests for policy denial and write-only roles, plus authorized readback and response-minimization tests for vitals, notes (create/update/sign), diagnoses, comorbidities, physical exams, and NEWS2 scoring.
5. Verify the mutation response cannot be used as a read-policy bypass and that audit metadata records actor, patient/encounter, purpose, decision, and response class without duplicating clinical narratives.

### ER-031 — Patient MPI and allergy mutation responses return patient-linked records without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/patients/router.py`, `update_patient()`, PUT `/api/patients/{patient_id}`, requires `patients:write`, loads and updates an active patient, then returns the complete `PatientResponse`.
- `PatientResponse` in `backend/domains/patients/schemas.py` includes MRN, full name, date of birth, gender, phone, ABHA number, email, blood group, address, pincode, city/district/state/village, and emergency contact details.
- The corresponding GET `/api/patients/{patient_id}` evaluates `patients.mpi.read` and denies the response when the patient-specific decision is not allowed. The PUT handler does not evaluate that decision or declare a mutation-response data-use point.
- `backend/domains/patients/router.py`, `chart_patient_allergy()`, POST `/api/patients/{patient_id}/allergies`, requires `patients:write`, writes or updates the allergy record, synchronizes the central patient pointer, and returns `PatientAllergyResponse`.
- `PatientAllergyResponse` includes allergy ID, severity, reaction description, active state, and nested allergy metadata. The corresponding GET `/api/patients/{patient_id}/allergies` evaluates `patients.allergies.read`; the POST handler does not.
- `backend/domains/privacy/data_use_points.py` registers the MPI and allergy read points but no patient MPI update-response or allergy chart-response point.
- `tests/test_03_mpi_and_clinical_mdm.py` covers patient registration, allergy charting/idempotent updates, and allergy hard-stop behavior, but the inspected tests do not exercise privacy denial or mutation-response minimization for these endpoints.

**Impact:** A caller with patient write permission can receive broad demographic/contact data or allergy/reaction details in a mutation response even when the corresponding read endpoint would deny patient disclosure. The concern is the response payload, not whether a properly authorized clinical or registration update should be performed.

**Required closure evidence:**
1. Separate MPI/allergy write authority from authority to receive the full patient-linked representation.
2. Apply the applicable patient-specific decision before returning full response data, or return a minimal mutation acknowledgement and require a separately authorized readback.
3. Preserve clinical safety: allergy charting must still commit and propagate critical allergy indicators even if response disclosure is denied or minimized.
4. Add negative tests for denied policy and write-only roles, plus authorized readback and response-minimization tests for MPI update and allergy create/update.
5. Verify no mutation response bypasses MPI/allergy read policy; audit actor, patient, purpose, decision, and response class without copying sensitive values into audit metadata.

### ER-032 — ADT encounter create/update responses disclose patient-linked encounter records without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/encounters/adt_router.py`, `create_encounter()`, POST `/api/adt/encounters`, requires `adt:write`, locks and validates the patient, creates an active encounter, and returns the complete `PatientEncounterResponse`. The response includes `patient_id`, encounter type/status, start/end times, primary doctor, and department. The handler does not evaluate a patient privacy decision.
- `update_encounter()`, PUT `/api/adt/encounters/{encounter_id}`, requires `adt:write`, updates doctor/department/chief-complaint fields, and returns the same patient-linked response model without a patient privacy decision.
- The corresponding GET `/api/adt/encounters/{encounter_id}` evaluates `adt.encounters.read` against the encounter's patient ID before returning `PatientEncounterResponse`; the active-encounter list similarly evaluates `adt.encounters.active.read`.
- `backend/domains/privacy/data_use_points.py` registers the two GET read points but no encounter create/update mutation-response point.
- `backend/domains/encounters/schemas.py` confirms `PatientEncounterResponse` includes `patient_id` and encounter context.
- `tests/test_04_wards_opd_and_adt.py` exercises encounter creation as part of OPD/IPD workflows and duplicate-active-encounter handling. The inspected tests do not exercise privacy-policy denial or response minimization for encounter create/update responses.

**Impact:** A caller with ADT write permission can receive a patient-linked encounter representation from a mutation even when the corresponding encounter read endpoint would deny disclosure under the patient-specific policy. The finding concerns response disclosure, not whether a valid encounter creation or update should be blocked.

**Required closure evidence:**
1. Separate ADT encounter write authority from authority to receive the full patient-linked response.
2. Apply the applicable patient-specific decision before returning the full response, or return a minimal acknowledgement and require separately authorized readback.
3. Preserve encounter creation, duplicate prevention, update integrity, and OPD/IPD workflows when response disclosure is denied or minimized.
4. Add negative tests for denied policy and write-only roles, plus authorized readback and response-minimization tests for POST and PUT.
5. Verify that the mutation response cannot bypass `adt.encounters.read`; audit actor, patient/encounter, purpose, decision, and response class without duplicating chief-complaint text.

### ER-033 — OPD appointment mutation responses disclose patient-linked scheduling and visit context without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/encounters/opd_router.py`, `book_appointment()`, POST `/api/opd/appointments`, requires `opd:write`, accepts a patient ID and optional visit reason, creates the appointment, and returns the complete `AppointmentResponse`.
- `reschedule_appointment()`, PUT `/api/opd/appointments/{appointment_id}`, and `update_appointment_status()`, PATCH `/api/opd/appointments/{appointment_id}/status`, also require `opd:write` and return the same full response model after updating the record.
- `AppointmentResponse` in `backend/domains/encounters/schemas.py` includes `patient_id`, doctor and department IDs, appointment time, status, token number, free-text `reason_for_visit`, and linked encounter ID.
- The corresponding GET `/api/opd/appointments/{appointment_id}` evaluates `opd.appointments.read` against the appointment's patient ID before returning that response. The list endpoint evaluates `opd.appointments.search` for JSON results.
- `backend/domains/privacy/data_use_points.py` registers appointment read/search and print/history points, but no appointment create/reschedule/status mutation-response point.
- `tests/test_04_wards_opd_and_adt.py` covers successful booking, rescheduling, state transitions, and encounter binding. The inspected tests do not exercise patient-policy denial or response minimization for these mutation responses.

**Impact:** A caller with OPD write permission can obtain the patient-linked appointment representation, including the visit reason and encounter linkage, as a side effect of booking, rescheduling, or changing status even where the corresponding read endpoint would deny disclosure. This finding concerns response disclosure; it does not recommend blocking valid scheduling or status transitions.

**Required closure evidence:**
1. Separate OPD appointment write authority from authority to receive the full patient-linked response.
2. Apply the appropriate patient-specific decision before returning full details, or return a minimal acknowledgement and require separately authorized readback.
3. Preserve booking, overlap prevention, token allocation, appointment state transitions, encounter binding, and billing triggers when response disclosure is denied or minimized.
4. Add negative tests for denied policy and write-only roles, plus authorized readback and response-minimization tests for POST, PUT, and PATCH.
5. Verify that mutation responses cannot bypass `opd.appointments.read`; audit actor, patient/appointment, purpose, decision, and response class without duplicating visit-reason text.

### ER-034 — Diagnostic order create/update responses disclose patient-linked order and clinical context without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/diagnostics/router.py`, `place_diagnostic_order()`, POST `/api/diagnostics/orders`, requires `diagnostics:write`, accepts `patient_id` and free-text `clinical_notes`, creates the order and tasks, then returns the complete `DiagnosticOrderResponse`.
- `update_diagnostic_order()`, PUT `/api/diagnostics/orders/{order_id}`, also requires `diagnostics:write`, updates clinical notes/status, and returns the same response model.
- `DiagnosticOrderResponse` in `backend/domains/diagnostics/schemas.py` includes `patient_id`, `ordering_doctor_id`, status, clinical notes, and nested task details. `DiagnosticTaskResponse` can include result values, result notes, critical-panic state, rejection reason, and delta-check context.
- The corresponding GET `/api/diagnostics/orders` and GET `/api/diagnostics/orders/{order_id}` evaluate `diagnostics.orders.search` and `diagnostics.orders.read` against the affected patient IDs before returning order data. The POST and PUT handlers do not evaluate a patient-specific privacy decision.
- `backend/domains/privacy/data_use_points.py` registers diagnostic order search/read and task read/queue points, but no diagnostic order create/update mutation-response point.
- `tests` coverage inspected for diagnostic order creation/update does not establish negative tests for privacy denial or response minimization on these mutation routes.

**Impact:** A caller with diagnostic write permission can receive patient-linked order and clinical context as a side effect of creating or updating an order even where the corresponding GET route would deny disclosure under patient-specific policy. The finding concerns response disclosure; it does not imply that valid diagnostic ordering or status updates should be blocked.

**Required closure evidence:**
1. Separate diagnostic order write authority from authority to receive the full patient-linked order/task representation.
2. Apply the relevant patient-specific decision before returning full details, or return a minimal acknowledgement and require separately authorized readback.
3. Preserve order creation, task expansion, billing, status transitions, and urgent laboratory workflows when response disclosure is denied or minimized.
4. Add negative tests for denied policy and write-only roles, plus authorized readback and response-minimization tests for POST and PUT.
5. Verify mutation responses cannot bypass `diagnostics.orders.read`; audit actor, patient/order, purpose, decision, and response class without duplicating clinical narratives or result values.

### ER-035 — Pharmacy prescription create/update responses disclose encounter-linked medication details without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/pharmacy/router.py`, `write_prescription()`, POST `/api/pharmacy/prescriptions`, requires `pharmacy:write`, accepts an encounter ID, clinical notes, and medication/dosage items, then returns `PrescriptionResponse`.
- `update_prescription()`, PUT `/api/pharmacy/prescriptions/{prescription_id}`, also requires `pharmacy:write`, updates clinical notes/status, and returns the same response model.
- `PrescriptionResponse` in `backend/domains/pharmacy/schemas.py` includes `encounter_id`, prescribing doctor, clinical notes, and nested medication items with dosage instructions and requested/dispensed quantities. It omits patient name and MRN, but the encounter identifier directly links the returned medication/treatment details to a patient encounter.
- The corresponding GET `/api/pharmacy/prescriptions` and GET `/api/pharmacy/prescriptions/{prescription_id}` evaluate `pharmacy.prescriptions.search` / `pharmacy.prescriptions.read` against the encounter's patient ID before returning the prescription representation. The POST and PUT handlers do not evaluate a patient-specific privacy decision.
- `backend/domains/privacy/data_use_points.py` registers prescription search/read points but no prescription create/update mutation-response point.

**Impact:** A caller with pharmacy write permission can receive encounter-linked medication and dosage details through a mutation response even where the corresponding prescription GET route would deny disclosure under patient-specific policy. Patient name/MRN are omitted, which limits direct identity disclosure, but does not remove the patient linkage or sensitivity of the treatment details. The finding concerns response disclosure, not whether a valid prescription should be created or updated.

**Required closure evidence:**
1. Separate prescription write authority from authority to receive the full encounter-linked prescription representation.
2. Apply the applicable patient-specific decision before returning full details, or return a minimal acknowledgement and require separately authorized readback.
3. Preserve prescription creation, allergy/DDI hard-stops, dispensing integrity, and valid status updates when response disclosure is denied or minimized.
4. Add negative tests for denied policy and write-only roles, plus authorized readback and response-minimization tests for POST and PUT.
5. Verify mutation responses cannot bypass `pharmacy.prescriptions.read`; audit actor, patient/encounter, purpose, decision, and response class without duplicating clinical notes or dosage narratives.

### ER-036 — Diagnostic task result mutation response discloses prior patient laboratory result without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/diagnostics/router.py`, `submit_task_result()`, PATCH `/api/diagnostics/tasks/{task_id}/result`, requires `diagnostics:write` and/or `diagnostics:verify` depending on transition. It loads the task's parent order and patient-linked task history, updates the result lifecycle, and returns a response containing `delta_check_flag`, `previous_result_value`, `delta_percentage`, and `result_notes`.
- On `RESULT_ENTERED`, the handler calls `evaluate_lab_delta_check()` using `task.order.patient_id` and the service ID. It then copies the prior result value and computed comparison metadata into the mutation response. The prior value is historical patient laboratory data, not merely an acknowledgement of the new write.
- The response is returned after the database commit without evaluating a patient-specific data-use decision. The handler also has no mutation-response privacy point.
- The corresponding task/order read paths use patient-specific points including `diagnostics.order.tasks.read`, `diagnostics.tasks.pending.read`, and `diagnostics.tasks.panic.read`. These checks do not protect the PATCH response.
- `DiagnosticTaskResponse` in `backend/domains/diagnostics/schemas.py` confirms the task result, result notes, delta flag, previous result, and percentage fields are represented in the domain response schema.

**Impact:** A diagnostic writer/verifier can receive historical patient laboratory information and delta-check context through a result mutation response without the patient-specific decision used by the task read routes. The finding is specifically about the prior-result disclosure and response path; it does not challenge the clinical value of delta checking or require suppressing a clinically necessary panic alert.

**Required closure evidence:**
1. Separate authority to enter/verify a result from authority to receive prior patient results and detailed delta context.
2. Apply the appropriate patient-specific decision before returning prior-result fields, or return a minimal status acknowledgement and require separately authorized task readback.
3. Preserve delta-check computation, result lifecycle, separation of duties, and critical panic alert delivery.
4. Add negative tests for denied policy and write-only roles, plus authorized readback and response-minimization tests for RESULT_ENTERED, repeat result entry, sample rejection, and verification transitions.
5. Verify that the mutation response cannot bypass `diagnostics.order.tasks.read` or the relevant patient-specific task read point; audit actor, patient/order/task, purpose, decision, and response class without copying result values into audit metadata.

### ER-037 — Controlled-substance movement responses and ledger reads disclose encounter-linked narcotics records without a privacy decision

**Severity: P1 / High**

**Evidence:**
- `backend/domains/pharmacy/router.py` exposes POST `/api/pharmacy/controlled-substances/dispense`, `/return`, and `/waste`. The handlers require pharmacy/nursing/clinical write permissions and return `ControlledSubstanceMovementResponse` from `process_controlled_substance_movement()`.
- Dispense, return, and wastage requests accept optional `encounter_id` and `prescription_item_id`. The service persists these identifiers on `ControlledSubstanceMovementLog` and returns the movement record after commit.
- `ControlledSubstanceMovementResponse` in `backend/domains/pharmacy/schemas.py` includes encounter ID, prescription-item ID, movement type, quantity/balance, wastage reason, disposal method, batch number, and notes. The linked prescription item resolves to a medication and dosage instruction; the encounter identifies the patient context.
- GET `/api/pharmacy/controlled-substances/movements` returns the full movement ledger, including those patient-linked identifiers and clinical wastage/return notes. Neither the mutation routes nor the ledger GET declares a patient-specific privacy decision. The GET route also has no `openapi_extra` privacy data-use point.
- `backend/domains/privacy/data_use_points.py` registers `pharmacy.prescriptions.search/read` but no controlled-substance movement read or mutation-response point.
- `backend/domains/pharmacy/models.py` confirms that movement records persist `encounter_id`, `prescription_item_id`, `wastage_reason`, `disposal_method`, and `notes`. These fields are not merely aggregate stock balances.

**Impact:** A caller authorized to perform or list controlled-substance movements can receive encounter-linked narcotics transaction details and clinical wastage/return context through the mutation response or unrestricted ledger read path without the patient-specific disclosure decision applied to prescription reads. This is a response/read disclosure finding; it does not challenge dual-witness verification, vault balance controls, or the need to retain the perpetual controlled-substance register.

**Required closure evidence:**
1. Separate controlled-substance movement write authority from authority to receive encounter-linked movement details.
2. Apply a patient-specific decision when a movement is linked to an encounter/prescription item, or return a minimal mutation acknowledgement and require separately authorized readback.
3. Add a privacy-gated ledger read that evaluates each linked patient and handles non-patient-linked receipts/ward stock movements under an explicit approved purpose policy.
4. Preserve dual-witness credential checks, return caps, vault locking/balance integrity, wastage documentation, and perpetual auditability.
5. Add denied-policy and write-only-role tests for dispense, return, wastage, and ledger GET, plus authorized readback and minimal-response tests. Ensure non-patient-linked receipt records remain available under the approved inventory purpose.
6. Audit actor, movement, linked patient/encounter, purpose, decision, and response class without copying clinical notes, wastage narratives, or prescription details into audit metadata.

### ER-038 — Pharmacy medication-return response discloses prescription-linked return and credit details without a privacy decision

**Severity: P1 / High**

**Evidence:**
- POST `/api/pharmacy/prescriptions/{prescription_id}/return` in `backend/domains/pharmacy/router.py` loads the prescription and its encounter, validates each returned `PrescriptionItem` against that prescription, restores inventory, adjusts dispensing quantities, and creates `PharmacyReturnLog` records.
- The endpoint returns the created records directly as `list[PharmacyReturnLogResponse]` after commit. The response schema in `backend/domains/pharmacy/schemas.py` includes `prescription_id`, `prescription_item_id`, `returned_quantity`, `credit_amount_paise`, and free-text `return_reason`.
- The prescription ID and item ID link the return event to the patient's encounter and prescribed medication. The return reason may contain patient-care context; this is not merely an aggregate inventory acknowledgement.
- The return handler has no patient-specific call to `evaluate_tenant_patient_data_uses()` and no mutation-response privacy data-use point. The corresponding GET prescription route evaluates `pharmacy.prescriptions.read`; that read decision does not protect the return mutation response.
- The pharmacy return response is distinct from the controlled-substance movement ledger in ER-037: it covers ordinary prescription return records and their credit/return-reason details.

**Impact:** A caller with pharmacy write/dispense permission can receive prescription-linked return and credit details through the mutation response without the patient-specific disclosure decision used by prescription reads. This is a source-level authorization/privacy gap, not evidence of production exploitation.

**Required closure evidence:**
1. Separate permission to process a medication return from permission to receive prescription-linked return details.
2. Evaluate the patient-specific decision before returning detailed return records, or return a minimal acknowledgement and require separately authorized readback.
3. Preserve stock restoration, dispensed-quantity reconciliation, invoice credit/refund handling, and immutable return provenance.
4. Add denied-policy and write-only-role tests for the return endpoint, plus authorized readback and response-minimization tests.
5. Ensure audit metadata records actor, prescription/item, patient linkage, purpose, decision, and response class without copying the free-text return reason or other clinical details.

### ER-039 — Nursing eMAR creation response discloses encounter-linked administration details without a privacy decision

**Severity: P1 / High**

**Evidence:**
- POST `/api/nursing/encounters/{encounter_id}/emar` in `backend/domains/clinical/nursing_er_router.py` requires `adt:write` or `pharmacy:dispense`, validates that the prescription item belongs to the supplied encounter, writes a `MedicationAdministrationLog`, commits, refreshes, and returns the complete ORM record.
- The response schema `eMARResponse` in `backend/domains/clinical/schemas.py` includes encounter ID, prescription-item ID, administering user ID, scheduled/administered timestamps, status, dose given, and free-text notes. The prescription-item ID links the record to the medication and treatment context.
- The corresponding GET `/api/nursing/encounters/{encounter_id}/emar` declares `nursing.emar.read`, loads the encounter's patient ID, and calls `evaluate_tenant_patient_data_uses()` before returning administration logs.
- The POST handler performs encounter/item ownership validation and the clinical allergy hard-stop, but does not call the patient-specific privacy evaluator and has no mutation-response privacy data-use point. The privacy registry defines `nursing.emar.read` only.
- This finding concerns the successful eMAR creation response. It is distinct from ER-020, which concerns allergy details returned by the nursing eMAR allergy hard-stop path.

**Impact:** A caller authorized to record a nursing administration can receive encounter-linked medication administration details and free-text notes in the POST response without the patient-specific disclosure decision required by the corresponding GET route. This is a source-level privacy enforcement gap, not evidence of production exploitation.

**Required closure evidence:**
1. Separate authority to record the administration from authority to receive the complete patient-linked eMAR record.
2. Evaluate the patient-specific decision before returning detailed eMAR fields, or return a minimal creation acknowledgement and require separately authorized readback.
3. Preserve encounter/prescription-item ownership checks, allergy hard-stop behavior, medication administration lifecycle, and clinical audit provenance.
4. Add negative tests for denied patient policy and write-only roles, plus authorized readback and response-minimization tests for ADMINISTERED, HELD, REFUSED, and MISSED states.
5. Audit actor, patient/encounter, prescription item, purpose, decision, and response class without copying dose notes or clinical narratives into audit metadata.

### ER-040 — Nursing fluid-balance creation response discloses encounter-linked intake/output details without a privacy decision

**Severity: P1 / High**

**Evidence:**
- POST `/api/nursing/encounters/{encounter_id}/fluid-logs` in `backend/domains/clinical/nursing_er_router.py` requires `adt:write`, validates that the encounter is active, creates a `FluidBalanceLog`, commits, refreshes, and returns the complete record.
- `FluidLogResponse` in `backend/domains/clinical/schemas.py` includes encounter ID, recording user, intake/output direction, fluid type, volume, timestamp, and free-text notes. These are encounter-linked clinical monitoring details.
- The corresponding GET `/api/nursing/encounters/{encounter_id}/fluid-balance` evaluates patient-specific `nursing.fluid_balance.read` before returning the logs and calculated balance.
- The POST route does not evaluate a patient-specific data-use decision and has no mutation-response privacy data-use point. The privacy registry defines the read point only.
- The inspected `tests/test_04_wards_opd_and_adt.py` contains no fluid-balance test coverage; no negative privacy-denial or response-minimization coverage was found in that inspected test file.

**Impact:** A caller authorized to record a nursing fluid log can receive encounter-linked intake/output measurements and notes in the POST response without the patient-specific disclosure decision required by the corresponding GET route. This is a source-level privacy enforcement gap, not evidence of production exploitation.

**Required closure evidence:**
1. Separate authority to record fluid observations from authority to receive the complete encounter-linked log response.
2. Evaluate the patient-specific decision before returning detailed log fields, or return a minimal creation acknowledgement and require separately authorized readback.
3. Preserve active-encounter validation, intake/output accounting, timestamps, and clinical audit provenance.
4. Add denied-policy/write-only-role tests and authorized readback/response-minimization tests for intake and output entries, including notes.
5. Audit actor, patient/encounter, purpose, decision, and response class without copying clinical notes into audit metadata.

### ER-041 — ER triage creation/upsert response discloses encounter-linked emergency assessment without a privacy decision

**Severity: P1 / High**

**Evidence:**
- POST `/api/er/encounters/{encounter_id}/triage` in `backend/domains/clinical/nursing_er_router.py` requires `adt:write` or `opd:write`, validates an active ER encounter, and either updates the existing triage assessment or creates one. It commits, refreshes, and returns the complete ORM record.
- `ERTriageResponse` in `backend/domains/clinical/schemas.py` includes encounter ID, triaging user ID, acuity level, chief complaint, GCS and pain scores, airway/breathing/circulation status, suspected MLC flag, triage notes, and creation timestamp.
- The same router's GET `/api/er/triage-queue` declares `er.triage_queue.read` and evaluates patient-specific data-use decisions for the patient IDs associated with all active triage encounters before returning the queue.
- The POST handler does not call `evaluate_tenant_patient_data_uses()` and does not declare a mutation-response privacy data-use point. It validates encounter type and status, but those checks do not establish permission to disclose the patient-linked assessment in the response.
- For RED_RESUSCITATION, the handler also publishes an `ER_RESUSCITATION_ALERT` containing encounter ID, acuity, chief complaint, GCS score, suspected-MLC flag, and triaging user ID. The event payload is a separate downstream disclosure surface that should be covered by an explicit, purpose-bound policy and recipient review.
- The inspected `tests/test_04_wards_opd_and_adt.py` contains no ER triage create/upsert privacy-denial or response-minimization tests.

**Impact:** A caller authorized to write ADT/OPD data can receive detailed emergency triage information through the create/update response without the patient-specific disclosure decision applied by the triage-queue read route. RED resuscitation event publication additionally propagates selected clinical details to the tenant event stream without a visible patient-specific decision in this handler. This is a source-level privacy enforcement gap, not evidence of production exploitation.

**Required closure evidence:**
1. Separate permission to create/update a triage assessment from permission to receive its complete patient-linked response.
2. Evaluate the patient-specific decision before returning detailed fields, or return a minimal acknowledgement and require separately authorized readback.
3. Define and enforce the purpose, authorized consumers, minimization, and audit requirements for RED resuscitation event payloads; do not assume tenant scoping alone authorizes every consumer.
4. Preserve active-ER-encounter validation, triage upsert semantics, acuity escalation, and emergency workflow availability.
5. Add denied-policy/write-only-role tests, authorized readback and response-minimization tests, and event-consumer authorization/payload tests for RED_RESUSCITATION.

### ER-042 — Blood transfusion cross-match, issue, and reaction responses disclose patient-linked transfusion records without a privacy decision

**Severity: P1 / High**

**Evidence:**
- POST `/api/blood-bank/cross-match` in `backend/domains/bloodbank/router.py` validates an active encounter, loads the encounter patient and blood group, checks donor-bag compatibility, creates a `BloodCrossMatchOrder`, and returns the complete record with its blood-bag relationship.
- PATCH `/api/blood-bank/cross-match/{cross_match_id}/issue` and PATCH `/api/blood-bank/cross-match/{cross_match_id}/reaction` also return the complete `BloodCrossMatchResponse` after updating issue or adverse-reaction state.
- `BloodCrossMatchResponse` in `backend/domains/bloodbank/schemas.py` exposes encounter ID, patient ID, blood-bag ID and bag details, ordering/cross-match/issue actor IDs, issue timestamp, reaction type, and free-text reaction notes. The model links each order to both a patient and encounter; reaction notes can contain clinical observations.
- The three mutation handlers do not call `evaluate_tenant_patient_data_uses()` and declare no patient-specific mutation-response data-use point. The privacy data-use registry `backend/domains/privacy/data_use_points.py` includes registry and diagnostic study points but no blood-bank/transfusion point.
- The inspected `tests/test_12_blood_bank_and_radiology_pacs.py` tests compatibility hard-stops, successful cross-match, issue/billing, reaction quarantine, and date/expiry controls; it contains no patient-policy denial or response-minimization tests for these routes.

**Impact:** A caller authorized to perform a transfusion workflow can receive patient-linked blood-group/transfusion state and, on the reaction route, clinical reaction notes through the mutation response without a patient-specific disclosure decision. This is a source-level privacy enforcement gap, not evidence of production exploitation.

**Required closure evidence:**
1. Separate authority to perform cross-match/issue/reaction actions from authority to receive the complete patient-linked transfusion record.
2. Add explicit purpose-bound privacy data-use points and evaluate the patient-specific decision before returning detailed responses, or return minimal acknowledgements with separately authorized readback.
3. Preserve compatibility hard-stops, bag locking and status transitions, issue billing, reaction quarantine, and emergency transfusion availability.
4. Add denied-policy/write-only-role tests and response-minimization/readback tests for cross-match, issue, and reaction workflows.
5. Audit actor, patient/encounter, blood-bag reference, purpose, decision, and response class without copying reaction narratives into audit metadata.


### ER-043 — Surgical schedule, safety checklist, operative record, implant, and status mutation responses disclose patient-linked surgical data without a privacy decision

**Severity: P1 / High**

**Evidence:**
- POST `/api/ot/surgeries` in `backend/domains/surgery/router.py` validates an active patient encounter, copies `enc.patient_id` into a new `SurgicalSchedule`, commits, refreshes, and returns the full `SurgicalScheduleResponse`. That schema exposes patient ID, encounter ID, case number, procedure and theatre identifiers, assigned clinician IDs, schedule times, status, and pre-operative diagnosis notes.
- PUT `/api/ot/surgeries/{surgery_id}/checklist` returns `WHOChecklistResponse`, including surgery ID, verifier ID, patient identity confirmation, site marking, consent confirmation, allergy check, prophylaxis, and instrument/specimen sign-out checks. These are patient-linked surgical safety attestations.
- PUT `/api/ot/surgeries/{surgery_id}/operative-record` returns `OperativeRecordResponse`, including anesthesia type, ASA physical status, anesthesia notes, operative findings, post-operative instructions, and estimated blood loss. The model stores free-text clinical findings and notes.
- POST `/api/ot/surgeries/{surgery_id}/implants` returns `SurgicalImplantResponse`, including surgery ID, implant identity/manufacturer, serial or batch number, quantity, and unit price. The implant model links the record to the patient-linked surgical schedule.
- PATCH `/api/ot/surgeries/{surgery_id}/status` returns `SurgicalScheduleResponse` containing patient and encounter identifiers and surgery lifecycle details. The handler loads related checklist, operative record, and implant relationships for workflow validation, although the response schema itself is the schedule schema.
- These mutation handlers enforce workflow permissions and state constraints but do not call `evaluate_tenant_patient_data_uses()` or declare mutation-response data-use points. The privacy registry includes `ot.surgery.print` for GET `/api/ot/surgeries/{surgery_id}/print`; that print handler evaluates a patient-specific decision before rendering the operative note. No corresponding surgical mutation-response points are registered.
- `tests/test_11_operation_theatre_and_surgery.py` covers scheduling conflicts, WHO checklist hard-stops, operative completion and billing, print output, and terminal-state write protection. The inspected tests do not cover patient-policy denial or response minimization for schedule creation, checklist, operative-record, implant, or status mutation responses.

**Impact:** A caller with surgical workflow write permission can receive patient-linked surgical identifiers, safety attestations, operative clinical narratives, and implant traceability details through mutation responses without the patient-specific disclosure decision used by the operative-note print route. This is a source-level privacy enforcement gap, not evidence of production exploitation. This finding is distinct from ER-027, which concerns surgery list JSON/CSV retrieval rather than mutation responses.

**Required closure evidence:**
1. Separate permission to perform each surgical workflow mutation from authority to receive its complete patient-linked response.
2. Add purpose-bound data-use points and evaluate the patient-specific decision before returning detailed responses, or return minimal acknowledgements with separately authorized readback.
3. Apply the response policy consistently to schedule creation, checklist upsert, operative-record upsert, implant logging, and status transitions; assess any billing/event side effects as separate disclosure channels where applicable.
4. Preserve theatre/clinician conflict locking, WHO checklist hard-stops, terminal-state protections, implant traceability, completion billing, and emergency surgical workflow availability.
5. Add denied-policy/write-only-role tests and response-minimization/readback tests for each mutation route. Keep operative findings, anesthesia notes, and other clinical narratives out of audit metadata.


### ER-044 — PACS/DICOM metadata upsert returns patient-linked imaging metadata and radiologist impression without a patient-specific privacy decision

**Severity: P1 / High**

**Evidence:**
- The PACS integration is implemented in `backend/domains/bloodbank/router.py` (the module is mounted from `backend/main.py` as the blood-bank/PACS router), not in the diagnostics router.
- PUT `/api/diagnostics/tasks/{task_id}/dicom-study` requires `diagnostics:write` or `diagnostics:verify`, locks the associated diagnostic order and task, rejects completed/cancelled workflows and non-radiology tasks, then creates or updates `RadiologyStudyMetadata`, commits, refreshes, and returns the complete `RadiologyStudyResponse`.
- The response contains the diagnostic task ID, DICOM Study Instance UID, accession number, modality, PACS viewer URL, radiation dose, and radiologist impression. The metadata model links to `DiagnosticTask`, which links through its order to the patient.
- The corresponding GET endpoint declares and evaluates `diagnostics.study.read` against the order's patient ID before returning the same imaging metadata. The privacy data-use registry includes this read point, but no separate write/mutation-response point is registered or evaluated by the PUT handler.
- `tests/test_12_blood_bank_and_radiology_pacs.py` verifies that metadata can only attach to radiology tasks and that verified/cancelled/completed records cannot be modified. The inspected PACS tests do not verify patient-policy denial or minimal mutation responses.
- The inspected repository has no DICOM image proxy, binary image download, or PACS session authorization endpoint. The current finding is limited to the metadata upsert response and its embedded viewer URL; it does not claim that the application itself serves image pixels.

**Impact:** A caller authorized to write diagnostic metadata can receive a patient-linked imaging locator and radiologist impression in the mutation response without the patient-specific disclosure decision required by the matching GET route. The viewer URL may be a capability or sensitive locator depending on the external PACS implementation; its actual access semantics and downstream authentication are not established by this source review. This is distinct from ER-034 (diagnostic order mutation responses) and ER-036 (diagnostic task result mutation responses).

**Required closure evidence:**
1. Define a purpose-bound PACS metadata mutation-response data-use point and evaluate the patient-specific decision before returning detailed metadata, or return a minimal acknowledgement and require authorized readback.
2. Decide whether the PACS viewer URL is a bearer capability, session-bound URL, or non-sensitive locator; document and test expiry, authentication, revocation, and logging behavior with the PACS provider.
3. Add denied-policy and response-minimization tests for both create and update paths while preserving task/order locking, modality checks, UID uniqueness, and terminal-state immutability.
4. Confirm separately whether image pixel retrieval is handled exclusively by the external PACS; if HMS later proxies or downloads images, require a separately authorized patient-specific access point and audit trail.

### ER-045 — Restore-drill certification can pass without a successful PostgreSQL restore or an achieved RPO objective

**Severity: P1 / High**

**Evidence:**
- `backend/scripts/restore_drill.py` invokes `pg_restore` with `check=False`, records the return code only in a conditional log statement, and then continues into database inspection regardless of the restore result. Even a return code greater than 1 is logged but does not abort the drill or set a restore-success flag.
- The final `drill_passed` expression checks only `checksum_verified`, presence of six named critical tables, and whether measured restore duration is below `max_acceptable_rto_seconds`. It does not require `pg_restore` success, verify critical table contents/row-count expectations, or enforce any RPO threshold.
- The script labels its output a formal/certified DR drill report and reports `verification_status: PASSED` when those limited conditions pass. A partially restored database containing the six table names can therefore be reported as passed even when `pg_restore` returned an error.
- The reported `measured_rpo_seconds` is computed as the time between the current clock and the newest `created_at` value found in selected restored tables. This is record age, not backup data-loss interval: it is not compared with a backup capture timestamp or a known recovery point, and it is not checked against an RPO objective.
- `tests/test_45_offhost_backups_and_restore_drills.py::test_run_restore_drill_end_to_end` mocks `pg_restore` with return code 0 and asserts a pass based on six table names. It does not exercise non-zero restore results, partial restore, content validation failures, or RPO threshold failures. The test's mocked newest-record queries return `None`, yet the drill is still expected to pass with `measured_rpo_seconds` equal to `None`.
- This is distinct from ER-006, which records that production backup/restore and attachment recovery have not been demonstrated. ER-045 identifies a concrete false-positive condition in the repository's restore-drill pass/fail logic.

**Impact:** Operators could receive a PASSED restore-drill report even though PostgreSQL restoration returned an error, data completeness was not established, or no meaningful RPO measurement was available. This can create false assurance in disaster-recovery readiness and undermine recovery decisions. The source review does not establish that a production restore has been incorrectly certified.

**Required closure evidence:**
1. Treat any non-zero `pg_restore` exit status as a failed drill unless a documented, narrowly scoped warning policy proves that the specific status is safe; record stdout/stderr and exit status in the report without leaking secrets.
2. Make restore success, checksum/integrity verification, schema migration compatibility, required data/content invariants, and cleanup outcome explicit pass/fail inputs. Do not equate table-name presence with successful recovery.
3. Define RPO measurement against a trustworthy backup capture/recovery-point timestamp and a known transaction watermark or equivalent source evidence; require a configured RPO threshold and fail when it is exceeded or cannot be measured.
4. Keep RTO measurement explicit about its start/end boundaries and compare it against a configured objective. Do not label a drill certified/PASSED when a required measurement is unavailable.
5. Add tests for `pg_restore` exit codes 1 and greater than 1, partial restore with core table names present, content-integrity failures, missing RPO evidence, and RPO threshold breaches. Include a real disposable-PostgreSQL restore test in release evidence.
6. Preserve isolated drill database naming/cleanup safeguards and prove the drill cannot target or drop a live tenant/control-plane database.



### ER-046 — Attachment archives are optional in backup and have no matching restore workflow

**Severity: P1 / High**

**Evidence:**
- `deployments/backup-postgres.sh` always discovers and dumps the control-plane database plus databases matching the configured tenant prefix, and captures PostgreSQL globals. However, the attachment archive is guarded by `if [[ "${INCLUDE_ATTACHMENTS:-false}" == "true" ]]`; an unset variable therefore produces a successful database backup without any attachment archive.
- The production Compose file mounts the durable attachment host path into the API and worker at `/app/attachments`. `docs/TENANT_DOCUMENT_STORAGE.md` states that PostgreSQL metadata and the attachment tree are separate recovery components and that a database restore without corresponding files can leave valid metadata pointing to missing content.
- When `INCLUDE_ATTACHMENTS=true`, the backup script creates and verifies `attachments.tar.gz.gpg` in the snapshot. It does not record an explicit manifest field stating whether attachments were included, their source volume identity, or a coordinated snapshot boundary with the database dumps.
- `deployments/restore-postgres.sh` accepts one encrypted database dump and a target database name. It decrypts the supplied file, validates it as a PostgreSQL archive, and restores it into an isolated database. It has no option or code path to identify, decrypt, validate, or restore `attachments.tar.gz.gpg` into the configured attachment volume.
- The restore-drill tests cover database backup/restore behavior with mocked subprocesses; the inspected tests do not exercise attachment inclusion, attachment archive restore, metadata-to-file reconciliation, or a complete tenant recovery set.

**Impact:** A backup can complete successfully while omitting private tenant documents, and the supplied restore script cannot reconstruct those documents even when an attachment archive exists. A database-only recovery may therefore restore metadata that references absent invoices or other stored files. The repository does not prove that every deployment runs with attachments excluded; the defect is that inclusion is opt-in and there is no corresponding supported restore workflow or completeness gate. This is more specific than ER-006's general lack of production recovery evidence and distinct from ER-045's false-positive restore-drill certification logic.

**Required closure evidence:**
1. Make attachment inclusion an explicit, mandatory backup policy for deployments that store attachments; fail the backup or mark the recovery set incomplete when the required volume is unavailable or omitted.
2. Produce a snapshot manifest binding control-plane DB, each tenant DB, PostgreSQL globals, attachment archive, tenant/branch identity, schema revision, capture timestamps, checksums, and encryption/key identifiers without exposing secrets.
3. Define and implement a safe attachment restore path that validates archive members against traversal/symlink attacks, restores only to an isolated designated recovery volume, and never overwrites the live attachment root by default.
4. Add reconciliation checks proving that restored database document keys resolve to restored files and that no required file is missing; document handling for orphaned files and deleted/retained records.
5. Define a consistency strategy for database and filesystem capture (for example, quiesced writes, immutable/versioned storage, or an explicitly bounded recovery-point protocol) and measure the resulting RPO.
6. Add automated tests for default omission, required-volume failure, archive corruption, unsafe archive paths, successful isolated attachment restore, missing-file reconciliation, and full database-plus-attachment recovery. Exercise the complete workflow on disposable infrastructure before production approval.




### ER-047 — Tenant provisioning creates and commits a database before reserving its control-plane identity

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/provisioning.py` checks for an existing `TenantRegistry` row at the start of `POST /api/provision`, but it does not create or commit a provisioning/reservation row before external database work.
- It then calls `ensure_postgres_db_exists(target_db_name)` and `upgrade_tenant_database_url(target_db_url)`. The helper in `backend/core/database.py` creates the database when absent but returns successfully when the database already exists; it does not establish that the existing database belongs to this in-flight provisioning attempt.
- The endpoint next seeds hospital data, creates the initial administrator and federation client, applies the hospital blueprint, and commits those changes in the tenant database.
- Only after that tenant-database commit does it construct and add the `TenantRegistry` and `FederatedNode` rows and commit them in the control-plane database.
- If tenant initialization fails, the handler rolls back the tenant session and records `PROVISION_FAILED` in the control plane, but it does not drop or quarantine the newly created database. If the final control-plane commit fails, that commit is not wrapped in a compensating cleanup/reconciliation path; the tenant DB has already been committed.
- The onboarding request normalizes the slug and checks current registry rows, but the initial check is not a durable reservation held across the database-creation and initialization steps. Concurrent requests can therefore both pass the initial check before either publishes its registry row; uniqueness constraints may reject a later control-plane commit, but they do not undo tenant-side work.
- The inspected `fleet_ops.py` lifecycle endpoints provide suspension/reactivation and deployment-mode changes; no tenant deprovision/cleanup state machine was found in the reviewed router. The inspected provisioning tests do not establish failure-injection coverage for database creation, tenant initialization, or final registry-commit failure.

**Impact:** A failed or racing onboarding attempt can leave a physical tenant database, potentially including committed hospital/admin/federation data, without a corresponding authoritative registry entry. The generated JWT, backup, and federation secrets are held in the request process and are only encrypted into the registry later; a failure before that registry commit can also leave initialized tenant data without the durable control-plane credentials needed to operate it. A retry can encounter and reuse the pre-existing database because database creation is idempotent by database name, not tied to a provisioning operation or verified ownership state. This creates orphaned infrastructure, ambiguous retry behavior, and an incomplete tenant lifecycle. This finding concerns onboarding transaction/reconciliation and is distinct from ER-046's backup-set completeness and ER-045's restore-drill certification defect.

**Required closure evidence:**
1. Introduce a durable tenant provisioning state/reservation with a unique idempotency key and database-name ownership before creating the physical database; reject concurrent duplicate requests deterministically.
2. Model provisioning as an explicit recoverable state machine (for example, RESERVED, DATABASE_CREATED, SCHEMA_READY, TENANT_INITIALIZED, ACTIVE, FAILED_NEEDS_RECONCILIATION), with each transition durably recorded and audited.
3. Make retries resume only the same verified provisioning operation; never adopt an existing database solely because its derived name matches. Verify database identity/ownership metadata before continuing.
4. Add a compensating cleanup or quarantine workflow for failed attempts, with explicit safeguards preventing deletion of an active or unrelated tenant database. Preserve audit evidence and support operator-reviewed recovery.
5. Publish `TenantRegistry`, `FederatedNode`, and tenant activation only after all required steps are verified; ensure secrets are durably and safely recoverable before returning credentials.
6. Add concurrency and failure-injection tests for duplicate slug/branch requests, database-create failure, migration failure, tenant seed/blueprint failure, final control-plane commit failure, retry after partial completion, and cleanup safety. Verify that no unregistered database or active federation identity remains after each failure scenario.



### ER-048 — Sandbox cloning terminates all live connections to the production tenant database

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` implements `POST /api/tenants/{slug}/clone-sandbox`. After validating the source tenant is active and checking that the sandbox slug/database do not already exist, it calls `_terminate_db_connections(control_db, src_tenant.db_name)`.
- `_terminate_db_connections` executes `pg_terminate_backend(pid)` for every session whose `datname` equals the source tenant database, excluding only the current control-plane backend PID. It does not distinguish idle from active sessions, application workers, clinical users, or long-running transactions.
- The route immediately proceeds to `CREATE DATABASE ... WITH TEMPLATE ...`, which requires the source database to have no active connections. The inspected route does not first set maintenance mode, stop admission of new requests, drain the tenant connection pool, acquire a tenant-wide maintenance lock, or coordinate a planned outage. No post-clone recovery/health gate is present in this handler before returning success.
- `tests/test_46_sandbox_scrubbing_and_classification.py` verifies sandbox table classification, scrubbing, operator RBAC, and related controls, but the inspected tests do not exercise the clone endpoint's source-session termination behavior or assert that live source requests remain available.
- This is distinct from ER-047: ER-047 concerns orphaned tenant databases during initial provisioning; ER-048 concerns disruption to an already active production tenant during an administrative sandbox-clone operation.

**Impact:** Running a sandbox clone can abruptly terminate active hospital database sessions and interrupt clinical, billing, pharmacy, or other in-flight workflows. Requests may fail and transactions may roll back. Because the operation is presented as a sandbox-clone action rather than a scheduled production maintenance event, operators may trigger an avoidable production outage. This source review establishes the connection-termination behavior, not that a live tenant has already experienced an outage.

**Required closure evidence:**
1. Replace blanket session termination with a controlled clone strategy that does not disrupt production traffic (for example, a tested consistent snapshot/backup-and-restore clone path).
2. If a maintenance window is unavoidable, require an explicit approved maintenance state, operator confirmation, tenant notification, admission control, bounded drain period, and documented abort/rollback behavior before terminating any session.
3. Never terminate sessions without classifying/recording affected backends and verifying that no new tenant sessions can race into the clone window.
4. Add tests with active and idle source sessions, in-flight transactions, new-connection races, clone failures, and post-clone source availability checks. Prove the source tenant remains usable and data-consistent after every outcome.
5. Add an operational audit record with initiating operator, source tenant, target sandbox, planned outage/maintenance reference, start/end times, termination counts, and final health verification.



### ER-049 — Global MPI operator lookup returns pointers for suspended tenants and inactive patients

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` exposes `GET /mpi/lookup`, protected by the control-plane secret, vendor master key, and `support` or `superadmin` operator role, with a mandatory justification and an audit-log entry.
- The endpoint queries `GlobalPatientPointer` by phone hash, ABHA number, or source MRN and returns every match, including branch code, subdomain slug, source MRN, ABHA number, critical-allergy flag, and last clinical update timestamp.
- The query does not join/filter against `TenantRegistry.is_active`, nor does it verify that the source patient remains active in the tenant database before returning pointer metadata.
- Tenant suspension sets `TenantRegistry.is_active=False` and disables the corresponding `FederatedNode`, but does not remove or mark the branch's global patient pointers as unavailable. The tenant resolver blocks normal tenant routing for suspended tenants.
- The federation patient discovery route does filter source tenant registries to active tenants and verifies that the source patient is active before using a pointer. That protection is not applied to the separate control-plane MPI operator lookup.
- The inspected MPI/federation tests cover pointer creation and federation flows, but no test was found asserting that operator MPI lookup suppresses pointers belonging to suspended tenants or inactive patients.

**Impact:** A privileged support/operator lookup can continue returning patient-linked identifiers and stale clinical-index metadata for a suspended branch or a patient no longer active at the source. The justification and audit log are useful controls, but they do not establish that the returned pointer remains eligible for disclosure or operationally routable. This does not establish access to the underlying tenant clinical record or an actual disclosure event.

**Required closure evidence:**
1. Define the intended support workflow for suspended tenants and inactive patients; default to excluding them from ordinary MPI lookup.
2. Join the lookup to active tenant registry state and apply an authoritative patient-active/retention eligibility check before returning patient-linked fields.
3. If a narrowly approved archival/recovery workflow must inspect retired pointers, separate it from ordinary MPI lookup with a distinct permission, explicit purpose, stronger audit detail, and minimized response fields.
4. Add tests for suspended tenants, disabled federation nodes, inactive patients, stale/deleted tenant databases, and authorized archival exceptions; assert that ordinary lookup returns no patient-linked metadata for ineligible sources.
5. Define pointer invalidation/retention behavior when a patient is deactivated, a branch is suspended, or a tenant is retired, while preserving legally required audit and retention records.


### ER-050 — Federation credential revocation is split across tenant and control-plane commits

**Severity: P1 / High**

**Evidence:**
- `backend/domains/federation/router.py` implements `DELETE /api/federation/clients/{client_id}` by setting the tenant-local `FederatedClient.is_active=False` and committing that database first.
- Only after the tenant commit succeeds does it load the corresponding control-plane `FederatedNode`, set `is_active=False`, and commit the control-plane database.
- The endpoint has no distributed transaction, durable revocation intent/outbox, retry/reconciliation record, or fail-closed control-plane revocation step.
- Incoming federation authentication in `backend/core/dependencies.py:get_federated_node` validates the supplied key solely against the control-plane `FederatedNode.api_key_hash` and `FederatedNode.is_active`; it does not consult the tenant-local `FederatedClient`.
- Therefore, if the control-plane lookup/update/commit fails after the tenant-local commit, the endpoint can fail while the control-plane node remains active and the supposedly revoked key continues to authenticate. The existing revocation test covers only the successful two-database path and does not inject a control-plane failure.

**Impact:** A partial failure during revocation can leave a credential usable by the federation authentication authority even though the tenant-local record is marked inactive. This is a source-level failure mode; no production incident or live exploit is asserted.

**Required closure evidence:**
1. Make control-plane revocation the authoritative fail-closed operation and do not report revocation complete until that state is durably committed.
2. Persist a revocation intent/status that can be reconciled if tenant-local synchronization fails; tenant-local state must not be treated as the authority for acceptance.
3. Add failure-injection tests for control-plane unavailable, control-plane commit failure, missing node, and retry/reconciliation; after any acknowledged revocation, assert the old key receives 401 from the real federation dependency.
4. Add operational alerting for incomplete cross-database revocation and a documented emergency disable path.


### ER-051 — Federation client re-registration can return a key that the control plane does not accept

**Severity: P2 / Moderate**

**Evidence:**
- `backend/domains/federation/router.py` implements `POST /api/federation/clients`. When no tenant-local `FederatedClient` exists for the current branch, it generates a new API key, stores its hash in the tenant database, and commits that database.
- The handler then looks up the control-plane `FederatedNode`. It creates and commits a node only when none exists. If a node already exists, the handler does not update its key prefix, hash, or active state, but still returns the newly generated raw key with HTTP 201.
- `backend/core/dependencies.py:get_federated_node` authenticates federation requests using the control-plane `FederatedNode.api_key_hash` and `is_active`; the newly inserted tenant-local key is not the authentication authority. Therefore, when the control-plane node already exists with a different hash, the newly returned key will fail authentication.
- This drift state is operationally plausible when a tenant database is restored from a point that does not contain the current federation client while the control-plane node remains current. `backend/scripts/restore_tenant.py` restores the tenant database and optionally changes deployment mode, but does not reconcile the restored `FederatedClient` with the control-plane `FederatedNode`.
- The control-plane key-rotation path in `backend/control_plane/api/routers/fleet_ops.py` also updates the tenant-local client only if one already exists; it does not recreate a missing tenant-local client.
- The inspected tests in `tests/test_07_federation_and_backups.py` cover successful registration and revocation, and multi-branch federation using newly registered keys. They do not cover re-registration with an existing control-plane node and missing tenant-local client, nor assert that every returned registration key authenticates through the real control-plane dependency.

**Impact:** After a tenant restore or equivalent cross-database drift, an administrator can receive a successful registration response containing a newly generated credential that cannot authenticate. The tenant-local and control-plane records remain inconsistent, and no inspected repair/reconciliation workflow corrects the mismatch. This is an availability and operational-integrity defect; the source review does not establish unauthorized access or a production incident. It is distinct from ER-050, which concerns revocation ordering and partial failure, and ER-047, which concerns initial provisioning reservation and orphaned databases.

**Required closure evidence:**
1. Make registration reconcile an existing control-plane node atomically or through a durable, retryable cross-database operation; do not return a raw key until the control-plane authentication authority durably accepts its hash.
2. Define explicit conflict behavior for active existing credentials (rotate, preserve, or reject) and ensure the API response accurately reflects the resulting credential state.
3. Add a reconciliation operation for restore and recovery workflows that compares tenant-local and control-plane branch identity, active state, prefix, and credential version without exposing hashes or raw secrets.
4. Add tests for missing tenant-local client with an existing control-plane node, stale local hash, inactive control-plane node, control-plane commit failure, restore-to-older-snapshot, and retry/reconciliation. For every successful registration response, verify the returned key authenticates through the real federation dependency.
5. Record and alert on unresolved credential drift, and include reconciliation status in tenant restore completion criteria.

### ER-052 — Fleet sync API bypasses the staged, per-tenant migration rollout controls

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` exposes `POST /api/tenants/sync-fleet`. It selects every active `CLOUD` tenant and loops through them, calling `_upgrade_and_sync_single_tenant_obj` directly.
- That helper runs `upgrade_tenant_database_url(...)` against each tenant database and then separately seeds/synchronizes universal hospital data and commits. The route does not first validate a canary tenant at the checked-in Alembic head, take or verify pre-migration snapshots, check schema compatibility across the fleet, coordinate a maintenance window/admission control, or acquire a fleet/tenant migration lock.
- The loop has no per-tenant exception handling or durable start/outcome record. If a later tenant migration or seed operation raises, earlier tenant databases may already have committed their schema upgrades, while the route exits before writing its single `SYNC_AND_MIGRATE_FLEET` audit record. The caller receives an error without a durable route-level record of which tenants completed.
- The repository contains a separate, safer rollout implementation in `backend/scripts/migrate.py`: `migrate_default_canary` upgrades and validates the default canary first; `migrate_remaining_fleet` requires the canary to match the checked-in head, records per-tenant STARTED and SUCCEEDED/FAILED outcomes, continues while recording individual failures, and records aggregate rollout status. The fleet-sync API does not delegate to or enforce this staged process.
- The inspected control-plane tests do not exercise `/api/tenants/sync-fleet`, partial fleet migration failure, concurrent rollout attempts, or tenant availability during migration. No production migration incident is asserted.

**Impact:** An operator invoking the fleet-sync API can cause an un-staged schema rollout across all active cloud tenants. A failure partway through can leave a mixed-revision fleet and an incomplete audit trail; concurrent application traffic or another rollout can encounter schema compatibility and locking problems. This bypasses the repository's staged migration CLI and creates a broad operational blast radius. This finding is distinct from ER-010's general availability/capacity evidence gap and ER-047's initial provisioning transaction gap.

**Required closure evidence:**
1. Remove or disable the direct fleet-sync route, or make it delegate to the same canary-gated rollout service used by `backend/scripts/migrate.py`; no alternate endpoint may bypass release gates.
2. Require a verified canary at the exact release revision, a reviewed migration plan, compatibility/lock-impact assessment, and a verified pre-migration recovery point before tenant rollout.
3. Persist a durable rollout/run record and per-tenant state transitions before and after each attempt; expose partial completion, failed tenant, current revision, and retry eligibility to operators.
4. Add concurrency/idempotency controls so two fleet or single-tenant migrations cannot overlap for the same tenant, and define application compatibility and maintenance/admission behavior during schema changes.
5. Add failure-injection tests where tenant N fails after earlier tenants succeed, canary validation fails, backup/preflight fails, and a second rollout races. Assert accurate durable per-tenant status and that the endpoint cannot silently bypass the staged process.
6. Demonstrate a disposable multi-tenant rollout with one intentionally failing tenant, recovery/retry, and verified schema parity and application health for every tenant before release approval.

### ER-053 — SaaS billing webhook changes tenant suspension without synchronizing federation access

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/api/routers/saas_billing.py` handles Stripe `invoice.payment_failed` and `customer.subscription.deleted` by setting `TenantRegistry.is_active = False` and committing. It does not locate or deactivate the corresponding control-plane `FederatedNode`.
- The same webhook handles `invoice.payment_succeeded` by setting `TenantRegistry.is_active = True` and committing, but does not reactivate the corresponding `FederatedNode`.
- The explicit operator circuit-breaker route `PATCH /api/tenants/{slug}/status` in `backend/control_plane/api/routers/fleet_ops.py` updates both `TenantRegistry.is_active` and the matching `FederatedNode.is_active` in one control-plane transaction. The Stripe webhook does not use that shared lifecycle operation.
- Federation authentication in `backend/core/dependencies.py:get_federated_node` checks `FederatedNode.api_key_hash` and `FederatedNode.is_active`; it does not consult `TenantRegistry.is_active`.
- The inspected `tests/test_13_control_plane_and_executive_analytics.py` covers manual tenant suspend/reactivate and fleet sync, but does not exercise Stripe billing webhook suspension/reactivation or assert registry/node state parity.

**Impact:** A payment-failure or subscription-deletion webhook can suspend ordinary tenant routing while leaving its federation node active in the control plane. Conversely, a later successful payment can reactivate ordinary tenant routing while leaving federation disabled if the node was already inactive. This creates inconsistent access state across tenant and federation entry points and can leave partner/branch federation unavailable after billing recovery. The source review does not establish a production incident or prove that an inactive tenant can reach clinical federation handlers, which also resolve tenant context.

**Required closure evidence:**
1. Centralize tenant lifecycle transitions so billing webhooks, operator controls, and other suspension sources update the tenant registry and federation node consistently in one transaction or through a durable, retryable state-transition workflow.
2. Define explicit behavior for payment recovery when the tenant was manually suspended for a separate security or operational reason; billing success must not blindly override an independent suspension reason.
3. Make federation authorization enforce the authoritative tenant lifecycle state, with fail-closed behavior during inconsistent or unavailable control-plane state.
4. Add signed-webhook tests for payment failure, subscription deletion, payment recovery, duplicate/out-of-order events, manual suspension precedence, and control-plane persistence failure. Assert registry/node state parity and federation authentication outcomes.
5. Add monitoring/reconciliation for lifecycle-state drift and demonstrate recovery from a deliberately inconsistent registry/node state.

### ER-054 — Entitlements updates can silently disable an existing tenant maintenance hold

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` defines `EntitlementsUpdateRequest.maintenance_mode` as `bool = False`.
- `PATCH /api/tenants/{slug}/entitlements` unconditionally assigns `tenant.maintenance_mode = payload.maintenance_mode`, even when the request did not include the field.
- The same endpoint is used for unrelated commercial/module/quota changes. A caller that omits `maintenance_mode` to update pricing, enabled modules, quotas, or corporate-group assignment will deserialize the omitted field as false and clear a previously enabled maintenance hold.
- The route records the resulting maintenance boolean in its audit details, but does not record whether the caller explicitly requested a maintenance transition or merely omitted the field.
- The inspected test `tests/test_17_zero_touch_admin_and_control_plane.py::test_09_control_plane_bed_and_user_quota_enforcement` includes `maintenance_mode: false` in its test payloads. No inspected test verifies that an entitlement-only update preserves an already enabled maintenance hold when the field is omitted.

**Impact:** A routine entitlement update can remove a tenant's maintenance gate without an explicit resume decision. If the hold was established for a security investigation, incident containment, migration, or controlled maintenance, ordinary application traffic can be re-admitted unexpectedly. This is a source-level API contract defect; no production incident is asserted.

**Required closure evidence:**
1. Make `maintenance_mode` optional/tri-state and update it only when explicitly present; alternatively split maintenance transitions into a dedicated endpoint with an explicit action and reason.
2. Require an authorized operations/security role and reason/reference for enabling or disabling a maintenance hold.
3. Preserve and expose the current hold reason, actor, timestamp, and approval reference; do not let unrelated billing/entitlement changes clear it.
4. Add regression tests that enable maintenance, submit entitlement updates with the field omitted, and assert maintenance remains enabled; separately test explicit disable with appropriate authorization and audit evidence.
5. Demonstrate that clinical write routes remain blocked throughout an entitlement update unless an authorized, explicit maintenance release is committed.

### ER-055 — Tenant suspend/reactivate endpoint does not enforce the control-plane operator role matrix

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` implements `PATCH /api/tenants/{slug}/status` with `verify_control_plane_secret` and then `_verify_vendor_key(payload.master_setup_key)`, but does not depend on `require_operator_role(...)`.
- The shared `require_operator_role` helper in `backend/control_plane/services/auth.py` explicitly enforces named operator roles and is applied to other sensitive fleet operations, including cryptographic key rotation (`ops`, `superadmin`) and emergency administrator password reset (`support`, `ops`, `superadmin`).
- `_verify_vendor_key` permits a superadmin session to bypass the vendor setup key; every other caller is checked only for possession of the shared `MASTER_ONBOARDING_KEY`. It does not check whether the authenticated named operator has a role authorized to suspend or reactivate tenants.
- Consequently, any authenticated named operator who can supply the shared vendor setup key can invoke the suspend/reactivate operation irrespective of the role matrix; if legacy static control-plane authentication is enabled, the route relies on the two shared static credentials rather than named operator role authorization.
- The inspected control-plane tests exercise suspend/reactivate using the master setup key but do not test denial for viewer, billing, or support roles, nor prove a designated security/operations role boundary.

**Impact:** Tenant-wide service suspension/reactivation is a high-impact lifecycle action without explicit role-based least privilege at the endpoint. Shared-key possession becomes the effective authorization check for non-superadmin callers, weakening accountability and increasing the impact of vendor-key exposure. This is an authorization-design gap from source review, not evidence that a particular operator performed an unauthorized action.

**Required closure evidence:**
1. Add explicit `require_operator_role` authorization to the status endpoint, with a documented role matrix for suspend, reactivate, and emergency override.
2. Require an auditable reason, incident/change reference, and explicit confirmation for reactivation after a security/incident hold.
3. Separate billing suspension, security suspension, operational maintenance, and manual suspension reasons so one workflow cannot clear another workflow's hold.
4. Add tests for every operator role and legacy-auth configuration, including denied roles, allowed roles, repeated requests, and audit actor attribution.
5. Prove reactivation cannot override an active security hold or pending incident approval.

### ER-056 — Break-glass password reset reactivates suspended or deactivated tenant administrators

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` implements `POST /api/tenants/{slug}/reset-admin-password`, protected by the control-plane secret, vendor setup key, and the named-operator role gate `support`, `ops`, or `superadmin`.
- The handler selects the tenant admin candidate, generates a new password, and unconditionally sets `admin_user.status = UserStatusEnum.ACTIVE`, resets failed login attempts, and updates `password_changed_at`.
- The tenant identity model defines four distinct states: `ACTIVE`, `SUSPENDED`, `LOCKED`, and `DEACTIVATED`.
- The normal tenant login flow in `backend/domains/identity/auth_router.py` rejects every account whose status is not `ACTIVE`. The ordinary user status-management endpoint separately changes status through an explicit `new_status` operation and revokes sessions when setting a non-active state.
- The existing control-plane test describes this endpoint as resetting a “locked admin password”; it does not cover a SUSPENDED or DEACTIVATED admin, nor assert that those states remain enforced.
- The break-glass handler deletes active auth sessions and password-reset tokens, but it does not distinguish a temporary lockout from a deliberate suspension/deactivation before changing status.

**Impact:** A support/operations break-glass password reset can silently reverse a deliberate account suspension or deactivation and make that administrator eligible to authenticate again. This collapses credential recovery and account reinstatement into one operation, potentially undoing a separate security or HR decision. Source review does not establish that this has happened in production.

**Required closure evidence:**
1. Make password reset preserve the existing account status by default; permit automatic reactivation only for an explicitly approved, documented LOCKED-account recovery policy.
2. Require a separate, role-gated and reasoned status transition to reactivate SUSPENDED or DEACTIVATED accounts, with independent security/HR approval where applicable.
3. Make the target identity selection unambiguous: resolve the configured tenant admin by exact email and fail closed if absent or inconsistent rather than falling back to an arbitrary superuser match.
4. Add tests for ACTIVE, LOCKED, SUSPENDED, and DEACTIVATED users; verify that only the approved lockout-recovery path changes status, and that sessions and reset/recovery credentials are invalidated according to policy.
5. Record actor, target user ID, prior/new status, reason, incident/change reference, and approval evidence in the control-plane audit event.

### ER-060 — Tenant snapshot restore can resurrect previously revoked tenant authentication sessions

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py` implements `POST /api/tenants/{slug}/backups/{filename}/restore` by restoring the selected encrypted PostgreSQL dump directly into the existing tenant database. Before the restore it creates a safety snapshot, but the restore path does not rotate the tenant JWT signing secret, invalidate authentication sessions after restore, or apply a post-restore session-revocation watermark.
- `backend/domains/identity/models.py` stores `AuthSession` rows, including `token_id`, `expires_at`, and nullable `revoked_at`, in the tenant database. These rows are part of the tenant PostgreSQL dump and are therefore rolled back to the state captured by the selected snapshot.
- The tenant JWT signing secret is stored separately in the control-plane `TenantRegistry.jwt_secret_key`. `backend/scripts/restore_tenant.py:26-78` restores only the target tenant database; it does not change that control-plane signing secret.
- `backend/core/database.py:196-245` resolves the current tenant signing secret from the control-plane registry. `backend/core/dependencies.py:get_current_user` then accepts a JWT when its signature and tenant/branch claims are valid, its user is currently `ACTIVE`, and the matching restored `AuthSession` exists, is not revoked, and has not expired.
- Consequently, a bearer token whose session was active at the snapshot point but revoked afterward can become valid again after restoring that snapshot, provided the token has not expired and its user is active in the restored database. The same rollback can also restore older user status/role state from the snapshot. No inspected restore test asserts that tokens revoked after the snapshot remain invalid after recovery.

**Impact:** A disaster-recovery operation can roll back security state as well as clinical and operational data. Previously revoked bearer tokens may regain access, and subsequent account deactivation or privilege changes may be undone by restoring older tenant identity records. This is a source-level failure mode; no production restore or unauthorized access incident is asserted.

**Required closure evidence:**
1. Establish a restore-specific security epoch or equivalent control-plane revocation watermark that is not rolled back with the tenant database; reject all tokens issued before the post-restore epoch.
2. As part of every restore, durably invalidate all tenant authentication sessions and relevant reset/recovery tokens after the database restore, or rotate the tenant JWT signing secret in a coordinated, audited operation. Do not rely solely on restored `AuthSession.revoked_at` values.
3. Define whether account status, role grants, MFA enrollment/recovery state, and password changes newer than the selected snapshot must be preserved from a separate security ledger or explicitly re-reviewed before tenant access is re-enabled.
4. Keep the tenant in a fail-closed maintenance/recovery state until restore integrity, schema compatibility, tenant identity, and post-restore authentication checks pass.
5. Add disposable-PostgreSQL failure/recovery tests: issue a token, take a snapshot, revoke the session and/or deactivate the user after the snapshot, restore the snapshot, and prove the old token remains rejected; prove fresh login/MFA produces a valid new token and that intended current account restrictions remain enforced.
6. Record the restore's selected recovery point, pre/post security epoch, session invalidation outcome, schema revision, and independent verification in a durable recovery record. Alert and block completion if any step fails.

### ER-061 — Tenant restore does not fence new application traffic while the database is being replaced

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py:655-732` implements the operator restore endpoint. It calls `_terminate_db_connections(control_db, tenant.db_name)` once before scheduling the restore as a FastAPI background task, but it does not set `TenantRegistry.maintenance_mode` or another tenant admission/fencing state before returning the queued response.
- The actual destructive restore runs later in `_execute_restore`, where `restore_encrypted_backup` invokes `pg_restore --clean --if-exists` against the live tenant database. The earlier connection termination is a point-in-time action; it does not prevent the API from opening new tenant database sessions after the termination query completes.
- `backend/core/database.py:196-245` enforces write maintenance only when `TenantRegistry.maintenance_mode` is already true, and the restore handler does not enable it. Even that existing gate permits read requests, so it is not a full recovery isolation barrier.
- The restore path records a queued audit event before the background operation and records completion/failure afterward, but it does not establish a durable tenant-wide admission lock or prove that application traffic remained fenced throughout restore.
- No inspected restore test races application requests against the destructive `pg_restore` phase or verifies that the tenant is inaccessible until post-restore validation completes.

**Impact:** New requests can reconnect after the one-time termination and read or mutate a database while `pg_restore --clean` is dropping and recreating objects. This can cause request failures, inconsistent reads, writes that race with restored tables, or application-visible partial recovery. This is a source-level concurrency hazard; no production restore incident is asserted.

**Required closure evidence:**
1. Acquire a durable per-tenant recovery/admission lock before terminating connections or starting restore; all application and background worker paths must honor it.
2. Set and commit an explicit recovery state in the control plane before restore. Block writes and either block reads or route them only to a separately verified read-only recovery surface until validation is complete.
3. Ensure the restore worker holds the lock across safety snapshot, restore, schema/identity checks, security-session invalidation, and post-restore validation; release the lock only after successful completion. On failure, keep the tenant fenced and require an explicit operator recovery decision.
4. Make the operation idempotent and concurrency-safe: reject overlapping restores, migrations, key rotations, and tenant lifecycle changes for the same tenant.
5. Add failure-injection and concurrency tests that attempt new HTTP requests and worker jobs after the initial connection termination and during each restore phase; assert that no application session can use the target database until recovery is verified.
6. Persist durable STARTED, SUCCEEDED, and FAILED recovery states with actor, selected snapshot, tenant DB identity, timestamps, validation results, and retry/recovery instructions.

## 10. Next audit pass

The next pass should inspect credential rotation consistency, federation client registration against provisioned tenants, and the operational safety of fleet-wide maintenance/migration actions, then turn each P0/P1 finding into a narrowly scoped implementation/review work item with:
- accountable engineering, security, clinical, privacy/legal, and operations owners;
- exact source files and threat/workflow boundaries;
- tests and negative tests;
- staging evidence requirements;
- independent reviewer and explicit release-gate criteria.

Do not bundle the AUD-004 identity redesign, privacy enforcement, payment gates, and monitoring changes into one large implementation PR. Keep security-sensitive work independently reviewable.


### ER-057 — Operator reactivation can revive previously issued control-plane sessions

**Severity: P2 / Moderate**

**Evidence:**
- `ControlPlaneOperator` in `backend/control_plane/models.py` stores an `is_active` flag independently from `ControlPlaneOperatorSession` rows. Sessions retain their own `expires_at` and nullable `revoked_at` values.
- `authenticate_operator_token()` in `backend/control_plane/services/auth.py` rejects a session while its operator is inactive, but it does not revoke or invalidate the session row when it observes that inactive state. It also does not compare a session issue time or credential/security epoch against a value on the operator.
- The only inspected explicit session-revocation path is `POST /api/auth/logout`, which revokes all current sessions for the authenticated operator. The inspected auth router has no operator deactivation/reactivation or administrative session-revocation workflow that guarantees revocation at the moment an operator is disabled.
- Therefore, if an operator is disabled by changing `is_active` and later re-enabled before the original session expires, the still-unrevoked session satisfies the checks in `authenticate_operator_token()` again and becomes usable without a fresh password-plus-MFA login.
- `tests/test_33_control_plane_operator_auth.py` verifies first-time MFA enrollment/login and logout revocation, but does not test operator deactivation followed by reactivation, forced session revocation, or MFA recovery/deactivation lifecycle behavior.

**Impact:** Disabling an operator temporarily blocks their bearer token, but does not permanently invalidate already issued sessions. A later reactivation can silently restore those bearer tokens until their original expiry, bypassing the intended fresh-authentication boundary after an access-removal event. This is a source-level lifecycle weakness; no production incident or unauthorized reuse is asserted.

**Required closure evidence:**
1. Make operator disable/deactivation atomically revoke every unrevoked operator session, or increment an operator session/security epoch checked by every authenticated request.
2. Ensure reactivation never restores pre-deactivation sessions; require a new password and MFA authentication to establish a new session.
3. Provide a separately authorized, audited operator lifecycle workflow with actor, target, prior/new status, reason, effective time, and incident/change reference; include an emergency revoke-all-sessions action independent of the operator's own logout.
4. Add tests that issue multiple sessions, deactivate the operator, verify all tokens fail, reactivate the operator, and verify all old tokens remain invalid while a newly MFA-authenticated session succeeds.
5. Define and test MFA reset/recovery procedures so loss or compromise of an authenticator cannot be resolved by reusing an old session or silently clearing MFA state; require independent approval and complete audit attribution.


### ER-058 — Control-plane operator role database default grants superadmin while the ORM defaults to viewer

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/alembic/versions/4d7e9b2c1a85_operator_roles.py` adds the `role` column with `server_default="superadmin"`. PostgreSQL therefore assigns `superadmin` to any inserted operator row whose SQL INSERT omits the role column.
- The current `ControlPlaneOperator.role` mapping in `backend/control_plane/models.py` instead declares both the Python default and SQLAlchemy `server_default` as `"viewer"`. ORM-created rows normally receive the least-privilege value, but direct SQL/bootstrap inserts continue to use the database default established by the migration until the schema default is reconciled.
- The inspected control-plane API exposes named-operator login, MFA enrollment/confirmation, MFA verification, and logout, but no operator create, role-change, deactivate, or reactivate management endpoint. The reviewed provisioning router provisions tenant administrators, not control-plane operators. No supported, audited operator bootstrap/provisioning workflow was identified in the inspected surface.
- The control-plane role gate treats `superadmin` as universally authorized. Consequently, a direct SQL/bootstrap insert that omits `role` can create a fully privileged operator rather than a viewer. No test was found in the reviewed operator-auth test file that verifies the database default and ORM default remain aligned or that operator bootstrap explicitly supplies a least-privilege role.

**Impact:** The schema and application disagree on the default privilege level. A manual or future non-ORM operator-provisioning path can silently create a superadmin account by omitting one column, undermining least privilege and making the effective bootstrap procedure dependent on how the row is inserted. This is a source-level privilege-default risk; no evidence of an actual unintended superadmin account or production incident is asserted.

**Required closure evidence:**
1. Change the database migration/schema default to `viewer` and ensure the deployed database default matches the SQLAlchemy model; use a new forward migration rather than editing an applied migration.
2. Require every operator bootstrap/provisioning operation to specify an explicit role, with `viewer` as the safe fallback and a separate, tightly controlled superadmin grant path.
3. Provide a documented, independently approved, auditable initial-superadmin bootstrap procedure; do not rely on undocumented direct SQL as the normal lifecycle mechanism.
4. Add PostgreSQL tests for ORM INSERT, direct SQL INSERT omitting role, explicit viewer, and explicit superadmin; assert that omitted role never grants superadmin.
5. Add migration/schema-drift validation and audit evidence for operator creation, role changes, deactivation, and reactivation, including actor, target, prior/new role or state, reason, and approval reference.


### ER-059 — Backup-key rotation makes existing tenant backup snapshots unrestorable with the current registry key

**Severity: P1 / High**

**Evidence:**
- `POST /api/tenants/{slug}/rotate-keys` in `backend/control_plane/api/routers/fleet_ops.py` generates a new backup key when `rotate_backup_key` is true and immediately replaces `TenantRegistry.backup_encryption_key` with the encrypted new value. `TenantKeyRotationRequest` defaults all three flags—`rotate_jwt_secret`, `rotate_backup_key`, and `rotate_federation_key`—to `True`; a caller omitting the flags therefore rotates all three credential types, not just one.
- `backend/scripts/backup_service.py` derives a Fernet key from the tenant's current raw backup key and uses it to encrypt every new `.dump.enc` artifact. The artifact does not carry a key version or key identifier in the inspected format.
- The restore endpoint in `backend/control_plane/api/routers/fleet_ops.py` reads the current `TenantRegistry.backup_encryption_key` and passes that value to `restore_encrypted_backup(...)`. It does not select a historical key based on the snapshot's creation time or metadata.
- The inspected rotation handler does not enumerate, re-encrypt, or version existing backup artifacts, and does not retain an old-key recovery mapping. Therefore, after a backup-key rotation, snapshots encrypted with the previous key are not decryptable through the normal restore endpoint, which now supplies only the new key.
- The existing backup/restore evidence reviewed for this pass does not demonstrate a key-rotation test that restores both pre-rotation and post-rotation snapshots.

**Impact:** A routine tenant key rotation can silently make all retained backups encrypted under the previous key unusable through the supported restore path. This can remove historical recovery points precisely when they may be needed for ransomware, corruption, or operator-error recovery. This is a source-level recovery failure mode; no production backup loss or restore incident is asserted.

**Required closure evidence:**
1. Introduce explicit backup-key versioning and store a non-secret key identifier/version with every backup artifact and its immutable metadata.
2. Retain old decryption keys in an approved, access-controlled recovery vault for at least the full retention period of artifacts encrypted with them; rotation must not destroy historical decryptability.
3. Alternatively, perform a verified re-encryption migration of every retained artifact before retiring an old key, with atomic progress tracking, checksum verification, and rollback/retry behavior.
4. Update restore to resolve the correct historical key version and fail closed with a clear, audited error if the required key is unavailable.
5. Add tests that create a backup, rotate the tenant key, and successfully restore both pre-rotation and post-rotation snapshots; include interrupted rotation, missing key version, key-vault outage, and retention-expiry cases.
6. Require explicit per-key selection and confirmation for each credential type; do not default all three rotation flags to true. A backup-only rotation must not also rotate JWT and federation credentials. Require an audited recovery-readiness check before completing backup-key rotation.
7. Extend rotation tests to verify that old tenant JWTs are rejected after JWT-key rotation, a fresh password/MFA login succeeds with the new key, and the old `AuthSession` rows cannot be used to refresh or authenticate. Reconcile or explicitly mark the now-unusable session rows as invalidated so session inventory does not misleadingly retain them as active.

### ER-062 — Restore completion is reported without verifying the restored tenant schema against the running release

**Severity: P1 / High**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py`, `restore_tenant_from_snapshot()` / `_execute_restore()`: after the mandatory safety snapshot, the task calls `restore_encrypted_backup()` and records `RESTORE_COMPLETED` when that function returns. No tenant migration, Alembic-head comparison, ORM schema-diff check, tenant-identity check, or application-level smoke test is run before recording completion.
- `backend/scripts/restore_tenant.py`, `restore_encrypted_backup()`: success is determined by `pg_restore` returning exit code zero. The helper does not inspect the restored database's Alembic revision or schema after restore.
- `backend/scripts/migrate.py` already provides `validate_tenant_database_url()`, which requires the database revision to equal the checked-in Alembic head and compares the live schema with current ORM metadata. The restore workflow does not invoke it or an equivalent recovery validation.
- `backend/main.py` startup lifespan validates the cryptographic master key and then yields; it does not validate tenant database revisions. `/health/ready` checks database connectivity and Redis availability, not schema compatibility.
- The restore task's completion audit event therefore establishes only that `pg_restore` returned success, not that the restored database is compatible with the deployed application release or safe to serve.

**Impact:** Restoring a snapshot created before later schema migrations can leave a structurally valid but older tenant database behind the current application code. The task can record `RESTORE_COMPLETED`, while the tenant remains routable and the readiness probe can pass on simple connectivity. Subsequent requests may fail on missing columns/tables or encounter incompatible data semantics. This is a source-level recovery assurance gap; no production restore incident is asserted.

**Required closure evidence:**
1. Keep the tenant fenced throughout restore and all post-restore validation (also see ER-061).
2. Verify restored database identity against the intended tenant registry entry and reject a dump that belongs to a different tenant/branch/database identity.
3. Compare the restored Alembic revision with the release's expected revision; apply only an explicitly approved, compatible migration plan or leave the tenant fenced for operator intervention.
4. Run schema-diff validation against the deployed ORM metadata and verify critical identity, authorization, audit, clinical, financial, and federation tables/constraints.
5. Perform application-level smoke checks against the restored database, including authentication/session invalidation, representative read/write transactions, and required background-worker access.
6. Record distinct restore states such as RESTORED, MIGRATING, VALIDATING, READY, and FAILED with snapshot identity, source revision, target release revision, validation evidence, actor, and timestamps.
7. Add disposable-PostgreSQL tests restoring both current-head and older-revision snapshots; prove an incompatible restore never becomes READY and that successful recovery requires validated migration and smoke-test evidence.

**Disposition:** Do not treat a zero exit code from `pg_restore` as proof that a tenant is ready to re-enter service. This finding is separate from ER-045's mocked restore-drill certification gap, ER-060's rollback of authentication/session state, and ER-061's missing traffic fence during destructive restore.

### ER-063 — Backup artifacts lack an authenticated tenant and release provenance manifest

**Severity: P2 / Medium**

**Evidence:**
- `backend/scripts/backup_service.py`, `_dump_and_encrypt()`: writes an encrypted PostgreSQL custom-format dump to a filename derived from `db_name` and a UTC timestamp, then writes a separate SHA-256 sidecar. No application-level manifest is written containing the tenant registry ID, immutable tenant/branch identity, source database identity, Alembic revision, application release, backup start/end time, or backup operation ID.
- The backup sidecar contains only the hash and filename. It is not a signed or keyed provenance record.
- `backend/control_plane/api/routers/fleet_ops.py`, `list_tenant_backup_snapshots()`: derives snapshot ownership from the filename glob `{tenant.db_name}_*.dump.enc` and reports filesystem modification time as `created_at`; it does not read a durable backup catalog or authenticated manifest.
- `restore_tenant_from_snapshot()`: reduces the requested filename to its basename and resolves it under the shared `backups` directory. It does not require the filename to match the target tenant's database-name prefix or validate a manifest binding the artifact to the selected tenant/branch/database. The restore helper decrypts with the target tenant's current backup key and passes the resulting dump to `pg_restore`; it does not compare embedded/source database identity or a recorded source revision with the target registry and deployed release.
- The normal restore path does not consult the SHA-256 sidecar. Fernet provides authenticated encryption of the ciphertext, but it does not supply the missing application-level tenant/release provenance fields.

**Impact:** Backup inventory and restore audit records cannot reliably establish which registered tenant, branch, database identity, source schema revision, and application release produced a selected artifact. A misfiled, renamed, manually copied, or operationally misselected artifact can only be rejected indirectly if decryption fails; if the target key can decrypt it, the workflow has no independent provenance check before overwriting the target database. Operators also lack reliable evidence to select a snapshot compatible with a target release or to reconstruct the full backup chain. This is a source-level traceability and restore-selection weakness; no cross-tenant restore or production incident is asserted.

**Required closure evidence:**
1. Create a durable backup catalog and authenticated manifest per artifact with immutable tenant registry ID, tenant slug, branch code, database identity, backup operation ID, UTC start/end times, source Alembic revision, application release/commit, encryption-key version, artifact size, and cryptographic digest.
2. Authenticate the manifest independently (for example, with a signing key or MAC key protected separately from the artifact encryption key); do not rely on filename, filesystem mtime, or an unkeyed sidecar as provenance.
3. At restore, require an exact tenant/branch/database identity match and explicitly reject artifacts whose manifest is absent, invalid, mismatched, expired, or incompatible with the target recovery plan.
4. Verify the artifact digest before decryption and retain the verified manifest and restore decision in durable audit evidence.
5. Add disposable-PostgreSQL negative tests for renamed artifacts, cross-tenant/branch selection, wrong database identity, modified manifest, missing sidecar/manifest, key-version mismatch, and older source revisions.
6. Ensure off-host copies preserve the manifest and catalog identity, and verify them after transfer and during restore.

**Disposition:** Treat current filename-based inventory as an operational convenience, not proof of backup provenance. This finding complements ER-059 (historical backup-key availability), ER-060 through ER-062 (restore security, fencing, and schema readiness), but addresses the independent absence of authenticated artifact identity and source provenance.

### ER-064 — Backup retention is undefined and the local filesystem vault does not provide production WORM protection

**Severity: P1 / High**

**Evidence:**
- `backend/scripts/backup_service.py`: the backup cycle creates timestamped encrypted dumps and SHA-256 sidecars, then replicates them when configured. The inspected service has no retention policy, expiry metadata, age/count pruning, deletion workflow, or retention enforcement. No retention configuration is consumed by the service.
- `backend/control_plane/api/routers/fleet_ops.py`: the backup listing route enumerates files by tenant database-name glob and filesystem mtime; the manual backup route creates a new artifact. No controlled retention/deletion route or lifecycle state was found in the inspected router.
- The `--vault-mode` path in `backup_service.py` copies artifacts from `/source` into `/vault/immutable` and applies `chmod 0400` to the copy and checksum. This is an ordinary filesystem permission change, not storage-enforced WORM/object-lock retention. A privileged process, host/root operator, or storage administrator can change permissions or delete the files; no retention lock or independently administered immutable storage policy is configured by this code.
- `docker-compose.yml` defines the `backup-vault` service and mounts `hms_backups` read-only as its source and `hms_vault_storage` as its destination. The same compose file mounts `hms_backups` into API, worker, and onboarding services with write access.
- `docker-compose.prod.yml` does not define a `backup-vault` service or mount a separate immutable vault volume. Production API, worker, and onboarding services share the `hms_backups` volume; API and worker mounts are writable. The production compose configuration therefore does not deploy the repository's local vault sidecar.
- The vault sidecar has healthcheck disabled, and the inspected implementation has no durable per-artifact sealing/replication state or alert for a vault that stops copying.

**Impact:** The repository does not establish enforceable backup retention or a production-grade immutable recovery copy. Backups can accumulate without governed expiry/capacity controls, while the local vault's read-only file mode does not resist privileged deletion or tampering. The production compose topology provides no separately mounted WORM vault at all. This weakens ransomware, malicious-operator, accidental-deletion, and storage-corruption recovery assurance. These are configuration/source-review findings; no deployed environment, actual deletion, or production incident is asserted.

**Required closure evidence:**
1. Define approved retention tiers and legal/operational holds (for example, daily/weekly/monthly policy as approved by the organization), with explicit ownership, expiry calculation, and auditable exceptions. Do not invent a retention duration in code without approved policy.
2. Implement lifecycle states and a controlled pruning process that verifies minimum recoverable restore points, legal holds, off-host replication, and successful integrity checks before deletion.
3. Deploy an independently administered immutable storage target in the production topology, using provider-enforced object lock/WORM retention or equivalent storage controls—not chmod alone.
4. Separate backup-writer, vault-replication, restore-reader, and retention-administrator privileges; application/API/worker credentials must not be able to delete or shorten retention on sealed copies.
5. Verify immutability with negative tests using the actual production storage policy and identities: overwrite, delete, shorten retention, alter metadata, and privileged application credential attempts must be denied during the retention period.
6. Add monitored vault health, replication lag, missing-copy detection, capacity alerts, retention-policy drift alerts, and tamper/deletion alerts.
7. Run scheduled restore drills from the immutable off-host copy and preserve signed evidence of artifact identity, integrity, restore result, achieved RPO/RTO, and retention state.

**Disposition:** Do not describe the current local `chmod 0400` vault as WORM or count it as a production immutable backup control. This finding complements ER-006, ER-045, ER-046, and ER-063 but specifically addresses retention enforcement and storage-level immutability.

### ER-065 — Tenant reactivation silently restores previously issued user sessions

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py`, `PATCH /api/tenants/{slug}/status`: suspension/reactivation updates `TenantRegistry.is_active` and the matching `FederatedNode.is_active`, then commits. The handler does not revoke tenant `AuthSession` rows, rotate the tenant JWT signing key, or advance a tenant-wide session/security epoch.
- `backend/core/database.py`, `resolve_tenant_context()`: rejects all tenant requests while `TenantRegistry.is_active` is false. On reactivation, it resolves the same registry entry and continues using the same tenant JWT signing key.
- `backend/domains/identity/auth_router.py`: issued JWTs are backed by tenant-database `AuthSession` rows. `backend/core/dependencies.py`, `get_current_user()`, accepts a token when its signature verifies and its matching session exists, is unrevoked, belongs to an active user, and has not expired. It does not compare a session issue time or epoch with the tenant's suspension history.
- Therefore, a user session issued before tenant suspension is blocked while the tenant is inactive, but remains present and unrevoked. If the tenant is reactivated before that session expires, the same bearer token becomes usable again without the user authenticating again. The federation key is disabled during suspension, but that does not invalidate ordinary user sessions.
- `tests/test_13_control_plane_and_executive_analytics.py::test_02_control_plane_circuit_breaker_key_rotation_admin_reset_and_fleet_sync` checks that suspension and reactivation return the expected status, then tests key rotation and a later administrator login. It does not issue a user token before suspension and prove that it remains invalid after reactivation; nor does it assert that existing tenant sessions are revoked on suspension.
 
**Impact:** A tenant suspension does not establish a durable authentication revocation boundary. A former staff member or compromised workstation holding a still-valid bearer token can regain access automatically when the tenant is reactivated, provided the user remains active and the session has not expired. This is a source-level lifecycle weakness; no production token reuse or incident is asserted.

**Required closure evidence:**
1. On tenant suspension, atomically invalidate all tenant `AuthSession` rows or advance a non-rollbackable tenant security/session epoch checked on every authenticated request.
2. Ensure reactivation never makes pre-suspension sessions valid again; require fresh authentication (and MFA where configured) to create new sessions.
3. Make suspension and session invalidation one durable, audited control-plane operation; define fail-closed behavior if tenant DB invalidation cannot complete.
4. Add PostgreSQL integration tests that issue multiple sessions, suspend the tenant, verify all old tokens fail, reactivate the tenant, verify all old tokens still fail, and verify fresh authentication succeeds. Include tenant DB unavailability and partial-failure cases.
5. Reconcile session inventory and audit evidence so invalidated sessions are not displayed as active after suspension.

**Disposition:** This is distinct from ER-057, which covers control-plane operator deactivation/reactivation, and ER-055, which covers the tenant-status endpoint's operator role matrix. ER-065 concerns ordinary tenant user sessions and the tenant-wide suspension lifecycle.


### ER-066 — Tenant offboarding has no controlled deprovisioning and data-disposition lifecycle

**Severity: P2 / Moderate**

**Evidence:**
- The reviewed fleet operations router exposes tenant suspension/reactivation, deployment-mode changes, key rotation, administrator reset, backup/restore, sandbox cloning, and schema synchronization. It does not expose a tenant offboarding/deprovisioning operation or a durable offboarding state machine.
- `PATCH /api/tenants/{slug}/status` only changes `TenantRegistry.is_active` and the corresponding `FederatedNode.is_active`; it does not record a termination date, retention deadline, legal-hold state, export completion, or data-disposition status.
- The tenant database remains present and addressable through the registry after suspension. No reviewed path ties tenant termination to database credential revocation, attachment disposition, backup retention, federation cleanup, or a verified final destruction step.
- The backup service and fleet backup routes provide snapshot creation/listing and restore operations, but the inspected implementation has no retention/expiry or deletion enforcement (also see ER-064). There is no evidence in the reviewed lifecycle path that tenant offboarding coordinates retention of backups and attachments with legal hold or statutory retention requirements.
- Existing status tests verify only that the tenant active flag changes; they do not test an offboarding workflow, retention/hold enforcement, tenant export, credential revocation, or eventual data disposition.

**Impact:** A tenant leaving the service can remain indefinitely represented by an inactive registry record and retained database, while its operational data, attachments, backups, federation records, and credentials lack a coordinated, auditable disposition process. Conversely, introducing ad hoc database deletion to compensate would risk destroying records subject to statutory retention, litigation/legal hold, or customer export obligations. This is a lifecycle governance and data-disposition gap; the source review does not establish that a tenant has been improperly retained or deleted in production.

**Required closure evidence:**
1. Define a documented tenant termination policy with explicit states (for example, TERMINATION_REQUESTED, ACCESS_REVOKED, EXPORT_PENDING, RETENTION_HOLD, RETENTION_COMPLETE, DISPOSITION_PENDING, DESTROYED) and authorized actor/approver requirements.
2. Require tenant access and federation credentials to be revoked before disposition, with a durable, independently auditable record and verification that sessions and service credentials cannot be reused.
3. Provide customer data export and reconciliation for tenant database records, attachments, and required metadata before any destructive action.
4. Enforce configurable statutory/contractual retention periods and legal holds across primary databases, attachment storage, backup copies, replicas, and derived exports; legal holds must prevent expiry/deletion.
5. Implement an approval-gated, idempotent disposition workflow that securely deletes or cryptographically renders eligible tenant data unrecoverable only after retention/hold checks, while preserving non-sensitive audit evidence and recording deletion attestations.
6. Add disposable-PostgreSQL and storage integration tests for suspension, export, legal hold, retention expiry, credential revocation, partial failure/retry, and final disposition; prove held records and backups are never removed.

**Disposition:** Treat tenant suspension as access restriction, not completed offboarding. Do not delete tenant databases or backup artifacts manually as a substitute for a governed lifecycle. This is distinct from ER-047's failed-provisioning orphan cleanup, ER-064's backup retention/WORM gap, ER-065's session reactivation behavior, and ER-055's authorization defect on the status endpoint.


### ER-067 — Security-event/SIEM coverage omits core authentication and administrative activity

**Severity: P1 / High**

**Evidence:**
- `backend/domains/audit/router.py` defines the supported SIEM categories as exactly `PRIVACY_CONSENT`, `BREAK_GLASS`, `DATA_BREACH`, and `RETENTION_PURGE`. `_collect_security_events()` queries only `PrivacyDecisionAudit`, `BreakGlassGrant`, `PrivacyDataBreachIncident`, and `PrivacyRetentionRunLedger`.
- The SIEM `/security-events` and `/stream` endpoints therefore do not aggregate `ControlPlaneAuditLog` records, despite fleet operations writing that separate control-plane ledger.
- In `backend/domains/identity/auth_router.py`, successful authentication in `_complete_login()` updates login timestamps and creates an `AuthSession`, but does not persist a security event. Failed password attempts increment counters and commit; a warning is emitted only when the lockout threshold is reached. No durable event is written for each failed attempt.
- The reviewed `logout`, `password/change`, `password/reset`, and `mfa/disable` handlers revoke sessions or change credentials and commit, but do not write corresponding authentication/security audit events.
- The fleet key-rotation endpoint writes a `ControlPlaneAuditLog` record, but that ledger is not included in the tenant SIEM event collector. Its actor field defaults to the static `VENDOR_CONSOLE` value in `ControlPlaneAuditLog`; the rotation handler does not set a verified individual operator identity.
- `tests/test_43_siem_audit_export.py` verifies event retrieval, category filtering, NDJSON format, breach-event export, export digests, pagination, and authorization. It does not assert event creation or SIEM visibility for successful/failed authentication, logout, password reset/change, MFA disablement, tenant key rotation, or control-plane operator actions.

**Impact:** A SOC or hospital security administrator using the advertised SIEM endpoints cannot reconstruct several high-value identity and privileged-administration events from the exported security stream. Account takeover investigation, credential misuse detection, privileged change review, and user/session timeline reconstruction are consequently incomplete. Application log output is not an equivalent durable, tenant-scoped, queryable, tamper-evident security event ledger. This is a source-level coverage gap; no security incident or missing production log is asserted.

**Required closure evidence:**
1. Define a versioned security-event taxonomy and mandatory event matrix for successful/failed authentication, MFA challenge/enrollment/disable/recovery, session issue/revocation, password reset/change, account lock/unlock/status, role/permission changes, privileged control-plane actions, key/credential rotation/revocation, federation access/denial, sensitive export, and break-glass activity.
2. Persist events transactionally with the security-relevant state change where possible; for cross-database or asynchronous actions, use a durable outbox/idempotent delivery pattern and record partial/failure outcomes.
3. Record a verified actor identity (human operator or workload identity), tenant/branch scope, action, target reference, outcome, timestamp, correlation/request ID, source context, and reason/approval reference where required. Never log passwords, bearer tokens, raw API keys, MFA secrets, or reset tokens.
4. Extend the SIEM collector and category validation to include the new event ledgers and the control-plane audit stream, with explicit tenant/control-plane separation and authorization boundaries.
5. Ensure failed authentication events are bounded, privacy-minimized, resistant to attacker-driven log flooding, and useful for detection without leaking whether an account exists.
6. Add tests proving every event in the mandatory matrix is durably created, attributed, queryable/exportable, correctly scoped, and preserved through failure/retry; add negative tests for missing actor attribution, cross-tenant visibility, secret leakage, and export omissions.
7. Reconcile application logs, audit ledgers, and SIEM exports; document retention, clock synchronization, alert rules, delivery monitoring, and incident-response ownership.

**Disposition:** The existing privacy/break-glass/breach/retention SIEM stream is useful but must not be described as comprehensive security-event coverage. This finding is distinct from ER-005 (tamper resistance of audit records), ER-018 (federation purpose and actor authorization), and ER-064 (backup retention/WORM controls).


### ER-068 — Legacy static control-plane credentials produce non-individual audit attribution

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/services/auth.py` permits the legacy `X-Control-Plane-Secret` path when `CONTROL_PLANE_LEGACY_MASTER_KEY_ENABLED` is true. The setting defaults to false in `backend/core/config.py`, so this finding is conditional on explicitly enabling the compatibility path.
- Named operator bearer sessions are resolved in `backend/control_plane/app.py`; middleware sets the `control_plane_actor` context variable to the authenticated operator email, and the `ControlPlaneAuditLog` `before_insert` listener copies that value into the audit row. This provides individual attribution on the named-operator path.
- When no named operator identity is present, `ControlPlaneAuditLog.actor` uses its model default `VENDOR_CONSOLE`. The cross-tenant MPI lookup handler explicitly uses `request.state.operator_email` or the fallback literal `VENDOR_MASTER_KEY`.
- Consequently, operations accepted through the enabled legacy static-secret path can be recorded under a shared credential label rather than an individual operator. The schema stores a string actor, not a required operator ID or stable service-principal ID.
- `tests/test_33_control_plane_operator_auth.py` verifies that manually setting the actor context variable results in the expected email attribution. The inspected test does not establish a fail-closed audit attribution rule for legacy-secret requests or test that a static credential cannot produce an apparently human-attributed record.

**Impact:** Where legacy static credentials remain enabled, audit records cannot reliably distinguish which human used the shared credential. This weakens accountability and investigation for tenant suspension/reactivation, key rotation, emergency admin reset, entitlement changes, backup operations, sandbox cloning, and cross-tenant MPI lookups. The named MFA operator path is not affected by this specific default-actor gap. The configuration default is disabled; no claim is made that the legacy path is enabled in a deployed environment.

**Required closure evidence:**
1. Keep legacy static-key authentication disabled in production and add a deployment/configuration assertion that fails closed if enabled outside an explicitly approved migration window.
2. If compatibility access is temporarily retained, attribute events to a separately provisioned, named service principal and record the authentication method; do not present a shared key label as a human identity.
3. Prefer a required immutable operator ID plus snapshot display identity, or a stable workload-principal ID, in the control-plane audit schema. Keep actor identity distinct from role and credential type.
4. Add request/correlation ID, authentication method, target, action result, and approval/justification references to privileged-operation events; ensure secrets and bearer tokens are never logged.
5. Add tests for named operator attribution, legacy-key disabled-by-default and rejection, explicit temporary legacy mode attribution, missing actor fail-closed behavior, and cross-tenant MPI lookup attribution.

**Disposition:** This finding concerns individual attribution when the legacy static credential compatibility path is enabled. It is distinct from ER-067 (event coverage), ER-005 (raw-SQL audit immutability), and ER-055 (operator-role authorization on tenant status changes).


### ER-069 — Patient privacy-decision audit records cannot identify the patient whose data was accessed

**Severity: P1 / High**

**Evidence:**
- `backend/domains/privacy/models.py`, `PrivacyDecisionAudit`, defines audit columns for `policy_revision_id`, `actor_user_id`, `data_use_point`, `purpose_code`, `mode`, `result`, `reason_code`, and `occurred_at`. The model has no `patient_id`, patient/record subject reference, or equivalent subject identifier.
- `backend/domains/privacy/runtime.py`, `_record_audits()`, persists exactly those fields. Its input is an iterable of decisions, but the decision rows have no subject identifier; the patient IDs used by the caller are not copied into the audit records.
- `evaluate_tenant_data_use_for_patients()` evaluates a mapping keyed by patient ID, then calls `_record_audits(..., results=decisions.values())`. The mapping keys are discarded when the results are passed to the audit writer. Consequently, even when an active policy is configured and an audit row is written for each patient decision, the row cannot establish which patient's record was evaluated.
- The single-patient helper `evaluate_tenant_data_use()` delegates to the same bulk evaluator, so the subject-linkage omission applies to both single-record and collection reads.
- When no active policy revision exists, `evaluate_tenant_data_use_for_patients()` returns the OFF decision without calling `_record_audits()`. The bulk helper `evaluate_tenant_patient_data_uses()` explicitly returns OFF decisions without recording any audit row in the same condition. Thus guarded patient reads performed while no active privacy policy exists leave no privacy-decision audit evidence at all.
- Existing `PrivacyDecisionAudit`-based SIEM normalization in `backend/domains/audit/router.py` exports actor, data-use point, mode, reason, purpose, and policy revision, but cannot restore the missing patient subject from the audit record.

**Impact:** A hospital investigating who accessed a particular patient's chart cannot reliably query this ledger to identify the associated access events. The records may show that an actor performed a type of data use at a time, but not which patient was involved. Where no active policy revision exists, even that decision event is absent. This materially weakens patient-level access accountability, privacy complaint investigation, breach scoping, and evidence for regulatory inquiries. This is a source-level auditability gap; no production incident or actual policy configuration is asserted.

**Required closure evidence:**
1. Persist a stable patient/subject reference with each decision audit row, including a clear subject type and tenant-local identifier or a privacy-preserving keyed reference where direct identifiers are not appropriate. Preserve referential integrity and avoid storing patient names, MRNs, clinical content, or unnecessary PHI in the audit payload.
2. Preserve patient-to-decision association through bulk evaluation; do not discard the patient ID keys before writing audit rows. Include a stable request/correlation ID so multiple records disclosed in one response can be grouped.
3. Define and enforce the expected audit behavior when no active policy revision exists. If the request is allowed under OFF mode, record a minimal decision event with actor, subject, data-use point, mode, outcome, timestamp, and reason; if policy absence should block access, fail closed consistently.
4. Add tests for single-patient and multi-patient decisions proving that each audit row identifies the correct subject, actor, data-use point, purpose, and outcome; add no-active-policy tests proving the documented audit behavior.
5. Verify that SIEM queries/exports can filter and investigate by patient subject without exposing unnecessary clinical details, and retain tenant isolation and audit integrity controls.

**Disposition:** This finding concerns the subject linkage and completeness of patient privacy-decision audit records. It is distinct from ER-005 (tamper resistance of audit storage), ER-002 (policy enforcement coverage/default mode), and ER-067 (SIEM event-category coverage). It also does not claim that every chart read is currently unguarded; the defect is that the privacy-decision ledger cannot identify the patient subject even on guarded read paths.



### ER-070 — Scheduled retention execution can be attributed to an arbitrary active user

**Severity: P2 / Moderate**

**Evidence:**
- `backend/core/queue.py`, `handle_scheduled_retention_sweep()`, iterates active tenants, finds each tenant's latest approved retention policy revision, and enqueues `privacy.retention.execute`. The scheduled payload includes the tenant subdomain, policy revision, category codes, dry-run flag, and a generated `CRON_DAILY_SWEEP_<timestamp>` approval reference, but does not include `actor_user_id`.
- `handle_retention_execute()` accepts `actor_user_id` as optional. If absent, it queries the tenant's active users and selects the first user other than the policy configurator where possible. If that query does not return a distinct user, it can fall back to the first active user or even the first user row.
- `backend/domains/privacy/retention_service.py`, `execute_retention_policy_revision()`, persists the selected user's ID as both `PrivacyRetentionRunLedger.executed_by_user_id` and `PrivacyDecisionAudit.actor_user_id`. It does not distinguish a system-scheduled execution from a human operator execution in those records.
- The scheduled sweep forces dry-run in production and whenever destructive execution is disabled. Destructive execution is separately blocked in production and requires `PRIVACY_ALLOW_RETENTION_EXECUTE` outside production. This finding therefore does not assert that destructive scheduled retention is enabled in a production deployment.
- `tests/test_40_background_worker_and_queue.py` exercises generic queue lifecycle, retries, and scheduled promotion; it contains no tenant/actor attribution tests for the retention handlers.

**Impact:** When a scheduled retention task performs a non-dry-run execution in an allowed non-production environment, its durable ledger can identify an unrelated first-selected user as the executor even though no such user initiated the job. This weakens accountability and can make a system-triggered data deletion/anonymisation appear to be a human action. The issue is specifically the scheduled retention execution path; no production configuration or execution is asserted.

**Required closure evidence:**
1. Represent system-initiated execution with a stable, explicit workload/service-principal identity, distinct from human user IDs; never select an arbitrary tenant user as a fallback actor.
2. Carry the initiating schedule/job ID, tenant identity, policy revision, trigger type, and correlation ID into the execution and both audit records.
3. If a human approval/execution is required, carry and revalidate the actual approver/executor identity and separation-of-duties rules at execution time; do not substitute another active user.
4. Make missing or invalid actor identity fail closed for destructive runs; preserve a clearly labelled system actor for scheduled dry runs.
5. Add tests for scheduled dry-run and destructive execution, missing/inactive actor, policy-configurator separation, tenant attribution, retries/idempotency, and ledger/SIEM actor values.

**Disposition:** This is a retention-job actor-attribution defect, distinct from ER-068's conditional legacy control-plane static-key attribution, ER-067's SIEM event coverage, ER-069's missing patient subject linkage, and ER-002's general privacy-policy enforcement gap.


### ER-071 — Self-service account-unlock tokens are reusable until expiry

**Severity: P2 / Moderate**

**Evidence:**
- `backend/domains/identity/auth_router.py`, `_issue_unlock_token()`, creates a signed account-unlock JWT with a random `jti`, tenant and branch claims, and an expiry of `LOGIN_LOCKOUT_MINUTES`.
- `_decode_unlock_token()` validates the JWT signature/algorithm, purpose, tenant, branch, and numeric subject. It does not require or validate a persisted token identifier.
- `verify_account_unlock()` accepts the token through either GET query parameters or POST input. It changes a currently LOCKED user to ACTIVE and resets failed attempts, but does not persist or consume the token's `jti`, maintain a used-token registry, or otherwise invalidate the token after successful use.
- The account-unlock token therefore remains cryptographically valid until its expiry. If the account is locked again during that validity window, the same previously used link can unlock it again.
- The endpoint has no dedicated per-token or per-account verification rate limiter. The request-email endpoint is rate-limited, but that does not constrain repeated use of an already issued token.
- Existing `tests/test_32_identity_lifecycle.py` covers MFA replay protection and other identity lifecycle behavior, but the inspected tests do not assert that a successfully used account-unlock token is rejected on replay or after a subsequent relock.
- This is distinct from ER-056 (break-glass reset reactivating tenant administrators), ER-065 (tenant reactivation reviving old tenant sessions), and ER-068 (control-plane legacy-key audit attribution).

**Impact:** A previously delivered unlock link can be replayed to clear a later lockout while the token remains valid. The validity window is bounded by the configured lockout duration, and this does not bypass the password or MFA checks required for a subsequent login; it weakens the intended one-time nature of self-service account recovery and the effectiveness of repeated lockout as a defensive control. No production configuration or exploitation is asserted.

**Required closure evidence:**
1. Persist an opaque token identifier or hashed nonce with the tenant-local user and expiry; atomically mark it consumed during the first successful unlock.
2. Reject missing, expired, previously consumed, wrong-tenant, wrong-branch, and wrong-user unlock tokens. The signed `jti` should be mandatory and bound to the persisted record.
3. Apply a bounded per-account and/or per-token verification limiter to the verification endpoint, including both GET and POST entry paths.
4. Prefer POST-only token submission or a short-lived landing flow that avoids putting bearer-like recovery tokens in query strings; retain no-store and no-referrer protections and ensure application/proxy logs do not capture token values.
5. Add tests proving first use succeeds, immediate replay fails, replay after a second lockout fails, concurrent replay has at most one winner, and tenant/branch/user mismatches are rejected.

**Disposition:** This finding concerns one-time consumption of self-service account-unlock credentials. Password-reset tokens already use a persisted `used_at` field and row locking; ER-071 is specific to the separate signed account-unlock token flow.


### ER-072 — Staff provisioning has no enforced first-login credential activation or rotation

**Severity: P2 / Moderate**

**Evidence:**
- `backend/domains/identity/schemas.py`, `UserCreate`, requires the caller to submit a password (12–128 characters with at least three character classes) as part of staff provisioning. The schema has no invitation token, activation token, or first-login password-change flag.
- `backend/domains/identity/auth_router.py`, `create_doctor()`, hashes the submitted password, creates a `User`, assigns the requested roles, and commits the account. It does not set an initial-credential-expiry/rotation requirement or send an invitation/activation workflow.
- `backend/domains/identity/models.py`, `User`, defaults status to `ACTIVE` and has `password_changed_at`, but no `must_change_password`, credential activation state, invitation record, or verified-email state. The creation handler does not set `password_changed_at`.
- `login()` accepts a valid password for an ACTIVE account and proceeds to MFA only when the account has MFA enabled or the privileged-role MFA setting applies. It does not require a first-login password change based on account provenance.
- The inspected `tests/test_32_identity_lifecycle.py` covers password changes, single-use password-reset tokens, MFA, lockout and unlock; it does not establish an invitation/activation or forced initial-password-change flow.

**Impact:** The initial credential is chosen and handled by the provisioning administrator rather than activated directly by the staff member. Unless a separate, controlled out-of-band process is enforced, temporary credentials can remain usable indefinitely and may be shared or retained beyond onboarding. The code does not prove that administrators actually distribute passwords insecurely; the finding is the absence of an enforceable first-use lifecycle in the application.

**Required closure evidence:**
1. Prefer a single-use, expiring invitation/activation flow delivered to a verified staff address; do not create a login-capable account until activation is complete, or explicitly document and enforce an approved alternative.
2. If temporary passwords remain supported, mark them as temporary and require password replacement before issuing a normal access session; never allow clinical or administrative API access before completion.
3. Bind invitation tokens to tenant, user, intended email, purpose, expiry and a persisted one-time nonce; consume atomically and invalidate on resend, cancellation, email change, or account deactivation.
4. Audit provisioning actor, role grants, invitation issuance/delivery result, activation, first login and credential replacement without logging passwords or bearer tokens.
5. Add tests for expired/replayed invitations, wrong tenant/user/email, resend invalidation, deactivated users, forced first-login change, and absence of protected access before activation/rotation.

**Disposition:** This is an application-level staff onboarding and initial-credential lifecycle gap. It is distinct from ER-071 (replayable account-unlock tokens), ER-056 (break-glass admin reset), ER-065 (tenant reactivation restoring old sessions), and ER-067 (SIEM event coverage). It does not claim that any deployed hospital currently distributes credentials insecurely.

### ER-073 — Role-permission changes are not individually audited

**Severity: P2 / Moderate**

**Evidence:**
- `backend/domains/identity/models.py`: `RolePermission`, the association model behind `role_permissions`, does not inherit `AuditMixin` and defines only `role_id` and `permission_id`. Unlike `UserRole`, it has no created/updated actor or timestamp fields.
- `backend/domains/identity/auth_router.py`, `assign_role_permissions()`, replaces `role.permissions` with the submitted permission set and commits. The handler does not write a dedicated security/audit event describing the role, previous permission set, new permission set, actor, or reason.
- `get_current_user()` populates `db.info["audit_user_id"]`, but the ORM audit listener applies to audited models; the `RolePermission` association rows are not an `AuditMixin` model. The current actor context therefore does not create an attributable audit record for this mapping change.
- Role metadata itself is audited through `Role(AuditMixin, Base)`; user-to-role mappings use `UserRole(AuditMixin, Base)`. This finding is specifically the permission-to-role mapping, not all IAM changes.
- `tests/test_02_iam_and_rbac_matrix.py` verifies superuser-only custom permission creation, denial of unheld permission grants, system-role protection, and role deletion safeguards. The inspected tests do not assert durable audit history for successful permission grants, replacements, or removals.

**Impact:** A privileged administrator can change the effective authorization policy of a role without a durable, attributable record of which permissions were added or removed and who performed the change. Because the same role may be assigned to multiple staff members, an investigation cannot reliably reconstruct the permission set in force at a prior time from the current association table alone. This is a source-level auditability gap; no production misuse or incident is asserted.

**Required closure evidence:**
1. Persist role-permission grant/revoke events with actor identity, tenant/branch, role ID/code, permission ID/code, action, timestamp, request/correlation ID, and approved reason/change reference where required.
2. Record the before-and-after permission set (or immutable individual grant/revoke events) transactionally with the mapping update; avoid relying on the current mutable association table as historical evidence.
3. Ensure system-role changes and custom-role changes are both covered, with explicit privileged-action policy and separation-of-duties requirements for high-impact permissions.
4. Extend the security-event/SIEM inventory so role-permission changes are queryable and exportable without exposing secrets.
5. Add tests for successful grant, replacement, removal, denied escalation, actor attribution, rollback/transaction failure, and tenant isolation; prove the audit event survives and matches the committed authorization state.

**Disposition:** This finding concerns the absence of durable history for permission-to-role mapping changes. It is distinct from ER-005 (tamper resistance of existing audit ledgers), ER-067 (SIEM coverage of authentication and administrative activity), ER-068 (conditional legacy control-plane credential attribution), and ER-058 (control-plane operator role default mismatch).

### ER-074 — Control-plane operator role changes bypass the audit ledger and retain active sessions

**Severity: P2 / Moderate**

**Evidence:**
- `backend/scripts/create_control_plane_operator.py` exposes an `--update-role` mode. It loads an operator by email, assigns the requested role (`superadmin`, `ops`, `support`, `billing`, or `viewer`), and commits the change.
- That path does not create a `ControlPlaneAuditLog` entry, record the initiating OS/operator identity, require a change reference/second approver, or revoke the target's `ControlPlaneOperatorSession` rows.
- `backend/control_plane/services/auth.py`, `authenticate_operator_token()`, validates the existing session and then reads the operator's current role from the database on each request. It returns the updated role without requiring a new password/MFA ceremony or creating a new session.
- `backend/control_plane/app.py` middleware places that current role into request context for authorization. Thus an already active MFA-authenticated session is immediately granted a newly promoted role after the CLI role update; conversely, demotion takes effect on the next request, but the session itself remains valid.
- The API middleware attributes API-created audit events to the named operator email, but the CLI update path bypasses that request context and the audit insertion mechanism.
- `tests/test_33_control_plane_operator_auth.py` covers MFA login, logout revocation, role/key scoping, and named-operator audit attribution. The inspected tests do not cover CLI role-change audit, approval, or session reauthentication/revocation.

**Impact:** A privileged host/DB operator can promote an existing operator (including to `superadmin`) without a durable application audit event or renewed MFA authentication. The target's previously issued session inherits the new privileges immediately. This is a source-level governance and session-assurance gap; it does not establish that the CLI has been used improperly or that host/DB access is externally exposed.

**Required closure evidence:**
1. Route role changes through a controlled, auditable administrative workflow or make the CLI emit an immutable audit event with authenticated initiator identity, target, old/new role, timestamp, reason/change ticket, and execution channel.
2. Require explicit privileged approval/dual control for promotion to `superadmin` and other high-impact roles; protect the bootstrap/recovery path separately.
3. Revoke all target operator sessions and require fresh password plus MFA after any role change, especially privilege elevation. Alternatively, use a privilege epoch bound to sessions and reject sessions issued before the role change.
4. Ensure role change and session revocation are atomic, with clear failure behavior and no partially applied state.
5. Add tests for each role transition, existing-session elevation/demotion, revocation, audit actor attribution, approval policy, CLI/API parity, and transaction rollback.

**Disposition:** This concerns control-plane operator role mutation through the privileged CLI and its effect on existing operator sessions. It is distinct from ER-057 (operator reactivation reviving sessions), ER-058 (database/ORM default mismatch), ER-067 (SIEM source coverage), and ER-068 (conditional legacy static-credential attribution).

### ER-075 — Initial tenant superuser bootstrap password is not forced to rotate

**Severity: P2 / Moderate**

**Evidence:**
- `backend/core/config.py` defines `SEED_ADMIN_PASSWORD` as a required application setting. The production environment example labels it `REPLACE_WITH_A_RANDOM_ONE_TIME_ADMIN_PASSWORD`, indicating that the bootstrap value is intended to be temporary.
- `backend/scripts/bootstrap.py`, when creating/seeding the default tenant, passes `settings.SEED_ADMIN_PASSWORD` to `seed_universal_hospital_data()`. `backend/scripts/seed.py` exposes the same seed operation for a selected tenant and passes the same configured seed password.
- `backend/core/seed.py`, when the tenant has no existing `User`, hashes the supplied password and creates `ADMIN001` with `status=ACTIVE` and `is_superuser=True`. It assigns the full `ROLE_ADMIN` permission set (excluding only `break_glass:request`). The seed model does not set a first-login password-change requirement or an initial-credential expiry marker.
- `backend/domains/identity/auth_router.py`, `_complete_login()`, records `first_login_at` but does not enforce a password change. The login path checks credentials and account status; for privileged users, `MFA_REQUIRED_FOR_PRIVILEGED` requires MFA enrollment or verification before issuing an access session, but after that MFA step it calls `_complete_login()` without requiring the bootstrap password to be replaced.
- The production example sets `MFA_REQUIRED_FOR_PRIVILEGED=true`. This is a meaningful compensating authentication control, but it does not make the configured seed password one-time or invalidate it after initial use.

**Impact:** If the configured bootstrap password remains known or available after initial provisioning, it remains a valid password for the tenant's highest-privilege account (subject to the enforced privileged MFA flow). The repository does not establish that a production deployment actually retains or exposes this value; the finding is that the application does not enforce the documented one-time lifecycle.

**Required closure evidence:**
1. Make the initial superuser account enter a dedicated bootstrap/activation state and refuse ordinary access until the bootstrap credential is replaced, or require a one-time password-change challenge before issuing a normal access session.
2. Bind the bootstrap challenge to the seeded tenant and user, make it short-lived and single-use, and atomically consume it on successful password replacement.
3. Ensure the bootstrap password is not reused by later seed invocations or silently reset; fail closed if a previously initialized tenant is presented with a new bootstrap credential.
4. Record attributable bootstrap creation, first use, password replacement, failure, and recovery events without logging the password or bearer challenge.
5. Add tests proving that initial login cannot reach normal application access before rotation, that the challenge cannot be replayed or used across tenants/users, and that MFA remains mandatory for the privileged account after rotation.

**Disposition:** This concerns the initial tenant superuser created by the bootstrap/seed path and the mismatch between the documented one-time password intent and enforced login lifecycle. It is distinct from ER-072 (staff provisioning credentials), ER-071 (account-unlock token replay), ER-056 (break-glass password reset and tenant administrator status), ER-065 (tenant reactivation restoring prior sessions), and ER-074 (control-plane operator CLI role changes). It does not claim that MFA is disabled; privileged MFA is configured as required in the inspected production example.

### ER-076 — Emergency tenant-admin reset commits credentials before its control-plane audit record

**Severity: P2 / Moderate**

**Evidence:**
- `backend/control_plane/api/routers/fleet_ops.py`, `emergency_reset_tenant_admin_password()`, first opens a session against the tenant database, changes the selected administrator's password, updates status and password-change timestamp, deletes the administrator's `AuthSession` and `PasswordResetToken` rows, and commits the tenant transaction.
- Only after that tenant commit succeeds does the handler add `ControlPlaneAuditLog(action="BREAK_GLASS_ADMIN_RESET", ...)` to the separate control-plane session and commit it.
- The two commits are not part of a distributed transaction or an outbox/reconciliation workflow. If the control-plane audit insert/commit fails after the tenant commit, the password reset and session invalidation remain committed while the audit event is absent. The handler can return an error even though the credential mutation already took effect.
- The endpoint does have meaningful access controls: `verify_control_plane_secret`, `require_operator_role("support", "ops", "superadmin")`, and `_verify_vendor_key()`. The named control-plane operator session is MFA-authenticated. This finding is not a claim that those gates are bypassed.
- The inspected `tests/test_17_zero_touch_admin_and_control_plane.py` and `tests/test_33_control_plane_operator_auth.py` do not exercise failure between the tenant commit and control-plane audit commit, or assert reconciliation of a reset whose audit write fails.

**Impact:** A break-glass administrator credential change can take effect without its expected durable control-plane audit event if the second transaction fails. This weakens accountability for a high-impact recovery action and can leave the caller uncertain whether the reset succeeded. This is a source-level failure mode; no production audit loss or recovery incident is asserted.

**Required closure evidence:**
1. Introduce a durable, recoverable operation record before mutating the tenant credential, with a unique operation ID and explicit pending/completed/failed state; or use an outbox/reconciliation design that guarantees every committed tenant reset is eventually represented in the control-plane audit ledger.
2. Record the initiating named operator, target tenant and user ID, action, timestamp, reason/incident reference, and operation ID. Never persist the generated password or recovery secret in audit details.
3. Define deterministic retry and reconciliation behavior for failures before tenant commit, after tenant commit, and during control-plane audit persistence; avoid silently repeating a credential reset on retry.
4. Return an operation status that distinguishes completed reset from pending audit reconciliation; do not report a simple failure that leaves the caller unable to determine whether the password changed.
5. Add fault-injection tests that force control-plane audit commit failure after tenant commit, prove the credential/session changes and pending operation are discoverable, and prove reconciliation creates exactly one attributable audit event.

**Disposition:** This finding concerns the cross-database transaction boundary between the tenant credential reset and its control-plane audit record. It is distinct from ER-050 (federation credential revocation split across tenant/control-plane commits), ER-056 (the reset can reactivate suspended/deactivated accounts), ER-067 (SIEM event coverage), and ER-074 (control-plane operator role changes). It does not assert that the emergency reset endpoint lacks authentication, vendor-key validation, or session invalidation.


### ER-077 — MFA disable verification is not throttled or counted toward MFA failure controls

**Severity: P2 / Moderate**

**Evidence:**
- `backend/domains/identity/auth_router.py`, `POST /api/auth/mfa/disable`, requires an authenticated `current_user`, verifies the supplied current password, then calls `_verify_mfa_code()` for the TOTP or recovery code before disabling MFA.
- The login and MFA enrollment/verification paths use `_check_mfa_failure_limit()` with the per-account `auth_mfa_failure` limiter and call `_record_mfa_failure()` when verification fails.
- The MFA-disable handler does not call `_check_mfa_failure_limit()`, does not increment a failed-MFA counter, and has no route-level `RateLimiter` dependency. An invalid code returns HTTP 400 without persisting a failed-attempt count or applying the MFA verification throttle.
- `_verify_mfa_code()` consumes a valid TOTP counter using a conditional database update and marks a valid recovery code as used, but an invalid candidate does not change either record or contribute to the account's failed-login/MFA count.
- `tests/test_32_identity_lifecycle.py` covers MFA enrollment, login verification, recovery-code single use, and throttling/lockout for MFA login verification. It does not exercise repeated invalid attempts against `/api/auth/mfa/disable` or assert that the endpoint is throttled.

**Impact:** A caller who already possesses a valid user session and the user's current password can submit repeated guesses against the MFA-disable verification step without the application's per-account MFA failure controls. This increases the online guessing window for the final factor and creates inconsistent protection between MFA login verification and MFA removal. The source review does not establish that a production account has been attacked or that external edge rate limits are absent.

**Required closure evidence:**
1. Apply the same per-account MFA failure limiter to MFA disable, charging only failed verification attempts and preserving the existing successful TOTP counter/recovery-code consumption semantics.
2. Define lockout behavior for repeated MFA-disable failures without allowing the endpoint to disable MFA or revoke protection as a side effect of a failed attempt.
3. Add tests for repeated invalid TOTP and recovery-code guesses, limiter exhaustion, successful verification after permitted retries, TOTP replay rejection, recovery-code single use, and session revocation after successful disable.
4. Verify the limiter is effective across application workers and fails according to an explicit security policy when Redis is unavailable; document any independent edge rate limit as defense in depth.

**Disposition:** This finding concerns the MFA-disable verification endpoint's missing online-guessing controls. It is distinct from ER-071 (self-service account-unlock token replay), ER-067 (SIEM coverage), ER-072/ER-075 (initial credential activation), and the existing MFA login verification tests. It does not claim that MFA can be disabled without an authenticated session, the current password, and a valid MFA code.


### ER-078 — BCMA administration mutates the pharmacy dispense counter without an inventory issue

**Severity: P1 / High**

**Evidence:**
- `backend/domains/pharmacy/services.py`, `execute_bcma_administration()`: after successful bedside verification, it creates the `MedicationAdministrationLog` and `BCMAScanAuditLog`, then increments `rx_item.dispensed_quantity` by one when the counter is below `requested_quantity`. The increment is independent of the actual administered dose quantity and does not reference or decrement an `InventoryBatch`.
- `backend/domains/pharmacy/models.py`, `PrescriptionItem.dispensed_quantity`: the field is constrained to `0 <= dispensed_quantity <= requested_quantity` and is the shared quantity counter used by the pharmacy dispensing and return workflows.
- `backend/domains/pharmacy/router.py`, `dispense_medication()`: calculates remaining pharmacy quantity from `requested_quantity - dispensed_quantity`, decrements a selected inventory batch, and increments the same counter by the quantity issued.
- `backend/domains/pharmacy/router.py`, `return_dispensed_medication()`: permits a return up to the current `dispensed_quantity`, restores that quantity to the selected inventory batch, and decrements the same counter. The return operation does not establish that the quantity being returned originated from that batch's prior dispense transaction.
- `BCMAVerificationRequest` and `/bcma/verify-and-administer` do not require a pharmacy dispense/issue reference or inventory batch. The reviewed `tests/test_49_bcma_and_controlled_substances.py` tests BCMA verification, duplicate scans, and concurrency, but does not prove that BCMA leaves the pharmacy dispense counter unchanged or that an administered-but-not-issued item cannot be returned as inventory.

**Impact:** When BCMA is used before pharmacy dispensing or after only a partial issue, bedside administration can increase the quantity that pharmacy believes has been dispensed without decrementing physical stock or creating the corresponding batch/invoice issue. That can reduce the remaining quantity available for legitimate dispensing and can allow the return workflow to restore stock for a quantity that was never issued from the selected batch. The same field is being used for two different lifecycle facts: pharmacy stock issued and doses administered. This is a source-level accounting/inventory-integrity failure mode; no production stock discrepancy is asserted.

**Required closure evidence:**
1. Separate pharmacy-issued quantity from administered-dose quantity; do not mutate the stock-dispense counter from BCMA.
2. Link each pharmacy issue to its prescription item, batch, quantity, actor, timestamp, and invoice/issue reference, and require returns to reverse a specific prior issue with remaining returnable quantity.
3. Keep BCMA administration records as a separate clinical event stream, with dose units and scheduled-dose identity; do not infer inventory movement from an administration event.
4. Define and enforce whether bedside administration is allowed before a pharmacy issue, including an explicit emergency/ward-stock workflow where applicable.
5. Add tests for BCMA before dispense, BCMA after partial dispense, repeat administration, return without a prior issue, partial returns, and reconciliation of prescription quantity, batch stock, invoice lines, and eMAR events.

**Disposition:** This finding concerns semantic and transactional coupling between the clinical administration counter and pharmacy stock-issue/return accounting. It is distinct from ER-013 (direct eMAR administration can bypass BCMA), ER-015 (FEFO override contract mismatch), ER-037/ER-038 (controlled-substance and medication-return disclosure), and ER-016/ER-017 (financial receipt reversal and payment idempotency). It does not claim that every BCMA administration causes an inventory discrepancy; the mismatch occurs when the BCMA route is used without a matching pharmacy issue or after a partial issue.


### ER-079 — Pre-verification diagnostic result edits overwrite the current value without a revision history

**Severity: P1 / High**

**Evidence:**
- `backend/domains/diagnostics/router.py`, `submit_task_result()`, PATCH `/api/diagnostics/tasks/{task_id}/result`: the valid transition table explicitly permits `RESULT_ENTERED → RESULT_ENTERED`. Each such request replaces `task.result_value`, `task.result_notes`, `task.is_critical_panic`, and `task.performed_by_id` with the latest payload. The handler does not create a separate result-revision/amendment record or retain the superseded value before committing.
- `backend/domains/diagnostics/models.py`, `DiagnosticTask`: the current result is stored in mutable columns on the task. There is no linked result-version, amendment-reason, prior-value, or correction-approval entity in the inspected diagnostic model. `previous_result_value` is delta-check context from prior patient investigations, not the previous version of this task's result.
- `backend/core/audit.py`, `AuditMixin` and `stamp_audit_actor()`: the mixin maintains timestamps and a latest `updated_by_id`; it does not preserve old/new field values as an append-only clinical result history. The inspected diagnostic route does not emit a separate immutable result-amendment event.
- `tests/test_05_diagnostics_and_lis.py`: tests cover result entry, transition to verification, separation of duties, completion, and rejection of an HL7 overwrite after verification. They do not test repeated `RESULT_ENTERED` updates, preservation of superseded values, mandatory correction reasons, or an auditable amendment trail before verification.

**Impact:** Before independent verification, a subsequent result-entry request can silently replace the previously entered value and notes. The task then exposes only the latest value and latest performer; a reviewer cannot reconstruct the earlier entry or determine why it changed from the diagnostic task record. This weakens clinical accountability, discrepancy investigation, and defensible correction history. The finding does not claim that verified results can be overwritten: the handler explicitly locks tasks in `VERIFIED` status, and the existing HL7 test confirms rejection of an overwrite after verification.

**Required closure evidence:**
1. Preserve every result submission as an append-only version/event with task ID, value/notes, critical flag, performer, timestamp, source (manual or interface), and correlation/message identifier where applicable.
2. Require an amendment/correction reason for a subsequent result submission; retain the superseded version and make the current version explicit.
3. Ensure verification is bound to a specific result version/hash so that any later correction requires a new independent verification and cannot inherit the prior approval.
4. Expose the current result and its amendment lineage through privacy-authorized read paths, while avoiding unnecessary duplication of clinical values in general security logs.
5. Add tests for repeated pre-verification submissions, amendment reason validation, preservation and ordering of versions, verification of the exact version, correction after verification, and HL7/manual source provenance.

**Disposition:** This is distinct from ER-023 and ER-036, which concern patient-specific privacy decisions missing from diagnostic result mutation responses; ER-034 concerns diagnostic order mutation responses; and ER-044 concerns PACS metadata disclosure. ER-079 concerns the integrity and reconstructability of the clinical result itself. It also does not duplicate ER-005's database-level audit immutability concern: the specific gap here is that the diagnostic result workflow does not create a result-version/amendment record even when the generic audit mixin updates the latest actor/timestamp.

### ER-080 — Critical laboratory result alerts use best-effort Pub/Sub without delivery acknowledgement or escalation

**Severity: P1 / High — Pilot blocker for any workflow relying on electronic critical-result notification.**

**Evidence (reviewed on `main`):**
- `backend/domains/diagnostics/router.py`, `submit_task_result()`: after committing the critical result to PostgreSQL, the handler publishes `CRITICAL_PANIC_VALUE_ALERT` to the tenant's `panic_labs` stream through `publish_tenant_event()`.
- `backend/core/event_bus.py`: `publish_tenant_event()` uses Redis `PUBLISH` (Pub/Sub), which does not persist messages for disconnected subscribers or provide consumer acknowledgements. Exceptions are caught and only logged as a warning; the result mutation still returns success.
- Repository search did not identify a consumer for `CRITICAL_PANIC_VALUE_ALERT` or a durable critical-result notification workflow.
- `GET /api/diagnostics/tasks/panic-alerts` returns tasks currently flagged critical, but the inspected implementation has no acknowledgement or escalation state.
- `hospital-ui/src/workspaces/diagnostics/DiagnosticsWorkspace.tsx` loads the panic-alert list as part of `loadWorklists()`; no periodic polling or push subscription was identified in this workspace. The UI explicitly states that it does not record verbal read-back acknowledgement and that critical-value communication acknowledgement/report printing are not completed workflows.
- `tests/test_14_pharmacy_returns_leaves_and_panic_labs.py` verifies that a critical result appears in the panic-alert GET response. It does not verify delivery to an intended recipient, durable retry, acknowledgement, escalation, dead-letter handling or recovery after Redis/channel failure.

**Impact:** A critical result can be committed successfully while the Pub/Sub message is lost, no recipient is notified, or no recipient acknowledges the communication. The persisted flag and list endpoint provide a way to discover the result when queried, but they do not prove timely delivery or closed-loop communication. This is a source-level workflow/reliability gap, not evidence that a production patient was harmed or that a live incident occurred.

**Required closure evidence:**
1. Define the pilot hospital's critical-result policy: critical thresholds, responsible recipient/on-call role, expected delivery/acknowledgement deadlines, escalation chain, read-back requirements and downtime fallback. Obtain clinical leadership approval.
2. Persist a durable alert/outbox record transactionally with the result transition; include tenant, patient/task reference, alert type, recipient policy, created time, delivery state and idempotency key. Avoid placing unnecessary clinical payload in generic queues/logs.
3. Implement authenticated tenant-scoped delivery workers with retries, bounded backoff, deduplication, dead-letter/failed state and operational alerting. Pub/Sub may be used as a wake-up signal, not as the source of truth.
4. Add recipient acknowledgement with actor, timestamp, channel and read-back/communication outcome; define correction/cancellation handling and prevent acknowledgement from silently erasing the clinical alert history.
5. Implement deadline-based escalation and a documented manual/downtime path when channels, workers or Redis are unavailable.
6. Add PostgreSQL integration and failure-injection tests for commit/publish ordering, Redis unavailable, worker outage, duplicate delivery, recipient unavailable, retry exhaustion, acknowledgement, escalation, tenant isolation and recovery after restart.
7. Add UI/worklist behavior that surfaces unacknowledged and overdue alerts, with tested refresh/push behavior and explicit audit trail. Demonstrate end-to-end delivery and acknowledgement in a pilot-like staging drill.

**Disposition:** Distinct from ER-023/ER-036, which concern privacy disclosure in diagnostic mutation responses. Those findings mention preserving critical alert delivery but do not assess durable notification, acknowledgement or escalation. This finding must be remediated before the pilot relies on HMS as the critical-result communication mechanism.
