# Cross-Cutting Engineering and Workflow Standards

**Document version:** 0.1.0  
**Status:** Proposed mandatory engineering baseline; accountable specialist and product-owner approval required where indicated.  
**Applies to:** All Avinya HMS domains, interfaces, workers, integrations and environments.

## 1. Purpose

These standards address behavior that must remain reliable across modules. They complement ARCHITECTURE.md, GOVERNANCE.md, AI_AGENT_RULES.md and FIELD_VALIDATION_STANDARD.md. They are not proof that existing implementation meets the requirements.

## 2. Workflow persistence, interruption and recovery

- Support draft/save/resume for workflows where safe and useful.
- Distinguish draft, submitted, confirmed, activated, in-progress and completed.
- Preserve valid user input after validation or transient failures.
- Make pending dependencies, current owner and next permitted action visible.
- Define expiry and cleanup for abandoned drafts without deleting committed records.
- Support staff handover and reassignment with ownership history.
- Network interruption must not imply failure or success of a financial/provider action; reconcile by stable request/provider reference.
- Retry only operations designed to be idempotent.
- Never create duplicate appointment, encounter, order, invoice, receipt, allocation, stock movement or bed assignment on refresh/retry.

## 3. Idempotency and concurrency

- Use idempotency keys for retryable commands with harmful duplicate effects.
- Define idempotency scope, retention, payload fingerprint and same-key/different-payload conflict behavior.
- Enforce business uniqueness independently of request idempotency.
- Use optimistic version checks for editable records and explicit conflict responses.
- Use database transactions and appropriate row/unique/exclusion locks for scarce resources and financial allocations.
- Prevent double booking, bed double allocation, stock oversell, receipt/deposit over-allocation and duplicate charge creation.
- Do not use process-local locks as the only cross-worker/database concurrency control.
- Test real PostgreSQL concurrency and rollback behavior.

## 4. Durable tasks and notifications

A task/work queue is the source of actionable work; notification is a delivery mechanism.

Task records should define stable ID, tenant/branch, task type, source record/event, required capability, queue/assignee, priority, due time, status, completion evidence, escalation policy and audit lineage.

- Task creation/transition is durable and idempotent.
- Reassignment and handover preserve history.
- Queue views re-check authorization and current source state.
- Notifications support delivery retries, deduplication, read state and acknowledgement where required.
- Critical alerts have durable delivery, acknowledgement deadlines, escalation, failure queue and operational monitoring.
- Delivery/read is not acknowledgement; acknowledgement is not clinical action completion.
- Critical-result pathways require clinical governance and tested downtime fallback.
- Do not rely only on Redis pub/sub, transient WebSocket messages or browser notifications for critical tasks.

## 5. Clinical safety and emergency access

- Allergy, medication and critical-result safeguards must be visible in the relevant workflow context.
- Clinical measurements include units, patient context and timestamp.
- Verified results and signed notes are amended through traceable correction workflows.
- Prescription and medication administration link to authorized orders and dispensing provenance.
- Procedure/consent requirements are configurable only within clinically approved boundaries.
- Patient transfer includes structured handover and pending-task reconciliation.
- Emergency temporary identity and break-glass access must be restricted, justified, time-limited where applicable, audited and reviewed.
- Clinical alert override must record actor, reason and required approval; never silently dismiss critical warnings.
- Clinical thresholds and care rules require qualified clinical approval; AI and engineering teams cannot approve them.

## 6. Privacy, consent and patient rights

- Apply purpose-appropriate least-privilege access to reads, writes, search, exports, reports, jobs and integrations.
- Record access to sensitive records and privileged/break-glass actions.
- Model consent by purpose, scope, version, source, timestamp and withdrawal/supersession where applicable.
- Treatment consent does not imply consent to all communications, research or data sharing.
- Support approved correction, access, disclosure and retention workflows subject to applicable law and clinical record obligations.
- Avoid patient data in logs, analytics, screenshots, test fixtures and AI prompts; use synthetic/de-identified data.
- Retention/deletion requires an approved schedule, legal basis, hold rules and auditable execution.
- Legal/privacy obligations require qualified review; do not claim DPDP/GDPR/HIPAA compliance from feature presence.

## 7. Master data and terminology

Provide governed catalogs for departments, specialties, staff, services, consultation types, diagnoses, tests/panels, imaging procedures, medicines, units, wards/beds, payment methods and payer organizations as required by pilot scope.

- Use standardized terminology and units where appropriate; support hospital display names and mappings.
- Separate canonical codes from translated/display labels.
- Version catalogs and retain historical labels/references.
- Support effective dates, deactivation, dependency checks and controlled merges.
- Do not delete a catalog item referenced by historical clinical or financial records.
- Configuration changes are authorized, audited and reviewable.

## 8. Document and attachment management

- Classify documents and associate them with patient, encounter, admission, order or claim as appropriate.
- Validate file size, count, content/signature, format and malware risk.
- Store outside public web roots with tenant/branch-bound access.
- Use non-guessable references and server-side authorization for every download/share.
- Preserve uploader, source, timestamp, integrity checksum, version and amendment history.
- Apply retention, legal hold and export controls.
- Include required attachments in backup/restore and reconciliation tests.
- Do not store sensitive documents in frontend local storage or public object buckets.

## 9. Integration reliability and trust

Each integration must define owner, purpose, data scope, versioned contract, authentication, authorization, provenance, idempotency, timeout, retry, reconciliation, monitoring and decommission procedure.

- Authenticate partner identity and validate signatures or equivalent trust proof for callbacks.
- Use replay protection, timestamp/nonce or provider event identity as appropriate.
- Treat duplicate and out-of-order callbacks safely.
- Distinguish transport success from business acceptance and settlement.
- Use durable inbox/outbox or equivalent patterns for important cross-system events.
- Quarantine malformed/untrusted messages and provide operator reconciliation.
- Record external reference IDs and correlation IDs without logging secrets.
- Validate partner contract changes before rollout.
- Do not claim FHIR, HL7, ABDM, ABHA or NHCX conformance beyond exact tested flows.

## 10. Reporting and operational metrics

- Define each metric, time basis, filters, currency and source of truth.
- Financial reports derive from Billing records and reconciliation, not frontend aggregates or stale caches.
- Distinguish operational counts from clinical outcomes and financial totals.
- Apply tenant/branch and role restrictions to queries and exports.
- Record report generation time, data freshness and applied filters.
- Large exports are asynchronous, access-controlled, expiring and audited.
- Dashboards should expose queue backlog, overdue tasks, integration failures, alert delivery and operational bottlenecks without unnecessary patient detail.

## 11. Reliability, observability and recovery

- Monitor API, database, background workers, queue age, notification delivery, integration health, backup jobs, storage and security events.
- Use correlation IDs across UI, API, workers and external calls.
- Structured logs must minimize patient data and exclude secrets/tokens.
- Define service-level objectives only after pilot workload and support expectations are known.
- Backups include tenant DBs, attachments, configuration and required key/manifest metadata.
- Test restore into isolated environments and verify integrity, tenant routing and application compatibility.
- Define RPO/RTO with the hospital; measure achieved results.
- Document incident ownership, containment, escalation, communication and recovery.
- Single-host Docker Compose is not proof of high availability or disaster recovery.

## 12. Offline and degraded connectivity

Offline scope must be explicitly bounded by workflow and data sensitivity.

- Draft preservation may be supported where safe.
- Clearly identify unsynced, stale and conflicting data.
- Never represent offline payment as settled without authoritative confirmation.
- Do not allow unsafe stale clinical decisions; display last-updated context and require refresh/verification for critical actions.
- Queue only commands with defined idempotency and conflict semantics.
- Reconcile server state before irreversible action.
- Provide downtime paper/manual process and subsequent reconciliation where hospital-approved.
- Do not build broad offline synchronization before pilot requirements justify it.

## 13. Accessibility and localization

- Semantic controls, labels, keyboard access, visible focus and accessible error summaries.
- Screen-reader support and sufficient contrast.
- Responsive layouts appropriate to desktop/tablet staff workflows.
- Unicode and Indian regional name/address support.
- Configurable locale for dates, times, number and currency display.
- Store canonical values independently of display locale.
- Use hospital/branch timezone for scheduling and tariff windows; preserve UTC instants and relevant source timezone.
- Printable receipts, labels, reports and discharge documents must use approved templates and server-authoritative data.

## 14. Security and access lifecycle

- Least privilege and role/capability checks at every API and background job.
- Trusted server-side tenant and branch resolution; no client-supplied scope authority.
- Secure session expiration, revocation and staff offboarding.
- Review access when roles, departments or branch assignments change.
- Strong authentication and credential lifecycle appropriate to risk.
- Rate limits and abuse detection for sensitive endpoints.
- Audit role grants, privileged changes, exports, break-glass and security events.
- Tenant DB credentials and workload identities remain isolated.
- Security controls require independent testing; do not rely on UI hiding.

## 15. Testing and release evidence

Test at multiple levels:
- Unit and property-based tests for pure rules/parsers.
- API and schema contract tests.
- Real PostgreSQL integration tests.
- Cross-role and end-to-end workflow tests.
- Tenant/branch negative access tests.
- Concurrency, idempotency and retry tests.
- Provider callback replay/out-of-order tests.
- Notification failure and escalation tests.
- Backup/restore and disaster-recovery drills.
- Accessibility, performance and security tests.

For every release claim record commit SHA, environment, commands, counts, skipped tests, evidence, residual risk and reviewer. A green CI run does not establish clinical safety, regulatory compliance or pilot authorization.

## 16. Pilot prioritization

P0 candidates for any pilot workflow: patient identity integrity, authorization/isolation, clinical safety, audit, financial integrity, safe recovery/idempotency, critical alert handling, backup/restore and approved downtime procedures.

P1/P2 classification depends on actual pilot workflow and risk. Do not downgrade clinical, privacy, legal or financial risk solely to meet a date. Any residual risk requires named accountable owner, compensating control, expiry/review date and written approval where acceptable.

## 17. Definition of done

A cross-cutting capability is complete only when:
- Ownership and boundaries are documented.
- Failure and recovery behavior are specified.
- Permissions and tenant/branch context are tested.
- Durable state and audit evidence exist where required.
- Positive, negative, retry and concurrency tests pass.
- Monitoring and operational ownership are defined.
- Limitations and approvals are recorded.

Do not claim production-ready, secure, compliant or pilot-approved without evidence and accountable sign-off.
