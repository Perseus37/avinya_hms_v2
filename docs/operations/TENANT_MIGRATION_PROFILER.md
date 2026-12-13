# Read-only tenant migration profiler

## Purpose

The utility at backend/scripts/profile_tenant_migration.py profiles exactly one explicitly selected PostgreSQL database. It is an evidence-gathering tool for the clinic/branch migration assessment, not a migration, repair, ETL, backup, or tenant-discovery utility.

It does not import application ORM models, Alembic migration helpers, control-plane tenant registry, or fleet operations. It performs schema introspection and aggregate SELECT queries only.

## Safety prerequisites

1. Use a disposable PostgreSQL 17 database for initial validation.
2. Create a dedicated role for profiling. Grant only CONNECT, schema USAGE, table SELECT, and sequence SELECT as needed.
3. Do not use a superuser, BYPASSRLS role, application owner, or production credential.
4. Supply the exact expected database name. The tool refuses a database-name mismatch.
5. Keep reports in an access-controlled local directory. They contain no patient names, phone numbers, addresses, ABHA values, clinical notes, credentials, or raw connection strings.
6. The tool starts a read-only transaction, applies statement/lock/idle timeouts, then rolls the transaction back. It also refuses roles with effective database/schema CREATE, table INSERT/UPDATE/DELETE/TRUNCATE, or sequence USAGE/UPDATE privileges in the selected database/schema. PostgreSQL permissions remain the primary safety boundary.

Example role setup (run by a database administrator against a disposable test database; do not run this as part of the profiler):

    CREATE ROLE avinya_profile_ro LOGIN PASSWORD 'set-out-of-band';
    GRANT CONNECT ON DATABASE hms_profile_test TO avinya_profile_ro;
    GRANT USAGE ON SCHEMA public TO avinya_profile_ro;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO avinya_profile_ro;
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO avinya_profile_ro;

For existing and future objects, configure default privileges as appropriate for the database owner. Never place the password in shell history or documentation.

## Run one database

PowerShell:

    $env:PROFILE_DATABASE_URL = "<read-only PostgreSQL URL>"
    python backend/scripts/profile_tenant_migration.py --source-id branch-a --expected-database hms_branch_a --output .\migration-profiles\branch-a.json

The source label must be a non-PHI operator-assigned identifier. The expected database name is mandatory. The connection URL is read only from the selected environment variable and is never printed.

Options:
- --schema: schema to inspect; defaults to public.
- --database-url-env: environment variable name; defaults to PROFILE_DATABASE_URL.
- --statement-timeout-ms: per-statement timeout from 1 to 60000 ms; defaults to 15000.

## Report interpretation

Each check is PASS, WARNING, BLOCKED, or NOT_CHECKED. Any blocked relationship or financial integrity result means the source needs investigation before migration planning. A warning is not a migration approval.

The report includes schema/table/column/constraint/index/FK inventory, Alembic revision markers, primary-key ranges, discoverable sequence metadata, aggregate identity duplicate/missing counts, declared-FK orphan counts, selected invoice arithmetic checks, and audit/consent/retention table-presence indicators.

The identity section reports only aggregate duplicate-group and missing-value counts. It does not emit identifier values or matching evidence. Consequently, this first version does not establish cross-database person matches or prove that two branch databases belong to one clinic. Cross-source collision analysis still requires a separately approved privacy-preserving comparison design and verified source ownership.

Audit, consent, and retention results are table-presence indicators only. They do not prove completeness, legal sufficiency, immutability, or retention compliance. Financial checks are targeted sanity checks, not a full accounting reconciliation.

## Explicit exclusions

- No fleet enumeration or multi-database connection loop.
- No writes, DDL, migrations, sequence changes, temporary tables, repairs, ID remapping, matching, merge, or import.
- No production database access as part of initial acceptance.
- No modification of federation pointers, tenant registry, patient identity, or branch architecture.
- No automatic migration go/no-go decision.

## Validation

Unit tests use in-memory SQLite only for pure aggregate helper behavior. PostgreSQL 17 acceptance must use disposable databases with synthetic data and verify:
- the profiler rejects superuser, BYPASSRLS, and roles with effective database/schema/table/sequence write privileges;
- the selected database name is checked exactly;
- read-only transaction mode is active;
- attempted writes by the profiling role are rejected;
- synthetic duplicate MRNs/ABHA identifiers and orphan foreign keys are counted;
- invoice arithmetic inconsistencies are reported;
- database schema, rows, sequences, and Alembic revisions are unchanged;
- report output contains no PHI or credentials.

The PostgreSQL 17 validation is not considered complete until these checks are executed in the repository's disposable integration environment.
