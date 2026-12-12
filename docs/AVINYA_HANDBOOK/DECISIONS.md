# Architecture and Product Decision Register

**Version:** 1.2.0

Record every material decision here. Do not rewrite history to hide reversals; add a new decision that supersedes the old one.

Template:
- ADR number and title
- Status: Proposed / Accepted / Rejected / Superseded
- Date and owner
- Context and decision
- Alternatives and consequences
- Security/privacy/clinical/financial impact
- Migration/rollout plan
- Evidence and reviewers

## Accepted baseline decisions

### ADR-001 — Database-per-tenant
**Status:** Accepted. Use a separate PostgreSQL database per tenant. Do not replace with schema-per-tenant without explicit owner-approved ADR. Provisioning, credentials, routing, migrations, backup and restore must work safely across tenant DBs. Required proof: independent disposable PostgreSQL isolation tests and least-privilege workload identities.

### ADR-002 — One clinic is one tenant
**Status:** Accepted. One clinic is tenant boundary; a tenant may contain branches. Branch records are isolated by default.

### ADR-003 — Explicit cross-branch patient import
**Status:** Accepted. IMPORT/PULL is explicit, authorized and audited. Preserve source tenant/branch/patient ID, actor, purpose, timestamp, imported version/content lineage and audit reference. No silent identity merge.

### ADR-004 — Modular monolith and cost-first
**Status:** Accepted. Prefer FastAPI modular monolith, React/Tailwind and PostgreSQL. No microservices/Kubernetes absent an approved justification.

### ADR-005 — India first, jurisdiction-aware
**Status:** Accepted direction. Future US/EU residency and compliance require separate legal, security and technical decisions.

### ADR-006 — No patient role at launch
**Status:** Accepted. Patient portal/role is out of first release unless scope is explicitly changed.

### ADR-007 — Tamper-evident audit
**Status:** Accepted requirement. Audit must resist unauthorized and raw-SQL/privileged mutation; ORM hooks alone are insufficient. Define append-only inventory, privileged exception model and verification.

### ADR-008 — Small-hospital controlled pilot
**Status:** Accepted. First deployment is one small hospital pilot, not broad commercial launch.

### ADR-009 — AI agents are contributors, not release authorities
**Status:** Accepted. Agents may inspect, plan, implement and test bounded work; they cannot approve their own changes, accept material risk, merge or deploy without explicit human authorization.

### ADR-010 — Configurable shared pricing and tariff policies
**Status:** Accepted product direction; detailed hospital policy values remain pending. Avinya HMS must provide a shared pricing/tariff capability in which each tenant's authorized administrators configure tariff plans, time windows, eligibility, scope, rule precedence, selection mode, concessions and approval authority. Support automatic selection, manual selection and automatic selection with authorized override. No hospital-specific rates, time periods, discount thresholds or approval hierarchy may be hardcoded. Published tariff versions and committed price/tax/discount snapshots are historically immutable. Pricing is a shared domain consumed by billing and clinical/operational workflows; domains must not duplicate calculations. See PRICING_AND_TARIFFS.md for the design contract and acceptance criteria. This decision does not approve any particular pilot tariff, discount threshold, tax treatment, payment gate or manual override role; those require hospital/product-owner configuration and approval.

### ADR-011 — Canonical patient charge-event command
**Status:** Proposed; product-owner and pilot-hospital approval required. Keep the existing Billing domain as the only patient charge-commit authority. Clinical/operational domains own source occurrences; Pricing owns immutable committed snapshots; Billing validates the source component and snapshot, enforces business uniqueness plus request idempotency, and atomically links the charge to existing invoice records during migration. Corrections are append-only. Do not introduce a parallel patient ledger or remove legacy writers until exhaustive caller revalidation, PostgreSQL acceptance evidence and a staged migration plan are approved. See CANONICAL_CHARGE_EVENT_API_CONTRACT.md. This proposal does not approve any workflow's tariff, tax, charge composition or payment gate.

## Pending decisions — do not guess
- Pilot financial/charge policies listed in [Pilot Financial Policy Decision Register](PILOT_FINANCIAL_POLICY_DECISION_REGISTER.md) (FIN-001 through FIN-017). Each item remains pending until the named hospital/product approver records a decision.

- Pilot hospital workflow list, roles, departments and branch count.
- Hosting provider/region, network topology and support model.
- Data migration scope and source-system quality.
- Pilot-required ABDM/ABHA/NHCX/HL7/analyzer integrations.
- Retention schedule, legal basis and patient-rights workflows reviewed by qualified counsel.
- Backup RPO/RTO and availability targets agreed with hospital.
- Clinical escalation and downtime procedure approved by hospital leadership.
- Whether insurance/TPA is required for pilot.
- Pilot pricing timestamp basis per workflow, tariff values/time windows, manual-selection permissions, discount approval matrix, tax treatment and quote-expiry rules.
- OPD/lab/IPD payment, deposit, credit and authorization gates.

Schema-per-tenant is not the current approved direction. Database-per-tenant remains the baseline unless superseded by an approved ADR.


### ADR-012 — Unified task-oriented hospital workflows and configurable service activation
**Status:** Proposed; product-owner and pilot-hospital workflow validation required.  
**Date:** 2026-12-12

**Context:** Existing module-oriented navigation risks duplicating patient identification, appointment creation, operational handoffs and payment logic. Hospitals differ in collection location, payment timing, service gates, insurance handling and department workflows. New patients may enter directly through OPD, IPD, emergency, diagnostics or another enabled service; OPD must not be a universal prerequisite.

**Proposed direction:** Design task-oriented workspaces around continuous end-to-end journeys. Provide one patient identity/intake capability that reuses verified existing details and continues into the selected service pathway. Registration and appointment creation are one continuous journey when appointment is the selected pathway. Existing patients can be classified as revisit/follow-up or new consultation through server-evaluated, versioned hospital policy. Keep patient, appointment, encounter, admission, order and financial records distinct.

Provide a durable shared task/work-queue coordination capability. Separate requested, confirmed and activated service stages. Configure payment gate actions and collection locations independently by tenant/branch/department/service/payer. Diagnostics may gate order acceptance, collection, processing, verification or release according to approved hospital policy; no universal prepayment rule is assumed. Direct admission and emergency entry are supported without a forced OPD step, with clinically governed emergency exceptions.

**Consequences:** Fewer duplicate screens and repeated data entry; stronger cross-department coordination; explicit API and workflow contracts required. Do not create one generic state machine for every domain, a parallel billing ledger or a frontend-only policy engine. Pricing, Billing, payer authorization, clinical and operational domain ownership remains as defined in existing contracts.

**Approval boundary:** This ADR does not approve pilot hospital workflows, revisit durations, payment thresholds, collection desks, insurance terms, emergency exception roles, discharge conditions, backend implementation, migrations or frontend expansion. Those require owner and relevant hospital/domain approval. See WORKFLOW_ARCHITECTURE_AND_UX_SPEC.md, PAYMENT_OBLIGATIONS_AND_WORKFLOW_GATES.md and FIN-001–FIN-017.
