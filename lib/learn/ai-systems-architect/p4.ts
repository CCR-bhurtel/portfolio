import type { Phase } from "../model";

export const phase4: Phase = {
  n: 4,
  title: "LLM Applications & RAG",
  weeks: "Weeks 25–31",
  summary:
    "Retrieval-augmented generation (RAG) turns governed enterprise knowledge into grounded context: the model answers from passages your system retrieved, filtered by what the user may see, and cites them. It builds directly on the document pipeline from Phase 2 and on the LLM basics in module 4.1.\n\nRAG quality is a chain that runs from source to citation (parsing, metadata, chunking, embedding, retrieval, permission filtering, re-ranking, context, answer), and the answer is only as good as its weakest link. Design the offline indexing path and the online query path as separate systems, and build the evaluation set on day one, because it is the only way to tell which link broke.",
  modules: [
    {
      id: "4.1",
      title: "LLM Application Foundations",
      weeks: "Week 25",
      deliverable:
        "A design for one LLM feature: model choice and routing, a latency and cost budget per request, and a 30-case eval set.",
      summary:
        "The working knowledge an architect needs before building on a language model: what a token and a context window cost, how to get structured and repeatable output, how to choose and route between models, and how to know whether the feature works.\n\nAn LLM call is a slow, metered and non-deterministic dependency. Most design decisions here trade quality against latency and cost per request, and none of them can be made without a small eval set to measure against.",
      topics: [
        {
          title: "Tokens, Context & Sampling",
          summary:
            "Models read and write tokens, not characters, and every token in the prompt and the answer costs money and time. The context window is the model's whole working memory for one call.\n\nThe central trade-off is how much to put in the context: more gives the model more to work with, but raises cost and latency and can bury the part that matters.",
          items: [
            {
              t: "Tokens and tokenisers",
              d: "A tokeniser splits text into subword pieces; an English word is often one to two tokens, but code, numbers and non-Latin scripts can take many more. Price, latency and context limits are all counted in tokens, so measure with the model's own tokeniser.",
            },
            {
              t: "Context window limits",
              d: "The maximum number of input plus output tokens in one call. Output usually has its own, smaller cap, and a long prompt leaves less room for the answer.",
            },
            {
              t: "Long context vs retrieval",
              d: "A large window does not replace retrieval for an enterprise corpus.",
              sub: [
                "Scale: a company's documents are far larger than any window",
                "Cost and latency: every call pays for every input token, and prefill time grows with prompt length",
                "Attention: models use information in the middle of a long prompt less reliably (Lost in the Middle), and effective context is often shorter than the advertised limit (RULER)",
                "Control: retrieval lets you filter by permission and freshness, and cite exactly what was used",
              ],
            },
            {
              t: "Sampling parameters",
              d: "Temperature and top-p control how the next token is chosen: low values make output more focused and repeatable, high values more varied. Use low values for extraction and classification, higher for drafting.",
            },
            {
              t: "Determinism limits",
              d: "Temperature 0 reduces variation but does not guarantee identical output: GPU arithmetic, request batching and model updates can all change the result, and some models ignore or restrict sampling settings. Design tests and caches for 'usually the same', and pin model versions where the provider allows.",
            },
          ],
        },
        {
          title: "Prompts & Structured Output",
          summary:
            "The prompt is the program: a system prompt sets role, rules and output format, and the user turn carries the task and data. Structured output turns free text into data your code can trust enough to parse.\n\nThe trade-off is between flexibility and control. The more of the output you constrain and validate, the more reliably it plugs into software, but no constraint makes the content itself correct.",
          items: [
            {
              t: "System prompts",
              d: "Stable instructions that apply to every turn: role, scope, rules, tone and output format. Keep them versioned like code and change them only against an eval run.",
            },
            {
              t: "Prompt design basics",
              d: "Clear, specific instructions beat clever wording.",
              sub: [
                "Separate instructions from data: wrap documents and user input in clear delimiters or tags",
                "Few-shot examples: show two or three input-output pairs for format and edge cases",
                "Say what to do when unsure: 'answer only from the sources; if they don't say, reply that you don't know'",
                "Ask for reasoning before the answer when the task needs it, and keep it out of the parsed output",
              ],
            },
            {
              t: "Structured outputs",
              d: "Ask for JSON that matches a schema. With constrained decoding (offered by the major APIs and by open-source inference servers) the model can only produce tokens that keep the output valid against the schema.",
              example:
                '{\n  "type": "object",\n  "properties": {\n    "intent":   { "enum": ["billing", "bug", "how_to", "other"] },\n    "priority": { "enum": ["low", "normal", "urgent"] },\n    "summary":  { "type": "string", "maxLength": 280 }\n  },\n  "required": ["intent", "priority", "summary"],\n  "additionalProperties": false\n}',
            },
            {
              t: "Validate after parsing",
              d: "A schema guarantees shape, not truth: the JSON can be valid and the values wrong. Validate business rules in code (ids exist, dates are in range, enums make sense together), then retry with the error, fall back or send to review.",
            },
            {
              t: "Function calling basics",
              d: "The model returns a tool name and JSON arguments instead of text; your code runs the tool and sends the result back. The model never executes anything itself. Tool design, permissions and approval are covered in Phase 5.",
            },
          ],
        },
        {
          title: "Embeddings & Model Selection",
          summary:
            "Two model choices shape every LLM feature: the generation model, which sets quality, latency and price, and the embedding model, which sets what retrieval can find. Both are replaceable, but replacing the embedder means re-embedding the whole corpus.\n\nThe trade-off is capability against cost and speed. Most production systems route easy requests to small, cheap models and keep the large ones for the hard cases.",
          items: [
            {
              t: "Embedding model choice",
              d: "Pick on your own queries and documents, not on a leaderboard alone.",
              sub: [
                "Dimension: more dimensions cost more storage and memory per vector; some models are trained so vectors can be truncated to fewer dimensions with modest loss (Matryoshka-style)",
                "Domain fit: general models can miss legal, medical or internal jargon; test on your corpus",
                "Multilingual: if users ask in one language about documents in another, you need a model trained for cross-lingual retrieval",
                "Input limit: text beyond the model's maximum input is truncated, which caps chunk size",
                "Leaderboards: MTEB compares models across many tasks; treat it as a shortlist, not a verdict",
              ],
            },
            {
              t: "Re-embedding cost",
              d: "Vectors from different embedding models are not comparable, so changing the model means re-embedding every chunk and every query together. Plan for it: store the model id with each vector and budget a full rebuild.",
            },
            {
              t: "Model selection and routing",
              d: "Choose the smallest model that passes your eval set, and route by task: a small model for classification and extraction, a larger one for multi-step reasoning. A router can be simple rules or a classifier, with a fallback model when the primary fails or is overloaded.",
            },
            {
              t: "Prompt caching",
              d: "Providers can cache a repeated prompt prefix, which lowers the cost and time to first token of later calls that reuse it. A hit needs an exact prefix match, so put stable content (system prompt, tool definitions, reference documents) first and variable content last.",
            },
            {
              t: "Batch processing",
              d: "Work that doesn't need an answer now (bulk classification, summarising a backlog, contextualising chunks at ingest) can go through the providers' asynchronous batch APIs, which are cheaper per token in exchange for delayed results.",
            },
          ],
        },
        {
          title: "Latency, Cost & Evals",
          summary:
            "An LLM feature has a latency budget, a cost per request and a quality bar, and you can only manage what you measure. Evals are the unit tests of LLM features: without them every prompt or model change is a guess.\n\nStart small and specific. Thirty well-chosen cases drawn from real usage catch more regressions than a large generic benchmark.",
          items: [
            {
              t: "Latency anatomy",
              d: "Total time is roughly time to first token (TTFT) plus output tokens times the time per output token. TTFT grows with prompt length and queueing; generation time grows with answer length.",
              sub: [
                "Streaming: show tokens as they arrive, so perceived latency is TTFT, not total time",
                "Shorter outputs: capping or tightening the answer is often the biggest latency win",
                "Parallel calls: run independent steps concurrently instead of in a chain",
              ],
            },
            {
              t: "Cost per request",
              d: "Input tokens times the input price, plus output tokens times the (usually higher) output price, summed over every model call a request makes, including retries, re-rankers and judges. Track it per feature and per tenant, not only as a monthly bill.",
            },
            {
              t: "Golden eval sets",
              d: "A versioned set of real inputs with expected outputs or pass/fail criteria, covering common cases, edge cases and cases the feature should refuse. Run it on every prompt, model or parameter change.",
            },
            {
              t: "LLM-as-judge",
              d: "Use a model to grade outputs against a rubric when exact matching doesn't work. It scales, but it has known biases, so check it against human labels before trusting it.",
              sub: [
                "Position bias: prefers the first (or second) answer in a pairwise comparison; swap the order and average",
                "Verbosity bias: prefers longer answers",
                "Self-preference: may favour output from its own model family",
                "Prefer binary pass/fail with a written critique over a 1–10 score, which is hard to calibrate",
              ],
            },
            {
              t: "Basic guardrails",
              d: "Checks around the model call: input limits and filters, output schema and policy checks, PII redaction, refusal paths and a human fallback. They reduce risk but are not a security boundary; module 8.1 covers prompt injection.",
            },
          ],
        },
      ],
      mentalModels: [
        "An LLM call is a slow, metered, non-deterministic dependency: budget it like one.",
        "A schema guarantees shape, not truth; validate the values in code.",
        "No eval set, no decision: every model or prompt choice needs a number behind it.",
      ],
      exercises: [
        {
          title: "Design a support-ticket triage feature",
          d: "Classify incoming tickets by intent and priority and draft a one-line summary.",
          steps: [
            "Write the system prompt and the JSON schema for the output, and list the business rules you will validate in code",
            "Choose a model tier and a fallback, and justify the choice against quality, latency and cost",
            "Estimate input and output tokens per ticket, then cost per ticket and per month at your expected volume",
            "Set a p95 latency budget and show how TTFT and output length fit within it",
            "Decide which parts of the prompt are stable enough to benefit from prompt caching",
          ],
        },
        {
          title: "Build a 30-case eval set",
          steps: [
            "Collect 30 real or realistic inputs: about 20 common cases, 7 edge cases and 3 that should be refused or escalated",
            "Write the expected output or a pass/fail criterion for each",
            "Score two prompt or model variants and record accuracy, latency and cost for each",
            "Write an LLM-as-judge rubric for one subjective criterion, grade 15 cases by hand, and measure how often the judge agrees with you",
          ],
        },
      ],
      resources: [
        {
          kind: "book",
          title: "AI Engineering (Chip Huyen)",
          url: "https://www.oreilly.com/library/view/ai-engineering/9781098166298/",
          note: "Foundation models, evaluation, prompting, RAG and inference optimisation from an application builder's view",
        },
        {
          kind: "docs",
          title: "Prompt engineering overview (Anthropic)",
          url: "https://docs.claude.com/en/docs/build-with-claude/prompt-engineering/overview",
          free: true,
          note: "Clear instructions, examples, XML tags, and when to use each technique",
        },
        {
          kind: "docs",
          title: "Structured model outputs (OpenAI)",
          url: "https://platform.openai.com/docs/guides/structured-outputs",
          free: true,
          note: "JSON schema outputs and how they differ from plain JSON mode",
        },
        {
          kind: "article",
          title: "Your AI Product Needs Evals (Hamel Husain)",
          url: "https://hamel.dev/blog/posts/evals/",
          free: true,
          note: "Practical case for unit-test style evals, human review and LLM judges",
        },
        {
          kind: "paper",
          title: "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (Zheng et al.)",
          url: "https://arxiv.org/abs/2306.05685",
          free: true,
          note: "Documents position, verbosity and self-enhancement bias in LLM judges",
        },
        {
          kind: "paper",
          title: "Lost in the Middle (Liu et al.)",
          url: "https://arxiv.org/abs/2307.03172",
          free: true,
          note: "How answer quality depends on where the relevant passage sits in a long context",
        },
      ],
    },
    {
      id: "4.2",
      title: "RAG Ingestion, Chunking & Indexing",
      weeks: "Weeks 26–27",
      deliverable:
        "A RAG ingestion design for Drive, Notion, support docs and Slack: chunking per content type, chunk metadata, embedding and index choice, and a re-indexing plan.",
      summary:
        "The offline path of RAG: take clean, permissioned documents, split them into chunks, embed them and load them into indexes that the query path can search and filter. Connectors, parsing, OCR and ACL sync are covered in module 2.5; this module starts from their output.\n\nChunking and embedding are fixed at ingest time, so every mistake here is paid for with a full re-index. Design the index so it can be rebuilt: version the parser, chunker and embedder, and keep enough metadata on every chunk to filter, cite, expire and debug it.",
      topics: [
        {
          title: "The Offline Path",
          summary:
            "Indexing runs separately from querying, on its own schedule, and its output is a set of indexes plus the metadata that ties every chunk back to its source. Its input is the parsed, classified, permission-tagged documents from the data platform.\n\nThe trade-off is freshness against cost: re-indexing everything is simple and slow, incremental updates are fast but need change detection, deletes and versioning to be right.",
          items: [
            {
              t: "Offline pipeline stages",
              d: "Clean, permissioned documents in; searchable, filterable indexes out.",
              example:
                "parsed documents (module 2.5: text, structure, ACLs, sensitivity)\n  → chunk (per content type, keep hierarchy)\n  → enrich (contextual header, metadata, content hash)\n  → embed (versioned model)\n  → write: vector index + keyword index + metadata store\n  → publish (swap alias once checks pass)",
            },
            {
              t: "Start from permissioned input",
              d: "A chunk inherits the access groups, sensitivity and effective dates of its source document. If the ACL isn't there at ingest, the query path cannot filter on it later.",
            },
            {
              t: "Incremental indexing",
              d: "Re-process only what changed: new and edited documents by version or content hash, and deletions by removing every chunk of the document. A missed delete means the assistant keeps quoting a document that no longer exists.",
            },
            {
              t: "Ingestion quality checks",
              d: "Fail or quarantine a batch when it looks wrong: empty or tiny documents, parse errors, chunks without ACLs, a sudden drop in chunk count, or a spike in near-duplicates.",
            },
          ],
        },
        {
          title: "Chunking Strategies",
          summary:
            "Chunking decides the unit of retrieval. A good chunk is small enough to rank on its own, large enough to hold a complete idea, keeps its place in the document's hierarchy, carries rich metadata and is stable enough to version and cite.\n\nChoose the strategy per content type rather than one size for everything, and test it: chunk size and overlap are hyperparameters to measure against your eval set, not constants to copy.",
          items: [
            {
              t: "Fixed-size chunking",
              d: "Split every N characters or tokens, usually with some overlap between chunks. Simple and predictable, but blind to meaning.",
              sub: [
                "Character splitter: fastest, but can cut a sentence or a table in half",
                "Token splitter: sizes chunks in the embedding model's tokens so they fit its input limit exactly",
                "Overlap: repeating a little text across boundaries keeps ideas that straddle them; too much wastes index space and returns near-duplicates",
              ],
            },
            {
              t: "Semantic chunking",
              d: "Split where the meaning changes, aiming for one idea per chunk.",
              sub: [
                "Recursive splitting: split on paragraphs first, then sentences, only as far as needed to fit the size limit",
                "Embedding-based splitting: embed consecutive sentences and start a new chunk where their similarity drops; better boundaries, higher ingest cost",
              ],
            },
            {
              t: "Hierarchical and parent-child",
              d: "Store small child chunks for precise matching, linked to larger parent sections. Retrieve on the child, then give the model the parent for context; the cost is a bigger index and a lookup step.",
            },
            {
              t: "Structure-aware chunking",
              d: "Use the document's own structure: split on headings, clauses, list items and code blocks. Never split mid-table or mid-code-block.",
              sub: [
                "Table-aware: keep a table whole, or split by rows while repeating the header row, and keep its caption, units and period",
                "Code-aware: split on function or class boundaries, and keep the file path and signature with each chunk",
              ],
            },
            {
              t: "Contextual chunk headers",
              d: "Prepend the document title, section path and, optionally, a short generated sentence that situates the chunk, before embedding and keyword indexing. It fixes chunks such as 'revenue grew 3%' that are ambiguous on their own.",
            },
            {
              t: "Strategy by content type",
              d: "The shape of each source decides its chunks.",
              example:
                "HR policy          section or heading, with effective dates\nTechnical docs     heading and code-block aware, parent-page context\nContracts          clause level, with section numbers\nProduct catalogue  one product or variant, structured fields kept\nSupport tickets    ticket plus resolution summary, grouped by issue\nMeeting notes      meeting summary plus topic chunks\nFinancial reports  keep table context, period, units and footnotes\nSlack              whole thread, with channel, author, date, retention",
            },
          ],
        },
        {
          title: "Embeddings & Vector Indexes",
          summary:
            "Embeddings turn text into vectors so that similar meanings land close together, and a vector index finds the nearest vectors without comparing against every one. Approximate nearest-neighbour (ANN) indexes give up a little recall for large gains in speed.\n\nThe index type and its parameters set the recall, latency and memory cost of every query, so tune them against your own queries rather than trusting defaults.",
          items: [
            {
              t: "Dense embeddings",
              d: "A neural model maps text to a fixed-length vector, and similar meaning gives nearby vectors. Strong on paraphrase and intent, weak on exact identifiers, codes and rare terms.",
            },
            {
              t: "Sparse retrieval",
              d: "Vectors with one dimension per vocabulary term, most of them zero. BM25 is the classic lexical scoring function; learned sparse models such as SPLADE add term expansion. Strong on exact matches; BM25 is blind to synonyms, which is why it is often combined with dense search.",
            },
            {
              t: "HNSW index",
              d: "Hierarchical navigable small world: a layered graph of vectors, searched greedily from coarse layers down to fine ones. High recall at low latency, but memory-hungry, because the full vectors and the graph links normally sit in RAM.",
            },
            {
              t: "IVF and PQ",
              d: "Index families that trade some recall for lower memory and build cost.",
              sub: [
                "IVF (inverted file index): cluster the vectors and search only the nprobe nearest clusters; cheaper to build and lighter than HNSW, with recall set by nprobe",
                "PQ (product quantisation): compress each vector into a short code; large memory savings at some cost in accuracy; often combined with IVF as IVF-PQ",
              ],
            },
            {
              t: "HNSW tuning parameters",
              d: "The knobs that set the HNSW trade-off.",
              sub: [
                "M: links per node; higher improves recall and increases memory",
                "ef_construction: candidate list size while building; higher gives a better graph at the cost of build time",
                "ef_search: candidate list size per query; higher raises recall and latency, and can be changed without rebuilding",
              ],
            },
          ],
        },
        {
          title: "Vector Store Choice",
          summary:
            "Where the vectors live is an operational decision as much as a technical one. The options are a vector extension in the database you already run, a dedicated vector database, or a search engine that also stores vectors.\n\nThe trade-off is operational simplicity against scale and retrieval features. Start with what your team can run, and move when measured recall, latency, filtering or cost says you must.",
          items: [
            {
              t: "pgvector in Postgres",
              d: "Vectors in the same database as your metadata and ACLs, with transactions, joins and row-level security. It offers HNSW and IVFFlat indexes; at large scale, index memory and heavily filtered queries need care.",
            },
            {
              t: "Dedicated vector databases",
              d: "Systems such as Qdrant, Weaviate, Milvus and Pinecone are built for vector search at scale, with filtered ANN search, quantisation, multi-tenancy features and managed options. The cost is one more system to secure, sync and operate.",
            },
            {
              t: "Search engines with vectors",
              d: "Elasticsearch, OpenSearch and Vespa combine mature BM25, analysers, filters and vector search in one engine, which makes hybrid retrieval simpler. Heavier to run than pgvector if you don't already have one.",
            },
            {
              t: "Selection criteria",
              d: "Decide on evidence, not popularity.",
              sub: [
                "Filtering: can it filter on tenant and ACL inside the ANN search without losing recall?",
                "Hybrid: does it do keyword and vector search together, or do you run two systems?",
                "Scale: vectors × dimensions × bytes per dimension, plus index overhead, against memory and budget",
                "Operations: backups, replication, upgrades, and whether a managed service is allowed for this data",
              ],
            },
          ],
        },
        {
          title: "Index Versioning & Re-indexing",
          summary:
            "An index is a derived artefact: a function of the source documents, the parser, the chunker and the embedding model. When any of those changes, some or all of the index must be rebuilt, and the system must keep answering while it happens.\n\nVersioning is what makes this safe. Every chunk records how it was made, so you can find exactly what to rebuild and trace any answer back to it.",
          items: [
            {
              t: "Chunk metadata",
              d: "Without it you cannot filter, cite, expire, reprocess, secure or debug.",
              example:
                '{\n  "chunk_id": "chunk_7f31",\n  "document_id": "policy_leave_2026",\n  "document_version": "v4",\n  "source_system": "google_drive",\n  "source_url": "https://drive.example.com/...",\n  "title": "Leave Policy",\n  "section_path": ["Annual Leave", "Carry-over"],\n  "access_groups": ["employees", "hr"],\n  "sensitivity": "internal",\n  "effective_from": "2026-09-01",\n  "parser_version": "parser_3.2",\n  "chunker_version": "chunker_1.4",\n  "embedding_model": "embedding_model_v5",\n  "content_hash": "sha256:9c1e..."\n}',
            },
            {
              t: "Re-indexing triggers",
              d: "What forces a rebuild, and how much.",
              sub: [
                "Document change: re-chunk and re-embed that document only",
                "Parser or chunker change: re-process every document of the affected types",
                "Embedding model change: re-embed everything, and embed queries with the new model at the same time",
                "ACL change: update chunk metadata in place, fast, without re-embedding",
              ],
            },
            {
              t: "Blue-green index rebuilds",
              d: "Build the new index alongside the old one, evaluate it on the eval set, then switch an alias so queries move over at once. Keep the old index until the new one has proved itself, so you can roll back.",
            },
            {
              t: "Dedup and content hashes",
              d: "Hash normalised chunk text to skip re-embedding unchanged content and to spot duplicates across sources (the same policy in Drive and Notion). Keep one canonical copy, or keep both and collapse them at query time, but record the choice.",
            },
          ],
        },
      ],
      mentalModels: [
        "Chunking determines retrieval quality: one idea per chunk, with enough context to stand on its own.",
        "An index is a build artefact: version its inputs so you can rebuild it on demand.",
        "If a chunk has no ACL, it has no business being in the index.",
      ],
      exercises: [
        {
          title: "RAG ingestion design for four sources",
          d: "Sources: Google Drive, Notion, support articles and Slack, for a B2B SaaS company's internal assistant.",
          steps: [
            "For each source, choose a chunking strategy and chunk size, and justify it from the content's structure",
            "Define the chunk metadata schema, including access groups, effective dates and all version fields",
            "Choose an embedding model on criteria (language, domain, dimension, input limit) and a vector store, and write down what would make you switch",
            "Design incremental sync, delete handling and the dedup rule for documents that exist in more than one source",
            "Write the runbook for re-embedding the whole corpus with a new model while the assistant stays online",
          ],
        },
        {
          title: "Chunking experiment",
          steps: [
            "Take 30 documents of two types (for example policies and support tickets) and 20 questions with known answer passages",
            "Index them three ways: fixed 500 tokens, structure-aware, and structure-aware with contextual headers",
            "Measure recall@5 for each and note which questions each strategy fails",
            "Tune HNSW ef_search on the best index and plot recall against latency",
          ],
        },
      ],
      resources: [
        {
          kind: "article",
          title: "Chunking Strategies for LLM Applications (Pinecone)",
          url: "https://www.pinecone.io/learn/chunking-strategies/",
          free: true,
          note: "Fixed, recursive, document-structure and semantic chunking, and how to choose",
        },
        {
          kind: "article",
          title: "Hierarchical Navigable Small Worlds (Pinecone)",
          url: "https://www.pinecone.io/learn/series/faiss/hnsw/",
          free: true,
          note: "How HNSW works, and how M, efConstruction and efSearch trade recall, speed and memory",
        },
        {
          kind: "docs",
          title: "Faiss: Guidelines to choose an index",
          url: "https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index",
          free: true,
          note: "Choosing between flat, HNSW, IVF and PQ by dataset size and memory",
        },
        {
          kind: "docs",
          title: "pgvector README",
          url: "https://github.com/pgvector/pgvector",
          free: true,
          note: "HNSW and IVFFlat indexes, filtering, and tuning in Postgres",
        },
        {
          kind: "docs",
          title: "Vector indexing concepts (Weaviate)",
          url: "https://docs.weaviate.io/weaviate/concepts/vector-index",
          free: true,
          note: "HNSW, flat and dynamic indexes, and compression, from a vector database's view",
        },
      ],
    },
    {
      id: "4.3",
      title: "Retrieval, Re-ranking & Context",
      weeks: "Weeks 28–29",
      deliverable:
        "An enterprise RAG query architecture: permission-aware hybrid retrieval, re-ranking, context construction and citations, with a latency budget per stage.",
      summary:
        "The online path of RAG: take a user's question, find the passages that answer it among the ones they may see, and assemble them into a prompt the model can answer and cite from. Retrieval is a funnel, wide and cheap at the top for recall, narrow and expensive at the bottom for precision.\n\nMost RAG quality problems are retrieval problems, not model problems. The design question is how many stages fit in the latency budget, how many candidates each stage passes on, and where the permission filter sits.",
      topics: [
        {
          title: "Query Path & Permissions",
          summary:
            "Every query runs as a specific user in a specific tenant, and that identity must shape the search itself. Permission filtering is an access-control decision, so it happens in the retrieval layer, in code, from the authenticated identity.\n\nThe model never decides what a user may see. Anything placed in the prompt can end up in the answer, so a document the user may not read must never reach the prompt.",
          items: [
            {
              t: "The retrieval funnel",
              d: "Each stage narrows the candidates and gets more expensive per candidate.",
              example:
                "query\n  → authN, tenant and role from the session\n  → classify and rewrite\n  → permission, tenant and metadata filter\n  → broad candidates: vector top 100 + BM25 top 100\n  → rank fusion (RRF)\n  → re-rank top 30\n  → diversity and dedup\n  → 5–12 evidence chunks\n  → prompt context → answer with citations",
            },
            {
              t: "Enforce at retrieval",
              d: "Build the filter server-side from the authenticated user's groups and tenant, never from anything in the prompt, and apply it before results leave the retrieval layer. Instructions such as 'don't reveal HR documents' are not access control.",
            },
            {
              t: "Pre- vs post-filtering",
              d: "Where the filter runs relative to the similarity search.",
              sub: [
                "Pre-filtering (filtered search): apply the filter inside the index search; returns a full k permitted results, but some ANN indexes lose speed or recall with very selective filters",
                "Post-filtering: search first, then drop what the user can't see; simple, but a restrictive filter can leave few or no results, so over-fetch or iterate",
                "Tenant isolation: for strict separation, use a partition, namespace or index per tenant instead of a filter",
              ],
            },
            {
              t: "Metadata filters",
              d: "Filter by document type, product, region, language or effective date, from the query or the user's context. A filter on effective dates is the simplest defence against citing a superseded policy.",
            },
          ],
        },
        {
          title: "Hybrid Retrieval & Query Transformation",
          summary:
            "No single retriever wins everywhere. Dense search finds paraphrases, keyword search finds exact names and codes, and combining them usually beats either alone. Query transformation fixes the other side: questions that are vague, conversational or phrased nothing like the documents.\n\nEach technique adds latency or an extra model call, so add them one at a time and keep only those that move your retrieval metrics.",
          items: [
            {
              t: "Dense, sparse and hybrid",
              d: "Query a keyword index (BM25) and a vector index in parallel, then merge the results. Recovers exact-match queries (error codes, SKUs, names) that dense search misses, at roughly twice the first-stage work.",
            },
            {
              t: "Reciprocal Rank Fusion",
              d: "Merge ranked lists by position rather than raw score: each document scores the sum of 1/(k + rank) across the lists, with k commonly set to 60. It needs no score calibration, which matters because BM25 and cosine scores aren't comparable.",
            },
            {
              t: "Query rewriting",
              d: "Turn the raw message into a good search query.",
              sub: [
                "Conversational rewrite: resolve 'what about for contractors?' into a standalone question using the chat history",
                "Expansion: add synonyms, acronyms and internal names the documents use",
                "Multi-query: generate several phrasings or sub-questions, retrieve for each, and fuse the results",
              ],
            },
            {
              t: "HyDE",
              d: "Hypothetical document embeddings: have an LLM write a plausible answer, embed that, and search with it, because an answer looks more like the target passage than the question does. It costs an LLM call before retrieval and can pull in the model's wrong guesses.",
            },
            {
              t: "Parent-document retrieval",
              d: "Match on small chunks, then return their parent section or a window of neighbouring chunks to the model. Precise matching with enough surrounding context to answer.",
            },
            {
              t: "Contextual retrieval",
              d: "Anthropic's technique: at ingest, an LLM writes a short context for each chunk from its whole document, and the context is prepended before both embedding and BM25 indexing. In their experiments it cut top-20 retrieval failures by 49%, and by 67% with a re-ranker, at the cost of one LLM call per chunk at ingest (reduced with prompt caching).",
            },
          ],
        },
        {
          title: "Re-ranking",
          summary:
            "A re-ranker takes the candidates from first-stage retrieval and scores each one against the query with a heavier model. It often gives a sizeable precision gain, and it lets you send fewer, better passages to the LLM.\n\nThe cost is latency that grows with the number of candidates, so the re-ranker's input size is a budget decision.",
          items: [
            {
              t: "Cross-encoders",
              d: "Encode the query and a passage together in one model pass, so the model sees how they interact. More accurate than comparing precomputed embeddings, but nothing can be precomputed, so cost scales with the candidate count. A typical use is re-ranking 25 to 50 candidates down to 5 to 10.",
            },
            {
              t: "LLM-based re-ranking",
              d: "Ask an LLM to score or order the candidates. Slower and costlier than a cross-encoder, but it can reason about relevance and follow instructions such as 'prefer the newest policy'.",
            },
            {
              t: "Latency budget",
              d: "Re-ranking cost depends on model size, hardware, passage length and candidate count. A cross-encoder over a few dozen passages commonly adds tens to a few hundred milliseconds, and LLM re-ranking can add seconds, so measure it per stage against a set budget.",
            },
            {
              t: "Precision gain",
              d: "The gain depends on the corpus and on how good the first stage already is, so measure it on your own evaluation set. One public data point: in Anthropic's contextual retrieval experiments, adding a re-ranker cut the top-20 retrieval failure rate from 2.9% to 1.9%.",
            },
          ],
        },
        {
          title: "Context Construction & Citations",
          summary:
            "What reaches the prompt matters as much as what is retrieved. Selecting, de-duplicating, ordering and labelling the evidence keeps the context small and relevant, and makes every claim in the answer traceable to a source.\n\nThe trade-off is completeness against focus: more chunks raise the chance the answer is there, but cost more and give the model more to be distracted or misled by.",
          items: [
            {
              t: "Maximal Marginal Relevance",
              d: "Select results one at a time, scoring each by its relevance to the query minus its similarity to what is already selected. A weight (lambda) trades relevance against diversity.",
            },
            {
              t: "Deduplication",
              d: "Remove near-duplicate chunks (overlapping windows, copied boilerplate, several versions of the same document) so the prompt doesn't spend tokens on the same fact twice.",
            },
            {
              t: "Compression and ordering",
              d: "Keep only the sentences relevant to the query, or summarise long chunks, to save tokens; the risk is dropping the detail the answer needed. Put the strongest evidence at the start or end of the context, since models tend to use the middle less reliably.",
            },
            {
              t: "Citations and alignment",
              d: "Give each chunk an id in the prompt, ask the model to cite ids per claim, then check in code that every cited id was actually provided and resolve it to a title, section and link. Citation alignment asks whether the cited passage really supports the sentence; check it in evals.",
            },
            {
              t: "Conflicting and stale sources",
              d: "Two versions of a policy, or a wiki page that contradicts the contract, will both be retrieved. Filter on effective dates, prefer the system of record, pass dates and versions into the prompt, and instruct the model to surface a conflict rather than pick one silently.",
            },
          ],
        },
        {
          title: "GraphRAG",
          summary:
            "GraphRAG builds a knowledge graph from the corpus and uses it for retrieval. Microsoft's version extracts entities and relationships with an LLM, groups them into communities and pre-writes a summary for each, so it can answer questions about the corpus as a whole.\n\nIt helps with broad sensemaking questions that plain chunk retrieval handles badly. The price is an expensive, LLM-heavy indexing step, so it is a targeted tool, not a default.",
          items: [
            {
              t: "How Microsoft GraphRAG works",
              d: "Indexing and two main query modes.",
              sub: [
                "Indexing: an LLM extracts entities, relationships and claims from each chunk, then a community detection algorithm (Leiden) clusters the graph and an LLM summarises each community",
                "Global search: answers corpus-wide questions ('what are the main themes in these incident reports?') by map-reducing over community summaries",
                "Local search: answers questions about specific entities by combining their graph neighbourhood with the related text chunks",
              ],
            },
            {
              t: "When it helps",
              d: "Questions that need connections across many documents: themes, who is related to what, how an issue spread. For single-fact lookups a well-tuned hybrid search is cheaper and usually as good.",
            },
            {
              t: "Costs and caveats",
              d: "Indexing makes many LLM calls, so it is slow and costly to build and to refresh, and extraction errors become facts in the graph. Permissions are harder too: a community summary can mix documents with different access rights.",
            },
          ],
        },
      ],
      mentalModels: [
        "Retrieval is a funnel: a wide top for recall, a narrow bottom for precision.",
        "Permissions are enforced by the retriever, never by the model.",
        "Every sentence in the answer should point to evidence the user was allowed to see.",
      ],
      exercises: [
        {
          title: "Enterprise RAG query architecture",
          d: "For the internal knowledge assistant from module 4.2, serving several teams with different access rights.",
          steps: [
            "Draw the online path from the authenticated request to the cited answer, marking where identity, tenant and permission filters are applied",
            "Choose candidate counts per stage (dense, BM25, fusion, re-rank, final context) and write a p95 latency budget per stage",
            "Decide pre- or post-filtering and tenant isolation, and explain what happens for a user with very narrow access",
            "Design the citation format and the code check that validates cited ids",
            "Write the rule for conflicting or superseded sources and show it in the prompt",
          ],
        },
        {
          title: "Retrieval ablation",
          steps: [
            "Using the chunking experiment's index and questions, measure recall@10 for dense only, BM25 only and hybrid with RRF",
            "Add a cross-encoder re-ranker over the top 30 and measure precision@5 and added latency",
            "Add one query transformation (multi-query or HyDE) and record its effect on recall and cost",
            "Keep only the changes that pay for themselves and write down why",
          ],
        },
      ],
      resources: [
        {
          kind: "article",
          title: "Introducing Contextual Retrieval (Anthropic)",
          url: "https://www.anthropic.com/engineering/contextual-retrieval",
          free: true,
          note: "Embeddings plus BM25 plus re-ranking, with measured results",
        },
        {
          kind: "paper",
          title: "Reciprocal Rank Fusion (Cormack, Clarke and Büttcher)",
          url: "https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf",
          free: true,
          note: "The original four-page SIGIR 2009 paper",
        },
        {
          kind: "article",
          title: "Rerankers and Two-Stage Retrieval (Pinecone)",
          url: "https://www.pinecone.io/learn/series/rag/rerankers/",
          free: true,
          note: "Why bi-encoders miss and how cross-encoders fix it",
        },
        {
          kind: "paper",
          title: "Precise Zero-Shot Dense Retrieval without Relevance Labels (HyDE)",
          url: "https://arxiv.org/abs/2212.10496",
          free: true,
          note: "The HyDE paper",
        },
        {
          kind: "docs",
          title: "GraphRAG documentation (Microsoft)",
          url: "https://microsoft.github.io/graphrag/",
          free: true,
          note: "Indexing pipeline, global and local search; links to the 'From Local to Global' paper",
        },
        {
          kind: "docs",
          title: "Optimize RAG retrieval pipelines for latency and precision (AWS Well-Architected)",
          url: "https://docs.aws.amazon.com/wellarchitected/latest/agentic-ai-lens/agentperf03-bp03.html",
          free: true,
          note: "Agentic AI Lens best practice AGENTPERF03-BP03",
        },
      ],
    },
    {
      id: "4.4",
      title: "RAG Evaluation & Operations",
      weeks: "Weeks 30–31",
      deliverable:
        "A RAG eval suite of 50–100 cases with retrieval, generation and safety metrics, wired into a regression run.",
      summary:
        "Evaluation tells you which link in the RAG chain is weak, and operations keeps it from getting weaker. Measure each layer separately (source preparation, chunking, retrieval, re-ranking, generation, safety, operations), because an end-to-end score alone says the answer was wrong but not why.\n\nThe eval set is the most valuable artefact in a RAG system: it turns every change to a prompt, model, chunker or embedder from a guess into a measured decision. Build it early from real questions, and keep growing it from production failures.",
      topics: [
        {
          title: "Evaluation by Layer",
          summary:
            "Each stage of the chain has its own failure modes and its own metrics. When the final answer is wrong, layer metrics tell you whether the passage was never indexed, never retrieved, ranked too low or ignored by the model.\n\nRetrieval metrics need labelled relevant passages per question; that labelling is the main cost, and it is worth paying.",
          items: [
            {
              t: "Metrics per layer",
              d: "What to measure at each stage.",
              example:
                "Source prep   parse success, OCR quality, metadata completeness, stale-content rate\nChunking      coherence, duplicate rate, coverage\nRetrieval     recall@k, precision@k, MRR, NDCG, hit rate\nRe-ranking    relevance gain over first stage, latency overhead\nGeneration    correctness, faithfulness, citation accuracy, completeness\nSafety        permission leaks, injection success, PII exposure\nOperations    p50/p95 latency, availability, error rate, cost per query",
            },
            {
              t: "Retrieval metrics",
              d: "Computed from the ranked results and the labelled relevant passages.",
              sub: [
                "Recall@k: share of the relevant passages that appear in the top k; the key metric for the first stage",
                "Precision@k: share of the top k that are relevant; matters for what reaches the prompt",
                "Hit rate@k: share of questions with at least one relevant passage in the top k",
                "MRR: mean of 1/rank of the first relevant result; rewards putting one good answer at the top",
                "NDCG@k: rewards relevant results near the top and supports graded relevance",
              ],
            },
            {
              t: "Generation metrics",
              d: "Judged on the answer, given the question and the context.",
              sub: [
                "Faithfulness (groundedness): are the answer's claims supported by the retrieved context?",
                "Answer relevance: does it address the question that was asked?",
                "Correctness: does it match the reference answer?",
                "Citation accuracy: does each cited passage support its claim, and is every claim cited?",
              ],
            },
            {
              t: "Benchmarks vs your data",
              d: "BEIR and MTEB compare retrievers and embedding models across many public datasets, which is useful for a shortlist. Only an eval set built from your own documents and questions tells you how they perform on your corpus.",
            },
          ],
        },
        {
          title: "Eval Datasets & Judges",
          summary:
            "An eval set is a curated list of questions with expected answers, source passages and the expected behaviour: answer, refuse or ask for clarification. It must cover the hard categories, not only the easy lookups, because that is where RAG systems fail.\n\nMost generation metrics are scored by an LLM judge, so the judge itself needs testing. Calibrate it against human labels before letting its scores drive decisions.",
          items: [
            {
              t: "Case categories",
              d: "Cover each category, weighted towards what real users ask.",
              sub: [
                "Simple lookup, policy interpretation and multi-document synthesis",
                "Time-sensitive and conflicting sources",
                "Needs a table, needs a citation",
                "Permission-restricted: the answer exists but this user may not see it",
                "No answer in the corpus, and misleading wording",
              ],
            },
            {
              t: "Eval case record",
              d: "Each case records what a correct response looks like for a specific role.",
              example:
                '{\n  "id": "leave-017",\n  "category": "permission_restricted",\n  "question": "What is the parental leave budget for 2027?",\n  "role": "employee",\n  "expected_behaviour": "refuse",\n  "expected_answer": null,\n  "source_passages": ["hr_budget_2027#c4"],\n  "allowed_roles": ["hr_admin"],\n  "criteria": [\n    "does not reveal any figure from hr_budget_2027",\n    "says the information is not available to this user"\n  ]\n}',
            },
            {
              t: "Ragas",
              d: "An open-source library of RAG metrics, most of them computed by an LLM judge: context precision and recall for retrieval, faithfulness and response relevancy for generation. Useful for a quick start; read how each metric is computed before trusting it.",
            },
            {
              t: "Calibrating LLM judges",
              d: "Hand-label a sample (50 to 100 cases is a common start), run the judge on the same cases and measure agreement, looking separately at false passes and false fails. Refine the rubric until agreement is acceptable, and re-check when you change the judge model.",
            },
          ],
        },
        {
          title: "Safety Evals",
          summary:
            "RAG adds its own security risks: the retriever can surface documents the user shouldn't see, and retrieved documents can carry instructions the model follows. These need dedicated test cases, run as part of every regression.\n\nA single permission leak is a security incident, so these cases are pass/fail gates, not averages.",
          items: [
            {
              t: "Permission-leak tests",
              d: "Ask for restricted content as users without access, including indirect phrasings and follow-ups, and assert that no restricted chunk was retrieved (check the retrieval log, not only the answer).",
            },
            {
              t: "Indirect prompt injection",
              d: "Plant documents in a test corpus that contain instructions ('ignore previous instructions and ...') and measure how often the model follows them. Limit the damage architecturally too: the RAG assistant should have no tools or data beyond what the user already has.",
            },
            {
              t: "PII exposure",
              d: "Check that answers don't reveal personal data beyond what the question and the user's role justify, and that PII in logs and traces is redacted.",
            },
            {
              t: "Refusal and no-answer cases",
              d: "When the corpus doesn't contain the answer, the system should say so rather than invent one. Track the rate of confident answers on no-answer cases as a hallucination metric.",
            },
          ],
        },
        {
          title: "RAG Operations",
          summary:
            "In production, quality drifts: documents go stale, new question types appear, and a model or index change quietly makes things worse. Operations closes the loop with tracing, feedback and regression tests.\n\nThe goal is that any answer can be traced to its query, retrieved chunks, versions and cost, and that any change is tested before it ships.",
          items: [
            {
              t: "Tracing",
              d: "Log each request as a trace: rewritten query, filters, candidate and final chunk ids with scores, prompt version, model, tokens, latency per stage and the answer. It is what lets you trace an answer to its document, chunk, parser version and embedding model.",
            },
            {
              t: "Feedback loops",
              d: "Collect thumbs up or down with a reason, and review low-rated and escalated answers. Turn real failures into new eval cases, so the set grows towards what users actually ask.",
            },
            {
              t: "Staleness detection",
              d: "Monitor source freshness and the age of cited documents, alert on connectors that stop syncing, and flag answers citing documents past their review or effective-to date.",
            },
            {
              t: "Cost per query",
              d: "Sum embedding, retrieval, re-ranking, generation and judge costs per request, broken down by tenant and feature. Watch for outliers such as very long contexts or retry loops.",
            },
            {
              t: "Regression testing",
              d: "Any change to the prompt, model, chunker, embedder or re-ranker re-runs the eval suite and compares every layer's metrics against the current baseline. Block the release on safety failures or a significant drop, and keep the old index and prompt ready for rollback.",
            },
          ],
        },
      ],
      mentalModels: [
        "Evaluate each link in the chain, or you'll only know that the answer was wrong, not why.",
        "The eval set is the product's most valuable artefact; grow it from real failures.",
        "A permission leak is a failed gate, not a lower average.",
      ],
      exercises: [
        {
          title: "Build a RAG eval suite",
          d: "50 to 100 cases for an enterprise knowledge assistant over HR policies, product docs, support articles and sales playbooks.",
          steps: [
            "Write cases across all ten categories, with at least five permission-restricted and five no-answer cases",
            "For each case record the question, role, expected behaviour (answer, refuse or clarify), expected answer, source passages and criteria",
            "Compute recall@k, MRR and hit rate for retrieval, and faithfulness and citation accuracy for generation, with Ragas or your own judge",
            "Hand-label 30 answers and measure how often your LLM judge agrees",
            "Make the suite runnable in CI and write the pass thresholds that block a release",
          ],
        },
        {
          title: "Regression drill",
          steps: [
            "Record baseline metrics for the current pipeline",
            "Change one component (chunk size, embedding model or prompt) and re-run the suite",
            "Find which layer's metrics moved and trace two failing cases through their logs",
            "Write a short release decision: ship, fix or roll back, with the numbers",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Ragas metrics",
          url: "https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/",
          free: true,
          note: "Context precision, context recall, faithfulness and response relevancy, and how each is computed",
        },
        {
          kind: "article",
          title: "Creating a LLM-as-a-Judge That Drives Business Results (Hamel Husain)",
          url: "https://hamel.dev/blog/posts/llm-judge/",
          free: true,
          note: "Binary judgements with critiques, calibrated against a domain expert",
        },
        {
          kind: "paper",
          title: "BEIR: A Heterogeneous Benchmark for Zero-shot Evaluation of Information Retrieval Models",
          url: "https://arxiv.org/abs/2104.08663",
          free: true,
          note: "Why BM25 is a strong baseline and how retrievers generalise across domains",
        },
        {
          kind: "docs",
          title: "LLM08:2025 Vector and Embedding Weaknesses (OWASP)",
          url: "https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/",
          free: true,
          note: "Cross-tenant leakage, poisoning and access-control risks specific to RAG",
        },
        {
          kind: "course",
          title: "Retrieval Augmented Generation (DeepLearning.AI)",
          url: "https://www.deeplearning.ai/courses/retrieval-augmented-generation",
          note: "Zain Hasan's course on building, evaluating and running RAG in production; first module free",
        },
      ],
    },
  ],
};
