import type { Exercise, Phase } from "../model";

/** The four deliverables every capstone produces */
export const deliverables: Exercise[] = [
  {
    title: "Architecture diagram",
    d: "Use Excalidraw, Lucidchart or a similar tool.",
    steps: [
      "Show every component, data store and external system",
      "Mark data flows, sync vs async calls and trust boundaries",
      "Highlight the latency-critical path",
    ],
  },
  {
    title: "Design document",
    d: "10–15 pages that an architecture review could sign off on.",
    steps: [
      "Requirements, including the non-functional ones: latency, throughput, availability and compliance",
      "Data model and API design",
      "Scaling strategy, with rough capacity numbers",
      "Failure modes: what breaks, what the user sees and how the system recovers",
      "Security and cost: the threat model and a monthly cost estimate",
    ],
  },
  {
    title: "Trade-off analysis",
    d: "Why you chose X over Y for each key decision.",
    steps: [
      "For each key decision, list the options you considered",
      "Name the criteria that decided it and what you gave up",
      "State what would have to change for you to choose differently",
    ],
  },
  {
    title: "Recorded walkthrough",
    d: "A 15-minute recording that explains the design.",
    steps: [
      "Follow one request or event through the system end to end",
      "Explain the three most important trade-offs",
      "Close with the biggest open risk and how you would reduce it",
    ],
  },
];

export const phase9: Phase = {
  n: 9,
  title: "Capstone: Design Complete Systems",
  weeks: "Weeks 61–68",
  summary:
    "Four end-to-end designs that pull the earlier phases together. The first, a revenue operations platform, integrates the four layers at the centre of this roadmap: the data foundation, ML, RAG and agents (Phases 2 to 5). The other three each stress a different seam: real-time scoring under a latency budget (fraud), agents taking costly actions against external APIs (travel), and regulated data shared across organisations (healthcare).\n\nEach one is a design exercise, not a build, and produces the documents an architecture review would ask for: a diagram, a 10–15 page design document, a trade-off analysis and a recorded 15-minute walkthrough. The hard part is rarely a single component but the seams between them: consistency across services, what fails and who notices, and which requirement gives way when two of them conflict.",
  modules: [
    {
      id: "9.1",
      title: "Enterprise Revenue Operations AI Platform",
      weeks: "Weeks 61–62",
      deliverable:
        "A full design pack (diagram, design document, trade-off analysis and walkthrough) for the revenue operations platform, with a written answer to each of its ten architecture questions.",
      summary:
        "A B2B SaaS company wants AI that helps sales and customer success understand their customers and take approved actions: a Customer 360, lead scoring and churn prediction, a knowledge assistant, and agents that research accounts, draft emails and propose CRM updates. It integrates the data foundation (Phase 2), ML systems (Phase 3), RAG (Phase 4) and agents (Phase 5) on one set of sources, with security and cost (Phase 8) around them.\n\nThe hard part is that the four layers consume the same data and must agree about it. A customer merged, deleted or restricted in the data layer has to be merged, deleted or restricted in the feature store, the vector index and the agent's memory as well, and every score, answer and action has to trace back through all four layers to the records that justified it.",
      topics: [
        {
          title: "Requirements",
          summary:
            "Twelve sources, four kinds of capability and a handful of boundaries that apply to all of them. Read the capabilities as consumers of one shared data foundation, not as four separate products.\n\nThe boundaries (tenant, permission, approval and budget) are the requirements most likely to be dropped under deadline pressure, so write them down first.",
          items: [
            {
              t: "Sources and their owners",
              d: "Salesforce, HubSpot, the product Postgres database, Stripe, Intercom, Zendesk, Drive, Notion, Slack, the email platform, product analytics and finance CSVs. Each has its own owner, access method and idea of who 'the customer' is.",
              sub: [
                "Overlap: two CRMs (often HubSpot for marketing, Salesforce for sales) both hold leads and contacts, so decide which owns which entity",
                "Access: APIs with rate limits, webhooks, database change capture and file drops each need a different ingestion path",
              ],
            },
            {
              t: "Customer 360 and predictions",
              d: "One view of each customer across CRM, billing, product usage and support, plus a lead score and a churn-risk score that sales and customer success can act on.",
            },
            {
              t: "Knowledge assistant",
              d: "Answers questions and summarises deals from Drive, Notion, support content and Slack, with citations a salesperson can open and check.",
            },
            {
              t: "Agentic actions with approval",
              d: "Agents research an account, create follow-up tasks, draft emails, raise health alerts and propose CRM updates. Nothing is sent to a customer and nothing changes in the CRM until a person approves it.",
            },
            {
              t: "Tenant and permission boundaries",
              d: "The company's customers are tenants of its product, so product data, tickets and shared channels belong to specific customers. An agent working on one account must never put another customer's data into a draft, and retrieval must respect each employee's access in the source system.",
            },
            {
              t: "Cost and latency budgets",
              d: "A target cost per query and per agent task, and latency targets that differ by capability: an interactive answer in seconds, an overnight scoring run in hours.",
            },
          ],
        },
        {
          title: "Data foundation",
          summary:
            "The Phase 2 layer that everything else depends on: source mapping, the four layers, ingestion, canonical schemas, entity resolution, quality and lineage. Every later layer inherits its mistakes, so a wrong merge here becomes a wrong feature, a wrong retrieval filter and a wrong email.\n\nDesign it as data products with owners, and keep the source ids on every record so anything derived can be traced and deleted.",
          items: [
            {
              t: "Source map and ownership",
              d: "For each entity and important field, name the system of record and the team that owns it. Where two systems both claim a field, write down which one wins and why before building anything.",
            },
            {
              t: "Four layers",
              d: "Raw (immutable original payloads with source ids and ingestion times), cleaned (validated and standardised), curated (Customer 360, pipeline, subscriptions, support history) and serving (feature store, RAG indexes, agent tool APIs).",
              sub: [
                "Raw is the replay point: when a rule or parser changes, you rebuild from it instead of re-pulling from rate-limited APIs",
                "Serving is per consumer: the feature store, the index and the tool APIs each read curated data, never raw",
              ],
            },
            {
              t: "Ingestion by source type",
              d: "Match the path to the source and plan for gaps, duplicates and backfills in each.",
              sub: [
                "Change data capture: the product Postgres database through logical decoding, for example with Debezium",
                "Webhooks: Stripe, Intercom and Zendesk; Stripe documents duplicate deliveries and no ordering guarantee, so deduplicate on event id and reconcile against the API",
                "APIs: incremental pulls from Salesforce and HubSpot within their rate limits, with periodic full reconciliation",
                "Files: finance CSVs validated against a contract on arrival, rejected to a quarantine area rather than half-loaded",
              ],
            },
            {
              t: "Canonical schemas",
              d: "Customer, company, lead, deal, subscription, ticket and product event, each with a stable platform id, the source ids it came from and the timestamps needed for point-in-time joins later.",
            },
            {
              t: "Entity resolution and golden records",
              d: "Match companies and people across sources on keys such as email domain and billing ids, then build one golden record with field-level survivorship. Keep merges reversible, because a wrong merge leaks one customer's data into another's view.",
              example:
                "company (golden record)\n  company_id    cmp_8f21          platform key, never reused\n  name          Acme Ltd          from salesforce\n  domain        acme.com          match key\n  arr           48,000 GBP        from stripe\n  owner         j.smith           from salesforce\n  source_ids    salesforce: 001Hx00000AbCdE\n                hubspot:    19384756\n                stripe:     cus_Q2x...\n                product_db: org_4471\n  conflicts     arr: salesforce says 52,000 GBP\n  merged_from   [cmp_2c90]        reversible\n  deleted_at    null",
            },
            {
              t: "Quality, lineage and deletes",
              d: "Quality rules with named owners and alerts (freshness, completeness, duplicate rate), lineage from each source record to every feature, chunk and tool response built from it, and a delete that propagates along that lineage.",
            },
          ],
        },
        {
          title: "ML foundation",
          summary:
            "Two models from Phase 3, lead scoring and churn risk, on top of the curated data. Most of the design effort goes into the target definitions and point-in-time features, not the algorithm.\n\nThe trade-off to watch is freshness against simplicity: scores that update daily need far less machinery than scores that update on every event.",
          items: [
            {
              t: "Target definitions",
              d: "Write each target as a precise rule with a prediction time and a window, for example 'lead becomes an opportunity within 90 days of creation' or 'subscription not renewed at the end of its term'.",
              sub: [
                "Churn: decide whether downgrades and partial seat reductions count, and whether you predict logo churn or revenue churn",
                "Leakage: exclude fields that are only filled in once the outcome is known, such as a lost reason or a cancellation date",
              ],
            },
            {
              t: "Point-in-time features",
              d: "Training features must be the values known at prediction time. CRM fields such as stage and owner are overwritten in place and field history is often partial, so capture changes into the raw layer yourself.",
            },
            {
              t: "Training vs online features",
              d: "Decide per feature how fresh it must be at scoring time: usage trends and billing state may be fine daily, while 'visited the pricing page an hour ago' needs a streaming path.",
            },
            {
              t: "Feature store decision",
              d: "Options range from warehouse tables with point-in-time joins and batch scoring, to an open-source store such as Feast, to a managed platform. It hinges on whether any model needs online features, how many models will share features, and who will operate it.",
            },
            {
              t: "Registry, rollout and rollback",
              d: "Register each model with its training data snapshot, feature definitions, evaluation results and approval, then roll out through shadow scoring or a canary. Scores written back into the CRM outlive the model that produced them, so rollback includes rewriting them.",
            },
            {
              t: "Monitoring and delayed labels",
              d: "Churn labels arrive months after the prediction, so watch input drift, score distribution and calibration in the meantime, and backtest once outcomes land.",
            },
          ],
        },
        {
          title: "RAG foundation",
          summary:
            "The Phase 4 layer: documents from Drive, Notion, support content and Slack turned into a permission-aware index, with an offline ingestion path and an online query path. Enterprise documents change, move and change permissions, so the sync is harder than the first load.\n\nThe central trade-off is retrieval quality against isolation: every filter that protects a boundary also narrows what the model can see, and has to be tested as carefully as relevance.",
          items: [
            {
              t: "Source connectors and sync",
              d: "Incremental sync through each source's change feed or modified-since queries, with deletes and permission changes treated as first-class events, not only new content.",
              sub: [
                "Slack: its API terms (updated in 2025) forbid third-party apps from bulk export, persistent indexes of other organisations' data and LLM training on API data; an internal app on your own workspace is in a different position, but check the current terms and consider Slack's real-time search API instead of an index",
                "Threads: index a Slack thread or a support ticket as one unit, not message by message",
              ],
            },
            {
              t: "Parsing, OCR and chunking",
              d: "Choose parsers per format (Google Docs, Notion pages, PDFs, scans needing OCR) and chunk along the document's structure. Record the parser and chunker version on every chunk so you know what to rebuild when either changes.",
            },
            {
              t: "Metadata and embeddings",
              d: "Each chunk carries its source id and version, owner, last-modified time, account id where it concerns one customer, and the embedding model that produced its vector.",
            },
            {
              t: "Permission-aware retrieval",
              d: "Filter by the asking user's access in the source system and by the account in scope, inside the retrieval service rather than in each caller.",
              sub: [
                "ACL sync: sharing settings change after indexing, so permissions need their own sync and a staleness limit",
                "Tenant isolation: if the platform serves more than one company or business unit, give each its own namespace or index, or enforce a mandatory tenant filter in one place",
              ],
            },
            {
              t: "Hybrid search and re-ranking",
              d: "Combine keyword search, which finds account names, product codes and ticket ids, with vector search for meaning, then re-rank the merged candidates.",
            },
            {
              t: "Eval dataset and metrics",
              d: "A set of real questions from sales and customer success with the documents that should answer them. Measure retrieval recall, answer faithfulness, citation accuracy, and permission-leak cases that must return nothing.",
            },
          ],
        },
        {
          title: "Agent foundation",
          summary:
            "The Phase 5 layer: agents that read customer data and knowledge through tools and propose actions that a person approves. The tools are the product; the model only decides which to call.\n\nThe trade-off is autonomy against control. Each extra thing an agent may do alone saves a person time and adds a failure you must detect and undo.",
          items: [
            {
              t: "Tool catalogue",
              d: "Narrow, typed tools: read the Customer 360, search knowledge, list open tickets, draft an email, create a follow-up task and propose a CRM update. Each tool enforces the account scope and the user's permissions itself.",
              example:
                "tool: propose_crm_update          write-capable, needs approval\ninput:\n  account_id   string   must match the session's account scope\n  field        enum     next_step | close_date | stage\n  new_value    string\n  evidence     [record_id | chunk_id]   at least one\noutput:\n  proposal_id  string\n  status       \"pending_approval\"\nnever:\n  writes to the CRM itself; the approval service does",
            },
            {
              t: "Read-only vs write-capable",
              d: "Keep read tools and write tools separate, give write tools approval gates, and run the agent with the requesting user's delegated permissions rather than a shared service account that can see everything.",
            },
            {
              t: "State and memory",
              d: "Persist each run's state so a task survives restarts and can wait for approval. Long-term memory (account notes, user preferences) is keyed by account and user, and is derived data that deletes must reach.",
            },
            {
              t: "Audit log",
              d: "Record every tool call with its inputs, outputs, the user it acted for, the approver and the model and prompt versions, so any action can be replayed and explained.",
            },
            {
              t: "Failure and escalation",
              d: "Timeouts, retries with idempotency keys on every write, step, time and budget limits per task, a fallback to a read-only answer, and escalation to a person when a limit is hit or the evidence conflicts.",
            },
            {
              t: "Agent metrics",
              d: "Quality (task success, how often drafts are approved unedited), safety (blocked actions, leak tests), latency and cost per task, tracked per capability rather than as one average.",
            },
          ],
        },
        {
          title: "Key decisions",
          summary:
            "The brief's ten architecture questions, grouped where they share a cause. None has one right answer; the review looks for the options you weighed, what the choice hinges on and what you gave up.\n\nAnswer them after the four foundations are drafted, because most of the answers depend on what lineage and metadata you decided to keep.",
          items: [
            {
              t: "Deletes and reprocessing",
              d: "How do you keep a deleted customer out of the vector index and the training set, and how do you reprocess every document after a parser change?",
              sub: [
                "Options: hard delete along lineage, tombstones filtered at query time, or periodic rebuilds; for reprocessing, rebuild into a new index and switch over, or re-parse only the affected versions in place",
                "Hinges on: how fine-grained your lineage is, legal deadlines for deletion, whether trained models must be retrained without the data, and the cost of a full re-embed",
              ],
            },
            {
              t: "Tenant isolation for agents",
              d: "How do you stop an agent reading another tenant's documents?",
              sub: [
                "Options: a namespace or index per tenant, a shared index with a mandatory filter enforced in the retrieval service, or checks in each tool",
                "Hinges on: tenant count and index sizes, where tenant context is set (the session, never the model), and whether one missed filter anywhere is an acceptable risk",
              ],
            },
            {
              t: "Source conflicts and staleness",
              d: "How do you handle CRM and billing data that conflict, and how do you detect that a RAG source is stale?",
              sub: [
                "Options for conflicts: a system of record per field, most recent wins, or flag the conflict to a data steward and show both values",
                "Options for staleness: sync lag against the source's change feed, document age against an expected review cycle, or owner attestation",
                "Hinges on: which system is authoritative for which fact, and what a wrong or outdated value costs when an agent acts on it",
              ],
            },
            {
              t: "Workflows, agents and approvals",
              d: "When should the system use a workflow rather than an agent, and how do you prevent an unapproved email?",
              sub: [
                "Options: a fixed workflow, a workflow with one model step, or an agent choosing its own tools; for approval, a gate in the agent's instructions, in the tool, or in a separate sending service that only accepts an approval record",
                "Hinges on: how predictable the task is, the cost of a wrong action, and which controls still hold if the model is manipulated by injected content",
              ],
            },
            {
              t: "Model rollback",
              d: "How do you roll back a bad lead-scoring model?",
              sub: [
                "Options: point serving back at the previous registry version, keep both versions scoring in shadow so the fallback is always warm, or fall back to rules",
                "Hinges on: how quickly you detect the problem, and whether scores already written to the CRM and acted on by salespeople need rewriting or flagging",
              ],
            },
            {
              t: "Traceability and unit cost",
              d: "How do you trace an answer to its document, chunk, parser version, embedding model and query, and what is the cost per query and per agent task?",
              sub: [
                "Options for tracing: a trace record per request, distributed tracing spans across services, or both",
                "Options for cost: meter tokens, retrieval and tool calls per request and attribute them to a team or tenant, then allocate shared costs (indexes, feature store) by a stated rule",
                "Hinges on: retention of traces that contain customer data, and whether pricing or chargeback must track real cost",
              ],
            },
          ],
        },
      ],
      mentalModels: [
        "Each layer consumes the one below, so a mistake in entity resolution becomes a wrong feature, a wrong filter and a wrong email.",
        "Anything derived from a source record (a feature, a chunk, a vector, a memory) must be findable from it, or it can't be deleted or rebuilt.",
        "The model proposes, a person or a policy approves, and a separate service acts.",
      ],
      exercises: [
        ...deliverables,
        {
          title: "Answer the architecture questions",
          d: "A short written answer to each of the ten questions, consistent with your design document.",
          steps: [
            "For each question, list at least two options and the one you chose",
            "Name the component in your diagram that enforces the answer",
            "Describe the test or alert that would show the answer has stopped holding",
            "Follow one deleted customer through every store and confirm nothing derived from them survives",
            "Estimate the cost of one knowledge query and one agent task, and show the arithmetic",
          ],
        },
      ],
      resources: [
        {
          kind: "paper",
          title: "SaaS Tenant Isolation Strategies (AWS whitepaper)",
          url: "https://docs.aws.amazon.com/whitepapers/latest/saas-tenant-isolation-strategies/saas-tenant-isolation-strategies.html",
          free: true,
          note: "AWS now marks it as historical reference, but the silo, pool and bridge models still apply",
        },
        {
          kind: "docs",
          title: "PostgreSQL: Row Security Policies",
          url: "https://www.postgresql.org/docs/current/ddl-rowsecurity.html",
          free: true,
          note: "Tenant filters enforced by the database; owners and BYPASSRLS roles skip them",
        },
        {
          kind: "docs",
          title: "Implement multitenancy (Pinecone)",
          url: "https://docs.pinecone.io/guides/index-data/implement-multitenancy",
          free: true,
          note: "Namespace per tenant vs metadata filtering, with the isolation and cost trade-offs",
        },
        {
          kind: "docs",
          title: "Receive Stripe events in your webhook endpoint",
          url: "https://docs.stripe.com/webhooks",
          free: true,
          note: "Retries, duplicate deliveries and no ordering guarantee: what any webhook source demands",
        },
        {
          kind: "docs",
          title: "OpenLineage documentation",
          url: "https://openlineage.io/docs/",
          free: true,
          note: "An open standard for lineage events: jobs, runs and datasets",
        },
      ],
    },
    {
      id: "9.2",
      title: "Enterprise Fraud Detection System",
      weeks: "Weeks 63–64",
      deliverable:
        "A full design pack for a fraud scoring system that meets a 100 ms budget at 100K transactions a second, including a per-component latency budget.",
      summary:
        "Score every payment for fraud within a tight latency budget, and explain each decision to an analyst and an auditor. It pulls together data pipelines and data mesh (Phase 2), feature stores and model serving (Phase 3), RAG over past cases (Phase 4), event-driven ingestion (Phase 6), and audit and security (Phase 8).\n\nThe hard part is the latency budget and the feature freshness it forces. At 100K transactions a second, every enrichment lookup and every explanation must fit inside 100 ms, and the features used at scoring time must match the ones the model was trained on.",
      topics: [
        {
          title: "Requirements",
          summary:
            "A throughput target, a latency budget, and an explainability and audit bar. Read them as constraints on each other: the latency budget limits which enrichments and which explanation methods are possible at all.",
          items: [
            {
              t: "100K transactions per second",
              d: "Ingest from several sources (card network, web, mobile, partners) at a sustained 100K events a second, with headroom for peaks such as sale days.",
              sub: [
                "Partitioning: key by account or card so each account's state stays on one worker",
                "Back-pressure: decide what happens when scoring falls behind: queue, degrade to rules, or approve by default",
              ],
            },
            {
              t: "Real-time enrichment",
              d: "Join each transaction with the customer profile, device telemetry and geolocation before scoring. Every lookup sits on the hot path, so it needs a low-latency store or precomputed features, not a warehouse query.",
            },
            {
              t: "Sub-100 ms detection",
              d: "Score each transaction within 100 ms end to end, so the payment can be approved, declined or held in time. Split the budget across ingestion, enrichment, scoring and response, and measure each part.",
            },
            {
              t: "Explainable decisions",
              d: "Every flag carries reasons an analyst can act on and a customer or regulator can be given, such as the top contributing factors. Store the explanation with the decision rather than recomputing it later against a newer model.",
            },
            {
              t: "Audit and retention",
              d: "Keep an immutable record of each decision: input features, model version, score, threshold and outcome. Retention periods come from financial regulation, and personal data must still be removed once they expire.",
            },
          ],
        },
        {
          title: "Architecture components",
          summary:
            "A streaming backbone, a stream processor that computes features, a feature store that serves them, a model server on the scoring path and analyst tools off it. For each component, keep asking whether it sits on the 100 ms path.",
          items: [
            {
              t: "Event-driven ingestion",
              d: "Kafka or Kinesis as the durable backbone. Every transaction is an event, partitioned by account so ordering holds per account.",
            },
            {
              t: "Stream processing",
              d: "Flink or Spark Structured Streaming computes rolling features (spend in the last hour, new device, distance from the last transaction) using keyed state and checkpoints. Flink handles each event as it arrives, while Spark's default micro-batches add latency, which matters on a 100 ms budget.",
            },
            {
              t: "Feature store",
              d: "Feast or Tecton keeps an online store for millisecond lookups at scoring time and an offline store with point-in-time correct history for training, so the model sees the same features in both.",
            },
            {
              t: "Model serving",
              d: "Serve the fraud models, usually gradient-boosted trees or small neural networks, with NVIDIA Triton or a similar model server. vLLM is built for large language models and doesn't belong on this path.",
              sub: [
                "Tree models: Triton's FIL backend serves XGBoost and LightGBM models on GPU or CPU",
                "Dynamic batching: group concurrent requests without breaking the latency budget",
                "Shadow and canary: run a new model on live traffic alongside the current one before it makes decisions",
              ],
            },
            {
              t: "RAG for historical patterns",
              d: "Vector search over confirmed past fraud cases finds similar patterns, and an LLM can summarise them for an analyst. This belongs in the investigation workflow, off the 100 ms path; similarity scores can still feed the model as precomputed features.",
            },
            {
              t: "Analyst dashboard",
              d: "Superset or Metabase for fraud trends, alert queues and model performance, reading from an analytical store rather than the operational one.",
            },
          ],
        },
        {
          title: "Key decisions",
          summary:
            "Each decision has more than one defensible answer. What the review looks for is the options you weighed, the criteria that decided it and what you gave up.",
          items: [
            {
              t: "Batch vs stream processing",
              d: "Streaming gives fresh features at scoring time but costs more to build and run; batch is simpler and cheaper but features lag by hours. Most designs mix both, so the question is which features must be fresh and how much fraud slips through while a feature is stale.",
            },
            {
              t: "Consistency model",
              d: "Strong consistency on values like a card's running spend stops two concurrent transactions from both seeing the same unspent limit, but adds coordination latency. Eventual consistency is faster but leaves a short window to exploit; the choice hinges on which values an attacker can race and what that window costs.",
            },
            {
              t: "Data mesh vs data lake",
              d: "A data mesh lets each source domain (cards, payments, identity) own and publish its data as a product; a central lake gives one team control of quality and one place to build training sets. It hinges on how many source teams there are, how mature they are, and how much cross-domain joining the models need.",
            },
            {
              t: "Explainability strategy",
              d: "SHAP gives consistent per-feature attributions and has a fast exact algorithm for tree models; LIME works with any model but is slower and less stable; hand-built reason codes are fast and readable but must be maintained. It hinges on the model type, whether explanations are computed inside the latency budget or afterwards, and who reads them.",
            },
          ],
        },
      ],
      mentalModels: [
        "Draw the 100 ms path first. Everything off it can be slower, cheaper and more elaborate.",
        "A fraud model is only as good as the match between its training features and its serving features.",
      ],
      exercises: [...deliverables],
      resources: [
        {
          kind: "docs",
          title: "Feast documentation",
          url: "https://docs.feast.dev/",
          free: true,
          note: "Online and offline stores, point-in-time correct training data",
        },
        {
          kind: "docs",
          title: "Apache Flink: Stateful Stream Processing",
          url: "https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/",
          free: true,
          note: "Keyed state, checkpoints and exactly-once state consistency",
        },
        {
          kind: "docs",
          title: "NVIDIA Triton Inference Server",
          url: "https://docs.nvidia.com/deeplearning/triton-inference-server/user-guide/docs/index.html",
          free: true,
        },
        {
          kind: "docs",
          title: "SHAP documentation",
          url: "https://shap.readthedocs.io/en/latest/",
          free: true,
        },
      ],
    },
    {
      id: "9.3",
      title: "Agentic Travel Planning System",
      weeks: "Weeks 65–66",
      deliverable:
        "A full design pack for a multi-agent travel planner, including a tool permission table and the compensation plan for a partly failed booking.",
      summary:
        "A set of cooperating agents that plans a trip, researches options, books it and keeps it within budget, with the traveller approving the decisions that matter. It exercises agent patterns, tools, state and human approval (Phase 5), RAG (Phase 4), sagas and integration with external services (Phase 6), and least-privilege design for AI (Phase 8).\n\nThe hard part is that agents take real, costly actions against third-party APIs that fail, time out and change prices. You have to decide what an agent may do alone, how a half-finished booking is undone, and how a plan that runs for days keeps its state consistent across agents.",
      topics: [
        {
          title: "Requirements",
          summary:
            "Planning, research, booking and budgeting, with a person in the loop. The requirements that involve money and irreversible actions deserve most of the design effort.",
          items: [
            {
              t: "Multi-agent itinerary planning",
              d: "Specialised agents cooperate to turn a request ('ten days in Japan in April, mid-range budget') into a day-by-day plan. Justify each agent, since one agent with good tools is often simpler and more reliable.",
            },
            {
              t: "RAG for destination content",
              d: "Retrieve destination guides, hotel details and activities from curated sources. Prices and availability change by the minute, so they come from live APIs, not the index.",
            },
            {
              t: "Booking integrations",
              d: "Book flights, hotels and activities through partner APIs. A trip is several bookings that can fail partway, so each needs a compensating action (cancel or refund) for when a later step fails.",
            },
            {
              t: "Human-in-the-loop",
              d: "The traveller approves expensive, irreversible or ambiguous decisions before the system acts, with enough context to decide quickly.",
            },
            {
              t: "Budget tracking",
              d: "Track committed and planned spend against the budget, including exchange rates and fees, and optimise the plan within it.",
            },
          ],
        },
        {
          title: "Architecture components",
          summary:
            "An orchestrator with durable state, retrieval over curated content, narrow tools around external APIs, memory and approval checkpoints. Most failures happen at the tool boundary, so design it like any other integration layer.",
          items: [
            {
              t: "Multi-agent orchestration",
              d: "Planner, researcher, booker and budget manager roles, coordinated by a supervisor or a defined graph (for example LangGraph) with persisted state, so a plan survives restarts and can wait days for approval.",
            },
            {
              t: "RAG with a vector database",
              d: "Destination, hotel and activity content indexed with metadata (location, season, price band) for filtered retrieval. Treat third-party content as untrusted: a hotel description can carry an indirect prompt injection.",
            },
            {
              t: "Tool integration",
              d: "Flight, hotel, weather and payment APIs wrapped as narrow tools with typed inputs, timeouts and retries.",
              sub: [
                "Idempotency: every booking call carries an idempotency key, or checks for an existing booking before retrying, so a retry never double-books",
                "Payments: use the payment provider's tokenisation so card data never passes through the model or your logs, which keeps PCI DSS scope small",
                "Partner limits: each API has its own rate limits and quotas that the orchestrator must respect",
              ],
            },
            {
              t: "Memory management",
              d: "Short-term memory for the current planning session and long-term memory of preferences and past trips. Long-term memory holds personal data, so it needs consent, retention limits and a way to delete it.",
            },
            {
              t: "Human-in-the-loop checkpoints",
              d: "The workflow pauses at defined points, persists its state, presents a proposal and resumes on approve, edit or reject. The checkpoint must show the exact action and cost that will run.",
            },
          ],
        },
        {
          title: "Key decisions",
          summary:
            "Most of these decisions are about control: how much autonomy each agent gets, and where a person or a hard rule takes over. Frame each one by the cost of a wrong action.",
          items: [
            {
              t: "Agent coordination pattern",
              d: "A central orchestrator is easier to trace, test and constrain; decentralised agents that hand off to each other are more flexible but harder to debug and can loop. It hinges on how predictable the workflow is: a mostly fixed flow suits a defined graph, open-ended research suits more autonomy.",
            },
            {
              t: "Memory strategy",
              d: "Shared memory keeps agents consistent but lets one agent's mistake or injected content spread to the rest; per-agent memory contains errors but needs explicit hand-offs. It hinges on how much context agents really need to share and who is allowed to write to shared state.",
            },
            {
              t: "Tool permissioning",
              d: "Decide what each agent may do alone, for example search and hold freely, book within limits, and pay only with approval. It hinges on reversibility, the money at stake, cancellation terms, and how quickly you can detect a wrong action.",
            },
            {
              t: "Human escalation criteria",
              d: "Escalate too often and people stop reading the approvals; too rarely and the system spends money it shouldn't. Criteria can combine cost thresholds, irreversibility, low confidence and conflicts with stated preferences, and they hinge on the cost of a wrong action against the cost of an interruption.",
            },
          ],
        },
      ],
      mentalModels: [
        "Give each agent the smallest set of tools that does its job. The model's judgement is not an access control.",
      ],
      exercises: [...deliverables],
      resources: [
        {
          kind: "docs",
          title: "LangGraph: Interrupts",
          url: "https://docs.langchain.com/oss/python/langgraph/interrupts",
          free: true,
          note: "Pausing for human approval, checkpointed state and resuming",
        },
        {
          kind: "article",
          title: "Building Effective Agents (Anthropic)",
          url: "https://www.anthropic.com/engineering/building-effective-agents",
          free: true,
          note: "Workflows vs agents, and when orchestrator-workers is worth it",
        },
        {
          kind: "docs",
          title: "OWASP LLM06:2025 Excessive Agency",
          url: "https://genai.owasp.org/llmrisk/llm062025-excessive-agency/",
          free: true,
          note: "Excessive functionality, permissions and autonomy, and how to limit each",
        },
      ],
    },
    {
      id: "9.4",
      title: "Healthcare Patient Record Integration & Risk Prediction",
      weeks: "Weeks 67–68",
      deliverable:
        "A full design pack for a patient record integration and readmission risk platform, including an inventory of every copy of patient data and the control on each.",
      summary:
        "Bring patient records from several hospital systems into one normalised view, and predict readmission risk for clinicians. It exercises data integration, code normalisation and data mesh (Phase 2), ML system design (Phase 3), RAG (Phase 4), regional deployment (Phase 7), and security, compliance and data residency (Phase 8).\n\nThe hard parts are messy, inconsistent source data and a regulatory bar that applies to every copy of it. A risk model is only useful if clinicians trust it, and trust depends on clear explanations and on knowing how the model performs for patients like theirs.",
      topics: [
        {
          title: "Requirements",
          summary:
            "Regulatory safeguards, integration across heterogeneous sources, standard vocabularies, a prediction and explanations for clinicians. Compliance applies to every requirement below, not only the first.",
          items: [
            {
              t: "HIPAA compliance",
              d: "Protect electronic protected health information (ePHI) with the Security Rule's administrative, physical and technical safeguards, including access control, audit controls and transmission security.",
              sub: [
                "Encryption: an 'addressable' specification under the current Security Rule, meaning you implement it or document why an equivalent control is reasonable; a rule proposed in January 2025 would make it required, so design for encryption everywhere",
                "Business associate agreements: every vendor that handles PHI, including cloud and model API providers, needs a BAA",
                "Minimum necessary: users and services see only the PHI their task requires (a Privacy Rule standard)",
                "Audit trails: record who accessed which record and when, and actually review the logs",
              ],
            },
            {
              t: "EHR integration",
              d: "Ingest from several hospital systems (Epic, Oracle Health and others) that use different formats: HL7 v2 messages, FHIR APIs, C-CDA documents and flat-file exports.",
            },
            {
              t: "Code normalisation",
              d: "Map local codes to standard vocabularies so records from different hospitals mean the same thing.",
              sub: [
                "ICD-10-CM: diagnoses; the US clinical modification of the WHO's ICD-10, maintained by the CDC's National Center for Health Statistics",
                "LOINC: lab tests and other clinical observations",
                "Unmapped codes: route them to a terminology review queue instead of dropping them silently",
                "Others you will meet: SNOMED CT for clinical terms, RxNorm for medications",
              ],
            },
            {
              t: "Readmission risk prediction",
              d: "Predict the risk that a patient returns to hospital soon after discharge (commonly within 30 days) so care teams can intervene. Validate across hospitals and patient subgroups, since a model trained on one population can underperform on another.",
            },
            {
              t: "Clinician-facing explanations",
              d: "Show the factors behind each score in clinical terms (recent admissions, lab trends, missed follow-ups), not raw feature names, and make clear the score supports a decision rather than making it.",
            },
          ],
        },
        {
          title: "Architecture components",
          summary:
            "Secure ingestion, a terminology layer, versioned models, retrieval and continuous compliance checks. Count the copies of patient data each component creates (logs, caches, embeddings, prompts, backups), because every one of them is in scope.",
          items: [
            {
              t: "Secure data pipelines",
              d: "Encrypted transport from each hospital, encrypted storage, and an audit record for every read and transformation of PHI. Keep raw feeds separate from normalised data and restrict who can see each.",
            },
            {
              t: "Data normalisation",
              d: "A terminology service maps local codes to ICD-10-CM and LOINC, versions its mappings, and records which mapping produced each normalised value.",
            },
            {
              t: "Model registry with versioning",
              d: "Each model version is stored with its training data snapshot, validation results by hospital and subgroup, and approval record, so any past prediction can be traced to the exact model that made it.",
            },
            {
              t: "RAG over similar patient histories",
              d: "Retrieve comparable cases to give clinicians context. The retrieved records are PHI about other patients, so decide whether to de-identify them, limit them to the clinician's own organisation, or show only aggregates.",
            },
            {
              t: "Compliance monitoring",
              d: "Continuously check access logs for unusual patterns (one user opening many records, access with no care relationship), verify data stays in approved regions, and alert on violations.",
            },
          ],
        },
        {
          title: "Key decisions",
          summary:
            "In healthcare, compliance and trust are design inputs, not reviews at the end. Each decision below changes who holds the data, who is accountable for it, or what a clinician sees.",
          items: [
            {
              t: "Compliance architecture",
              d: "Options range from one hardened platform with central controls to per-hospital enclaves with their own keys and access policies. It hinges on how much control each hospital demands, who holds the encryption keys, and how audit evidence is produced for each organisation.",
            },
            {
              t: "Data mesh by hospital",
              d: "Treating each hospital as a domain that publishes normalised data products keeps ownership close to the source and fits separate legal entities; a central integration team gives consistent quality and faster cross-hospital models. It hinges on each hospital's data maturity and on who is accountable for mapping quality.",
            },
            {
              t: "Clinician-friendly explainability",
              d: "Options include feature attributions such as SHAP translated into clinical language, simpler models that are interpretable by design, and similar-patient examples. It hinges on how much accuracy you would trade for interpretability, how explanations are validated with clinicians, and whether they fit the clinical workflow.",
            },
            {
              t: "Data residency",
              d: "A requirement to keep patient data in-region usually comes from state law, hospital contracts or non-US regulation rather than from HIPAA itself. Options range from a separate deployment per jurisdiction to a global control plane with regional data planes; it hinges on which obligations apply and whether models may be trained across regions, for example on de-identified data.",
            },
          ],
        },
      ],
      mentalModels: [
        "Every copy of patient data is in scope for compliance, including logs, caches, embeddings and prompts. Count the copies.",
      ],
      exercises: [...deliverables],
      resources: [
        {
          kind: "docs",
          title: "Summary of the HIPAA Security Rule (HHS)",
          url: "https://www.hhs.gov/hipaa/for-professionals/security/laws-regulations/index.html",
          free: true,
        },
        {
          kind: "docs",
          title: "HL7 FHIR Overview",
          url: "https://hl7.org/fhir/overview.html",
          free: true,
        },
        {
          kind: "docs",
          title: "About LOINC",
          url: "https://loinc.org/about/",
          free: true,
        },
        {
          kind: "docs",
          title: "ICD-10-CM (CDC National Center for Health Statistics)",
          url: "https://www.cdc.gov/nchs/icd/icd-10-cm/index.html",
          free: true,
        },
      ],
    },
  ],
};
