from sqlalchemy import Column, Integer, MetaData, String, Table, create_engine

from backend.scripts.profile_tenant_migration import (
    SOURCE_ID_RE,
    _duplicate_groups,
    _missing_count,
    _identity_profile,
    _foreign_key_profile,
    _financial_profile,
    build_parser,
)


def test_source_id_accepts_safe_operator_labels_only():
    assert SOURCE_ID_RE.fullmatch("branch-a_01")
    assert not SOURCE_ID_RE.fullmatch("../branch-a")
    assert not SOURCE_ID_RE.fullmatch("branch a")
    assert not SOURCE_ID_RE.fullmatch("")


def test_duplicate_group_profile_returns_only_aggregate_count():
    engine = create_engine("sqlite://")
    metadata = MetaData()
    patients = Table(
        "patients",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("mrn", String(50)),
    )
    metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(
            patients.insert(),
            [
                {"id": 1, "mrn": "MRN-001"},
                {"id": 2, "mrn": "MRN-001"},
                {"id": 3, "mrn": "MRN-002"},
                {"id": 4, "mrn": None},
            ],
        )
        assert _duplicate_groups(connection, patients, "mrn") == 1
    engine.dispose()


def test_missing_identifier_profile_counts_null_and_empty_without_returning_values():
    engine = create_engine("sqlite://")
    metadata = MetaData()
    users = Table(
        "users",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("email", String(100)),
    )
    metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(
            users.insert(),
            [
                {"id": 1, "email": "user@example.invalid"},
                {"id": 2, "email": ""},
                {"id": 3, "email": None},
            ],
        )
        assert _missing_count(connection, users, "email") == 2
    engine.dispose()


def test_missing_expected_identity_columns_are_not_reported_as_pass():
    engine = create_engine("sqlite://")
    metadata = MetaData()
    patients = Table(
        "patients",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("mrn", String(50)),
    )
    metadata.create_all(engine)
    checks = []
    with engine.connect() as connection:
        profile = _identity_profile(connection, {"patients": patients}, checks)
    patient_check = next(item for item in checks if item["id"] == "IDENTITY-PATIENTS")
    assert patient_check["status"] == "NOT_CHECKED"
    assert "abha_number" in profile["patients"]["missing_columns"]
    engine.dispose()


def test_no_declared_foreign_keys_are_not_reported_as_pass():
    engine = create_engine("sqlite://")
    metadata = MetaData()
    Table("patients", metadata, Column("id", Integer, primary_key=True))
    metadata.create_all(engine)
    checks = []
    with engine.connect() as connection:
        _foreign_key_profile(connection, {"patients": metadata.tables["patients"]}, "main", checks)
    assert checks[0]["status"] == "NOT_CHECKED"
    engine.dispose()


def test_missing_financial_columns_are_reported_as_incomplete():
    engine = create_engine("sqlite://")
    metadata = MetaData()
    invoices = Table("invoices", metadata, Column("id", Integer, primary_key=True))
    metadata.create_all(engine)
    checks = []
    with engine.connect() as connection:
        _financial_profile(connection, {"invoices": invoices}, checks)
    assert checks[0]["status"] == "WARNING"
    assert checks[0]["details"]["missing_invoice_columns"]
    engine.dispose()


def test_cli_requires_explicit_source_database_and_output():
    parser = build_parser()
    args = parser.parse_args(
        [
            "--source-id",
            "branch-a",
            "--expected-database",
            "hms_branch_a",
            "--output",
            "profile.json",
        ]
    )
    assert args.source_id == "branch-a"
    assert args.expected_database == "hms_branch_a"
    assert args.database_url_env == "PROFILE_DATABASE_URL"
    assert args.statement_timeout_ms == 15000


import os
import secrets
import uuid

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError

from backend.scripts.profile_tenant_migration import ProfileError, profile_connection


@pytest.mark.skipif(
    os.getenv("RUN_POSTGRES17_INTEGRATION") != "1"
    or not os.getenv("POSTGRES17_TEST_URL"),
    reason="Requires the disposable PostgreSQL 17 integration service.",
)
def test_profiler_is_read_only_and_detects_synthetic_integrity_issues():
    admin_url = make_url(os.environ["POSTGRES17_TEST_URL"]).set(
        drivername="postgresql+psycopg2"
    )
    admin_engine = create_engine(admin_url)
    suffix = uuid.uuid4().hex[:10]
    database_name = f"profile_test_{suffix}"
    role_name = f"profile_ro_{suffix}"
    bypass_role_name = f"profile_bypass_{suffix}"
    password = secrets.token_urlsafe(24)
    bypass_password = secrets.token_urlsafe(24)
    tenant_engine = None
    profile_engine = None
    bypass_engine = None

    try:
        with admin_engine.connect().execution_options(
            isolation_level="AUTOCOMMIT"
        ) as connection:
            connection.exec_driver_sql(
                f'CREATE ROLE "{role_name}" LOGIN PASSWORD \'{password}\''
            )
            connection.exec_driver_sql(
                f'CREATE ROLE "{bypass_role_name}" LOGIN BYPASSRLS PASSWORD \'{bypass_password}\''
            )
            connection.exec_driver_sql(f'CREATE DATABASE "{database_name}"')
            connection.exec_driver_sql(
                f'GRANT CONNECT ON DATABASE "{database_name}" TO "{role_name}"'
            )
            connection.exec_driver_sql(
                f'GRANT CONNECT ON DATABASE "{database_name}" TO "{bypass_role_name}"'
            )

        tenant_url = admin_url.set(database=database_name)
        tenant_engine = create_engine(tenant_url)
        with tenant_engine.begin() as connection:
            connection.exec_driver_sql(
                "CREATE TABLE patients (id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, mrn text, abha_number text, abha_address text)"
            )
            connection.exec_driver_sql(
                "INSERT INTO patients (mrn, abha_number, abha_address) VALUES "
                "('MRN-X', 'ABHA-X', 'ABHA-ADDR-X'), "
                "('MRN-X', 'ABHA-X', 'ABHA-ADDR-X')"
            )
            connection.exec_driver_sql(
                "CREATE TABLE users (id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, login_id text, email text)"
            )
            connection.exec_driver_sql(
                "INSERT INTO users (login_id, email) VALUES ('login-a', 'a@example.invalid')"
            )
            connection.exec_driver_sql(
                "CREATE TABLE doctor_profiles (id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, clinical_id text, medical_registration_number text)"
            )
            connection.exec_driver_sql(
                "INSERT INTO doctor_profiles (clinical_id, medical_registration_number) VALUES ('DOC-X', 'REG-X')"
            )
            connection.exec_driver_sql(
                "CREATE TABLE parent_probe (id integer PRIMARY KEY)"
            )
            connection.exec_driver_sql(
                "CREATE TABLE child_probe (id integer PRIMARY KEY, parent_id integer NOT NULL)"
            )
            connection.exec_driver_sql(
                "INSERT INTO child_probe (id, parent_id) VALUES (1, 404)"
            )
            connection.exec_driver_sql(
                "ALTER TABLE child_probe ADD CONSTRAINT fk_child_probe_parent "
                "FOREIGN KEY (parent_id) REFERENCES parent_probe(id) NOT VALID"
            )
            connection.exec_driver_sql(
                "CREATE TABLE invoices (id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, "
                "total_amount_paise integer NOT NULL, discount_amount_paise integer NOT NULL, "
                "amount_paid_paise integer NOT NULL, tax_amount_paise integer NOT NULL)"
            )
            connection.exec_driver_sql(
                "INSERT INTO invoices (total_amount_paise, discount_amount_paise, amount_paid_paise, tax_amount_paise) "
                "VALUES (100, 0, 120, 0)"
            )
            connection.exec_driver_sql(
                "CREATE TABLE invoice_line_items (id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, invoice_id integer NOT NULL, total_price_paise integer NOT NULL)"
            )
            connection.exec_driver_sql(
                "INSERT INTO invoice_line_items (invoice_id, total_price_paise) VALUES (1, 90)"
            )
            connection.exec_driver_sql(
                "CREATE TABLE payment_receipts (id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, invoice_id integer NOT NULL, amount_paid_paise integer NOT NULL)"
            )
            connection.exec_driver_sql(
                "INSERT INTO payment_receipts (invoice_id, amount_paid_paise) VALUES (1, 130)"
            )
            connection.exec_driver_sql(
                "CREATE TABLE alembic_version (version_num varchar(32) NOT NULL)"
            )
            connection.exec_driver_sql(
                "INSERT INTO alembic_version (version_num) VALUES ('synthetic_rev_01')"
            )
            connection.exec_driver_sql("CREATE TABLE audit_logs (id integer PRIMARY KEY)")
            connection.exec_driver_sql(
                f'GRANT USAGE ON SCHEMA public TO "{role_name}", "{bypass_role_name}"'
            )
            connection.exec_driver_sql(
                f'GRANT SELECT ON ALL TABLES IN SCHEMA public TO "{role_name}", "{bypass_role_name}"'
            )
            connection.exec_driver_sql(
                f'GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO "{role_name}", "{bypass_role_name}"'
            )

        profile_url = tenant_url.set(username=role_name, password=password)
        profile_engine = create_engine(profile_url)
        with tenant_engine.connect() as connection:
            sequence_before = connection.execute(
                text(
                    "SELECT last_value FROM pg_sequences "
                    "WHERE schemaname = 'public' AND sequencename = 'patients_id_seq'"
                )
            ).scalar_one()
        with profile_engine.connect() as connection:
            transaction = connection.begin()
            try:
                with pytest.raises(ProfileError, match="does not match"):
                    profile_connection(
                        connection,
                        source_id="synthetic-branch",
                        expected_database="not_the_selected_database",
                    )
            finally:
                transaction.rollback()
        with profile_engine.connect() as connection:
            transaction = connection.begin()
            try:
                report = profile_connection(
                    connection,
                    source_id="synthetic-branch",
                    expected_database=database_name,
                )
                with pytest.raises(DBAPIError):
                    connection.exec_driver_sql(
                        "CREATE TABLE forbidden_write_probe (id integer)"
                    )
            finally:
                transaction.rollback()

        assert report["safety"]["read_only_transaction"] is True
        import json
        serialized_report = json.dumps(report)
        for sensitive_sentinel in ("MRN-X", "ABHA-X", "ABHA-ADDR-X", "a@example.invalid", "DOC-X", "REG-X"):
            assert sensitive_sentinel not in serialized_report
        assert report["identity"]["patients"]["duplicate_groups"]["mrn"] == 1
        assert report["identity"]["patients"]["duplicate_groups"]["abha_number"] == 1
        orphan_finding = next(
            item
            for item in report["relationships"]["foreign_keys"]
            if item.get("constraint") == "fk_child_probe_parent"
        )
        assert orphan_finding["orphan_rows"] == 1
        assert report["financial"]["invoice_arithmetic"]["paid_exceeds_net"] == 1
        assert report["financial"]["invoice_line_total_mismatch_count"] == 1
        assert report["financial"]["receipt_total_exceeds_invoice_paid_count"] == 1
        assert report["schema_revision"]["revisions"] == ["synthetic_rev_01"]
        assert report["safety"]["production_access_status"] == "NOT_DETERMINED_BY_TOOL"

        # Effective table-write grants must be rejected even though the current
        # transaction is read-only; the profiler account itself must be read-only.
        # Table privileges belong to the selected tenant database, not the
        # maintenance database used to create cluster-level roles/databases.
        with tenant_engine.connect().execution_options(
            isolation_level="AUTOCOMMIT"
        ) as connection:
            connection.exec_driver_sql(
                f'GRANT INSERT ON TABLE patients TO "{role_name}"'
            )
        with profile_engine.connect() as connection:
            transaction = connection.begin()
            try:
                with pytest.raises(ProfileError, match="write or DDL privileges"):
                    profile_connection(
                        connection,
                        source_id="synthetic-branch",
                        expected_database=database_name,
                    )
            finally:
                transaction.rollback()
        with tenant_engine.connect().execution_options(
            isolation_level="AUTOCOMMIT"
        ) as connection:
            connection.exec_driver_sql(
                f'REVOKE INSERT ON TABLE patients FROM "{role_name}"'
            )

        bypass_url = tenant_url.set(username=bypass_role_name, password=bypass_password)
        bypass_engine = create_engine(bypass_url)
        with bypass_engine.connect() as connection:
            transaction = connection.begin()
            try:
                with pytest.raises(ProfileError, match="BYPASSRLS"):
                    profile_connection(
                        connection,
                        source_id="synthetic-branch",
                        expected_database=database_name,
                    )
            finally:
                transaction.rollback()

        with tenant_engine.connect() as connection:
            forbidden_table = connection.execute(
                text(
                    "SELECT COUNT(*) FROM information_schema.tables "
                    "WHERE table_schema = 'public' AND table_name = 'forbidden_write_probe'"
                )
            ).scalar_one()
            patient_count = connection.execute(
                text("SELECT COUNT(*) FROM patients")
            ).scalar_one()
            sequence_after = connection.execute(
                text(
                    "SELECT last_value FROM pg_sequences "
                    "WHERE schemaname = 'public' AND sequencename = 'patients_id_seq'"
                )
            ).scalar_one()
            revision_after = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
            assert forbidden_table == 0
            assert patient_count == 2
            assert sequence_after == sequence_before
            assert revision_after == "synthetic_rev_01"

        # Use the superuser against the tenant database so the expected-
        # database guard does not mask the superuser privilege check.
        with tenant_engine.connect() as connection:
            transaction = connection.begin()
            try:
                with pytest.raises(ProfileError, match="superuser"):
                    profile_connection(
                        connection,
                        source_id="synthetic-branch",
                        expected_database=database_name,
                    )
            finally:
                transaction.rollback()
    finally:
        for engine in (bypass_engine, profile_engine, tenant_engine):
            if engine is not None:
                engine.dispose()
        with admin_engine.connect().execution_options(
            isolation_level="AUTOCOMMIT"
        ) as connection:
            connection.execute(
                text(
                    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                    "WHERE datname = :database_name AND pid <> pg_backend_pid()"
                ),
                {"database_name": database_name},
            )
            connection.exec_driver_sql(f'DROP DATABASE IF EXISTS "{database_name}"')
            connection.exec_driver_sql(f'DROP ROLE IF EXISTS "{role_name}"')
            connection.exec_driver_sql(f'DROP ROLE IF EXISTS "{bypass_role_name}"')
        admin_engine.dispose()
