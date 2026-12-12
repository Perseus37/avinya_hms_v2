## 1.19.0 — 2026-12-12
- Add a unified hospital workflow architecture and UX specification covering patient intake/appointment, direct service entry, OPD, diagnostics, pharmacy, direct IPD, emergency, billing, insurance, discharge, patient history and role-oriented workspaces.
- Explicitly separate patient identity from service confirmation/activation and define configurable payment-gate actions and collection locations without assuming universal prepayment.
- Add a mandatory field validation, formatting, provenance, security and test standard across frontend, APIs, domains, database, imports and integrations.
- Add cross-cutting requirements for workflow recovery, idempotency/concurrency, durable tasks/notifications, clinical safety, privacy/consent, master data, documents, integrations, reporting, observability, offline boundaries and release evidence.
- Keep hospital-specific operational/financial values and all implementation/migration decisions pending owner and relevant hospital/domain approval.

## 1.18.0 — 2026-12-12
- Revalidate cashier settlement handler and UI API: confirm local-only invoice/receipt generation, hard-coded fallback patient identity, and absence of patient settlement API methods.
- Record the cashier tax-invoice wording and fixed tax statement as requiring qualified tax/legal review and server-authoritative tax snapshots.
- Identify NHCX adjudication service's internal session commit as an additional transaction-ownership exception.
- Clarify that application user permission does not establish NHCX partner callback authentication; require deployment trust-boundary evidence.

# Handbook Changelog

## 1.17.0 — 2026-12-12
- Add proposed financial implementation work packages WP-00–WP-09 with dependencies, accountable owners, approval boundaries, acceptance criteria and implementation-readiness gates.
- Explicitly keep application work blocked pending audit closure, relevant FIN policy approvals, ADR-011/contract approval and migration review.
- Index the new work-package plan in the handbook start page.


## 1.16.0 — 2026-12-12
- Map existing regression-test evidence for ordinary payments, NHCX settlement callbacks, insurer settlement, deposits, ward-indent returns and RCM charge idempotency.
- Record the ordinary Billing receipt replay weakness: same reference with changed amount/method is not payload-conflict checked; payload transaction reference overrides the header idempotency key.
- Add concrete PostgreSQL acceptance-test requirements for conflicting/concurrent retries and transaction rollback.
- Reconfirm ChargeCaptureEvent foreign-key deletion behavior and compare it with ward-indent provenance constraints.


## 1.15.0 — 2026-12-12
- Record the existing tenant payment-policy flag for unfinalized interim payments and distinguish stored configuration from an enforced workflow gate.
- Extend the domain scan across audit, clinical, facility, federation, FHIR, identity, policies, quality, privacy, realtime, service operations and workforce; record bounded negative findings.
- Clarify that privacy retention reads invoice dependencies but is not a patient financial writer.


## 1.14.0 — 2026-12-12
- Verify root and versioned API router registration for Billing, Insurance and NHCX surfaces.
- Inspect the built-in worker task registry and distinguish read-only reports/analytics consumers from financial writers.
- Review payment SDK/dependency and environment configuration: Stripe is present for control-plane SaaS subscription billing; patient payment-provider integration remains unverified.
- Record the NHCX callback's application permission boundary and require verification of partner signature/gateway trust at deployment before external callback use.
- Explicitly preserve the audit limitation: no exhaustive dynamic call graph or deployment configuration proof.


## 1.13.0 — 2026-12-12
- Extend patient financial writer audit to include Billing manual line entry, ordinary receipt posting, separate insurance settlement and NHCX SETTLED callback writers.
- Record that NHCX approval/adjudication is distinct from settlement and that exact settlement replay is handled separately from the ordinary insurance route.
- Distinguish Stripe SaaS subscription webhook from patient payment processing; record patient provider discovery as incomplete.
- Record cashier workspace's local-only patient settlement/receipt flow as a server-authority integration gap.
- Expand required work for dynamic call sites, worker registry, provider configuration and PostgreSQL replay/concurrency tests.


## 1.12.0 — 2026-12-12
- Add a pilot financial/charge-policy decision register (FIN-001–FIN-017) covering workflow scope, IPD occupancy, surgery, diagnostics, pharmacy, blood bank, OPD/lab gates, deposits, discounts, GST, refunds, payer and downtime.
- Distinguish accepted architecture guardrails from pending hospital finance/clinical/legal policy choices; include approver ownership and implementation gates.
- Record ADR-011 as a proposed canonical patient charge-event command, subject to owner/hospital approval.


## 1.11.0 — 2026-12-12
- Expand charge-caller review across repository tree, Finance AP, Procurement, patient ward indents, integrations, workers and reporting.
- Identify patient ward indent issue as an additional direct pharmacy invoice writer using inventory batch unit price and lacking an explicit request idempotency key.
- Clarify separation of vendor/AP supplier payments from patient Billing receipts and obligations.
- Record expanded writer/consumer register, CHG-015 and remaining exhaustive-call-graph limitations.


## 1.10.0 — 2026-12-12
- Define the canonical internal charge-commit contract, including stable source-component identity, business uniqueness and request idempotency.
- Specify immutable pricing snapshot linkage, tenant/branch/source validation, transaction ownership, retry/replay and conflict semantics.
- Define invoice/ChargeCaptureEvent compatibility, append-only correction behavior, workflow-specific unresolved decisions and PostgreSQL acceptance tests.
- Keep all application implementation, schema changes and legacy-path removal gated on owner/hospital approval and exhaustive caller revalidation.


## 1.9.0 — 2026-12-12
- Add a charge-event and caller inventory covering OPD, IPD occupancy, diagnostics, surgery/OT/implants, blood bank, pharmacy, insurance settlement and generic RCM.
- Identify competing IPD census/discharge and surgery operational/RCM charge paths that can duplicate the same billable components.
- Record diagnostic parent-package versus task-level RCM overlap and the missing order-level duplicate guard.
- Document pharmacy acquisition-cost versus patient selling-price risk and original-price return requirements.
- Record ChargeCaptureEvent deletion/transaction-boundary concerns and direct invoice writers that bypass its event ledger.
- Define proposed one-authority-per-source-event ownership, priority gaps and acceptance evidence before any schema or application work.

## 1.8.1 — 2026-12-12
- Refine payer gap analysis after inspecting InsurancePreAuth and InsuranceClaim models/routes: existing encounter/diagnosis-linked preauthorization and invoice-level claim settlement are present.
- Clarify remaining gaps in service/obligation scope, authorization validity/history, gate linkage, payer responsibility allocation and claim-to-receipt reconciliation.

## 1.8.0 — 2026-12-12
- Define Billing as the single authority for charge obligations, invoices, receipts, allocations, deposits, refunds, reversals, balances and reconciliation.
- Establish domain boundaries between operational source events, Pricing snapshots, Billing settlement facts, payer/RCM evidence and workflow gate decisions.
- Add additive phased migration from invoice-centric balances to obligation/allocation-based settlement, preserving legacy IDs and compatibility projections.
- Define idempotency scopes, financial invariants, pilot milestones and finance/clinical decisions required before schema implementation.
- Explicitly avoid a parallel billing ledger, premature microservices and unapproved full general-ledger scope.

## 1.7.0 — 2026-12-12
- Inventory existing invoice, receipt, discount, deposit, reversal and refund implementation against the payment obligation/gate target contract.
- Record migration gaps for deleted receipt reversals, optional idempotency, invoice-centric balances, mutable deposit balances, discount mutation and missing explicit payer-authorization/gate evidence.
- Add a staged compatibility and reconciliation sequence; no application implementation is authorized.

## 1.6.0 — 2026-12-12
- Define payment obligations, confirmed receipts, allocations, deposits/advances and payer authorizations as distinct financial concepts.
- Specify configurable, versioned workflow gates with exact obligation scope, approved-discount treatment, partial/split settlement, payer evidence and audited exceptions.
- Add payment-provider idempotency, concurrency, refund/reversal, reconciliation and OPD/diagnostics policy decision requirements.
- Explicitly leave pilot payment thresholds and OPD/lab gate choices for owner and hospital approval.

## 1.5.0 — 2026-12-06
- Add billing integrity and charge ownership matrix across OPD, diagnostics, IPD, surgery, OT, pharmacy, blood bank, cashier, discounts and payer adjustments.
- Define source-event/component identity, idempotent charge creation, immutable snapshot linkage, payment-gate evidence and append-only correction rules.
- Record workflow-specific migration hazards and pilot policy decisions that remain subject to owner/hospital approval.

## 1.4.0 — 2026-12-06
- Trace OPD, bed, diagnostics, surgery, blood-bank, pharmacy, RCM and cashier frontend price sources; document duplicate charge paths and cost-versus-selling-price risks.
- Map legacy master-data price fields and define the server-authoritative migration boundaries.

## 1.3.0 — 2026-12-06
- Add a preliminary source-to-target map for legacy pricing fields and charge-posting paths.
- Record observed duplicate service resolvers, bed/surgery charge paths and caller-supplied RCM price risks.
- Define staged inventory, pricing-domain, invoice-snapshot and workflow migration gates; no application implementation is authorized.
- Trace pharmacy batch unit price from procurement receiving into prescription and ward patient invoices; flag cost-versus-selling-price classification for owner review.
- Record selected frontend tariff displays and the cashier workspace's local sample pricing/client-side billing behavior for pilot-scope verification.
- Extend the repository inventory to distinguish control-plane SaaS pricing from patient tariffs, identify background-worker scope and downstream financial report consumers, and record invoice-level discount/tax provenance gaps.

## 1.2.0 — 2026-12-06
- Add proposed pricing logical data model, lifecycle/state contracts and REST API surface.
- Record current legacy pricing sources and a staged canonical-resolver migration strategy.
- Specify fixed-point money/rate conventions, quote/snapshot idempotency, API permissions and error contracts.
- Add pricing API review as a gate before application implementation.

## 1.1.0 — 2026-12-06
- Add the shared configurable pricing, tariff and concession contract.
- Record automatic, manual and authorized-override tariff selection.
- Specify time-window, timezone, effective-date, rule-precedence and immutable price-snapshot requirements.
- Record ADR-010 and pilot policy decisions that remain subject to hospital/product-owner approval.
- Integrate pricing and tariff acceptance evidence into the pilot execution plan.
- Add logical pricing data model, deterministic rule precedence and pricing evaluation diagrams.

## 1.0.0 — 2026-12-06
- Establish project handbook and durable onboarding entry point.
- Record small-hospital controlled pilot as first-release objective.
- Record database-per-tenant, clinic-as-tenant, branch isolation and explicit patient import decisions.
- Add architecture, governance, AI agent rules, execution plan, decision register and Mermaid diagrams.
- Add repository-wide AGENTS.md contributor instructions.

This changelog tracks handbook changes, not application releases.
