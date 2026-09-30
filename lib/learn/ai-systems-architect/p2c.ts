import type { Module } from "../model";

export const modules2c: Module[] = [
  {
    id: "2.6",
    title: "Data Quality, Lineage & Governance",
    weeks: "Weeks 16–17",
    deliverable:
      "A governance and deletion-propagation plan for the CRM company: quality tests and monitors per critical dataset, column-level lineage for personal data, a classification and access policy, an erasure runbook that reaches every copy (including features, vectors and backups), and an ownership model with named stewards.",
    summary:
      "Contracts and layers (modules 2.1 and 2.2) describe how data should behave; this module is about running it once it doesn't. It covers how you notice bad data (tests and observability), how you know where data went (lineage and catalogues), who may see what (classification and access control), how a deletion reaches every copy, and who is accountable for all of it.\n\nAn architect cares because AI systems multiply copies: one customer record becomes a warehouse row, a feature vector, a dozen RAG chunks, an agent memory and a line in an LLM trace. The central trade-off is control against speed: every check, policy and approval slows delivery, so the aim is automated governance on the few things that matter rather than manual review of everything.",
    topics: [
      {
        title: "Quality Tests & Observability",
        summary:
          "Quality tests are assertions you write about data you understand: this key is unique, this amount is never negative. Observability monitors the data you didn't think to test, learning normal freshness, volume, schema and distributions from history and alerting on deviations, then using lineage to find the cause and the blast radius.\n\nYou need both. Tests catch known failure modes precisely but only those; monitors catch surprises but produce false alarms that teams learn to ignore if thresholds aren't tuned and owned.",
        items: [
          {
            t: "Tests vs monitors",
            d: "Tests encode known expectations and fail deterministically (dbt tests, Great Expectations, Soda checks). Monitors compare today with learned baselines and flag anomalies nobody wrote a rule for.",
            sub: [
              "Tests: uniqueness, not-null, accepted values, referential integrity, row-level business rules",
              "Monitors: a table that usually gets 40,000 rows a day got 4,000; a null rate jumped from 1% to 30%",
              "Ownership: every test and monitor needs an owner who receives the alert, or it becomes noise",
            ],
          },
          {
            t: "The five pillars",
            d: "A common framing of data observability (from Monte Carlo) watches five signals per dataset.",
            sub: [
              "Freshness: how long since the table was last updated, against its SLA",
              "Volume: row counts and bytes per load or partition, which catches half-loaded days",
              "Schema: added, removed, renamed or retyped columns",
              "Distribution: null rates, ranges, cardinality and category mix, sometimes called the quality pillar",
              "Lineage: which upstream assets feed this one and which downstream assets it breaks",
            ],
          },
          {
            t: "Write-audit-publish",
            d: "Write new data to a staging location, run tests on it, and only then make it visible to consumers. Bad data is caught before a dashboard, feature table or RAG index reads it, at the cost of latency and extra storage.",
            sub: [
              "Implementations: a staging schema swapped in on success, Iceberg branches, or dbt build, which skips downstream models when an upstream test fails",
              "Severity: decide which failures block publishing (duplicate primary keys) and which only warn (a slightly late load)",
            ],
          },
          {
            t: "Circuit breakers for AI",
            d: "Downstream AI jobs should refuse to consume data that failed its checks: pause feature materialisation, re-embedding or model retraining rather than propagate a bad load into predictions and answers.",
          },
          {
            t: "Data incident management",
            d: "Treat broken data like a service outage: an alert routed to the owner, a severity, a status page or channel for consumers, a fix, a backfill and a short post-incident review.",
            sub: [
              "Metrics: time to detect, time to resolve, and the number of incidents found by consumers before the data team",
            ],
          },
        ],
      },
      {
        title: "Lineage & Catalogues",
        summary:
          "Lineage is the graph of how data flows between datasets, jobs and columns. A catalogue is the searchable inventory of those datasets with their owners, descriptions, classifications, quality status and usage. Together they answer \"where did this come from, what breaks if I change it, and where did this person's data end up?\"\n\nTable-level lineage is easy to collect but too coarse for privacy and impact questions; column-level lineage is what those need, and it is harder to get complete.",
        items: [
          {
            t: "Column-level lineage",
            d: "Records which input columns each output column is derived from, and how. It lets you follow a single field such as contact email from Salesforce into every table, feature and chunk that contains it.",
            sub: [
              "Direct: the output value is computed from the input (a copy, a transformation, an aggregation)",
              "Indirect: the input affects the output without appearing in it, through a join key, filter, group by or sort",
              "Uses: impact analysis before a schema change, root-cause analysis after an incident, and finding every copy of a personal field",
            ],
          },
          {
            t: "OpenLineage",
            d: "An open standard (an LF AI & Data project) for lineage events. Jobs emit run events naming their inputs and outputs, with optional facets such as schema and column lineage; Marquez is the reference backend, and integrations exist for Airflow, Spark, dbt and Flink.",
            example: `{
  "eventType": "COMPLETE",
  "job": { "namespace": "dbt", "name": "silver.contacts" },
  "inputs": [{ "namespace": "snowflake", "name": "raw.sf_contacts" }],
  "outputs": [{
    "namespace": "snowflake", "name": "silver.contacts",
    "facets": { "columnLineage": { "fields": {
      "email_normalised": { "inputFields": [{
        "namespace": "snowflake", "name": "raw.sf_contacts",
        "field": "Email",
        "transformations": [{ "type": "DIRECT",
                              "subtype": "TRANSFORMATION" }]
      }]}
    }}}
  }]
}`,
          },
          {
            t: "How lineage is collected",
            d: "No single method sees everything, so most platforms combine them and treat gaps as known unknowns.",
            sub: [
              "SQL parsing: parse model SQL or the warehouse query log; good coverage for SQL, weak on dynamic SQL and UDFs",
              "Runtime instrumentation: the engine or orchestrator emits events as jobs run (the OpenLineage Spark and Airflow integrations)",
              "Declared: engineers state lineage for Python jobs, notebooks and external tools; accurate only while someone maintains it",
            ],
          },
          {
            t: "Catalogue metadata",
            d: "A useful catalogue holds several kinds of metadata about each asset, harvested automatically where possible.",
            sub: [
              "Technical: schemas, types, partitions, storage location",
              "Business: descriptions, glossary terms, owner, domain, contract link",
              "Operational: freshness, last run, test results, incidents",
              "Usage: who queries it and how often, which shows what is safe to deprecate",
              "Examples: DataHub and OpenMetadata (open source), Unity Catalog, Google Dataplex, AWS Glue Data Catalog",
            ],
          },
          {
            t: "Catalogues as AI context",
            d: "Text-to-SQL and data agents choose tables and columns from catalogue descriptions and glossary terms, so a stale or empty catalogue produces wrong but plausible queries. Treat descriptions of AI-facing datasets as part of the product.",
          },
        ],
      },
      {
        title: "Classification & Access Control",
        summary:
          "At enterprise scale nobody can hand-label thousands of tables, so classification becomes a pipeline: scanners propose labels, stewards confirm them, and lineage carries them into derived data. Access control then reads those labels, so policy is written once per class of data rather than once per table.\n\nThe trade-off is precision against friction. Coarse roles are easy to run but over-grant; fine-grained attribute rules are precise but hard to reason about and debug when a query returns fewer rows than expected.",
        items: [
          {
            t: "Classification at scale",
            d: "Scan column names, samples and statistics to propose sensitivity tags, then have a steward confirm them. Rescan on schema change, because a new column is the usual way PII slips in.",
            sub: [
              "Detectors: patterns with checksums (card numbers pass the Luhn check), dictionaries, and ML entity recognition for names and addresses",
              "Tools: AWS Macie, Google Sensitive Data Protection, Microsoft Purview, and open-source Microsoft Presidio",
              "Propagation: push tags along column lineage, so a derived column inherits PII unless a transform (hashing, aggregation) is declared to remove it",
            ],
          },
          {
            t: "RBAC and ABAC",
            d: "Role-based access control grants permissions to roles (sales_rep, finance_analyst); attribute-based access control evaluates attributes of the user, the data and the context (region, sensitivity tag, purpose) against policies at query time.",
            sub: [
              "RBAC: simple to audit, but roles multiply as every exception becomes a new role",
              "ABAC: one policy such as \"PII only for users in the same region with a support purpose\" replaces many roles; harder to test and explain",
              "In practice: roles for coarse access, tag-based policies for sensitive columns and rows",
            ],
          },
          {
            t: "Row- and column-level security",
            d: "Row-level security filters which rows a user sees (a rep sees only accounts they own); column-level security hides or masks specific columns. Both are enforced by the engine, so every tool and agent querying the table gets the same rules.",
            example: `-- PostgreSQL: reps see only their own accounts
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY rep_owns_account ON accounts
  FOR SELECT
  USING (owner_id = current_setting('app.user_id')::uuid);

-- Caveats: superusers and BYPASSRLS roles skip policies;
-- table owners do too unless FORCE ROW LEVEL SECURITY is set.
-- With no policy at all, RLS denies every row.`,
          },
          {
            t: "Masking and pseudonymisation",
            d: "Reduce what a reader sees instead of denying the whole column.",
            sub: [
              "Dynamic masking: the engine returns j***@acme.com or NULL depending on who asks; the stored data is unchanged (Snowflake, BigQuery and Databricks all offer policy-based masking)",
              "Static masking: a copy with values replaced, for development and test environments",
              "Tokenisation and hashing: consistent tokens keep joins working; under the GDPR this is pseudonymisation and the data is still personal data",
              "Aggregation thresholds: only release counts above a minimum group size, so individuals can't be singled out",
            ],
          },
          {
            t: "AI callers and identity",
            d: "An agent or RAG service querying with one powerful service account bypasses every row and column rule. Pass the end user's identity through (on-behalf-of tokens, session context for RLS) so the data layer enforces what that user may see.",
            sub: [
              "Connection pools: session settings such as app.user_id leak between requests unless set per transaction and reset",
              "Audit: log the user, the agent and the tool call together, so an access can be attributed to a person",
            ],
          },
        ],
      },
      {
        title: "Deletion Propagation",
        summary:
          "Module 2.2 showed why erasure conflicts with immutable raw data. Operating it is a workflow: take a request, verify identity, resolve every id the person has across systems, use lineage to find every copy, delete or suppress in each, verify, and record what was done and what was lawfully retained.\n\nThe hard parts are the copies nobody designed for deletion: vector indexes, feature stores, training snapshots, LLM traces and backups. This is orientation, not legal advice; the rules differ by jurisdiction and need your legal team.",
        items: [
          {
            t: "Erasure and its limits",
            d: "Under GDPR Article 17 a person can ask for their data to be erased, and you must respond without undue delay and within one month (extendable by two months for complex cases). The right is not absolute.",
            sub: [
              "Exceptions (Article 17(3)): freedom of expression, a legal obligation to keep the data, public interest and public health, archiving and research where erasure would seriously impair it, and legal claims",
              "CRM examples: invoices kept for statutory tax retention, and records under a legal hold, stay; marketing profiles, product analytics and support transcripts usually go",
              "Recipients: tell each processor or third party you disclosed the data to, unless that is impossible or disproportionate (Article 19)",
            ],
          },
          {
            t: "The deletion workflow",
            d: "Make erasure a tracked job with a state per system, not an email to the data team.",
            example: `request received  -> verify identity
resolve subject   -> golden id + every source id (Salesforce,
                     HubSpot, Stripe, Zendesk, product user id)
plan              -> lineage query: every dataset, feature,
                     index and log holding these ids
check exceptions  -> legal hold? statutory retention? mark retained
execute           -> delete / anonymise per system, in dependency
                     order (sources and raw first, then derived)
verify            -> re-query every system for the ids; expect zero
record            -> log what was deleted, kept and why (no PII)`,
          },
          {
            t: "Deleting from AI stores",
            d: "Each AI-facing store needs a deletion path designed in, keyed by the subject's ids stored as metadata.",
            sub: [
              "Feature store: delete from the offline source first, then purge the online store, or the next materialisation writes the features back",
              "Vector index: delete chunks by subject or document id; many indexes only mark vectors deleted until compaction, and stores without delete-by-metadata need your own id-to-chunk map",
              "Training data and models: remove the subject from snapshots and set a policy for retraining; removing what a model learned (machine unlearning) is not yet reliable, and the EDPB's Opinion 28/2024 says models trained on personal data are not automatically anonymous",
              "Logs and caches: LLM traces, prompt logs, evaluation sets and semantic caches often hold raw text and are easy to forget",
            ],
          },
          {
            t: "Backups and replays",
            d: "Backups usually can't be edited record by record. The ICO accepts putting backup data \"beyond use\" until it expires on the normal cycle, as long as it is not used for anything else.",
            sub: [
              "Restore safety: keep a deletion log and reapply it after any restore or raw-layer replay, or deleted people come back",
              "Suppression list: to stop re-ingestion from a source that still holds the person, keep a minimal hashed identifier; it is still personal data, so justify and document it",
            ],
          },
          {
            t: "Proving deletion",
            d: "Auditors and regulators may ask what happened to a request. Keep a record of the request, the systems reached, the time of each step and any retained data with its legal basis, without storing the deleted personal data in the record itself.",
          },
        ],
      },
      {
        title: "Governance Operating Models",
        summary:
          "Governance is who decides and who is accountable, not a tool. The main choice is how much sits with a central team and how much with business domains. Data mesh and data fabric are often presented as rivals, but they answer different questions: mesh is an organisational model for ownership, fabric is a technical layer for connecting and governing scattered data.\n\nThe trade-off is consistency against autonomy. A central team keeps definitions consistent but becomes a bottleneck; domain ownership scales but only works if global rules are automated.",
        items: [
          {
            t: "Data products",
            d: "A published dataset run like a product: a named owner, known consumers, documentation, a contract, service levels and a version. Data mesh lists the qualities it needs: discoverable, addressable, trustworthy, self-describing, interoperable and secure.",
            sub: [
              "CRM examples: customer_360 owned by RevOps, subscriptions owned by Finance Systems, support_knowledge owned by Support Operations",
            ],
          },
          {
            t: "Data mesh",
            d: "Zhamak Dehghani's model rests on four principles that only work together: domain ownership, data as a product, a self-serve data platform, and federated computational governance, where domains agree global rules and the platform enforces them as policy in code.",
            sub: [
              "Fits: large organisations with many domains, a central team that can't keep up, and domain teams able to do real data engineering",
              "Fails: when domains lack that capacity, or shared ids and definitions are left to chance",
            ],
          },
          {
            t: "Data fabric",
            d: "A technical integration layer, popularised by Gartner, that uses active metadata (lineage, usage, quality signals) to automate discovery, access and governance across existing systems, often with virtualised access. It leaves ownership as it is, which makes it easier to adopt but concentrates responsibility in the team that runs it.",
            sub: [
              "Hybrid: many organisations use mesh for ownership and fabric techniques (catalogue, active metadata, unified access) inside the self-serve platform",
            ],
          },
          {
            t: "Stewardship in practice",
            d: "Stewards are the people who keep a domain's data usable day to day: they maintain definitions, confirm classifications, triage quality alerts and approve access. Name them per data product, give them the time, and route alerts to them rather than to a shared inbox.",
          },
          {
            t: "Policy as code",
            d: "Write global rules as checks the platform runs automatically: every dataset has an owner and a classification, PII columns have a masking policy, AI-facing datasets have an allowed-use flag. Failures block deployment, the same way a failing test does.",
          },
          {
            t: "Measuring governance",
            d: "Track a few coverage and outcome numbers instead of counting policies written.",
            sub: [
              "Coverage: share of datasets with an owner, classification, contract and lineage",
              "Outcomes: data incidents per month, time to resolve, erasure requests closed within the deadline, and access requests approved within the target time",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "Tests catch what you expected; monitors catch what you didn't; you need both.",
      "Every copy is a liability: if lineage can't find it, deletion and access control can't reach it.",
      "Govern by class of data, not by table, and let the platform enforce it.",
    ],
    exercises: [
      {
        title: "Governance and deletion plan",
        d: "For the CRM company from modules 2.1 to 2.5, covering Salesforce, HubSpot, Stripe, Zendesk, the app database, the warehouse layers, the feature store, rag_chunks and the agent's LLM traces.",
        steps: [
          "Pick the ten most critical datasets and, for each, list its blocking tests, its monitors (freshness, volume, schema, distribution) and who gets the alert",
          "Map column-level lineage for contact email and phone from every source to every feature, chunk, log and backup that holds them",
          "Write the classification scheme and the access policy: roles, row rules for account ownership, masking for PII, and how the agent's queries carry the user's identity",
          "Write the erasure runbook as a tracked workflow: id resolution, systems in order, exceptions (tax records, legal hold), backups, verification and the audit record",
          "Name an owner and a steward for each data product and choose the operating model (central, mesh, hybrid) with reasons",
          "List the governance checks the platform will enforce as code and the three numbers you will report monthly",
        ],
      },
      {
        title: "Trace a column with OpenLineage",
        d: "Use a small dbt project on PostgreSQL with Marquez running locally in Docker.",
        steps: [
          "Run the models through the openlineage-dbt integration (dbt-ol) so each run emits lineage events to Marquez",
          "Find a PII column in the lineage graph and list every downstream column derived from it, directly or indirectly",
          "Add a model that hashes the column and decide whether the tag should propagate through it",
          "Rename the source column and use the lineage graph to predict which models break before running them",
        ],
      },
      {
        title: "Row security for an agent",
        d: "In PostgreSQL, with accounts, contacts and tickets tables and two sales reps.",
        steps: [
          "Enable row-level security so each rep sees only the accounts they own, and the contacts and tickets of those accounts",
          "Add a view or masking function that hides contact phone numbers from everyone outside support",
          "Build a tiny agent tool that queries as the requesting user by setting session context per transaction, and prove one rep cannot read the other's data through it",
          "Show that the same tool running as the table owner bypasses the policies, then fix it with a dedicated role or FORCE ROW LEVEL SECURITY",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "Column Level Lineage Dataset Facet (OpenLineage)",
        url: "https://openlineage.io/docs/spec/facets/dataset-facets/column_lineage_facet",
        free: true,
        note: "Direct and indirect transformation types, with examples",
      },
      {
        kind: "article",
        title: "What Is Data Observability? (Barr Moses, Monte Carlo)",
        url: "https://montecarlo.ai/blog-what-is-data-observability/",
        free: true,
        note: "Vendor article that introduced the five pillars",
      },
      {
        kind: "docs",
        title: "Right to erasure (ICO)",
        url: "https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/",
        free: true,
        note: "Deadlines, exceptions, backups and telling recipients",
      },
      {
        kind: "docs",
        title: "PostgreSQL: Row Security Policies",
        url: "https://www.postgresql.org/docs/current/ddl-rowsecurity.html",
        free: true,
        note: "Policies, default deny and who bypasses them",
      },
      {
        kind: "docs",
        title: "Guide to Attribute Based Access Control (NIST SP 800-162)",
        url: "https://csrc.nist.gov/pubs/sp/800/162/upd2/final",
        free: true,
        note: "The standard definition of ABAC and its design considerations",
      },
      {
        kind: "article",
        title: "Data Mesh vs. Data Fabric (Databricks)",
        url: "https://www.databricks.com/blog/data-mesh-vs-data-fabric",
        free: true,
        note: "Vendor view: argues one lakehouse can serve both",
      },
    ],
  },
  {
    id: "2.7",
    title: "Advanced SQL for Architects",
    weeks: "Week 18 + ongoing",
    deliverable:
      "A CRM data model in PostgreSQL (contacts, companies with a parent hierarchy, deals, activities and custom fields), ten complex queries using window functions, CTEs and recursion, and an index strategy checked against each query's plan.",
    summary:
      "SQL is still the language most data platforms share, from PostgreSQL to cloud warehouses to lakehouse engines, and it is increasingly what agents and text-to-SQL tools generate. An architect doesn't write every query, but must be able to model data, read an execution plan and judge whether a slow query needs an index, a rewrite or a different design.\n\nThis module goes past everyday SQL: window functions, recursive queries, how the optimiser chooses a plan, and the join and rewrite patterns behind fast queries. Examples use PostgreSQL; other engines differ in the details. Keep practising after the week is over: fluency comes from volume.",
    topics: [
      {
        title: "Window Functions Deep Dive",
        summary:
          "Window functions compute across a set of rows related to the current row without collapsing them, as GROUP BY would. They replace many self-joins and correlated subqueries: rankings, running totals, comparisons with the previous row, and picking the latest version of each record from a CDC feed.\n\nThe subtle part is the frame, meaning which rows each calculation actually sees.",
        items: [
          {
            t: "Ranking functions",
            d: "ROW_NUMBER, RANK and DENSE_RANK number the rows within a partition; they differ only in how they treat ties.",
            sub: [
              "ROW_NUMBER: always unique (1, 2, 3), with ties broken arbitrarily unless the ORDER BY is unique; use it for deduplication and top-N per group",
              "RANK: ties share a rank and leave a gap after them (1, 1, 3)",
              "DENSE_RANK: ties share a rank with no gap (1, 1, 2)",
            ],
            example: `-- latest version of each contact from a change feed
SELECT *
FROM (
  SELECT c.*,
         ROW_NUMBER() OVER (
           PARTITION BY contact_id
           ORDER BY source_updated_at DESC, ingested_at DESC
         ) AS rn
  FROM raw.contact_changes c
) t
WHERE rn = 1;`,
          },
          {
            t: "Navigation functions",
            d: "LAG and LEAD read a value from an earlier or later row; FIRST_VALUE, LAST_VALUE and NTH_VALUE read from a position within the frame. With the default frame, LAST_VALUE stops at the current row and its ties, not at the end of the partition, which surprises almost everyone once.",
          },
          {
            t: "Window aggregates",
            d: "SUM, AVG, COUNT and other aggregates with OVER (PARTITION BY ... ORDER BY ...) give running totals, moving averages and each row's share of its group while keeping every row.",
          },
          {
            t: "Frame specifications",
            d: "The frame decides which rows an aggregate or navigation function sees.",
            sub: [
              "ROWS BETWEEN: counts physical rows, e.g. ROWS BETWEEN 6 PRECEDING AND CURRENT ROW for a 7-row moving average",
              "RANGE BETWEEN: works on the ORDER BY value, so rows with equal values (peers) are always included together; with ORDER BY and no frame clause, the default is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW",
              "Performance: write ROWS when you mean rows; some engines, SQL Server among them, run ROWS frames noticeably faster than the default RANGE frame",
            ],
          },
        ],
      },
      {
        title: "CTEs & Recursive Queries",
        summary:
          "Common table expressions (WITH clauses) name intermediate results so a long query reads as a series of steps. Recursive CTEs go further and walk hierarchies and graphs of unknown depth in a single query, such as a company's subsidiaries.\n\nThe trade-off is performance: depending on the engine and version, a CTE is either inlined into the main query or computed once and stored, and that choice can change the plan dramatically.",
        items: [
          {
            t: "CTEs for modularity",
            d: "Break a complex query into named, readable steps, each building on the one before. A CTE can also be referenced more than once in the same query.",
          },
          {
            t: "Recursive CTEs",
            d: "A base query plus a recursive part that joins back to the CTE, repeated until no new rows appear. Use them for org charts, company hierarchies, category trees and bills of materials.",
            sub: [
              "Cycles: guard against loops in the data by tracking the visited path, or with the CYCLE clause in PostgreSQL 14 and later",
              "Indexing: index the parent-id column the recursive step joins on, or every level scans the whole table",
            ],
            example: `-- every subsidiary under one parent company
WITH RECURSIVE tree AS (
  SELECT id, parent_id, name, 0 AS depth
  FROM companies WHERE id = $1
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.depth + 1
  FROM companies c
  JOIN tree t ON c.parent_id = t.id
)
CYCLE id SET is_cycle USING path
SELECT * FROM tree WHERE NOT is_cycle;`,
          },
          {
            t: "CTE performance",
            d: "Before PostgreSQL 12 every CTE was materialised, which blocked optimisations across it. Since 12, a side-effect-free, non-recursive CTE referenced once is inlined; write MATERIALIZED or NOT MATERIALIZED to override. Other engines have their own rules, so check the plan.",
          },
        ],
      },
      {
        title: "Query Optimisation",
        summary:
          "The optimiser turns a declarative query into a physical plan, choosing scans, join order and join algorithms from its statistics about the data. Most slow queries come from a missing or unusable index, or from the optimiser misjudging how many rows a step will return.\n\nReading plans and designing indexes are the core skills. Every index speeds up some reads and slows down every write.",
        items: [
          {
            t: "Execution plans",
            d: "EXPLAIN shows the plan the optimiser chose; EXPLAIN ANALYZE also runs the query and reports actual times and row counts.",
            sub: [
              "Scan types: a sequential scan reads the whole table; an index scan follows the index to matching rows; an index-only scan answers from the index alone; a bitmap scan gathers many matches and reads them in page order",
              "Estimates vs actuals: a large gap between estimated and actual rows points to stale or missing statistics, and usually explains a bad join choice",
              "Caution: EXPLAIN ANALYZE really executes the statement, so wrap INSERT, UPDATE and DELETE in a transaction and roll it back",
            ],
          },
          {
            t: "Index types",
            d: "Match the index structure to the operators your queries use (PostgreSQL names shown).",
            sub: [
              "B-tree: the default; equality, ranges and sorting",
              "Hash: equality only; rarely a better choice than a B-tree",
              "GIN: an inverted index for values that contain many items, such as full-text documents, arrays and JSONB",
              "GiST: a balanced tree for geometric, range and nearest-neighbour queries, such as PostGIS geospatial data",
              "BRIN: tiny summaries of block ranges; suits huge tables whose rows are physically ordered, such as append-only time series",
            ],
          },
          {
            t: "Composite index order",
            d: "A multicolumn B-tree is sorted by its first column, then the second, so put equality-filtered columns first and the range or sort column last: (owner_id, stage, close_date) serves \"this rep's open deals by close date\".",
            sub: [
              "Leading column: queries that don't constrain it usually can't use the index efficiently; PostgreSQL 18 added skip scans, which help only when that column has few distinct values",
            ],
          },
          {
            t: "Covering indexes",
            d: "An index that holds every column a query needs lets the database answer from the index alone (an index-only scan). In PostgreSQL 11 and later, INCLUDE adds non-key columns; the cost is a bigger index to maintain on every write.",
          },
          {
            t: "Partial indexes",
            d: "Index only the rows queries care about, e.g. WHERE status = 'open'. The index is smaller and cheaper to maintain, but only queries whose filter implies the index condition can use it.",
          },
        ],
      },
      {
        title: "Joins & Query Patterns",
        summary:
          "Beyond indexes, performance comes from choosing the right form of the query and giving the optimiser less work: filters it can apply early, results it can reuse, predicates an index can serve. A few patterns come up constantly: top-N per group, rows that have (or lack) a match, and pagination.\n\nKnowing which physical join algorithm the optimiser picked, and why, tells you whether to add an index, rewrite the query or precompute the answer.",
        items: [
          {
            t: "Lateral joins",
            d: "A LATERAL subquery (CROSS APPLY in SQL Server) can refer to columns of the tables before it, like a correlated subquery that returns several rows and columns. The classic use is top-N per group, such as each account's three latest activities.",
          },
          {
            t: "Semi-joins and anti-joins",
            d: "EXISTS returns rows that have at least one match, without duplicating them; NOT EXISTS returns rows with no match. Prefer NOT EXISTS to NOT IN: if the subquery returns a single NULL, NOT IN returns no rows at all.",
          },
          {
            t: "Join strategies",
            d: "The physical algorithm the optimiser picks for each join, based on input sizes, sort order, available indexes and memory.",
            sub: [
              "Nested loop: for each outer row, look up matches in the inner input; best when the outer side is small and the inner side is indexed; works with any join condition",
              "Hash join: build a hash table on the smaller input, then probe it with the larger; good for large unsorted inputs, but equality joins only and needs memory",
              "Merge join: walk two inputs sorted on the join key in step; good when both are large and already sorted, for example by an index",
            ],
          },
          {
            t: "Predicate pushdown",
            d: "Apply filters as early as possible, ideally in the scan itself, so later steps handle fewer rows. In warehouses and lakehouse engines it also means skipping whole partitions and file blocks using their statistics, which is why partition and clustering keys should match common filters.",
          },
          {
            t: "Materialized views",
            d: "Store the result of an expensive aggregation and read it like a table. The trade-off is freshness: PostgreSQL recomputes them only on demand (REFRESH MATERIALIZED VIEW), while some warehouses maintain them incrementally.",
          },
          {
            t: "Query rewriting",
            d: "When the plan is poor and no index will fix it, restate the query so the optimiser can do better.",
            sub: [
              "Sargable predicates: compare the bare column (created_at >= '2026-01-01') instead of wrapping it in a function, so an index can be used",
              "Keyset pagination: filter on the last key seen instead of using a large OFFSET, which reads and discards every skipped row",
              "Decorrelation: turn a subquery that runs once per row into a join or a single grouped aggregate",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "SQL is declarative: describe what you want, trust the optimiser, then check its plan.",
      "Indexes are trade-offs: faster reads, slower writes, more storage.",
      "Execution plans tell the truth: run EXPLAIN ANALYZE before you optimise.",
    ],
    exercises: [
      {
        title: "Design a CRM data model",
        d: "Entities: contacts, companies (with parent companies), deals, deal stage history, activities and custom fields. Load a few hundred thousand rows of generated data so plans are realistic.",
        steps: [
          "Design a normalised schema (3NF) and decide how to store custom fields (entity-attribute-value, JSONB or extra columns), with reasons",
          "Write ten complex queries, for example: latest activity per account (LATERAL), pipeline by stage with running totals, stage-to-stage conversion and time in stage (LAG), top three deals per rep (ROW_NUMBER), accounts with no activity in 30 days (NOT EXISTS), revenue rolled up a company hierarchy (recursive CTE)",
          "Design the index strategy for those queries: composite column order, partial indexes for open deals, covering indexes for hot lookups, GIN for JSONB custom fields",
          "Run EXPLAIN (ANALYZE, BUFFERS) on each query, check the plan uses the index you intended, and adjust",
          "Write down the write cost: which indexes every deal update now maintains, and whether each earns its place",
        ],
      },
      {
        title: "Query optimisation challenge",
        d: "Load a real dataset (e.g. from Kaggle or StrataScratch) into PostgreSQL and pick five slow queries.",
        steps: [
          "Run EXPLAIN (ANALYZE, BUFFERS) on each and record the time and the plan",
          "Identify the bottleneck: sequential scans of large tables, misestimated row counts, expensive sorts or joins",
          "Optimise: add or change indexes, rewrite the query, restructure it with CTEs",
          "Re-run and record the improvement, along with the write and storage cost of any new index",
        ],
      },
    ],
    resources: [
      {
        kind: "book",
        title: "SQL Performance Explained (Markus Winand)",
        url: "https://use-the-index-luke.com/",
        free: true,
        note: "Free web edition: Use The Index, Luke",
      },
      {
        kind: "docs",
        title: "PostgreSQL: Using EXPLAIN",
        url: "https://www.postgresql.org/docs/current/using-explain.html",
        free: true,
      },
      {
        kind: "docs",
        title: "PostgreSQL: WITH Queries (Common Table Expressions)",
        url: "https://www.postgresql.org/docs/current/queries-with.html",
        free: true,
        note: "Recursion, cycle detection and materialisation",
      },
      {
        kind: "practice",
        title: "StrataScratch",
        url: "https://www.stratascratch.com/",
        note: "Free tier available",
      },
      {
        kind: "practice",
        title: "DataLemur",
        url: "https://datalemur.com/",
        note: "Free tier available",
      },
      {
        kind: "practice",
        title: "LeetCode Database problems",
        url: "https://leetcode.com/problemset/database/",
        note: "Filter by Hard; some problems need Premium",
      },
    ],
  },
];
