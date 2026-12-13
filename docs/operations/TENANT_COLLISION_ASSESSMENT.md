# Privacy-Preserving Tenant Collision Assessment (CCA-01–04)

**Status:** implementation candidate; PostgreSQL 17 synthetic integration validation and independent review required. This tool does not authorize production access, data consolidation, migration, record merging, or changes to patient identity.

## Scope and governance

The utility compares exactly two operator-selected PostgreSQL databases. It requires explicit source aliases, a same-clinic ownership attestation naming those aliases and its evidence reference, an explicit identifier mapping, and a batch-specific secret file. It reads only configured columns and emits aggregate overlap counts. It never enumerates tenants or discovers databases.

The ownership attestation is an operator-supplied governance assertion; the program cannot independently prove legal or corporate ownership. A false or unsupported attestation invalidates the comparison. Do not compare sources unless common clinic ownership has been independently verified outside this tool.

## Security model

- Source DSNs are selected through named environment variables and are never printed.
- Connections use read-only transactions with bounded connect, statement and lock timeouts.
- Reject superuser and BYPASSRLS roles, database/schema CREATE, effective table-write and sequence-write privileges. Use least-privilege roles with CONNECT, schema USAGE and SELECT only.
- Secret must contain at least 32 random bytes, be outside the repository, and have owner-only file permissions (0600 or stricter).
- HMAC-SHA-256 tokens are domain-separated by tool namespace, batch ID, normalization version, identifier type and issuing scope. Tokens remain in memory and are not emitted.
- Output is aggregate-only JSON, atomically written with mode 0600. No raw values, record IDs, tokens, DSNs, SQL or clinical data are emitted.
- Execution and evidence review must be separately permissioned and audited operationally.

## Explicit identifier mapping

Use JSON with explicit table/column mappings. SQL identifiers are restricted to simple unquoted PostgreSQL identifiers; arbitrary SQL is not accepted.

```json
{
  "mappings": [
    {"type":"mrn","table":"patients","column":"mrn","scope_column":"branch_code"},
    {"type":"abha","table":"patients","column":"abha_number","scope_default":"clinic"},
    {"type":"phone","table":"patients","column":"phone","scope_default":"clinic"},
    {"type":"invoice","table":"invoices","column":"invoice_number","scope_column":"branch_code"}
  ]
}
```

Illustrative only. Confirm actual table/column names and issuing scope independently. MRN/UHID and branch-issued financial documents must include branch scope. ABHA overlap is only an identifier signal; it never authorizes access or merging. Phone is weak evidence. DICOM Study Instance UID should retain global issuing semantics.

Normalization v1 trims whitespace, case-folds selected human-readable identifiers, removes common separators for MRN/UHID, phone, medical-registration and financial document identifiers, and strips non-phone punctuation from phone values. This is a comparison convention, not a statement that every issuing authority treats the values as equivalent. Review normalization rules before real use.

## Invocation

Generate a fresh random secret outside the repository using an approved secrets manager. Do not put it in shell history. Set two environment variables containing DSNs for disposable synthetic databases:

```bash
python -m backend.scripts.compare_tenant_collisions \
  --source-a-alias synthetic-branch-a --source-b-alias synthetic-branch-b \
  --source-a-dsn-env CCA_SOURCE_A_DSN --source-b-dsn-env CCA_SOURCE_B_DSN \
  --batch-id synthetic-batch-001 --mapping /secure/mappings.json \
  --ownership-attestation /secure/ownership-attestation.json \
  --secret-file /secure/batch-secret.bin --output /secure/collision-report.json
```

Attestation JSON requires `ownership_verified: true`, `clinic_id`, `attestation_id`, `approved_by`, `evidence_reference`, and exactly the two selected `source_aliases`. This is a governance gate, not cryptographic proof of ownership.

## Interpretation and limitations

An overlap means only that two normalized values produced the same scoped HMAC token. It is not proof that records represent the same person or entity. No automatic merge, access grant, identity linkage, source update or ID remapping occurs. Distinct tokens can still represent the same person when values differ or are missing. The tool does not calculate technical primary-key collisions or full FK reconciliation; those remain separate workstreams.

Unit tests cover normalization, domain separation, aggregate counts, mapping validation, ownership gates and secret permissions. Before any real source is considered, add and pass PostgreSQL 17 integration tests using disposable databases for read-only enforcement, role restrictions, extraction, mapping correctness and absence of writes. The utility is not migration-readiness certification.
