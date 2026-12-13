import json, os, tempfile, unittest
from pathlib import Path
from backend.scripts.compare_tenant_collisions import (
    AssessmentError, compare_token_sets, comparison_token, load_attestation,
    load_secret, normalize_identifier, validate_identifier_config,
)

class NormalizationTests(unittest.TestCase):
    def test_mrn_case_and_separators(self):
        self.assertEqual(normalize_identifier("mrn"," AB- 001 "),"ab001")
    def test_phone_format(self):
        self.assertEqual(normalize_identifier("phone","+91 (98765) 43210"),"+919876543210")
    def test_empty_values(self):
        self.assertIsNone(normalize_identifier("abha","  "))
        self.assertIsNone(normalize_identifier("abha",None))
    def test_token_stable_in_batch(self):
        args=(b"x"*32,"batch-1","mrn","branch-a","mrn-1")
        self.assertEqual(comparison_token(*args),comparison_token(*args))
    def test_domain_separation(self):
        base=(b"x"*32,"batch-1","mrn","branch-a","mrn-1")
        token=comparison_token(*base)
        for args in [(b"x"*32,"batch-2","mrn","branch-a","mrn-1"),
                     (b"x"*32,"batch-1","abha","branch-a","mrn-1"),
                     (b"x"*32,"batch-1","mrn","branch-b","mrn-1")]:
            self.assertNotEqual(token,comparison_token(*args))
    def test_short_secret_rejected(self):
        with self.assertRaises(AssessmentError):
            comparison_token(b"short","batch","mrn","branch","value")

class ComparisonTests(unittest.TestCase):
    def test_aggregate_counts_only(self):
        got=compare_token_sets({"mrn":{"a","b"}},{"mrn":{"b","c"}})
        self.assertEqual(got["mrn"],{"source_a_distinct":2,"source_b_distinct":2,
          "overlap_distinct":1,"source_a_only":1,"source_b_only":1})
        self.assertNotIn('"a"',json.dumps(got))
    def test_sql_identifiers_validated(self):
        with self.assertRaises(AssessmentError):
            validate_identifier_config({"type":"mrn","table":"patients; DROP TABLE users","column":"mrn"})

class GovernanceTests(unittest.TestCase):
    def test_attestation_must_be_verified_and_match_aliases(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"attestation.json"
            data={"ownership_verified":True,"clinic_id":"clinic-test","attestation_id":"ATT-001",
              "approved_by":"migration-owner","evidence_reference":"internal-record-001",
              "source_aliases":["branch-a","branch-b"]}
            p.write_text(json.dumps(data))
            self.assertEqual(load_attestation(p,"branch-a","branch-b")["clinic_id"],"clinic-test")
            with self.assertRaises(AssessmentError): load_attestation(p,"branch-a","other")
            data["ownership_verified"]=False; p.write_text(json.dumps(data))
            with self.assertRaises(AssessmentError): load_attestation(p,"branch-a","branch-b")
    def test_secret_permissions(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"secret"; p.write_bytes(b"s"*32); os.chmod(p,0o644)
            with self.assertRaises(AssessmentError): load_secret(p)
            os.chmod(p,0o600); self.assertEqual(len(load_secret(p)),32)

class PostgreSQLSyntheticIntegrationTests(unittest.TestCase):
    @unittest.skipUnless(
        os.getenv("RUN_POSTGRES17_INTEGRATION") == "1" and os.getenv("POSTGRES17_TEST_URL"),
        "requires disposable PostgreSQL 17 integration service",
    )
    def test_two_database_comparison_and_write_privilege_rejection(self):
        import uuid
        import psycopg2
        from psycopg2 import sql
        from sqlalchemy.engine import make_url
        from types import SimpleNamespace
        from backend.scripts.compare_tenant_collisions import _connect, run

        admin_url = make_url(os.environ["POSTGRES17_TEST_URL"])
        admin = dict(host=admin_url.host, port=admin_url.port or 5432,
                     user=admin_url.username, password=admin_url.password)
        suffix = uuid.uuid4().hex[:10]
        role = "cca_reader_" + suffix
        db_a, db_b = "cca_a_" + suffix, "cca_b_" + suffix
        password = uuid.uuid4().hex + "Aa9!"
        created_dbs = []
        role_created = False

        def admin_connect(database="postgres"):
            return psycopg2.connect(**admin, dbname=database)

        try:
            root = admin_connect()
            root.autocommit = True
            with root.cursor() as cur:
                cur.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                    sql.Identifier(role), sql.Literal(password)))
                role_created = True
                for db, branch_code in ((db_a, "branch-a"), (db_b, "branch-b")):
                    cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(db)))
                    created_dbs.append(db)
                    cur.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
                        sql.Identifier(db), sql.Identifier(role)))
                    target = admin_connect(db)
                    target.autocommit = True
                    with target.cursor() as tcur:
                        tcur.execute("""
                            CREATE TABLE public.synthetic_patients (
                              id integer PRIMARY KEY,
                              branch_code text NOT NULL,
                              mrn text NOT NULL,
                              abha_number text,
                              phone text
                            )
                        """)
                        tcur.execute(
                            "INSERT INTO public.synthetic_patients VALUES (%s,%s,%s,%s,%s)",
                            (1, branch_code, "MRN-100", "123456789012", "+91 98765 43210"),
                        )
                        tcur.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(sql.Identifier(role)))
                        tcur.execute(sql.SQL("GRANT SELECT ON public.synthetic_patients TO {}").format(sql.Identifier(role)))
                    target.close()
            root.close()

            dsn_a = f"host={admin_url.host} port={admin_url.port or 5432} dbname={db_a} user={role} password={password}"
            dsn_b = f"host={admin_url.host} port={admin_url.port or 5432} dbname={db_b} user={role} password={password}"
            with tempfile.TemporaryDirectory() as temp:
                base = Path(temp)
                mapping = base / "mapping.json"
                mapping.write_text(json.dumps({"mappings": [
                    {"type":"mrn","table":"synthetic_patients","column":"mrn","scope_column":"branch_code"},
                    {"type":"abha","table":"synthetic_patients","column":"abha_number","scope_default":"clinic"},
                    {"type":"phone","table":"synthetic_patients","column":"phone","scope_default":"clinic"},
                ]}))
                attestation = base / "attestation.json"
                attestation.write_text(json.dumps({
                    "ownership_verified": True, "clinic_id": "synthetic-clinic",
                    "attestation_id": "synthetic-attestation", "approved_by": "CI synthetic test",
                    "evidence_reference": "synthetic-only", "source_aliases": ["branch-a", "branch-b"]
                }))
                secret_file = base / "secret"
                secret_file.write_bytes(b"synthetic-test-secret-material-32bytes-minimum")
                os.chmod(secret_file, 0o600)
                output = base / "report.json"
                os.environ["CCA_TEST_SOURCE_A"] = dsn_a
                os.environ["CCA_TEST_SOURCE_B"] = dsn_b
                try:
                    report = run(SimpleNamespace(
                        source_a_alias="branch-a", source_b_alias="branch-b",
                        source_a_dsn_env="CCA_TEST_SOURCE_A", source_b_dsn_env="CCA_TEST_SOURCE_B",
                        batch_id="synthetic-ci-batch", mapping=mapping,
                        ownership_attestation=attestation, secret_file=secret_file, output=output
                    ))
                finally:
                    os.environ.pop("CCA_TEST_SOURCE_A", None)
                    os.environ.pop("CCA_TEST_SOURCE_B", None)

                self.assertEqual(report["comparison"]["mrn"]["overlap_distinct"], 0)
                self.assertEqual(report["comparison"]["abha"]["overlap_distinct"], 1)
                self.assertEqual(report["comparison"]["phone"]["overlap_distinct"], 1)
                serialized = output.read_text()
                self.assertNotIn("MRN-100", serialized)
                self.assertNotIn("123456789012", serialized)
                self.assertNotIn("+91 98765 43210", serialized)

            # A read-only role is accepted; granting INSERT must make it fail closed.
            root = admin_connect(db_a)
            root.autocommit = True
            with root.cursor() as cur:
                cur.execute(sql.SQL("GRANT INSERT ON public.synthetic_patients TO {}").format(sql.Identifier(role)))
            root.close()
            with self.assertRaisesRegex(AssessmentError, "write privilege"):
                _connect(dsn_a)

        finally:
            try:
                root = admin_connect()
                root.autocommit = True
                with root.cursor() as cur:
                    for db in created_dbs:
                        cur.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(db)))
                    if role_created:
                        cur.execute(sql.SQL("DROP ROLE IF EXISTS {}").format(sql.Identifier(role)))
                root.close()
            except Exception:
                pass



if __name__ == "__main__":
    unittest.main()
