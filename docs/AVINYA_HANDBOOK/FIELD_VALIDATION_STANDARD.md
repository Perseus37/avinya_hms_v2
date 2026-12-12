# Field Validation, Formatting and Data Integrity Standard

**Document version:** 0.1.0  
**Status:** Mandatory engineering standard proposed for owner adoption; exact domain limits require domain-owner review.  
**Applies to:** All UI forms, API requests, background jobs, imports, integrations, database writes and configuration surfaces.

## 1. Objective

Every field introduced, changed, imported or exposed by Avinya HMS must have an explicit specification for its meaning, type, requiredness, format, bounds, allowed values, normalization, validation, mutability, uniqueness, sensitivity and ownership.

"Required" is not a substitute for a field contract. Do not invent arbitrary maximums or clinical limits. Derive constraints from the domain, standards, legal requirements, interoperability contracts and approved hospital configuration. Record the source and reviewer for material limits.

## 2. Field contract catalogue

For each field, document applicable properties:

| Property | Required definition |
|---|---|
| Stable field key | Machine-stable name; avoid ambiguous abbreviations |
| Label/help | Human-readable label, meaning and instructions |
| Domain owner | Module/service accountable for the value |
| Data type | String, integer, decimal, boolean, enum, date, timestamp, identifier, measurement, structured object, file reference |
| Requiredness | Required, optional or conditionally required, with condition |
| Format | Canonical input and display representation |
| Bounds | Minimum/maximum length, value, item count or file size, as applicable |
| Precision | Decimal scale, measurement precision and rounding authority |
| Allowed values | Enum or controlled vocabulary and version |
| Normalization | Trimming, Unicode normalization, casing, canonical phone/email, unit conversion rules |
| Validation | Syntax, semantic, cross-field and domain rules |
| Uniqueness | Unique or duplicate-tolerant, including tenant/branch/time scope |
| Mutability | User-editable, role-editable, immutable after state, system-generated |
| Provenance | User-entered, verified, imported, calculated or system-generated; source and timestamp where needed |
| Sensitivity | Personal, clinical, financial, credential, public/internal/restricted classification |
| Permissions | Who may read, create, amend, export and delete/retain |
| Error contract | Stable error code, field path, safe explanation and remediation |
| Evidence | Test cases, reference source and reviewer/approval |

A field catalogue may group common definitions, but each concrete field must resolve to one unambiguous contract. Conditional requirements and cross-field dependencies must be explicit.

## 3. Four validation layers

### 3.1 Frontend
Provide immediate, accessible feedback, input masks where useful, hints, units, limits and conditional visibility. Client validation is a usability aid only. Do not rely on it for security or data integrity.

### 3.2 API boundary
Validate all incoming data, including REST, internal service commands, background jobs, imports and partner integrations. Reject unexpected fields and mass assignment. Parse types strictly; do not silently coerce ambiguous values.

### 3.3 Domain/business rules
Validate contextual truth: current patient/encounter state, permissions, branch, service, policy version, stock, bed availability, payer scope, clinical workflow and financial obligations. Domain validation must be transactional where concurrent changes could invalidate the decision.

### 3.4 Database
Use appropriate NOT NULL, CHECK, UNIQUE, foreign-key, exclusion and other constraints for persistent invariants. Validate PostgreSQL-specific behavior with real PostgreSQL tests. Database constraints complement rather than replace domain validation.

## 4. Data types and representation

- Money: integer minor units plus explicit ISO currency; INR paise for India-first use. Never binary floating-point for monetary arithmetic.
- Rates/percentages: fixed precision/decimal representation with defined scale and rounding policy.
- Dates: calendar date where no time-of-day is meaningful.
- Instants: timezone-aware timestamps stored consistently (normally UTC) and displayed in configured hospital/branch timezone. Preserve the clinically relevant source timezone where needed.
- Durations: explicit unit and semantics.
- Measurements: value, unit, measurement method/context, timestamp and applicable reference range/version. Never accept a naked number when unit changes meaning.
- Identifiers: distinguish patient identifiers, appointment IDs, encounter IDs, order IDs and financial IDs. Generated identifiers are not user-editable.
- Booleans: avoid ambiguous string values such as "yes", "no", "1" and "0" at API boundaries.
- Enums: stable machine values with localized/display labels; do not persist translated labels as canonical values.
- Files: store secure object references and metadata; do not trust filename or MIME header alone.

## 5. Normalization and internationalization

- Support Unicode names and legitimate regional scripts. Do not impose English-only or ASCII-only patient names.
- Do not remove meaningful punctuation, spacing, diacritics or name components without a documented domain rule.
- Phone numbers must have country context and canonical representation; display formatting is separate. A valid format does not prove ownership or identity.
- Email normalization must not invent provider-specific transformations such as removing dots or plus tags.
- Addresses must support Indian address patterns and international extension without forcing a single rigid template.
- Dates and numbers must parse unambiguously; display locale must not alter stored meaning.
- Preserve original source representation where legal, clinical, identity or interoperability provenance requires it.

## 6. Conditional and cross-field validation

Examples:
- If a visit is classified as revisit, a valid previous encounter and server-evaluated policy result are required.
- If payer is insurance, applicable member/policy and authorization evidence may be required depending on service and policy.
- If a discount is requested, eligibility, reason and approval are validated before commitment.
- If a prescription includes a dose, route, frequency and duration, validate the clinically applicable combination and units.
- If a diagnostic result is numeric, require test-specific units and configured reference/critical ranges where applicable.
- If a bed is selected, verify branch/ward compatibility and current availability transactionally.
- If a file is uploaded, validate type, size, content and access policy.
- If a configuration has an effective end, validate start/end ordering and non-overlapping precedence rules.

Do not encode hospital-specific business values as frontend constants. The backend returns authoritative validation and policy decisions.

## 7. Domain-specific safeguards

### Patient and identity
- Matching rules must be explicit and explainable.
- Mobile number alone must not trigger automatic merge.
- UHID/MRN scope and uniqueness follow approved tenant/branch rules.
- Duplicate resolution requires authorization, provenance and preservation of source history.
- Demographic corrections preserve audit history.

### Clinical
- Use controlled vocabularies and suitable clinical data types where available.
- Validate units, ranges and patient context.
- Do not silently clamp or auto-correct a clinical value.
- Clinical outliers may require warning, confirmation or escalation rather than automatic rejection; domain owner defines behavior.
- Preserve author, time, status, amendment and verification lineage.
- Clinical rules require qualified clinical review.

### Financial
- Amounts are non-negative where domain permits; refunds, credits and reversals are separate signed/typed events, not negative values smuggled into ordinary payment fields.
- Server calculates price, tax, discount, payer split, outstanding amount and settlement.
- Prevent over-allocation, double allocation, currency mismatch and duplicate posting transactionally.
- Never allow client-supplied paid/settled flags, invoice numbers or receipt IDs to establish financial facts.

### Medication and inventory
- Validate catalogue item, strength, form, route, dose unit, quantity, batch, expiry, stock and authorized substitution.
- Track stock movement provenance; do not edit counters without a movement event.
- Clinical/pharmacy review defines dose and interaction limits.

### Configuration
- Validate scope, precedence, effective dates, values and internal consistency.
- Published versions are immutable; changes create a new version.
- Prevent deactivation/deletion that would orphan historical references.
- Require authorization and audit for policy changes.

## 8. Mutability and provenance

Classify each field as:
- Mutable until a defined workflow state.
- Amendable only through a correction workflow.
- Immutable after commitment/finalization.
- System-generated and never directly user-editable.

For important fields, retain who supplied the value, when, from which source, whether verified, and what correction superseded it. Never silently overwrite finalized clinical, financial, identity or audit facts.

## 9. File upload controls

Validate:
- Maximum size and permitted count.
- Allowlisted formats.
- Actual file signature/content, not only extension or client MIME.
- Malware scanning where supported.
- Safe storage name and location.
- Tenant/branch ownership and authorization.
- Retention and deletion policy.
- Download authorization and audit.
- Image/PDF processing limits to prevent decompression or parser abuse.

Do not expose predictable public URLs for patient documents.

## 10. Security requirements

- Parameterized database access.
- Context-appropriate output encoding.
- Strict request models and forbidden-field handling.
- Server-derived actor, tenant, branch and permission context.
- No client authority over generated IDs, ownership, audit fields or settlement state.
- Rate limits and abuse controls for sensitive endpoints.
- Safe error responses without secrets or unnecessary patient data.
- Secure password hashing and credential lifecycle; never log or store plaintext secrets.
- Protect against replay and duplicate commands with idempotency and domain uniqueness.

## 11. API error contract

Return a consistent structured error containing:
- Stable machine-readable error code.
- Field path or operation reference where applicable.
- Safe human-readable message.
- Optional safe remediation hint.
- Correlation/request ID.
- Retryability classification where relevant.

Distinguish validation failure, permission denial, conflict/stale version, missing dependency, policy denial and transient infrastructure failure. Do not return stack traces, secrets or sensitive record contents to clients.

Frontend must preserve valid user input, focus the first actionable error and provide an accessible summary. Do not silently drop invalid fields.

## 12. Catalogue ownership and change process

Maintain FIELD_VALIDATION_CATALOGUE.md or an equivalent generated catalogue with domain owners. Any field addition/change requires:
1. Field contract update.
2. API schema update where applicable.
3. Frontend control and message update.
4. Domain validator update.
5. Database constraint/migration review where applicable.
6. Import/integration compatibility review.
7. Positive, negative and boundary tests.
8. Documentation and reviewer sign-off.

Shared validators may be reused, but do not build an over-generalized dynamic-form engine. Domain-specific rules remain explicit and testable.

## 13. Test matrix

For each field or field group, test applicable cases:
- Valid minimum, typical and maximum values.
- Missing/null/empty/whitespace.
- Below/above bounds.
- Wrong type and malformed representation.
- Unicode and regional input.
- Boundary dates, timezone and daylight/offset behavior.
- Precision, rounding and unit mismatch.
- Invalid enum and deprecated vocabulary.
- Duplicate and concurrent requests.
- Conditional/cross-field invalid combinations.
- Unauthorized read/write and mass assignment.
- Tenant/branch mismatch.
- Stale workflow state.
- API, import, job and database enforcement.
- Safe error and recovery behavior.

Property-based and fuzz testing should be used for parsers and high-risk boundaries where beneficial.

## 14. Definition of done

A form or API is not complete merely because it saves. All fields must have documented contracts, frontend feedback, authoritative server/domain validation, appropriate persistent constraints, error behavior and tests. Exceptions require documented rationale and owner approval.
