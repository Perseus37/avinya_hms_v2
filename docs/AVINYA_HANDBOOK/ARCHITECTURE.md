# Architecture and System Boundaries

**Version:** 1.2.0 | **Status:** Approved direction and target principles; verify implementation details against code.

## 1. Direction
- Backend: FastAPI/Python.
- Frontend: React/Tailwind.
- Persistence: PostgreSQL.
- Redis only where justified for cache, coordination or background work.
- Modular monolith as default.
- Separate control-plane responsibilities from tenant-owned hospital data.
- Docker Compose is the current practical baseline; actual production topology needs validation.

Do not introduce microservices, Kubernetes or infrastructure platforms without a documented need, cost/operational analysis and approved decision.

## 2. Tenancy — non-negotiable
**Database-per-tenant is the approved direction. Do not replace it with schema-per-tenant without a new explicit owner-approved decision.**

Conceptual ownership:
- Control plane: tenant registry, provisioning/lifecycle metadata, fleet administration and platform audit.
- Tenant database: one hospital tenant's clinical, operational and financial data.
- A tenant may contain multiple branches.
- Every request and job resolves tenant through trusted authenticated context.
- Tenant A runtime identity must not read or mutate Tenant B database.
- Control-plane credentials must not be reused as tenant application credentials.
- Workers, schedules, exports, backups and integrations require tenant-bound identity checks.

A database prefix or application query filter is not proof. Demonstrate isolation using DB roles, credentials, routing, secret/network boundaries and negative tests against disposable PostgreSQL databases.

## 3. Branch and patient identity
- Branch-scoped records are not shared across branches by default.
- MRN may be tenant-wide where approved; UHID is branch-specific.
- Cross-branch patient IMPORT/PULL is explicit, authorized and audited.
- Imported records retain source tenant/branch, source identifier, actor, purpose, timestamp, content/version lineage and audit reference.
- No silent patient identity merge or untraceable clinical copy.
- Identity matching and duplicate resolution require defined workflows and human review when clinically consequential.

## 4. Logical domain boundaries
The repository has tenant-owned domain modules and a separate control-plane application. Verify actual names and responsibilities from the current tree before changing them.

Logical areas include identity/authentication/authorization; patient registration; OPD/encounters; IPD/ADT/beds; clinical documentation/observations; diagnostics/LIS; pharmacy/inventory/medication administration; **shared pricing, tariff and concession management**; billing/payments/refunds; audit/privacy/consent; reporting/exports/interoperability; tenant provisioning/lifecycle/fleet operations.

The shared pricing domain owns tariff plans/versions, rule evaluation, time-based selection, concessions/approvals, tax/rounding calculation contracts and immutable price snapshots. Billing owns invoices, receipts, settlement, refunds and reconciliation. Clinical/operational domains own service eligibility and workflow state; they consume pricing and financial contracts rather than duplicating pricing calculations.

Domains own their business rules and persistence. Cross-domain workflows use explicit contracts, not imports of another domain's private internals. The proposed pricing entity model, API surface, legacy migration constraints and billing integration contract are specified in PRICING_DATA_MODEL_AND_API.md. That document is a target contract, not proof of implementation.

## 5. Clinical and financial invariants
- Verified diagnostic results are not silently overwritten; corrections preserve prior value, actor, time, reason and verification lineage.
- Critical results need durable delivery, acknowledgement, escalation and failure handling.
- Medication administration links to authorized orders and appropriate dispensing/inventory provenance; exceptions are explicit and audited.
- Stock movements are ledger events, not just counters.
- Payments/refunds preserve original transactions and append reversal/refund entries; do not erase history.
- Issued financial documents retain immutable price/tariff/discount/tax snapshots; later configuration changes do not silently reprice them.
- Payment gates reference the exact financial obligation and outstanding balance, not unrelated patient-level payment history.
- Admission/transfer/discharge history remains traceable.
- Retryable financial/external side effects require idempotency.
- Privacy and authorization apply to reads, writes, exports, jobs and integrations.

These are target invariants; audit findings may show current code does not yet satisfy them.

## 6. API and integrations
Validate input at boundaries; enforce auth, authorization, tenant and branch context server-side. Do not trust caller-asserted tenant, clinician, purpose or role. Use idempotency and durable retry/outbox patterns where duplicate effects are harmful. Integrations require versioned contracts, authentication, provenance, purpose/consent, replay protection, observability and partner conformance. Describe FHIR/HL7/ABDM/NHCX support only by exact implemented and tested flows.

## 7. Security and audit
Least privilege; distinct workload identities; approved secret management; encryption in transit/at rest; documented key ownership/recovery; tamper-evident audit resistant to raw-SQL/privileged mutation; time-limited attributable break-glass; security events for auth, role changes, admin actions, exports and sensitive access. Logs must not expose secrets or unnecessary patient data.

## 8. Reliability and operations
Migrations are versioned, PostgreSQL-tested and have recovery plans. Backup includes DB and required attachments with authenticated manifests and retention controls. Restore drills prove achieved RPO/RTO and release compatibility. Monitoring covers app, DB, workers, backups, alert delivery and security. Deployment/rollback are repeatable. Single-host Compose is not proof of HA or enterprise capacity.

See DIAGRAMS.md. Diagrams express intent, not implementation proof. Changes to tenancy, identity, audit, clinical state, financial ledger, encryption/key lifecycle or trust boundaries require an ADR, migration analysis, threat/privacy/clinical review as applicable, positive/negative tests and human approval.
