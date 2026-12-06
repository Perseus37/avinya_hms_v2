# Architecture Diagrams

**Version:** 1.1.0. These Mermaid diagrams are version-controlled source diagrams. They describe intended boundaries, not proof that current implementation satisfies them. Update diagrams in the same PR as architecture changes.

## System context
~~~mermaid
flowchart TB
  subgraph Users["Hospital users"]
    R[Reception]
    C[Clinicians and nurses]
    L[Laboratory staff]
    P[Pharmacy staff]
    F[Billing and finance]
    A[Hospital administrators]
  end
  subgraph App["Avinya HMS"]
    UI[React web application]
    API[FastAPI modular monolith]
    CP[Control plane]
    AUTH[Identity and authorization]
    AUDIT[Audit and privacy services]
    JOBS[Background workers]
  end
  subgraph DBs["Persistence boundaries"]
    CPDB[(Control-plane PostgreSQL)]
    TDBA[(Tenant A database)]
    TDBN[(Tenant N database)]
  end
  EXT[Approved external integrations]
  Users --> UI --> API
  API --> AUTH
  API --> AUDIT
  API --> CP --> CPDB
  API --> TDBA
  API --> TDBN
  JOBS --> API
  API <--> EXT
~~~

## Tenant and branch isolation
~~~mermaid
flowchart TB
  REQ[Authenticated request or job]
  RESOLVE[Trusted tenant resolution]
  CHECK[Authorize actor, role, purpose and branch]
  ROUTE[Resolve tenant workload identity]
  DB[(Selected tenant database)]
  DENY[Reject and audit denial]
  BRANCH[Apply branch data rules]
  RESULT[Return minimum necessary result]
  REQ --> RESOLVE --> CHECK
  CHECK -->|Denied or ambiguous| DENY
  CHECK -->|Authorized| ROUTE --> DB --> BRANCH --> RESULT
  IMPORT[Explicit patient IMPORT/PULL]
  PROV[Record source, actor, purpose, time and lineage]
  IMPORT --> CHECK
  IMPORT --> PROV
~~~

## Change and release flow
~~~mermaid
flowchart LR
  TASK[Approved task and acceptance criteria]
  PLAN[Agent plan and file ownership]
  BRANCH[Isolated branch/worktree]
  CODE[Implementation and regression tests]
  PR[Draft pull request]
  REVIEW[Human and specialist review]
  CI[CI and release-gate evidence]
  ACCEPT[Product owner accepts]
  RELEASE[Explicitly authorized release]
  TASK --> PLAN --> BRANCH --> CODE --> PR --> REVIEW --> CI --> ACCEPT --> RELEASE
  REVIEW -->|Changes required| CODE
  CI -->|Failure| CODE
~~~

## First-pilot workflow overview
~~~mermaid
flowchart TD
  REG[Patient registration and identity]
  OPD[OPD queue and consultation]
  IPD[IPD admission and bed/ADT]
  ORD[Diagnostic and medication orders]
  LAB[Sample, result entry and verification]
  ALERT[Critical result alert, acknowledgement and escalation]
  PHARM[Dispense, inventory and administration]
  BILL[Billing, payments and refunds]
  CLOSE[Discharge or encounter closure]
  AUDIT[Audit, privacy and provenance]
  REG --> OPD
  REG --> IPD
  OPD --> ORD
  IPD --> ORD
  ORD --> LAB --> ALERT
  ORD --> PHARM
  OPD --> BILL
  IPD --> BILL
  PHARM --> BILL --> CLOSE
  REG -.-> AUDIT
  OPD -.-> AUDIT
  IPD -.-> AUDIT
  LAB -.-> AUDIT
  PHARM -.-> AUDIT
  BILL -.-> AUDIT
~~~

## Shared pricing and tariff evaluation
~~~mermaid
flowchart TD
  CTX[Trusted tenant, branch, service and patient context]
  TIME[Resolve configured pricing timestamp and tenant timezone]
  POLICY[Load published tariff and pricing policy versions]
  MATCH[Match service, scope, eligibility, calendar and time-window rules]
  PRIORITY[Apply scope specificity and configured priority]
  CONFLICT{One unambiguous eligible rule?}
  ERROR[Reject quote and report configuration conflict]
  MODE{Selection mode}
  AUTO[Use automatic selection]
  MANUAL[Show eligible choices to authorized staff]
  OVERRIDE[Record authorized override and reason]
  DISCOUNT[Evaluate concession and approval policy]
  TAX[Apply tax classification and rounding policy]
  QUOTE[Return explained itemized quote]
  COMMIT[Revalidate and persist immutable price snapshot]
  GATE[Evaluate payment policy against exact obligation]
  CTX --> TIME --> POLICY --> MATCH --> PRIORITY --> CONFLICT
  CONFLICT -->|No| ERROR
  CONFLICT -->|Yes| MODE
  MODE -->|Automatic only| AUTO
  MODE -->|Manual| MANUAL
  MODE -->|Automatic with override| AUTO
  MANUAL --> DISCOUNT
  AUTO -->|Automatic only| DISCOUNT
  AUTO -->|Override mode| OVERRIDE
  OVERRIDE --> DISCOUNT
  DISCOUNT --> TAX --> QUOTE --> COMMIT --> GATE
~~~

## Pricing policy and financial history boundaries
~~~mermaid
flowchart LR
  subgraph Admin["Tenant administration"] 
    CONFIG[Draft tariff and concession configuration]
    APPROVE[Authorized review and publication]
    VERSION[Immutable published policy versions]
    CONFIG --> APPROVE --> VERSION
  end
  subgraph Pricing["Shared pricing domain"] 
    EVAL[Deterministic rule evaluator]
    QUOTE[Quote and explanation]
    SNAP[Immutable price snapshot]
    VERSION --> EVAL --> QUOTE --> SNAP
  end
  subgraph Consumers["Workflow and finance domains"] 
    OPD[OPD and encounters]
    LAB[Diagnostics and laboratory]
    IPD[IPD and procedures]
    PHARM[Pharmacy]
    BILL[Invoices, payments, refunds and reconciliation]
  end
  OPD --> EVAL
  LAB --> EVAL
  IPD --> EVAL
  PHARM --> EVAL
  SNAP --> BILL
  BILL --> GATE[Exact-obligation payment decision]
~~~
