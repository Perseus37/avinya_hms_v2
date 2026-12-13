from sqlalchemy import Column, Integer, MetaData, String, Table, create_engine

from backend.scripts.profile_tenant_migration import (
    SOURCE_ID_RE,
    _duplicate_groups,
    _missing_count,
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
