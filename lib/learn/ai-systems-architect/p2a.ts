import type { Module } from "../model";

export const modules2a: Module[] = [
  {
    id: "2.1",
    title: "Source Discovery & Data Contracts",
    weeks: "Weeks 7–8",
    deliverable:
      "An enterprise source map for a B2B SaaS CRM company: source inventory, system-of-record, classification and freshness matrices, a source-to-destination flow diagram, and a register of risks and unknowns.",
    summary:
      "Every enterprise AI system starts with the same unglamorous question: what data exists, where, who owns it and what are we allowed to do with it? This module turns that question into artefacts: a source inventory, a system-of-record matrix and a written contract for each source that records ownership, freshness, keys, sensitivity, permissions, known defects and downstream use.\n\nAn architect cares because every later layer inherits these answers. A RAG index built on a copy instead of the system of record serves stale facts; an agent reading a source nobody classified can leak personal data. The trade-off is effort against surprise: contracts take negotiation with source owners, but skipping them moves the discovery into production incidents.",
    topics: [
      {
        title: "Source Inventory & Ownership",
        summary:
          "Start by listing every source that holds business data, including the ones nobody is proud of: spreadsheets, CSV exports and synced copies. For each business entity, decide which system is authoritative and who is accountable when it is wrong.\n\nThe hard part is that authority is usually per attribute, not per system, and the same customer lives in five tools that each think they own it.",
        items: [
          {
            t: "Source inventory",
            d: "A list of every system that creates or holds business data, with its entities, interfaces, volume and owner. Include shadow sources such as sales-ops CSV exports and shared spreadsheets, because they often feed decisions nobody has documented.",
            sub: [
              "Per source: system name, business entities (contact, account, deal, ticket), access method, approximate volume and growth, owning team",
              "Copies: note which sources are synced from others (for example HubSpot synced with Salesforce), since copies drift and create conflicting truth",
            ],
          },
          {
            t: "System of record",
            d: "The system where a piece of data is created and maintained, and whose value wins in a dispute. Decide it per entity and often per attribute: Stripe for plan and billing status, Salesforce for account owner, the product database for usage.",
          },
          {
            t: "Source of truth",
            d: "The version consumers are told to trust. It is often the system of record, but for data spread across several systems it is usually a curated golden record built from them (module 2.4).",
            sub: [
              "Usage varies: some organisations use the two terms interchangeably, so define both in the business glossary before arguing about them",
            ],
          },
          {
            t: "Owners, stewards, custodians",
            d: "Ownership means a named team is accountable for the correctness and permitted use of a dataset, not just for running the server it sits on.",
            sub: [
              "Data owner: accountable for the data's meaning, quality and who may use it; usually a business function such as Finance or RevOps",
              "Data steward: maintains definitions, triages quality issues and approves access requests day to day",
              "Custodian: the technical team that operates the storage and pipelines",
            ],
          },
          {
            t: "Domains and data products",
            d: "Group sources by business domain (sales, billing, support, product) and let each domain own the datasets it publishes, as data mesh proposes. A data product is a published dataset with an owner, documentation, a contract and service levels.",
            sub: [
              "Trade-off: domain ownership scales better than one central team, but consistency across domains (shared customer ids, shared definitions) then has to be designed and enforced",
            ],
          },
        ],
      },
      {
        title: "Source Contracts",
        summary:
          "A source contract is a short, versioned document that records what a source is, who is accountable for it and what consumers may rely on. It turns tribal knowledge into something a pipeline, a reviewer and an auditor can check.\n\nWrite one per source before building ingestion. The fields that are hardest to fill in (permissions for AI use, known defects, retention) are usually the ones that matter most later.",
        items: [
          {
            t: "Contract fields",
            d: "The fields every source contract should answer. An illustrative filled-in contract for Stripe subscriptions is shown below; the values are examples, not recommendations.",
            sub: [
              "Owner and purpose: the team accountable for correctness, and why the data exists",
              "System of record: whether the source is authoritative or a copy, per entity or attribute",
              "Update method and freshness: API, CDC, webhook, batch file, manual upload or event stream, and how current the data is (seconds to weekly)",
              "Keys and sensitivity: primary keys, and whether fields hold PII, payment, health, financial or internal data",
              "Permissions: who may read, write or export the data, and whether it may be used for ML training, RAG or agent tools",
              "Quality, downstream use and retention: known defects and their frequency, who consumes the data, and how long it is kept",
            ],
            example: `source:          stripe.subscriptions
owner:           Finance Systems (#fin-systems)
purpose:         bill customers; revenue reporting
system_of_record: yes, for plan, status, billing period
update_method:   webhooks + nightly API reconciliation
freshness:       minutes (webhooks); 24 h guaranteed (reconcile)
primary_key:     subscription.id; joins on customer.id
sensitive:       financial; PII (billing email, address)
permissions:     read Finance, RevOps; no raw export;
                 ML/RAG: aggregates only; agents: status read-only
known_issues:    billing email is often an alias, not the CRM contact
downstream:      churn features, revenue mart, agent account lookup
retention:       per finance policy (confirm with Legal)
contract_version: 3`,
          },
          {
            t: "Update method",
            d: "How changes leave the source decides freshness, whether deletes are visible and how much load you put on it. Record what the source actually supports, not what you wish it did; module 2.3 covers the trade-offs.",
          },
          {
            t: "Keys and identifiers",
            d: "Record each source's natural key, whether it is stable and whether it is ever reused. Cross-source joins depend on mapping tables from source ids to internal ids, never on names or emails alone.",
            sub: [
              "Salesforce ids: 15-character ids are case-sensitive and 18-character ids are not; mixing them, or opening them in a case-insensitive tool, silently collides records",
              "Reused keys: some systems recycle ids after deletion, so key plus creation time may be the only safe identifier",
            ],
          },
          {
            t: "Known defects and consumers",
            d: "Write down the errors you already know about and how often they occur, and list every consumer. Known defects become the first quality rules (module 2.6); the consumer list tells you who breaks when the source changes.",
            sub: [
              "Downstream AI use: list ML training, RAG indexing and agent tools separately, because each has different permission and deletion implications",
            ],
          },
          {
            t: "Contracts as code",
            d: "Keep contracts in version control next to the pipeline code, so a change is reviewed like any other change and the contract version can be stamped on the data it describes.",
          },
        ],
      },
      {
        title: "Schema, Freshness & Sensitivity",
        summary:
          "A schema contract says what shape the data has; a data contract adds what it means, how fresh and complete it will be, and who is accountable. Sensitivity classification says how carefully each field must be handled.\n\nAll three only help if they are enforced by machines: checked in the producer's CI, validated at ingestion, and carried as metadata into every downstream copy.",
        items: [
          {
            t: "Schema contracts",
            d: "Field names, types, nullability, allowed values and compatibility rules, checked automatically. A breaking change (a renamed field, a narrowed type) should fail the producer's build or be quarantined at ingestion, not discovered by a dashboard.",
          },
          {
            t: "Data contracts",
            d: "An agreement between a data producer and its consumers that covers schema plus semantics, quality expectations, service levels, ownership and the process for changing any of them. The Open Data Contract Standard (ODCS) gives one YAML format for writing them.",
            sub: [
              "Change process: classify changes as breaking or non-breaking, give consumers notice and a deprecation window, and version the contract",
              "Enforcement points: schema diff in the producer's CI, validation at ingestion, and quality checks on the published dataset",
            ],
          },
          {
            t: "Freshness and dataset SLAs",
            d: "Freshness is how far the data lags reality; a dataset SLA is the promise made to consumers about it, such as \"daily sales data is complete by 08:00 UTC\".",
            sub: [
              "SLI: the measurement, for example minutes since the newest source timestamp in the table",
              "SLO: the internal target for that measurement",
              "SLA: the commitment to consumers, with what happens when it is missed",
              "Completeness: freshness alone can hide a half-loaded day; pair it with volume or row-count checks",
            ],
          },
          {
            t: "Sensitivity classification",
            d: "Label datasets and fields by how harmful exposure would be (for example public, internal, confidential, restricted) and by type (PII, payment card, health, financial). The labels drive masking, access policies and whether the data may reach a model.",
            sub: [
              "Field-level tags: classify columns, not just tables, and propagate the tags into derived tables, features and RAG chunk metadata",
              "Free text: support tickets, emails and Slack messages carry PII that no schema declares; they need detection, not just labelling (module 2.5)",
            ],
          },
        ],
      },
      {
        title: "Privacy, Residency & Meaning",
        summary:
          "Legal and business constraints decide what you may do with data, not just how you store it. Consent and lawful basis, purpose limitation, residency and retention all apply with extra force when data is copied into training sets, embeddings and agent memory.\n\nA business glossary is the other half: if \"active customer\" means three different things, no model, dashboard or agent answer built on it can be trusted. This topic is orientation, not legal advice; the rules vary by jurisdiction.",
        items: [
          {
            t: "Consent and lawful basis",
            d: "Under the GDPR, processing personal data needs one of six lawful bases (Article 6), and consent is only one of them. B2B CRM processing often relies on contract or legitimate interests, while marketing email also falls under separate ePrivacy rules (PECR in the UK).",
            sub: [
              "Record it: store the lawful basis and any consent state per purpose, so pipelines can filter on it",
            ],
          },
          {
            t: "Purpose limitation",
            d: "Personal data collected for one purpose should not be reused for an incompatible one (GDPR Article 5(1)(b)). Training a model on support tickets or indexing them for RAG is a new purpose: assess compatibility, record the decision, and run a DPIA where the processing is high risk.",
          },
          {
            t: "Data residency",
            d: "Where data is stored and processed. The GDPR does not require data to stay in the EU, but restricts transfers to countries without adequate protection (Chapter V); some national laws, sector rules and customer contracts do require local storage.",
            sub: [
              "AI angle: sending a prompt with customer data to a model provider is processing in that provider's region, and so are its logs and any stored embeddings",
            ],
          },
          {
            t: "Retention and erasure",
            d: "Keep data only as long as its purpose needs (storage limitation, Article 5(1)(e)), and honour erasure requests (Article 17). Erasure must reach every derived copy: cleaned tables, features, training snapshots, vector indexes, caches and LLM logs.",
          },
          {
            t: "Business glossary",
            d: "Agreed definitions of business terms (active customer, ARR, churned account, qualified lead), each linked to the fields and logic that implement it. Ambiguous terms are a common reason text-to-SQL and agent answers are wrong but plausible.",
          },
        ],
      },
      {
        title: "Provenance for AI & Agents",
        summary:
          "Provenance is the record of where a piece of data came from and what happened to it. In analytics it helps debugging; in AI systems it is mandatory, because an answer or action has to be traceable to the source record, the transformation and the tool output behind it.\n\nThe cost is metadata on every record and every chunk. The alternative is an agent that took an action nobody can explain, correct or delete the basis for.",
        items: [
          {
            t: "Why provenance is mandatory",
            d: "Without it you cannot cite a source, debug a wrong answer, propagate a deletion, prove to an auditor what the model saw, or reprocess only the data a bad parser touched. Regulation points the same way: the EU AI Act (Article 10) requires documented data governance for the training data of high-risk systems.",
          },
          {
            t: "The six questions",
            d: "An enterprise AI data architecture should be able to answer these for any record, feature, chunk or tool result.",
            sub: [
              "Origin: where did this data come from?",
              "Ownership: who owns it?",
              "Fitness: is it current, complete and correct?",
              "Access: who may see it?",
              "Traceability: can an AI answer or action be traced back to its source?",
              "Reprocessing: can we safely rebuild it when a parser, schema or business rule changes?",
            ],
          },
          {
            t: "Provenance fields",
            d: "Stamp every record with its source, source id, source and ingestion timestamps, and the versions of the contract and transformation that produced it. Carry the same fields into features, chunks and tool outputs.",
            example: `{
  "record_id": "acct_01J9ZK4Q",
  "source_system": "salesforce",
  "source_object": "Account",
  "source_id": "0015g00000ABCDeAAF",
  "source_updated_at": "2026-09-29T14:02:11Z",
  "ingested_at": "2026-09-29T14:03:40Z",
  "ingest_run_id": "sf_accounts_2026-09-29T14",
  "contract_version": "salesforce.account@3",
  "transform_version": "silver_accounts@1.8.2",
  "sensitivity": ["pii"],
  "allowed_uses": ["analytics", "rag", "agent_read"]
}`,
          },
          {
            t: "Lineage vs provenance",
            d: "Lineage is the graph of how datasets and columns flow into each other; provenance is the origin and history of an individual record or answer. You need both: lineage for impact analysis, provenance for citations and audits (module 2.6).",
          },
          {
            t: "Permissions travel with data",
            d: "Access rules and sensitivity labels must follow data into every copy, including RAG chunks and agent tool responses. An agent acting for a user must never see more than that user could, which is only enforceable if the permissions were captured at the source.",
          },
        ],
      },
    ],
    mentalModels: [
      "Every dataset needs a named owner, or nobody will fix it.",
      "Authority is per attribute: decide which system wins for each field, not for each tool.",
      "If an AI answer can't be traced to its source, it can't be trusted, corrected or deleted.",
    ],
    exercises: [
      {
        title: "Data-source audit",
        d: "For a fictional B2B SaaS CRM company with these sources: Salesforce, HubSpot, the PostgreSQL app database, Stripe, Intercom, Zendesk, Google Drive, Notion, Slack, sales-ops CSV exports, product analytics events and an email campaign system.",
        steps: [
          "Build the source inventory: entities, access method, volume, owner and whether each source is a copy of another",
          "Build the system-of-record matrix: for customer, company, contact, deal, subscription and ticket, name the authoritative system per key attribute",
          "Build the classification matrix: sensitivity level and data types (PII, payment, financial, internal) per source and per notable field",
          "Build the freshness/SLA matrix: current update method, achievable freshness and the freshness each consumer needs",
          "Draw the source-to-destination flow diagram, from sources through the four layers to ML, RAG and agent tools",
          "List the risks and unknowns: conflicting sources, unowned data, unclear AI permissions, missing delete signals",
        ],
      },
      {
        title: "Write three source contracts",
        d: "Use the contract fields from this module, written as YAML in a repository.",
        steps: [
          "Write contracts for Salesforce accounts, Stripe subscriptions and Zendesk tickets",
          "For each, state explicitly whether ML training, RAG indexing and agent tools may use the data, and under what conditions",
          "Classify three proposed changes (rename a field, add an optional field, change an enum) as breaking or non-breaking, and write the change process for each",
          "Mark every value you guessed rather than confirmed, and name who you would have to ask",
        ],
      },
      {
        title: "Resolve conflicting truth",
        d: "The same company appears in Salesforce, HubSpot and Stripe with different names, owners and plans.",
        steps: [
          "List every attribute that conflicts and the business process that writes it in each system",
          "Pick the system of record per attribute and justify each choice",
          "Define the glossary terms the conflict exposed (for example customer, active, plan) and who owns each definition",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "Open Data Contract Standard (Bitol)",
        url: "https://bitol-io.github.io/open-data-contract-standard/latest/",
        free: true,
        note: "A YAML standard for data contracts under the Linux Foundation",
      },
      {
        kind: "book",
        title: "Driving Data Quality with Data Contracts (Andrew Jones)",
        url: "https://www.packtpub.com/en-us/product/driving-data-quality-with-data-contracts-9781837635009",
        note: "Why contracts, what goes in them, and how to roll them out",
      },
      {
        kind: "article",
        title: "Data Mesh Principles and Logical Architecture (Zhamak Dehghani)",
        url: "https://martinfowler.com/articles/data-mesh-principles.html",
        free: true,
        note: "Domain ownership and data as a product",
      },
      {
        kind: "docs",
        title: "Principle (b): Purpose limitation (ICO)",
        url: "https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/purpose-limitation/",
        free: true,
        note: "Plain-English guidance on reusing personal data for new purposes",
      },
      {
        kind: "docs",
        title: "Guidance on AI and data protection (ICO)",
        url: "https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/artificial-intelligence/guidance-on-ai-and-data-protection/",
        free: true,
        note: "Lawful basis, purpose and data minimisation for AI training",
      },
    ],
  },
  {
    id: "2.2",
    title: "Layered Data Architecture",
    weeks: "Weeks 9–10",
    deliverable:
      "A layer design for the CRM company: every dataset from raw to serving with its primary key, partition key, write mode and history strategy, plus written answers to the five rerun, rename, delete and ordering questions.",
    summary:
      "Enterprise data should flow through layers: raw payloads kept exactly as received, cleaned and validated tables, curated business-ready data products, and serving views shaped for ML features, RAG indexes and agent tools. The rule that makes this work is that raw is never overwritten, so every downstream layer can be rebuilt.\n\nAn architect cares because parsers, cleaning rules and embedding models will all change, and a mistake in any of them must be recoverable by replaying raw data rather than by guessing. The trade-off is storage and pipeline complexity in exchange for reproducibility, and it collides with the right to erasure, which has to be designed in from the start.",
    topics: [
      {
        title: "Medallion Layers",
        summary:
          "The medallion pattern names the layers bronze, silver and gold; many teams call them raw, cleaned and curated, and dbt projects use staging, intermediate and marts. The names matter less than the contract of each layer: what it guarantees and who may read it.\n\nThis roadmap adds a fourth, serving layer, because ML, RAG and agents each need data shaped differently from an analytics mart.",
        items: [
          {
            t: "Raw layer (bronze)",
            d: "The exact payload or file as received, append-only, with source metadata: source system and id, source timestamp, ingestion timestamp and run id. Nothing is fixed here; its job is to make replay possible.",
          },
          {
            t: "Cleaned layer (silver)",
            d: "Typed, validated and deduplicated records with standardised reference values (country codes, currencies, timezones). Records that fail validation go to quarantine rather than disappearing or blocking the load.",
          },
          {
            t: "Curated layer (gold)",
            d: "Business-ready data products built from cleaned data: Customer 360, unified accounts, daily revenue, support case summaries. Each has an owner, a contract and documented business logic.",
          },
          {
            t: "Serving layer",
            d: "Data reshaped for a specific consumer and its latency needs: API read models, feature tables, search and vector indexes, agent tool endpoints and analytics marts. Serving views are disposable; they can always be rebuilt from curated data.",
            example: `raw                    cleaned            curated                 serving
crm_contacts_raw     → contacts         → customer_360          → agent_customer_lookup_api
hubspot_forms_raw    → companies        → sales_pipeline        → lead_scoring_features
stripe_customers_raw → subscriptions    → account_health        → churn_prediction_features
support_tickets_raw  → tickets          → support_risk
product_events_raw   → product_events   → product_adoption
drive_documents_raw  → documents_parsed → ai_knowledge_documents → rag_chunks`,
          },
          {
            t: "Quarantine",
            d: "A separate table for records that fail validation, stored with the rule that failed, the run id and the original payload. It needs an owner, an alert on its size and a way to replay records once the rule or the source is fixed.",
          },
        ],
      },
      {
        title: "Reproducibility & Replay",
        summary:
          "Every derived table, feature and index should be a function of raw data plus a versioned piece of code. If that holds, fixing a bug means fixing the code and rebuilding; if it doesn't, a bad parser or cleaning rule can destroy information permanently.\n\nThe cost is storing raw data for as long as you may need to replay it, and keeping version metadata on everything derived from it.",
        items: [
          {
            t: "Immutable raw storage",
            d: "Never update or delete raw records in place during normal processing. If a source sends a correction, it arrives as a new raw record; the cleaned layer decides which version wins.",
          },
          {
            t: "Rebuild, don't patch",
            d: "When logic changes, rerun the transformation over the affected raw partitions into a new output, compare it with the old one, then switch readers over. Patching downstream tables by hand leaves data that no code can reproduce.",
            sub: [
              "Version stamps: record the parser, rule set and code version on every derived record, so you can find exactly what a bad version produced",
              "Blue/green tables: build the new version next to the old and swap a view or alias, which also gives you a rollback",
            ],
          },
          {
            t: "Embedding model changes",
            d: "Vectors from different embedding models (or versions) live in different spaces and cannot be mixed in one index. Changing the model means re-embedding the whole corpus into a new index, evaluating it and cutting over; raw and parsed documents make this a batch job instead of a re-crawl.",
          },
          {
            t: "Reconciliation",
            d: "Prove that what landed matches the source: compare row counts, key sets and control totals (such as the sum of invoice amounts) between the source, raw and cleaned layers. Run it after every load and every rebuild.",
          },
          {
            t: "Deletion across layers",
            d: "Immutable raw storage conflicts with the right to erasure, so plan deletion from day one. Keep a deletion log, remove the subject from raw and every derived layer, and rebuild or purge features, training snapshots and vector indexes.",
            sub: [
              "Rewriting raw: table formats can delete rows from immutable files, but old snapshots still hold the data until they are expired or vacuumed",
              "Crypto-shredding: encrypt each subject's personal fields with a per-subject key and delete the key; whether this counts as erasure is a legal question to confirm",
              "Training sets: decide whether deleted subjects force a retrain or only exclusion from the next one, and record the policy",
            ],
          },
        ],
      },
      {
        title: "Incremental Writes",
        summary:
          "Most tables are not rebuilt from scratch every run; they are updated incrementally. That raises three questions: how the data is partitioned, how a rerun avoids duplicates, and what happens when data arrives late or out of order.\n\nGet these wrong and the symptoms are duplicated revenue, older values overwriting newer ones, and days that silently miss late events.",
        items: [
          {
            t: "Partitioning",
            d: "Split tables by a column (usually a date) so queries and reruns touch only the partitions they need. Raw data is usually partitioned by ingestion date, facts by event date; too many small partitions hurt as much as too few.",
          },
          {
            t: "Write modes",
            d: "Choose per table how a run writes, because the choice decides whether reruns are safe.",
            sub: [
              "Append: cheapest, but a rerun duplicates rows unless the reader deduplicates",
              "Partition overwrite: each run replaces the partitions it is responsible for, so a rerun is idempotent",
              "Merge (upsert): insert new keys and update existing ones; the default for entity tables such as contacts and subscriptions",
            ],
          },
          {
            t: "Merge with ordering guard",
            d: "Only let a change win if it is newer than what the table already holds, by source timestamp, version number or log sequence number, never by arrival time. Deduplicate the batch first: most engines reject a MERGE where several source rows match one target row.",
            example: `MERGE INTO silver.contacts t
USING staged_contacts s          -- one row per key, latest version
  ON t.source = s.source AND t.source_id = s.source_id
WHEN MATCHED AND s.source_updated_at > t.source_updated_at THEN
  UPDATE SET email = s.email, name = s.name,
             source_updated_at = s.source_updated_at
WHEN NOT MATCHED THEN
  INSERT (source, source_id, email, name, source_updated_at)
  VALUES (s.source, s.source_id, s.email, s.name, s.source_updated_at);`,
          },
          {
            t: "Late-arriving data",
            d: "Events whose event time falls in a partition you have already processed, such as mobile events uploaded days later. Reprocess a lookback window (for example the last three days) on every run, and decide when a period is closed.",
            sub: [
              "Late-arriving dimensions: a fact arrives before its customer or product row exists; insert a placeholder (inferred) member and update it when the real row lands",
            ],
          },
        ],
      },
      {
        title: "History & Time",
        summary:
          "Many questions are about the past: what plan was this customer on in March, and what did we believe about it when we scored them? Slowly changing dimensions keep history of attributes; temporal and bitemporal tables make time explicit.\n\nThis matters for AI because training data and audit trails need the state as it was known at a point in time, not as it is today. History costs storage and makes every join need a date condition.",
        items: [
          {
            t: "SCD Type 1",
            d: "Overwrite the attribute in place and keep no history. Right for corrections (a misspelled name) and attributes nobody analyses over time.",
          },
          {
            t: "SCD Type 2",
            d: "Close the current row and insert a new one for every change, with validity dates and a current flag. Joins then pick the row valid at the event's time, which is what point-in-time ML features need.",
            example: `customer_sk | customer_id | plan    | valid_from | valid_to   | is_current
1001        | C42         | starter | 2025-03-01 | 2026-02-14 | false
1187        | C42         | growth  | 2026-02-14 | 9999-12-31 | true

-- plan at the time of each invoice
JOIN dim_customer d
  ON d.customer_id = i.customer_id
 AND i.invoiced_at >= d.valid_from AND i.invoiced_at < d.valid_to`,
            sub: [
              "Other types: Type 3 keeps the previous value in an extra column; Type 4 moves history to a separate table; Type 6 combines 1, 2 and 3",
            ],
          },
          {
            t: "Valid time vs system time",
            d: "Valid time is when a fact was true in the world (the contract started on 1 March); system (transaction) time is when your database recorded it (entered on 5 March). Most tables keep only one, often without saying which.",
          },
          {
            t: "Bitemporal data",
            d: "Keep both timelines, so you can ask what you believed on one date about another date. It is how you reproduce the exact inputs a model or agent saw when it made a decision, even after later corrections. SQL:2011 standardised temporal tables, but engine support varies.",
          },
        ],
      },
      {
        title: "Table Formats & dbt",
        summary:
          "Open table formats such as Delta Lake and Apache Iceberg add database-like guarantees to Parquet files in object storage: atomic commits, snapshots, schema evolution and row-level updates. dbt manages the SQL transformations that turn one layer into the next.\n\nNeither is required. A company the size of the CRM example can run all four layers in PostgreSQL or a cloud warehouse; table formats earn their place at larger volumes, with several engines sharing the same data.",
        items: [
          {
            t: "What a table format adds",
            d: "A metadata layer that tracks which data files make up each version of a table. That enables ACID commits, reads of a consistent snapshot, time travel to earlier versions, schema evolution, and MERGE, UPDATE and DELETE on otherwise immutable files.",
            sub: [
              "Time travel is not a backup: old versions are removed when snapshots are expired or files are vacuumed, and erasure depends on that happening",
            ],
          },
          {
            t: "Delta Lake",
            d: "Created by Databricks and now a Linux Foundation project. A transaction log of JSON commits (with periodic Parquet checkpoints) in a _delta_log directory records every change; it adds schema enforcement, time travel, MERGE and a change data feed.",
          },
          {
            t: "Apache Iceberg",
            d: "Created at Netflix, now an Apache project. A tree of metadata files, manifest lists and manifests tracks snapshots; hidden partitioning and partition evolution let you change the partition layout without rewriting queries, and a catalog (such as a REST catalog or AWS Glue) records the current version.",
            sub: [
              "Engines: read and written by Spark, Flink, Trino, Snowflake, BigQuery, Athena and others, which is its main attraction",
              "Convergence: Delta UniForm can expose Delta tables as Iceberg, and Apache Hudi is a third format aimed at upsert-heavy workloads",
            ],
          },
          {
            t: "dbt",
            d: "Transformations written as SQL SELECT models, run in dependency order from ref() calls inside your warehouse or lakehouse. It adds tests, documentation, lineage, incremental models and snapshots (which implement SCD Type 2); it does not ingest data.",
            sub: [
              "Incremental models: process only new or changed rows using merge, append, delete+insert or insert_overwrite strategies, depending on the adapter",
              "Model contracts: enforce column names and types on a model's output, a schema contract at the transformation boundary",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "Raw is sacred: never overwrite it, so everything downstream can be rebuilt.",
      "Every derived record should say which code and which model version made it.",
      "Ask of every table: what happens when yesterday's run is rerun, and when last week's data arrives today?",
    ],
    exercises: [
      {
        title: "Layer design for the CRM company",
        d: "Use the dataset names in the serving-layer example: six raw tables, six cleaned, six curated, and the serving tables and APIs.",
        steps: [
          "For each dataset, define the primary key, the partition key and the write mode (append, partition overwrite or merge)",
          "Decide which curated tables keep SCD Type 2 history and which need bitemporal history, and justify each",
          "Write the procedure to rerun a failed day end to end, and show why it cannot create duplicates",
          "Write how a renamed source field is detected, quarantined and rolled out without breaking downstream tables",
          "Write how one customer is deleted from every layer, including rag_chunks, feature tables and training snapshots",
          "Show, table by table, how older data is prevented from replacing newer data",
        ],
      },
      {
        title: "Replay after a parser change",
        d: "A new PDF parser version extracts tables correctly that the old one mangled.",
        steps: [
          "Identify which documents, chunks and embeddings the old parser produced, using version stamps",
          "Design the rebuild into a new documents_parsed version and a new rag_chunks index",
          "Define the comparison and evaluation that must pass before cutover, and the rollback",
        ],
      },
      {
        title: "Build an SCD Type 2 table",
        d: "Hands-on, in PostgreSQL or DuckDB, or with dbt snapshots.",
        steps: [
          "Load three daily extracts of a customers table in which plans and owners change",
          "Maintain an SCD Type 2 dimension with valid_from, valid_to and is_current",
          "Deliver the second day's extract twice and out of order, and show the table stays correct",
          "Query each customer's plan as of an arbitrary past date",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "What is a medallion architecture? (Databricks)",
        url: "https://www.databricks.com/glossary/medallion-architecture",
        free: true,
        note: "The origin of the bronze, silver and gold naming",
      },
      {
        kind: "article",
        title: "Functional Data Engineering (Maxime Beauchemin)",
        url: "https://maximebeauchemin.medium.com/functional-data-engineering-a-modern-paradigm-for-batch-data-processing-2327ec32c42a",
        free: true,
        note: "Immutable partitions, pure tasks and reproducible rebuilds",
      },
      {
        kind: "docs",
        title: "Type 2: Add New Row (Kimball Group)",
        url: "https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/type-2/",
        free: true,
        note: "The canonical SCD definitions; see the neighbouring technique pages for the other types",
      },
      {
        kind: "article",
        title: "Bitemporal History (Martin Fowler)",
        url: "https://martinfowler.com/articles/bitemporal-history.html",
        free: true,
      },
      {
        kind: "docs",
        title: "Apache Iceberg table spec",
        url: "https://iceberg.apache.org/spec/",
        free: true,
        note: "Read the overview and the snapshot and partitioning sections",
      },
      {
        kind: "docs",
        title: "Add snapshots to your DAG (dbt)",
        url: "https://docs.getdbt.com/docs/build/snapshots",
        free: true,
        note: "SCD Type 2 as dbt implements it",
      },
    ],
  },
  {
    id: "2.3",
    title: "Ingestion, CDC & Orchestration",
    weeks: "Weeks 11–12",
    deliverable:
      "A reliable pipeline architecture for the CRM company: an ingestion method for every source, CDC for the application database, the orchestration graph, and runbooks for retries, dead letters, backfills and schema changes.",
    summary:
      "Ingestion moves data from sources into the raw layer; orchestration decides what runs when and what happens when it fails. Sources offer different mechanisms (API polling, webhooks, file drops, change data capture, event streams), and each has its own blind spots, especially around deletes and ordering.\n\nSooner or later every step will fail, be retried or need rerunning over last month's data. The patterns here make that routine: idempotent writes, dead letter queues, backfills, schema compatibility, and a clear choice between batch and streaming. The central trade-off is freshness against cost and operational complexity.",
    topics: [
      {
        title: "Ingestion Patterns",
        summary:
          "How data leaves a source is often not your choice: SaaS tools offer APIs and webhooks, partners send files, and your own databases can offer change data capture. Each mechanism differs in freshness, source load, whether deletes are visible and how it fails.\n\nA robust design often combines two: a fast, lossy path (webhooks) with a slower reconciliation path (a periodic API sweep) that catches what the fast path dropped.",
        items: [
          {
            t: "API polling and connectors",
            d: "Pull changed records on a schedule using an incremental cursor such as updated_at. Simple and replayable, but bounded by rate limits and pagination, and deletes are often invisible unless the API has a deleted-records endpoint.",
            sub: [
              "Managed connectors: Fivetran, Airbyte and similar tools handle auth, pagination, schema changes and cursors for common SaaS sources; you trade control and cost for speed",
              "Cursor safety: overlap each window slightly and deduplicate, because records updated during a poll can be missed at the boundary",
            ],
          },
          {
            t: "Webhooks",
            d: "The source pushes an event when something changes. Fresh and cheap, but delivery is typically at-least-once and unordered (Stripe documents both), and a receiver outage can lose events once retries run out.",
            sub: [
              "Receiver: verify the signature, store the raw event, acknowledge quickly and process asynchronously",
              "Safety net: reconcile against the API on a schedule, and treat the event as a hint to fetch the current object when ordering matters",
            ],
          },
          {
            t: "File drops",
            d: "Partners and legacy systems deliver CSV or Parquet files to SFTP or object storage. Batch-friendly and easy to archive, but prone to partial files, duplicate deliveries and silent schema drift.",
            sub: [
              "Completion signal: process only after a manifest or marker file arrives, never on first sight of a file",
              "Idempotency: hash each file and record which hashes have been loaded",
            ],
          },
          {
            t: "Event streams",
            d: "Producers publish events to a log such as Kafka, Kinesis or Pub/Sub, and consumers read at their own pace. Suited to high-volume product analytics and service events; it needs schemas, a retention policy and a partition key chosen for ordering.",
          },
          {
            t: "Comparing the patterns",
            d: "A rough comparison; real behaviour depends on the specific source.",
            example: `pattern       freshness       deletes seen?     source load   main failure
API polling   minutes-hours   often not         medium-high   rate limits, missed boundaries
Webhooks      seconds         if source emits   low           lost / reordered events
File drops    hours-daily     only via full     none          partial, duplicate, drifted files
                              snapshot diff
Log CDC       seconds         yes               low           slot/log growth, schema changes
Query CDC     minutes         no (hard deletes) medium        missed intermediate states
Streams       seconds         if modelled       n/a           consumer lag, schema drift`,
          },
        ],
      },
      {
        title: "Change Data Capture",
        summary:
          "Change data capture streams every insert, update and delete from a database as events, instead of repeatedly querying it. It is the standard way to get the CRM company's PostgreSQL application database into the raw layer with low latency and without hammering it.\n\nLog-based CDC is more complete but ties you to database internals; query-based CDC is simpler but misses things. Both need a plan for the initial snapshot and for schema changes.",
        items: [
          {
            t: "Log-based CDC",
            d: "Read the database's own change log (the PostgreSQL WAL through logical decoding, the MySQL binlog in row format). It captures deletes and every intermediate state with little load on the source.",
          },
          {
            t: "Query-based CDC",
            d: "Poll for rows whose updated_at is newer than the last run. Simpler and needs no special database access, but it misses hard deletes and any change overwritten between polls, and trusts that every writer updates the timestamp.",
          },
          {
            t: "Debezium",
            d: "An open-source CDC platform, usually run as Kafka Connect source connectors, or as Debezium Server to send changes to other systems. Each change event carries the row before and after, the operation and source metadata such as the log position.",
            example: `{
  "before": { "id": 42, "plan": "starter" },
  "after":  { "id": 42, "plan": "growth" },
  "source": { "connector": "postgresql", "db": "app",
              "table": "subscriptions", "lsn": 24023128 },
  "op": "u",            // c=create, u=update, d=delete, r=snapshot read
  "ts_ms": 1759240931000
}`,
          },
          {
            t: "Snapshot then stream",
            d: "Take a consistent initial snapshot, then apply changes from the log position at which it was taken. Debezium also supports incremental snapshots, which re-read tables in chunks while streaming continues.",
          },
          {
            t: "Operational hazards",
            d: "Log-based CDC couples you to the database's internals, so it needs monitoring like any replica.",
            sub: [
              "Replication slots: PostgreSQL keeps WAL until the connector confirms it, so a stopped connector can fill the disk; alert on slot lag and consider max_slot_wal_keep_size",
              "Before images: PostgreSQL sends only key columns in the before image unless the table's REPLICA IDENTITY is FULL",
              "Deletes: Debezium emits a delete event followed by a tombstone so Kafka log compaction can drop the key; downstream must handle both",
            ],
          },
        ],
      },
      {
        title: "Reliable Pipeline Patterns",
        summary:
          "These patterns make pipelines safe to retry, rerun and change. The core idea is idempotency: if running a step twice gives the same result as running it once, retries and backfills stop being dangerous.\n\nThe rest deals with bad records, reprocessing history, and upstream schemas that change without asking.",
        items: [
          {
            t: "Idempotency",
            d: "Design each step so it can be retried safely without creating duplicates. This is what turns retries, restarts and backfills into routine operations.",
            sub: [
              "Staging-merge: load into a staging table, deduplicate there, then MERGE into the target in one transaction",
              "Partition overwrite: write each run's output to a partition keyed by its logical date, so a retry replaces that partition instead of appending to it",
              "Upsert on a unique key: insert or update by a natural key such as event_id, so a replay updates rows instead of adding them",
            ],
          },
          {
            t: "Exactly-once semantics",
            d: "Delivery guarantees come as at-most-once, at-least-once or exactly-once. True exactly-once only holds inside systems built for it; end to end, you usually get at-least-once delivery plus idempotent processing.",
            sub: [
              "Kafka EOS: idempotent producers stop retries from writing duplicates, and transactions commit output records atomically together with the consumer offsets; downstream consumers read with isolation.level=read_committed",
              "Practical approach: design for idempotence rather than rely on exactly-once; it also covers the sinks, such as databases and APIs, that Kafka's transactions cannot reach",
            ],
          },
          {
            t: "Dead letter queues",
            d: "Route records that keep failing (malformed, unexpected schema, failed lookup) to a separate queue with the error attached, so one poison message doesn't block the pipeline. A DLQ needs an owner, an alert on its size and a way to replay records once the fix ships.",
          },
          {
            t: "Backfilling",
            d: "Plan for reprocessing history from day one: parameterise jobs by date or partition, keep raw input immutable and make every step idempotent. A backfill then becomes the same job run over older partitions, throttled so it doesn't starve the live runs.",
          },
          {
            t: "Schema evolution",
            d: "Upstream schemas will change; compatibility rules decide who breaks. Formats such as Avro and Protobuf, combined with a schema registry, let you check compatibility before a change ships.",
            sub: [
              "Backward compatible: consumers on the new schema can read data written with the old one; upgrade consumers first",
              "Forward compatible: consumers still on the old schema can read data written with the new one; upgrade producers first",
              "Full: both at once, so producers and consumers can upgrade in any order; adding or removing optional fields (with defaults) keeps it",
            ],
          },
        ],
      },
      {
        title: "Batch & Streaming",
        summary:
          "Batch processing works on bounded datasets on a schedule, which makes it simple, efficient and easy to rerun, but results are only as fresh as the last run. Stream processing handles unbounded data as it arrives, which buys freshness at the cost of reasoning about time, ordering and state.\n\nMost enterprise AI data (CRM records, billing, documents) is fine in batch or micro-batch; reserve streaming for cases where minutes matter, such as fraud signals or live agent context.",
        items: [
          {
            t: "Batch vs stream",
            d: "Batch processes a bounded dataset in one job, today mostly on Spark or a warehouse, maximising throughput with latency in minutes or hours. Streaming processes events continuously with latency from milliseconds to seconds, using engines such as Apache Flink, Kafka Streams and Spark Structured Streaming.",
          },
          {
            t: "Lambda vs Kappa",
            d: "Two architectures for serving both historical and real-time views.",
            sub: [
              "Lambda: a batch layer recomputes accurate views while a speed layer covers recent data, merged at query time; out of favour because the same logic must be kept in sync in two systems",
              "Kappa: one streaming system for everything; to reprocess, replay the retained log through a new job version into a new output and switch readers; proposed by Jay Kreps in 2014, it depends on the log keeping enough history",
            ],
          },
          {
            t: "Event time vs processing time",
            d: "Event time is when something happened; processing time is when the system sees it. The two can differ by seconds or by days (a phone that was offline), and correct results usually need event time.",
          },
          {
            t: "Windowing strategies",
            d: "How an unbounded stream is grouped for aggregation.",
            sub: [
              "Tumbling: fixed-size windows that don't overlap, such as totals per minute",
              "Sliding (hopping): fixed-size windows that overlap, such as a 10-minute window every minute; each event lands in several windows",
              "Session: per-key windows that close after a gap of inactivity, so their length follows user behaviour",
            ],
          },
          {
            t: "Watermarks",
            d: "A watermark is the system's estimate that no more events older than time T will arrive, which lets a window close and emit its result. Events that arrive behind the watermark are late: drop them, send them to a side output, or update the result within an allowed-lateness period.",
          },
          {
            t: "State management",
            d: "Joins, aggregations and deduplication need a job to remember past events. Engines keep state in memory for speed or in RocksDB on local disk when it is large, and snapshot it to durable storage (Flink checkpoints, Kafka Streams changelog topics) so a restarted job resumes where it stopped.",
          },
        ],
      },
      {
        title: "Orchestration",
        summary:
          "An orchestrator runs pipeline steps in dependency order, on a schedule or in response to events, and handles retries, alerts and reruns. It coordinates work; the heavy processing happens in the warehouse, Spark or the services it calls.\n\nThe main design shift of recent years is from task-centric thinking (run these jobs) to asset-centric thinking (keep these datasets fresh), which puts data freshness and lineage at the centre instead of job status.",
        items: [
          {
            t: "DAGs",
            d: "A pipeline as a directed acyclic graph of tasks and dependencies. Keep tasks small, idempotent and parameterised by a logical date or partition, so any node can be rerun on its own.",
          },
          {
            t: "Airflow, Dagster, Prefect",
            d: "Three widely used open-source orchestrators, all defined in Python, with different centres of gravity.",
            sub: [
              "Apache Airflow: the most widely deployed, task-centric DAGs; Airflow 3 (2025) added DAG versioning, assets (formerly datasets) and event-driven scheduling",
              "Dagster: built around software-defined assets, the tables and models a pipeline produces, with partitions, asset checks and lineage",
              "Prefect: plain Python functions decorated as flows and tasks, suited to dynamic workflows",
            ],
          },
          {
            t: "Retries, timeouts, SLAs",
            d: "Retry transient failures with backoff, give every task a timeout, and alert when data is late, not only when a task fails. A pipeline that succeeds three hours late has still broken its dataset SLA.",
          },
          {
            t: "Sensors and triggers",
            d: "A sensor waits for a condition, such as a file landing or an upstream partition completing, before downstream work starts. Prefer deferrable or event-driven waiting, which does not hold a worker slot while idle.",
          },
          {
            t: "Asset-based thinking",
            d: "Declare the datasets that should exist, what they depend on and how fresh they must be, and let the orchestrator work out what to run. Lineage, freshness checks and targeted rebuilds then come from the same graph.",
          },
          {
            t: "Replay and backfill operations",
            d: "Treat backfills as planned operations: pick the partition range, cap concurrency so live runs are not starved, write to a new output when logic changed, reconcile, then switch readers. Record who ran it, why and with which code version.",
          },
        ],
      },
    ],
    mentalModels: [
      "Pipelines will fail: design for retries, partial failures and reprocessing.",
      "Every ingestion method has a blind spot; know whether yours can see deletes and ordering.",
      "A schema is a contract: treat it like an API, version it and enforce compatibility.",
    ],
    exercises: [
      {
        title: "Reliable pipeline for the CRM company",
        d: "Build on the source map from 2.1 and the layer design from 2.2.",
        steps: [
          "Choose an ingestion method per source (API, webhook, file, CDC, stream) and justify it by freshness need, delete visibility and source load",
          "Design CDC for the PostgreSQL app database: snapshot, slot monitoring, schema-change handling and how deletes reach every layer",
          "Draw the orchestration graph from raw to serving, marking what is batch, micro-batch or streaming",
          "Write runbooks for a failed day, a growing DLQ, a renamed source field and a 90-day backfill after a logic fix",
          "Define monitoring: freshness per dataset, consumer lag, DLQ size, reconciliation mismatches and who is paged for each",
        ],
      },
      {
        title: "Run and break CDC locally",
        d: "Follow the Debezium tutorial with Docker, pointed at a PostgreSQL database.",
        steps: [
          "Stream inserts, updates and deletes from a subscriptions table and inspect the events",
          "Stop the connector, keep writing, and watch the replication slot retain WAL",
          "Add a column, then rename one, and observe what reaches the consumer",
          "Make the consumer idempotent and prove that replaying from an earlier offset changes nothing",
        ],
      },
      {
        title: "Pipeline failure analysis",
        d: "Learn from other people's outages.",
        steps: [
          "Find three public post-mortems of data pipeline failures on engineering blogs",
          "For each, write a one-page analysis: root cause, time to detect, recovery strategy",
          "Name the pattern from this module that would have prevented or contained the failure",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "Debezium tutorial",
        url: "https://debezium.io/documentation/reference/stable/tutorial.html",
        free: true,
        note: "Hands-on CDC with Docker; the connector docs cover slots and snapshots",
      },
      {
        kind: "article",
        title: "Exactly-Once Semantics Is Possible: Here's How Apache Kafka Does It (Confluent)",
        url: "https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/",
        free: true,
      },
      {
        kind: "article",
        title: "Streaming 101: The World Beyond Batch (Tyler Akidau)",
        url: "https://www.oreilly.com/radar/the-world-beyond-batch-streaming-101/",
        free: true,
        note: "Event time and windows; follow with Streaming 102 for watermarks",
      },
      {
        kind: "article",
        title: "Questioning the Lambda Architecture (Jay Kreps)",
        url: "https://www.oreilly.com/radar/questioning-the-lambda-architecture/",
        free: true,
        note: "Where the Kappa architecture comes from",
      },
      {
        kind: "docs",
        title: "Assets (Dagster docs)",
        url: "https://docs.dagster.io/guides/build/assets",
        free: true,
        note: "Asset-based orchestration explained by its main proponent",
      },
      {
        kind: "docs",
        title: "Backfill (Apache Airflow docs)",
        url: "https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/backfill.html",
        free: true,
        note: "How backfills run in Airflow 3",
      },
    ],
  },
];
