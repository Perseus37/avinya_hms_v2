"""Read-only, single-database profiler for tenant migration planning.

This utility intentionally does not import application models, migration helpers,
control-plane services, or tenant-discovery code. It performs SELECT-only inspection
against one explicitly named PostgreSQL database.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
from typing import Any

from sqlalchemy import (
    BigInteger,
    Integer,
    MetaData,
    Table,
    and_,
    create_engine,
    exists,
    func,
    or_,
    select,
    text,
)
from sqlalchemy.engine import Connection, make_url
from sqlalchemy.exc import SQLAlchemyError

TOOL_VERSION = "1.0.0"
QUERY_SET_VERSION = "1"
DEFAULT_SCHEMA = "public"
SOURCE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
MAX_TIMEOUT_MS = 60_000


class ProfileError(RuntimeError):
    """Safe-to-display profiler error; never includes connection credentials."""


def _status(ok: bool, *, warning: bool = False) -> str:
    if ok:
        return "PASS"
    return "WARNING" if warning else "BLOCKED"


def _check(
    checks: list[dict[str, Any]],
    check_id: str,
    status: str,
    summary: str,
    details: dict[str, Any] | None = None,
) -> None:
    item: dict[str, Any] = {
        "id": check_id,
        "status": status,
        "summary": summary,
    }
    if details:
        item["details"] = details
    checks.append(item)


def _count(connection: Connection, statement: Any) -> int:
    return int(connection.execute(statement).scalar_one())


def _safe_count_query(connection: Connection, table: Table) -> int:
    return _count(connection, select(func.count()).select_from(table))


def _duplicate_groups(connection: Connection, table: Table, column_name: str) -> int:
    column = table.c[column_name]
    duplicates = (
        select(column)
        .where(column.is_not(None))
        .group_by(column)
        .having(func.count() > 1)
        .subquery()
    )
    return _count(connection, select(func.count()).select_from(duplicates))


def _missing_count(connection: Connection, table: Table, column_name: str) -> int:
    column = table.c[column_name]
    return _count(
        connection,
        select(func.count()).select_from(table).where(
            or_(column.is_(None), column == "")
        ),
    )


def _schema_inventory(
    connection: Connection, schema: str, checks: list[dict[str, Any]]
) -> tuple[dict[str, Table], dict[str, Any]]:
    inspector = __import__("sqlalchemy").inspect(connection)
    table_names = sorted(inspector.get_table_names(schema=schema))
    metadata = MetaData()
    tables: dict[str, Table] = {}
    inventory: dict[str, Any] = {
        "schema": schema,
        "table_count": len(table_names),
        "tables": [],
    }

    for name in table_names:
        table = Table(name, metadata, schema=schema, autoload_with=connection)
        tables[name] = table
        columns = [
            {
                "name": column["name"],
                "type": str(column["type"]),
                "nullable": bool(column["nullable"]),
                "primary_key": bool(column.get("primary_key", False)),
            }
            for column in inspector.get_columns(name, schema=schema)
        ]
        primary_key = inspector.get_pk_constraint(name, schema=schema) or {}
        unique_constraints = inspector.get_unique_constraints(name, schema=schema) or []
        indexes = inspector.get_indexes(name, schema=schema) or []
        foreign_keys = inspector.get_foreign_keys(name, schema=schema) or []
        check_constraints = inspector.get_check_constraints(name, schema=schema) or []
        inventory["tables"].append(
            {
                "name": name,
                "columns": columns,
                "primary_key": primary_key.get("constrained_columns") or [],
                "unique_constraints": [
                    {
                        "name": item.get("name"),
                        "columns": item.get("column_names") or [],
                    }
                    for item in unique_constraints
                ],
                "check_constraints": [
                    {"name": item.get("name"), "sqltext": item.get("sqltext")}
                    for item in check_constraints
                ],
                "indexes": [
                    {
                        "name": item.get("name"),
                        "unique": bool(item.get("unique")),
                        "columns": item.get("column_names") or [],
                    }
                    for item in indexes
                ],
                "foreign_keys": [
                    {
                        "name": item.get("name"),
                        "columns": item.get("constrained_columns") or [],
                        "referred_schema": item.get("referred_schema") or schema,
                        "referred_table": item.get("referred_table"),
                        "referred_columns": item.get("referred_columns") or [],
                    }
                    for item in foreign_keys
                ],
            }
        )

    _check(
        checks,
        "SCHEMA-001",
        "PASS" if table_names else "WARNING",
        "Discovered tables in the selected schema.",
        {"table_count": len(table_names)},
    )
    return tables, inventory


def _revision_profile(connection: Connection, tables: dict[str, Table]) -> dict[str, Any]:
    if "alembic_version" not in tables:
        return {"status": "NOT_FOUND", "revisions": []}
    table = tables["alembic_version"]
    if "version_num" not in table.c:
        return {"status": "INVALID_TABLE", "revisions": []}
    revisions = [
        str(row[0])
        for row in connection.execute(
            select(table.c.version_num).order_by(table.c.version_num)
        ).all()
    ]
    return {
        "status": "FOUND" if revisions else "EMPTY",
        "revisions": revisions,
        "revision_count": len(revisions),
    }


def _primary_key_profile(
    connection: Connection, tables: dict[str, Table]
) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for name, table in tables.items():
        pk_columns = list(table.primary_key.columns)
        if not pk_columns:
            result.append({"table": name, "status": "NO_PRIMARY_KEY"})
            continue
        if len(pk_columns) != 1:
            result.append(
                {
                    "table": name,
                    "status": "COMPOSITE_PRIMARY_KEY",
                    "columns": [column.name for column in pk_columns],
                }
            )
            continue
        column = pk_columns[0]
        statement = select(func.count()).select_from(table)
        item: dict[str, Any] = {"table": name, "primary_key": column.name}
        if isinstance(column.type, (Integer, BigInteger)):
            statement = select(
                func.count(),
                func.min(column),
                func.max(column),
            ).select_from(table)
            row = connection.execute(statement).one()
            item.update({"row_count": int(row[0]), "min_id": row[1], "max_id": row[2]})
        else:
            item["row_count"] = _count(connection, statement)
            item["range_status"] = "NOT_APPLICABLE_NON_NUMERIC"
        result.append(item)
    return result


def _sequence_profile(connection: Connection, tables: dict[str, Table], schema: str) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for name, table in tables.items():
        for column in table.primary_key.columns:
            if not isinstance(column.type, (Integer, BigInteger)):
                continue
            sequence_name = connection.execute(
                text("SELECT pg_get_serial_sequence(:qualified_table, :column_name)"),
                {"qualified_table": f"{schema}.{name}", "column_name": column.name},
            ).scalar_one_or_none()
            if not sequence_name:
                continue
            sequence_leaf = str(sequence_name).split(".")[-1].strip('"')
            row = connection.execute(
                text(
                    "SELECT last_value, start_value, increment_by, max_value, cycle "
                    "FROM pg_sequences WHERE schemaname = :schema AND sequencename = :sequence"
                ),
                {"schema": schema, "sequence": sequence_leaf},
            ).mappings().first()
            result.append(
                {
                    "table": name,
                    "column": column.name,
                    "sequence": sequence_leaf,
                    "metadata": dict(row) if row else None,
                }
            )
    return result


def _identity_profile(
    connection: Connection,
    tables: dict[str, Table],
    checks: list[dict[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}
    definitions = {
        "patients": {
            "identifiers": ("mrn", "abha_number", "abha_address"),
            "required": ("mrn",),
        },
        "users": {
            "identifiers": ("login_id", "email"),
            "required": ("login_id", "email"),
        },
        "doctor_profiles": {
            "identifiers": ("clinical_id", "medical_registration_number"),
            "required": ("clinical_id", "medical_registration_number"),
        },
    }
    for table_name, definition in definitions.items():
        if table_name not in tables:
            result[table_name] = {"status": "TABLE_NOT_FOUND"}
            _check(
                checks,
                f"IDENTITY-{table_name.upper()}",
                "NOT_CHECKED",
                f"Identity profiling skipped because {table_name} is absent.",
            )
            continue
        table = tables[table_name]
        profile: dict[str, Any] = {"status": "PROFILED", "row_count": _safe_count_query(connection, table)}
        duplicates: dict[str, int] = {}
        missing: dict[str, int] = {}
        missing_columns = [
            column_name
            for column_name in definition["identifiers"]
            if column_name not in table.c
        ]
        for column_name in definition["identifiers"]:
            if column_name not in table.c:
                continue
            duplicates[column_name] = _duplicate_groups(connection, table, column_name)
            if column_name in definition["required"]:
                missing[column_name] = _missing_count(connection, table, column_name)
        profile["duplicate_groups"] = duplicates
        profile["missing_required"] = missing
        profile["missing_columns"] = missing_columns
        result[table_name] = profile
        issue_count = sum(duplicates.values()) + sum(missing.values())
        check_status = (
            "NOT_CHECKED"
            if missing_columns
            else _status(issue_count == 0, warning=True)
        )
        _check(
            checks,
            f"IDENTITY-{table_name.upper()}",
            check_status,
            "Identity identifier profile completed using aggregate counts only."
            if not missing_columns
            else "Some expected identity columns are absent; this profile is incomplete.",
            {
                "row_count": profile["row_count"],
                "duplicate_groups": duplicates,
                "missing_required": missing,
                "missing_columns": missing_columns,
            },
        )
    return result


def _foreign_key_profile(
    connection: Connection,
    tables: dict[str, Table],
    schema: str,
    checks: list[dict[str, Any]],
) -> dict[str, Any]:
    inspector = __import__("sqlalchemy").inspect(connection)
    findings: list[dict[str, Any]] = []
    for child_name, child in tables.items():
        for fk in inspector.get_foreign_keys(child_name, schema=schema) or []:
            parent_name = fk.get("referred_table")
            child_columns = fk.get("constrained_columns") or []
            parent_columns = fk.get("referred_columns") or []
            parent_schema = fk.get("referred_schema") or schema
            if (
                not parent_name
                or parent_schema != schema
                or parent_name not in tables
                or not child_columns
                or len(child_columns) != len(parent_columns)
            ):
                findings.append(
                    {
                        "table": child_name,
                        "constraint": fk.get("name"),
                        "status": "NOT_CHECKED",
                        "reason": "External, incomplete, or unsupported foreign-key definition.",
                    }
                )
                continue
            parent = tables[parent_name]
            join_conditions = [
                child.c[child_column] == parent.c[parent_column]
                for child_column, parent_column in zip(child_columns, parent_columns)
            ]
            child_present = and_(
                *[child.c[column].is_not(None) for column in child_columns]
            )
            parent_exists = exists(
                select(1).select_from(parent).where(and_(*join_conditions))
            )
            orphan_count = _count(
                connection,
                select(func.count())
                .select_from(child)
                .where(child_present, ~parent_exists),
            )
            findings.append(
                {
                    "table": child_name,
                    "constraint": fk.get("name"),
                    "referenced_table": parent_name,
                    "orphan_rows": orphan_count,
                    "status": "BLOCKED" if orphan_count else "PASS",
                }
            )
    blocked = sum(item.get("orphan_rows", 0) for item in findings)
    not_checked = sum(item.get("status") == "NOT_CHECKED" for item in findings)
    relationship_status = (
        "BLOCKED"
        if blocked
        else "NOT_CHECKED"
        if not findings
        else "WARNING"
        if not_checked
        else "PASS"
    )
    _check(
        checks,
        "REL-001",
        relationship_status,
        "Declared foreign-key relationships were checked where supported."
        if findings
        else "No declared foreign-key relationships were found; relationship integrity could not be assessed.",
        {
            "foreign_key_count": len(findings),
            "orphan_rows": blocked,
            "not_checked": not_checked,
        },
    )
    return {"foreign_keys": findings}


def _financial_profile(
    connection: Connection,
    tables: dict[str, Table],
    checks: list[dict[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}
    if "invoices" not in tables:
        _check(checks, "FIN-001", "NOT_CHECKED", "Invoice table was not found.")
        return {"status": "TABLE_NOT_FOUND"}
    invoices = tables["invoices"]
    row_count = _safe_count_query(connection, invoices)
    result["invoice_count"] = row_count
    invoice_issues: dict[str, int] = {}
    required_columns = {
        "total_amount_paise",
        "discount_amount_paise",
        "amount_paid_paise",
        "tax_amount_paise",
    }
    missing_invoice_columns = sorted(required_columns - set(invoices.c.keys()))
    if not missing_invoice_columns:
        total = invoices.c.total_amount_paise
        discount = invoices.c.discount_amount_paise
        paid = invoices.c.amount_paid_paise
        tax = invoices.c.tax_amount_paise
        invoice_issues = {
            "negative_total": _count(connection, select(func.count()).select_from(invoices).where(total < 0)),
            "negative_discount": _count(connection, select(func.count()).select_from(invoices).where(discount < 0)),
            "discount_exceeds_total": _count(connection, select(func.count()).select_from(invoices).where(discount > total)),
            "negative_paid": _count(connection, select(func.count()).select_from(invoices).where(paid < 0)),
            "negative_tax": _count(connection, select(func.count()).select_from(invoices).where(tax < 0)),
            "paid_exceeds_net": _count(
                connection,
                select(func.count()).select_from(invoices).where(
                    paid > total + tax - discount
                ),
            ),
        }
    result["invoice_arithmetic"] = invoice_issues or {"status": "REQUIRED_COLUMNS_NOT_FOUND"}

    line_item_mismatches: int | None = None
    if "invoice_line_items" in tables and {"invoice_id", "total_price_paise"}.issubset(tables["invoice_line_items"].c.keys()) and "total_amount_paise" in invoices.c:
        lines = tables["invoice_line_items"]
        totals = (
            select(
                lines.c.invoice_id.label("invoice_id"),
                func.sum(lines.c.total_price_paise).label("line_total"),
            )
            .group_by(lines.c.invoice_id)
            .subquery()
        )
        mismatch = (
            select(func.count())
            .select_from(invoices.outerjoin(totals, invoices.c.id == totals.c.invoice_id))
            .where(
                func.coalesce(totals.c.line_total, 0)
                != invoices.c.total_amount_paise
            )
        )
        line_item_mismatches = _count(connection, mismatch)
    result["invoice_line_total_mismatch_count"] = line_item_mismatches

    receipt_overage: int | None = None
    if "payment_receipts" in tables and {"invoice_id", "amount_paid_paise"}.issubset(tables["payment_receipts"].c.keys()) and "amount_paid_paise" in invoices.c:
        receipts = tables["payment_receipts"]
        paid_totals = (
            select(
                receipts.c.invoice_id.label("invoice_id"),
                func.sum(receipts.c.amount_paid_paise).label("receipt_total"),
            )
            .group_by(receipts.c.invoice_id)
            .subquery()
        )
        receipt_overage = _count(
            connection,
            select(func.count())
            .select_from(invoices.join(paid_totals, invoices.c.id == paid_totals.c.invoice_id))
            .where(paid_totals.c.receipt_total > invoices.c.amount_paid_paise),
        )
    result["receipt_total_exceeds_invoice_paid_count"] = receipt_overage

    issue_count = sum(invoice_issues.values()) + (line_item_mismatches or 0) + (receipt_overage or 0)
    incomplete_checks: list[str] = []
    if missing_invoice_columns:
        incomplete_checks.append("invoice_arithmetic_required_columns_missing")
    if line_item_mismatches is None:
        incomplete_checks.append("invoice_line_item_reconciliation_unavailable")
    if receipt_overage is None:
        incomplete_checks.append("receipt_reconciliation_unavailable")
    financial_status = (
        "BLOCKED"
        if issue_count
        else "WARNING"
        if incomplete_checks
        else "PASS"
    )
    _check(
        checks,
        "FIN-001",
        financial_status,
        "Invoice arithmetic and available receipt/line-item reconciliations were profiled.",
        {
            "invoice_count": row_count,
            "invoice_arithmetic_issues": invoice_issues,
            "missing_invoice_columns": missing_invoice_columns,
            "invoice_line_total_mismatch_count": line_item_mismatches,
            "receipt_total_exceeds_invoice_paid_count": receipt_overage,
            "incomplete_checks": incomplete_checks,
        },
    )
    return result


def _audit_privacy_profile(
    tables: dict[str, Table], checks: list[dict[str, Any]]
) -> dict[str, Any]:
    candidates = {
        "audit": ("audit_logs", "security_audit_logs", "immutable_audit_events"),
        "consent": ("patient_consents", "consent_records", "privacy_consents"),
        "retention": ("retention_policies", "data_retention_policies", "legal_holds"),
    }
    result: dict[str, Any] = {}
    for category, names in candidates.items():
        present = [name for name in names if name in tables]
        result[category] = {"status": "FOUND" if present else "NOT_FOUND", "tables": present}
        _check(
            checks,
            f"GOV-{category.upper()}",
            "PASS" if present else "NOT_CHECKED",
            f"{category.title()} table presence was inspected; completeness and legal sufficiency are not inferred.",
            {"tables": present},
        )
    return result


def profile_connection(
    connection: Connection,
    *,
    source_id: str,
    expected_database: str,
    schema: str = DEFAULT_SCHEMA,
    statement_timeout_ms: int = 15000,
) -> dict[str, Any]:
    # This must be the first SQL statement in the transaction.
    connection.exec_driver_sql("SET TRANSACTION READ ONLY")
    connection.exec_driver_sql(f"SET LOCAL statement_timeout = '{statement_timeout_ms}ms'")
    connection.exec_driver_sql("SET LOCAL lock_timeout = '3000ms'")
    connection.exec_driver_sql("SET LOCAL idle_in_transaction_session_timeout = '60000ms'")

    read_only = connection.execute(text("SHOW transaction_read_only")).scalar_one()
    identity = connection.execute(
        text(
            """
            SELECT current_database() AS database_name,
                   current_setting('server_version_num') AS server_version_num,
                   role.rolsuper AS is_superuser,
                   role.rolbypassrls AS bypasses_rls,
                   has_database_privilege(current_user, current_database(), 'CREATE')
                       AS can_create_in_database
            FROM pg_roles AS role
            WHERE role.rolname = current_user
            """
        )
    ).mappings().one()

    if str(read_only).lower() not in {"on", "true", "1"}:
        raise ProfileError("Database did not enter a read-only transaction.")
    if identity["database_name"] != expected_database:
        raise ProfileError("Connected database does not match --expected-database.")
    if identity["is_superuser"] or identity["bypasses_rls"]:
        raise ProfileError("Refusing to profile with a superuser or BYPASSRLS database role.")

    write_privileges = connection.execute(
        text(
            """
            SELECT
                has_database_privilege(current_user, current_database(), 'CREATE')
                    AS database_create,
                has_schema_privilege(current_user, :schema_name, 'CREATE')
                    AS schema_create,
                EXISTS (
                    SELECT 1
                    FROM pg_class AS relation
                    JOIN pg_namespace AS namespace
                      ON namespace.oid = relation.relnamespace
                    WHERE namespace.nspname = :schema_name
                      AND relation.relkind IN ('r', 'p', 'v', 'm', 'f')
                      AND (
                          has_table_privilege(current_user, relation.oid, 'INSERT')
                          OR has_table_privilege(current_user, relation.oid, 'UPDATE')
                          OR has_table_privilege(current_user, relation.oid, 'DELETE')
                          OR has_table_privilege(current_user, relation.oid, 'TRUNCATE')
                      )
                ) AS relation_write,
                EXISTS (
                    SELECT 1
                    FROM pg_class AS sequence
                    JOIN pg_namespace AS namespace
                      ON namespace.oid = sequence.relnamespace
                    WHERE namespace.nspname = :schema_name
                      AND sequence.relkind = 'S'
                      AND (
                          has_sequence_privilege(current_user, sequence.oid, 'USAGE')
                          OR has_sequence_privilege(current_user, sequence.oid, 'UPDATE')
                      )
                ) AS sequence_write
            """
        ),
        {"schema_name": schema},
    ).mappings().one()

    if any(bool(value) for value in write_privileges.values()):
        raise ProfileError(
            "Refusing to profile because the database role has effective write or DDL privileges in the selected database/schema."
        )

    checks: list[dict[str, Any]] = []
    _check(
        checks,
        "DB-001",
        "PASS",
        "Connected database identity matched the explicit expectation and transaction is read-only.",
        {
            "database_name": identity["database_name"],
            "server_version_num": str(identity["server_version_num"]),
            "read_only": True,
            "role_is_superuser": bool(identity["is_superuser"]),
            "role_bypasses_rls": bool(identity["bypasses_rls"]),
        },
    )
    _check(
        checks,
        "DB-002",
        "PASS",
        "The effective database role has no detected database/schema DDL, table-write, or sequence-write privileges.",
        {key: bool(value) for key, value in write_privileges.items()},
    )

    tables, inventory = _schema_inventory(connection, schema, checks)
    revisions = _revision_profile(connection, tables)
    _check(
        checks,
        "SCHEMA-002",
        "PASS" if revisions["status"] == "FOUND" else "WARNING",
        "Alembic revision marker inspected.",
        {"revision_status": revisions["status"], "revision_count": revisions.get("revision_count", 0)},
    )
    pk_profile = _primary_key_profile(connection, tables)
    sequences = _sequence_profile(connection, tables, schema)
    identity_profile = _identity_profile(connection, tables, checks)
    relationships = _foreign_key_profile(connection, tables, schema, checks)
    financial = _financial_profile(connection, tables, checks)
    governance = _audit_privacy_profile(tables, checks)

    statuses = {item["status"] for item in checks}
    overall = (
        "BLOCKED"
        if "BLOCKED" in statuses
        else "WARNING"
        if "WARNING" in statuses
        else "PASS"
        if "NOT_CHECKED" not in statuses
        else "NOT_CHECKED"
    )
    return {
        "report_version": "1.0",
        "tool": {"name": "avinya-tenant-migration-profiler", "version": TOOL_VERSION, "query_set_version": QUERY_SET_VERSION},
        "source": {"source_id": source_id, "database_name": identity["database_name"], "schema": schema},
        "profiled_at": datetime.now(timezone.utc).isoformat(),
        "safety": {
            "read_only_transaction": True,
            "source_database_modified": False,
            "production_access_status": "NOT_DETERMINED_BY_TOOL",
            "phi_exported": False,
        },
        "schema_revision": revisions,
        "schema_inventory": inventory,
        "primary_keys": pk_profile,
        "sequences": sequences,
        "identity": identity_profile,
        "relationships": relationships,
        "financial": financial,
        "governance_presence": governance,
        "checks": checks,
        "overall_status": overall,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Profile one explicitly selected PostgreSQL tenant database without modifying it."
    )
    parser.add_argument("--source-id", required=True, help="Operator-assigned non-PHI source label.")
    parser.add_argument("--expected-database", required=True, help="Exact PostgreSQL database name expected after connection.")
    parser.add_argument("--schema", default=DEFAULT_SCHEMA, help="Schema to inspect (default: public).")
    parser.add_argument("--output", required=True, help="Path for sanitized JSON report.")
    parser.add_argument(
        "--database-url-env",
        default="PROFILE_DATABASE_URL",
        help="Environment variable containing the read-only PostgreSQL URL.",
    )
    parser.add_argument(
        "--statement-timeout-ms",
        type=int,
        default=15000,
        help="Per-statement timeout in milliseconds (1..60000).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if not SOURCE_ID_RE.fullmatch(args.source_id):
        print("ERROR: --source-id must be 1-64 safe non-PHI characters.", file=sys.stderr)
        return 2
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", args.schema):
        print("ERROR: --schema must be a simple PostgreSQL identifier.", file=sys.stderr)
        return 2
    if not args.expected_database or len(args.expected_database) > 63:
        print("ERROR: --expected-database must be a valid PostgreSQL database name.", file=sys.stderr)
        return 2
    if not 1 <= args.statement_timeout_ms <= MAX_TIMEOUT_MS:
        print("ERROR: --statement-timeout-ms must be between 1 and 60000.", file=sys.stderr)
        return 2

    database_url = os.getenv(args.database_url_env)
    if not database_url:
        print(f"ERROR: environment variable {args.database_url_env} is not set.", file=sys.stderr)
        return 2
    try:
        parsed_url = make_url(database_url)
        if not parsed_url.drivername.startswith("postgresql"):
            raise ProfileError("Only PostgreSQL connection URLs are supported.")
        engine = create_engine(parsed_url, pool_pre_ping=False, pool_size=1, max_overflow=0)
        try:
            with engine.connect() as connection:
                transaction = connection.begin()
                try:
                    report = profile_connection(
                        connection,
                        source_id=args.source_id,
                        expected_database=args.expected_database,
                        schema=args.schema,
                        statement_timeout_ms=args.statement_timeout_ms,
                    )
                    transaction.rollback()
                except Exception:
                    transaction.rollback()
                    raise
        finally:
            engine.dispose()

        output_path = Path(args.output).expanduser()
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(
            json.dumps(report, indent=2, sort_keys=True, default=str) + "\n",
            encoding="utf-8",
        )
        print(
            json.dumps(
                {
                    "status": report["overall_status"],
                    "source_id": args.source_id,
                    "database_name": args.expected_database,
                    "output": str(output_path),
                    "checks": len(report["checks"]),
                }
            )
        )
        return 0 if report["overall_status"] in {"PASS", "WARNING"} else 1
    except ProfileError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except SQLAlchemyError:
        print(
            "ERROR: database profiling failed. Verify the read-only role, database identity, schema access, and statement timeout; connection details were not logged.",
            file=sys.stderr,
        )
        return 2
    except OSError:
        print("ERROR: report output could not be written.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
