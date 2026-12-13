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

if __name__=="__main__": unittest.main()
