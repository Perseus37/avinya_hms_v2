#!/usr/bin/env python3
"""Privacy-preserving, read-only comparison of two explicitly selected PostgreSQL sources."""
from __future__ import annotations
import argparse, hashlib, hmac, json, os, re, stat, sys
from collections import defaultdict
from pathlib import Path
from typing import Any

NORMALIZATION_VERSION = "cca-norm-v1"
IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

class AssessmentError(Exception):
    """Safe-to-display assessment failure."""

def normalize_identifier(kind: str, value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    if kind in {"mrn","uhid","abha","abha_address","phone","email","login","medical_registration","invoice","receipt","department_code","service_code","vendor_code"}:
        text = text.casefold()
    if kind in {"phone","medical_registration","invoice","receipt","mrn","uhid"}:
        text = re.sub(r"[\\s()./-]+", "", text)
    if kind == "phone":
        text = re.sub(r"[^+0-9]", "", text)
    return text or None

def comparison_token(secret: bytes, batch_id: str, identifier_type: str, issuing_scope: str, normalized_value: str) -> str:
    if len(secret) < 32:
        raise AssessmentError("The comparison secret must contain at least 32 bytes.")
    fields = ("avinya-cca", batch_id, NORMALIZATION_VERSION, identifier_type, issuing_scope, normalized_value)
    return hmac.new(secret, "\\x1f".join(fields).encode("utf-8"), hashlib.sha256).hexdigest()

def validate_identifier_config(item: dict[str, Any]) -> None:
    if any(not isinstance(item.get(k), str) or not item[k] for k in ("type","table","column")):
        raise AssessmentError("Each identifier mapping requires type, table and column.")
    for key in ("table","column","scope_column"):
        value = item.get(key)
        if value is not None and (not isinstance(value,str) or not IDENTIFIER_RE.fullmatch(value)):
            raise AssessmentError("Identifier mapping contains an invalid SQL identifier.")
    if not isinstance(item.get("scope_default","unspecified"),str):
        raise AssessmentError("Identifier mapping scope_default must be text.")

def load_attestation(path: Path, alias_a: str, alias_b: str) -> dict[str, Any]:
    try: data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc: raise AssessmentError("Unable to read ownership attestation.") from exc
    if not isinstance(data,dict) or data.get("ownership_verified") is not True:
        raise AssessmentError("Cross-source comparison requires verified same-clinic ownership attestation.")
    if not all(data.get(k) for k in ("clinic_id","attestation_id","approved_by","evidence_reference")):
        raise AssessmentError("Ownership attestation is missing required provenance fields.")
    if set(data.get("source_aliases",[])) != {alias_a,alias_b}:
        raise AssessmentError("Ownership attestation source aliases do not match the selected sources.")
    return data

def load_secret(path: Path) -> bytes:
    try:
        info=path.stat()
        if stat.S_IMODE(info.st_mode) & 0o077:
            raise AssessmentError("Secret file permissions must be 0600 or stricter.")
        secret=path.read_bytes()
    except AssessmentError: raise
    except Exception as exc: raise AssessmentError("Unable to read comparison secret.") from exc
    if len(secret)<32: raise AssessmentError("The comparison secret must contain at least 32 bytes.")
    return secret

def _connect(dsn: str):
    try:
        import psycopg2
        conn=psycopg2.connect(dsn,connect_timeout=5,application_name="avinya-cca-readonly")
        conn.set_session(readonly=True,autocommit=False)
        cur=conn.cursor()
        cur.execute("SET LOCAL statement_timeout = '30s'")
        cur.execute("SET LOCAL lock_timeout = '5s'")
        cur.execute("SELECT current_database(), rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user")
        row=cur.fetchone()
        if not row or row[1] or row[2]:
            conn.rollback(); conn.close()
            raise AssessmentError("Source role must not be superuser or BYPASSRLS.")
        checks=[
          ("SELECT has_database_privilege(current_user,current_database(),'CREATE')","database CREATE"),
          ("""SELECT EXISTS (SELECT 1 FROM information_schema.schemata s
             WHERE s.schema_name NOT IN ('pg_catalog','information_schema')
             AND has_schema_privilege(current_user,s.schema_name,'CREATE'))""","schema CREATE"),
          ("""SELECT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
             WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND c.relkind IN ('r','p','v','m','f')
             AND (has_table_privilege(current_user,c.oid,'INSERT') OR has_table_privilege(current_user,c.oid,'UPDATE')
             OR has_table_privilege(current_user,c.oid,'DELETE') OR has_table_privilege(current_user,c.oid,'TRUNCATE')
             OR has_table_privilege(current_user,c.oid,'TRIGGER')))""","table write"),
          ("""SELECT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
             WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND c.relkind='S'
             AND (has_sequence_privilege(current_user,c.oid,'USAGE') OR has_sequence_privilege(current_user,c.oid,'UPDATE')))""","sequence write")
        ]
        for sql,label in checks:
            cur.execute(sql)
            if cur.fetchone()[0]:
                conn.rollback(); conn.close()
                raise AssessmentError(f"Source role has effective {label} privilege; use a restricted read-only role.")
        return conn
    except AssessmentError: raise
    except Exception as exc: raise AssessmentError("Unable to establish a safe read-only source connection.") from exc

def _read_tokens(conn: Any, mappings: list[dict[str,Any]], secret: bytes, batch_id: str) -> dict[str,set[str]]:
    result: dict[str,set[str]]=defaultdict(set); cur=conn.cursor()
    for item in mappings:
        validate_identifier_config(item)
        scope_col=item.get("scope_column")
        scope_expr=f'"{scope_col}"' if scope_col else "%s"
        sql=f'SELECT "{item["column"]}", {scope_expr} FROM "{item["table"]}"'
        try:
            if scope_col: cur.execute(sql)
            else: cur.execute(sql,(item.get("scope_default","unspecified"),))
            while True:
                rows=cur.fetchmany(1000)
                if not rows: break
                for value,scope in rows:
                    normalized=normalize_identifier(item["type"],value)
                    if normalized is not None:
                        scope_text=str(scope).strip() if scope is not None else "unspecified"
                        result[item["type"]].add(comparison_token(secret,batch_id,item["type"],scope_text,normalized))
        except Exception as exc:
            raise AssessmentError("A configured identifier mapping could not be read; verify schema and read grants.") from exc
    return result

def compare_token_sets(source_a: dict[str,set[str]], source_b: dict[str,set[str]]) -> dict[str,dict[str,int]]:
    report={}
    for kind in sorted(set(source_a)|set(source_b)):
        left,right=source_a.get(kind,set()),source_b.get(kind,set())
        report[kind]={"source_a_distinct":len(left),"source_b_distinct":len(right),
          "overlap_distinct":len(left&right),"source_a_only":len(left-right),"source_b_only":len(right-left)}
    return report

def build_parser():
    p=argparse.ArgumentParser(description="Compare two explicitly selected PostgreSQL sources using batch-scoped HMAC tokens.")
    p.add_argument("--source-a-alias",required=True); p.add_argument("--source-b-alias",required=True)
    p.add_argument("--source-a-dsn-env",required=True); p.add_argument("--source-b-dsn-env",required=True)
    p.add_argument("--batch-id",required=True); p.add_argument("--mapping",required=True,type=Path)
    p.add_argument("--ownership-attestation",required=True,type=Path); p.add_argument("--secret-file",required=True,type=Path)
    p.add_argument("--output",required=True,type=Path)
    return p

def run(args):
    if args.source_a_alias==args.source_b_alias: raise AssessmentError("Source aliases must be distinct.")
    att=load_attestation(args.ownership_attestation,args.source_a_alias,args.source_b_alias)
    secret=load_secret(args.secret_file)
    try: doc=json.loads(args.mapping.read_text(encoding="utf-8"))
    except Exception as exc: raise AssessmentError("Unable to read identifier mapping configuration.") from exc
    mappings=doc.get("mappings") if isinstance(doc,dict) else None
    if not isinstance(mappings,list) or not mappings: raise AssessmentError("Mapping configuration must contain a non-empty mappings list.")
    for item in mappings: validate_identifier_config(item)
    dsn_a=os.environ.get(args.source_a_dsn_env); dsn_b=os.environ.get(args.source_b_dsn_env)
    if not dsn_a or not dsn_b: raise AssessmentError("A selected source DSN environment variable is missing.")
    ca=_connect(dsn_a)
    try:
        cb=_connect(dsn_b)
        try:
            ta=_read_tokens(ca,mappings,secret,args.batch_id); tb=_read_tokens(cb,mappings,secret,args.batch_id)
            report={"report_version":1,"tool":"avinya-tenant-collision-assessment","batch_id":args.batch_id,
              "normalization_version":NORMALIZATION_VERSION,"source_aliases":[args.source_a_alias,args.source_b_alias],
              "clinic_attestation":{k:att[k] for k in ("clinic_id","attestation_id","approved_by","evidence_reference")},
              "comparison":compare_token_sets(ta,tb),
              "limitations":["Overlap is an identifier collision signal, not proof of person identity.",
                "No record is merged or changed.","Only explicitly mapped identifiers and selected sources are covered.",
                "This report does not establish migration readiness or legal ownership."]}
            ca.rollback(); cb.rollback()
        finally: cb.close()
    finally:
        ca.rollback(); ca.close()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    tmp=args.output.with_suffix(args.output.suffix+".tmp")
    tmp.write_text(json.dumps(report,indent=2,sort_keys=True)+"\\n",encoding="utf-8")
    os.chmod(tmp,0o600); tmp.replace(args.output)
    return report

def main(argv=None):
    args=build_parser().parse_args(argv)
    try: report=run(args)
    except AssessmentError as exc:
        print(f"assessment failed: {exc}",file=sys.stderr); return 2
    print(json.dumps({"status":"complete","identifier_types":len(report["comparison"]),"report":str(args.output)},sort_keys=True))
    return 0

if __name__=="__main__": raise SystemExit(main())
