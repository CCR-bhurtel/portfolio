import type { Module } from "../model";

export const modules2b: Module[] = [
  {
    id: "2.4",
    title: "Structured Data Cleaning & Entity Resolution",
    weeks: "Weeks 12–13",
    deliverable:
      "A Customer 360 preparation design: standardisation and missing-data rules, entity-resolution rules with confidence tiers, a golden customer schema with survivorship, executable quality rules, a quarantine and review workflow, and a deletion propagation plan.",
    summary:
      "Cleaning enterprise tables is rarely about dropping nulls. The hard problems are identity (which records are the same customer), consistency (the same fact written five ways), temporal correctness (which timezone, which exchange rate, as of when) and conflicting truth (CRM and billing disagree). This module covers profiling, standardisation, missing-data semantics, entity resolution with golden records, and quality rules written as executable contracts.\n\nAn architect cares because every ML feature, RAG answer and agent action about a customer depends on these decisions. The central trade-off is between false merges and missed merges: merge too eagerly and you show one customer's data to another; too cautiously and every count, score and summary is split across duplicates.",
    topics: [
      {
        title: "Profiling & Standardisation",
        summary:
          "Profile before you clean: measure what the data actually looks like, so rules are based on evidence and you have a baseline to detect drift against. Then standardise each field type to one canonical form, while keeping the raw value beside it.\n\nKeeping the original matters because standardisation is lossy and sometimes wrong. If you only store the canonical value, a bad parser silently corrupts history and you cannot reprocess it.",
        items: [
          {
            t: "Profiling metrics",
            d: "A profile is a set of statistics per table and column that tells you where the data is broken before you design rules. Run it on every source during discovery, and keep running the cheap parts in production to catch drift.",
            sub: [
              "Completeness: row count, null or empty percentage per field",
              "Uniqueness: distinct ratio, duplicate-key rate, cardinality",
              "Validity: format conformance (email, phone, ISO codes), min and max, outliers, referential-integrity failures",
              "Distribution: value frequencies, category explosion, unexpected new values",
              "Timeliness and shape: freshness lag, volume anomalies, schema drift",
            ],
          },
          {
            t: "Raw plus canonical",
            d: "Store the source value, the standardised value and, where parsing can fail, a confidence or status. Downstream code uses the canonical column; debugging, audits and reprocessing use the raw one.",
          },
          {
            t: "Names, email and phone",
            d: "The fields most used for matching, and the ones with the most variation.",
            sub: [
              "Names: trim, collapse whitespace, apply Unicode normalisation (NFC or NFKC) and case folding for the matching key; keep the display form as entered",
              "Email: trim and lowercase the domain; the local part is case-sensitive in the standard (RFC 5321) but most providers ignore case, so lowercase it for matching only; don't strip dots or +tags except for providers known to ignore them",
              "Shared inboxes: sales@ or info@ addresses belong to many people, so never treat them as a person-level identifier",
              "Phone: parse to E.164 (+, country code and number, 15 digits at most) with a library such as libphonenumber; keep the raw form and the country the parse assumed, because a local number has no country",
            ],
          },
          {
            t: "Addresses, dates and money",
            d: "Fields whose meaning depends on context that the value alone does not carry.",
            sub: [
              "Addresses: ISO 3166-1 country codes, postcode formats per country; geocode carefully and keep the source text, since geocoders guess",
              "Timestamps: store the instant in UTC plus the source's IANA timezone (Europe/London); ambiguous forms such as 03/04/2026 need a per-source rule and a parse-confidence flag",
              "Dates without time: a birthday or contract start date is not an instant; converting it to UTC can shift it by a day",
              "Currency: store amount, ISO 4217 code, FX rate, rate date and source, and the converted amount; minor units differ (JPY has none, BHD has three)",
            ],
          },
          {
            t: "Companies, titles and ids",
            d: "Business entities need reference data, not string cleaning.",
            sub: [
              "Company: map aliases, legal names and subsidiaries to a canonical company id, and keep each source's own name for display and audit",
              "Job title: keep the raw title and map it separately to a controlled taxonomy (function, seniority), so the taxonomy can change without losing data",
              "Ids: issue stable internal ids and keep a mapping table from every source id to them; never join across sources on names or emails alone",
            ],
          },
        ],
      },
      {
        title: "Missing Data Semantics",
        summary:
          "A null is not one thing. It may mean the value is unknown, does not apply, was never collected, was blocked by policy or was lost by a failed integration, and each case needs different handling in features, reports and agent answers.\n\nThe statistical classification (MCAR, MAR, MNAR) tells you whether dropping or imputing is safe. The business classification tells you what to store. Both argue for recording why a value is missing, not just that it is.",
        items: [
          {
            t: "MCAR, MAR and MNAR",
            d: "Rubin's classification of why data is missing, which decides whether analysis on the remaining rows is biased.",
            sub: [
              "MCAR (missing completely at random): missingness is unrelated to any data; dropping rows loses power but not correctness",
              "MAR (missing at random): missingness depends only on observed fields, such as phone missing more often for web signups; it can be corrected by modelling on those fields",
              "MNAR (missing not at random): missingness depends on the missing value itself, such as unhappy customers skipping a survey; no method fixes it from the data alone",
              "In practice you cannot prove MCAR or MAR from the data; treat them as assumptions to state and test",
            ],
          },
          {
            t: "Unknown vs not applicable",
            d: "A company with no parent is not the same as a company whose parent we don't know. Model the difference explicitly, with a status column or a reserved value, so a query or an agent does not report 'no parent' when the truth is 'not yet enriched'.",
          },
          {
            t: "The missing phone number",
            d: "One null, four causes, four responses.",
            example: `phone = null because...        store as              handle by
never supplied by customer     not_provided          ask at next touchpoint
integration failed             source_error          retry, alert source owner
privacy policy forbids it      withheld_by_policy    never impute or enrich
malformed on import, skipped   parse_failed          fix parser, reprocess raw

phone_status is a column; phone stays null.
Only parse_failed and source_error are data-quality defects.`,
          },
          {
            t: "Impute, flag or keep",
            d: "Imputation fills a gap with an estimate; a missing indicator keeps the gap visible. For ML, an explicit 'missing' category or indicator often carries signal (MNAR cases especially); for operational data, never write an imputed value back as if it were observed.",
            sub: [
              "Incomplete records: keep them with a completeness score rather than deleting them, unless a contract says the record is invalid without the field",
              "Confidence: attach a confidence to enriched or inferred values so consumers can filter on it",
            ],
          },
        ],
      },
      {
        title: "Deduplication & Entity Resolution",
        summary:
          "Entity resolution decides which records, within one source or across many, refer to the same real-world customer, company or person. It ranges from exact key matches to probabilistic models that weigh the evidence from several imperfect fields.\n\nIt is quadratic by nature, so blocking decides what gets compared at all. And every threshold trades false merges against missed merges, so uncertain pairs need a human review path rather than a forced decision.",
        items: [
          {
            t: "Deterministic matching",
            d: "Explicit rules: exact match, exact match after normalisation, or a composite key (normalised email, or domain plus normalised name). Transparent and easy to audit, but brittle: every variation you did not anticipate becomes a missed merge.",
            sub: [
              "Fuzzy string comparators: Jaro-Winkler and Levenshtein for names, token-based similarity for company names with reordered words",
              "Phonetic encodings: Soundex, Metaphone and similar codes group names that sound alike; mostly useful for English names",
            ],
          },
          {
            t: "Probabilistic (Fellegi-Sunter)",
            d: "The classic record-linkage model (Fellegi and Sunter, 1969). Each field comparison contributes a weight based on how much more likely that agreement or disagreement is for a true match than for a non-match, and the summed weight is compared with two thresholds.",
            sub: [
              "m-probability: P(fields agree | records match); below 1 because of typos and stale values",
              "u-probability: P(fields agree | records don't match); high for common surnames, low for rare ones",
              "Match weight: log2(m/u) for agreement, summed over fields; the model assumes comparisons are independent, which is often only roughly true",
              "Two thresholds: above the upper, link; below the lower, don't; in between, send to clerical review",
              "Parameters can be estimated without labels (expectation-maximisation), as Splink does, but check them against a labelled sample",
            ],
          },
          {
            t: "Blocking",
            d: "Comparing every pair of 1 million records means about 5 × 10^11 comparisons, so only pairs that share a blocking key (same postcode, same email domain, same first three letters of surname) are compared. Blocking sets the ceiling on recall: a pair that is never compared can never be matched.",
            sub: [
              "Use several blocking rules and take the union, so one bad field doesn't hide a match",
              "Measure pairs generated per rule; a rule on a common value (gmail.com) can blow up the comparison count",
            ],
          },
          {
            t: "Confidence tiers",
            d: "Turn scores into actions. An illustrative tiering for B2B contacts; calibrate the tiers on labelled pairs from your own data.",
            example: `evidence                                   tier       action
exact normalised email (not a shared inbox) very high  auto-merge
E.164 phone + similar name                  high       auto-merge, sampled QA
same company + similar name + same city     medium     review queue
name only                                   low        never merge; keep separate

Review queue item: both records, field-by-field
comparison, score, rule fired, suggested survivor.`,
          },
          {
            t: "Clustering and transitivity",
            d: "Pairwise links are grouped into entities, usually as connected components. That makes chains dangerous: A matches B and B matches C can merge A and C even though they share nothing, so check cluster size and internal consistency before accepting a cluster.",
          },
          {
            t: "False vs missed merges",
            d: "A false merge joins two different customers: one sees the other's data, a deletion request removes the wrong person, and an agent emails the wrong contact. A missed merge leaves duplicates: inflated counts, split histories and weaker features. Most enterprises should accept more missed merges than false ones, because a false merge is harder to detect and to undo.",
          },
        ],
      },
      {
        title: "Golden Records & MDM",
        summary:
          "Once records are linked, you still have to decide what the combined entity says. A golden record is the best current view of an entity, assembled attribute by attribute from its source records by survivorship rules. Master data management (MDM) is the discipline and tooling that keeps golden records, their source links and their history governed over time.\n\nThe design principle is reversibility: never destroy source records, log every merge, and make unmerge a routine operation, because some merges will be wrong.",
        items: [
          {
            t: "Survivorship rules",
            d: "Per-attribute rules that choose which source value wins in the golden record. They should follow the system-of-record decisions from module 2.1.",
            sub: [
              "Source precedence: Stripe wins for billing email and plan, Salesforce for account owner",
              "Recency: the most recently updated value, when sources are equally trusted",
              "Completeness or validity: the value that passes validation, or the most complete address",
              "Frequency: the value most sources agree on; weak on its own, useful as a tie-break",
            ],
          },
          {
            t: "Golden customer schema",
            d: "A golden record carries its evidence, not just its values: which sources contributed, which rule chose each attribute and how confident the match was.",
            example: `golden_customer
  customer_id        stable internal id (never reused)
  display_name       survivor: salesforce > hubspot
  primary_email      survivor: stripe (billing) > crm
  phone_e164         survivor: most recent valid
  company_id         FK to golden_company
  lifecycle_stage    survivor: crm; plan from stripe
  source_links[]     {system, source_id, match_rule, score}
  attribute_sources  {field: system}   -- why each value won
  merge_version      increments on every merge/unmerge
  valid_from, valid_to                 -- history (SCD2)`,
          },
          {
            t: "MDM styles",
            d: "Commonly described implementation styles, from least to most invasive.",
            sub: [
              "Registry: keep only the cross-reference of source ids; assemble the view at read time",
              "Consolidation: build golden records in the analytics platform for reporting and AI; sources are unchanged",
              "Coexistence: golden values are also pushed back to the sources",
              "Centralised: the MDM hub becomes the system where the entity is created and edited",
              "Consolidation is the usual starting point for AI use cases; it serves ML, RAG and agents without changing operational systems",
            ],
          },
          {
            t: "Merge history and unmerge",
            d: "Record every merge as an event (records, rule, score, who approved it, when), keep the source records untouched, and make unmerge restore both entities and re-point their dependants. Without this, a false merge is permanent and its effects (features, emails, index entries) cannot be traced.",
          },
          {
            t: "Deletion propagation",
            d: "A GDPR erasure request applies to the person, not to one source row. The source-link table tells you every record to delete or anonymise, and lineage tells you every derived copy: golden records, features, training snapshots, vector indexes and logs.",
          },
        ],
      },
      {
        title: "Quality Rules as Contracts",
        summary:
          "A quality rule is a testable statement about data, run automatically on every load, with a named owner and a defined action when it fails. Written this way, rules become part of the data contract rather than a clean-up script someone runs by hand.\n\nThe principle is to measure quality rather than silently fix it. A pipeline that quietly repairs bad values hides the source defect and the trend; one that records, quarantines and alerts lets the owner fix the cause. Monitoring and lineage across the platform are covered in module 2.6.",
        items: [
          {
            t: "Executable rule set",
            d: "Rules live in version control with the pipeline, and each has a severity and an action. The format below is illustrative; each tool has its own syntax.",
            example: `dataset: silver.deals            owner: RevOps
rules:
  - event_id is unique                     severity: block
  - amount >= 0                            severity: block
  - currency in ISO-4217                   severity: quarantine_row
  - company_id references active company   severity: quarantine_row
  - created_at <= updated_at               severity: quarantine_row
  - plan in approved_plan_taxonomy         severity: warn
  - contact_email matches email pattern    severity: warn
  - null rate(close_date) < 5%             severity: warn
freshness: complete by 08:00 UTC daily     severity: alert owner`,
          },
          {
            t: "Severity and actions",
            d: "Not every failure should stop the pipeline. Match the action to the harm.",
            sub: [
              "Block: stop publishing the batch; for broken keys, schema violations or totals that cannot be right",
              "Quarantine: move failing rows aside with the rule that failed, publish the rest, alert the owner",
              "Warn: publish and record; for drift and soft rules you are still calibrating",
            ],
          },
          {
            t: "Quarantine design",
            d: "A quarantine table holds the failing row, the raw payload, the rule, the run id and a status (new, fixed at source, reprocessed, accepted). Rows leave it only by being reprocessed from raw or explicitly accepted, never by editing values in place.",
          },
          {
            t: "Measure, don't hide",
            d: "Record pass rates per rule and per source over time, and report them to the source owner. A falling pass rate is an early warning of an upstream change; a silently patched value is a defect nobody will ever fix.",
          },
          {
            t: "Tools, briefly",
            d: "The common open-source options overlap; pick by where your transformations already run.",
            sub: [
              "dbt data tests: SQL assertions next to the models; built-in unique, not_null, accepted_values and relationships, plus custom tests",
              "Great Expectations (GX Core): Python library of 'Expectations', verifiable assertions about data, with generated data docs",
              "Soda: YAML-defined checks run against warehouse tables; Soda Core 4 replaced the SodaCL language with YAML data contracts",
              "Splink: Python probabilistic record linkage (Fellegi-Sunter) with blocking, running on DuckDB, Spark and other SQL backends",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "Keep the raw value: every standardisation is a guess you may need to redo.",
      "A false merge is worse than a missed merge, so merge only on strong evidence and make unmerge routine.",
      "Measure quality, don't hide it: a silently fixed value is a defect nobody will repair.",
    ],
    exercises: [
      {
        title: "Customer 360 preparation",
        d: "Combine CRM contacts, product users, Stripe customers, support tickets, marketing leads, sales activities and website signups for the B2B SaaS CRM company into one Customer 360.",
        steps: [
          "Profile each source and write standardisation and missing-data rules per key field, with the raw and canonical columns and a status for each kind of null",
          "Define entity-resolution rules: blocking keys, comparisons, the match-confidence tiers and the action for each tier",
          "Design the golden customer schema with per-attribute source precedence and survivorship, source links, merge history and unmerge",
          "Write the quality rules with severities, the quarantine table, and the human review workflow for medium-confidence pairs (who reviews, what they see, service level)",
          "Write the GDPR deletion propagation plan: from one erasure request to every source record, golden record, feature, training snapshot, index entry and log",
          "Specify the Customer 360 serving table and its lineage back to each source",
        ],
      },
      {
        title: "Run Splink on a sample",
        d: "Use Splink's example datasets or a synthetic contact list with injected typos, swapped fields and shared inboxes.",
        steps: [
          "Profile the data and choose two or three blocking rules; record how many pairs each generates",
          "Define comparisons for name, email, phone and city, train the model and inspect the m and u values it learns",
          "Label 100 pairs by hand across the score range and plot precision and recall against the threshold",
          "Pick an auto-merge threshold and a review band, and write down how many false merges you are accepting and why",
        ],
      },
      {
        title: "Missing-data audit",
        steps: [
          "Pick five nullable fields in a real or sample CRM table and measure their null rates by source and by signup channel",
          "For each field, list the causes of missingness and classify them as MCAR, MAR or MNAR, stating what evidence would change your mind",
          "Decide per field: status column, explicit missing category, imputation for ML only, or reject the record",
        ],
      },
    ],
    resources: [
      {
        kind: "article",
        title:
          "An Interactive Introduction to Record Linkage in the Fellegi-Sunter framework (Robin Linacre)",
        url: "https://www.robinlinacre.com/intro_to_probabilistic_linkage/",
        free: true,
        note: "m and u probabilities and match weights, explained with interactive examples",
      },
      {
        kind: "docs",
        title: "Splink documentation",
        url: "https://moj-analytical-services.github.io/splink/",
        free: true,
        note: "Open-source probabilistic linkage and dedup, with blocking and clustering",
      },
      {
        kind: "book",
        title: "Flexible Imputation of Missing Data: Concepts of MCAR, MAR and MNAR (Stef van Buuren)",
        url: "https://stefvanbuuren.name/fimd/sec-MCAR.html",
        free: true,
        note: "Clear definitions of the missingness mechanisms; the whole book is online",
      },
      {
        kind: "docs",
        title: "Add data tests to your DAG (dbt)",
        url: "https://docs.getdbt.com/docs/build/data-tests",
        free: true,
        note: "Built-in and custom data tests as code next to the models",
      },
      {
        kind: "docs",
        title: "Expectation (Great Expectations docs)",
        url: "https://docs.greatexpectations.io/docs/reference/learn/terms/expectation/",
        free: true,
        note: "The core idea: verifiable assertions about data",
      },
      {
        kind: "docs",
        title: "libphonenumber (Google)",
        url: "https://github.com/google/libphonenumber",
        free: true,
        note: "The standard library for parsing, validating and formatting phone numbers to E.164",
      },
    ],
  },
  {
    id: "2.5",
    title: "Unstructured Data Preparation",
    weeks: "Weeks 14–15",
    deliverable:
      "A document-preparation design for nine enterprise sources: connector and sync strategy, delete and ACL handling, parser and OCR choices, classification and PII handling, document metadata and versioning, and the triggers that send a document back for re-processing.",
    summary:
      "Most enterprise knowledge sits in documents, tickets, chats and scans, not tables. Preparing it means syncing it incrementally from many systems, parsing it with its structure intact, classifying it, finding personal data, and capturing who may see it and when it is valid. The output of this module is documents that are ready for chunking and embedding (module 4.2).\n\nThe real question is not whether you can extract text, but whether the system preserves meaning, metadata, ownership, permissions, time validity and source traceability. The trade-off is fidelity against cost: layout-aware parsing, OCR and enrichment are slow and expensive, but a RAG system built on flattened, unpermissioned text will be wrong, leaky or both.",
    topics: [
      {
        title: "Connectors & Incremental Sync",
        summary:
          "A connector pulls documents and their metadata from a source system and keeps the copy current. Full re-crawls are simple but slow and hit rate limits, so production connectors sync incrementally from a change feed and reconcile periodically.\n\nDeletes are the hard part. A document removed at the source must disappear from every derived copy, and many sources report deletions badly or not at all.",
        items: [
          {
            t: "Raw document store",
            d: "Land the original binary exactly as fetched, with its metadata, before any parsing. It is the replay source when a parser improves and the evidence when an answer is disputed.",
            sub: [
              "Per document: source system, source id and URL, owner, ACL snapshot, source version or revision id, created and modified times, fetch time, content hash",
            ],
          },
          {
            t: "Incremental sync",
            d: "Ask the source what changed since a saved cursor instead of listing everything. Examples: the Google Drive changes API with a page token, Microsoft Graph delta queries for OneDrive and SharePoint, or a modified-since filter.",
            sub: [
              "Webhooks for speed, polling or a change feed for completeness: notifications get lost, so reconcile against the feed",
              "Cursors expire: Graph can answer 410 Gone and require a full resync, so every connector needs a full-crawl path",
              "Replays: the same change can arrive twice, so processing must be idempotent",
            ],
          },
          {
            t: "Content hashing",
            d: "Hash the raw bytes and, separately, the normalised text. A new modified time with an unchanged hash means nothing needs re-parsing; an unchanged raw hash with a new parser version means re-parse but don't re-fetch.",
          },
          {
            t: "Document versioning",
            d: "Keep each version as its own record with the source revision id, rather than overwriting. You need old versions to answer 'what did the policy say when this decision was made' and to roll back a bad re-parse.",
          },
          {
            t: "Delete propagation",
            d: "Turn a source deletion into a tombstone, then remove the document from parsed text, chunks, vector and keyword indexes, caches and any evaluation sets. Where the API does not report deletes, compare a periodic full listing with what you hold.",
            sub: [
              "Soft deletes: trash and archive states differ by source; decide per source whether 'in trash' means gone",
              "Lost access is a delete too: if the connector's service account can no longer read a file, remove it rather than serving the last copy",
            ],
          },
        ],
      },
      {
        title: "Parsing, OCR & Normalisation",
        summary:
          "Parsing turns a file into text with structure: headings, paragraphs, lists, tables, images and their reading order. Layout-aware parsers use the visual page as well as the embedded text, which matters for multi-column PDFs, forms and scans.\n\nParser quality sets the ceiling for everything downstream. A table flattened into a stream of numbers or a two-column page read straight across cannot be repaired by better chunking or a better model.",
        items: [
          {
            t: "Layout-aware parsing",
            d: "Detects the page layout (columns, headers, footers, captions, tables) and outputs typed elements in reading order, rather than raw text. Open-source options include Docling and Unstructured; the cloud providers offer managed document-AI services such as AWS Textract, Azure Document Intelligence and Google Document AI.",
            sub: [
              "Choose per document type: a plain-text extractor is fine for born-digital Word files; scans, forms and dense PDFs need layout models",
              "Evaluate on your own hard documents; vendor benchmarks rarely look like your contracts",
            ],
          },
          {
            t: "OCR quality",
            d: "Scans and images need OCR, and its errors (misread digits, dropped lines) flow silently into answers. Record the OCR engine, its version and per-page confidence, and route low-confidence pages to review or exclude them.",
            sub: [
              "Input quality: Tesseract's guidance is to rescale to around 300 DPI, binarise, deskew and fix borders before recognition",
              "Numbers matter most: an invoice total misread by one digit is worse than a missing total, so validate extracted amounts against line items where you can",
            ],
          },
          {
            t: "Table extraction",
            d: "Keep tables as structured data (rows, columns, header cells) and store them in a form that keeps the structure, such as HTML or Markdown, together with their caption, units and period. Merged cells and tables that span pages are the usual failure points.",
          },
          {
            t: "Boilerplate removal",
            d: "Strip text that repeats everywhere and carries no meaning: page headers and footers, navigation, email signatures and legal disclaimers, and quoted earlier messages in email threads. Left in, it pollutes retrieval and multiplies near-duplicates.",
          },
          {
            t: "Normalisation and language",
            d: "Fix encodings and Unicode, normalise whitespace and hyphenation, then detect the language per document or per section. Language decides the OCR model, the tokeniser, the keyword analyser and sometimes the embedding model.",
            sub: [
              "Short texts (chat messages, titles) give unreliable language detection; fall back to the channel or workspace default",
              "Mixed-language documents: detect per section rather than labelling the whole file with its majority language",
            ],
          },
        ],
      },
      {
        title: "Classification & Enrichment",
        summary:
          "Enrichment adds the metadata that the source did not provide but retrieval, security and governance need: what kind of document this is, how sensitive it is, which entities it mentions, whether it contains personal data, and when it is valid.\n\nEvery enrichment is a model making a guess, whether rules, a classifier or an LLM. Version it, record its confidence, and design for it being wrong, especially where the label controls access.",
        items: [
          {
            t: "Document type and owner",
            d: "Classify each document (policy, contract, invoice, SOP, meeting notes, support article) and attach the owning team. Type drives the chunking strategy and the freshness rules; owner tells you who to ask when it is wrong.",
          },
          {
            t: "Sensitivity classification",
            d: "Label each document with a sensitivity level (public, internal, confidential, restricted) from source labels, location rules and content detection. When signals disagree, take the most restrictive, because a wrong 'internal' label can put a board paper in front of every employee.",
          },
          {
            t: "NER and entity linking",
            d: "Named-entity recognition finds people, organisations, products, amounts and dates in text. Linking those mentions to golden records from module 2.4 (customer_id, product_id) is what lets a question about one account retrieve that account's contracts and tickets.",
          },
          {
            t: "PII detection",
            d: "Free text carries personal data that no schema declares: names, emails, phone numbers, bank details, health information. Detect it with pattern recognisers plus NER models, for example Presidio (originally Microsoft's, now maintained by the Data Privacy Stack community).",
            sub: [
              "Actions: tag the document, mask or redact the span, or exclude the document from the index",
              "No detector finds everything; Presidio's own documentation says so, so combine detection with access control rather than relying on redaction alone",
            ],
          },
          {
            t: "Effective dates",
            d: "Extract when a document takes effect, when it expires and what it supersedes. Retrieval can then filter out last year's policy, and an answer can say which version it used.",
            sub: [
              "Sources: explicit fields, the document text ('effective from 1 September 2026'), or the owner's metadata; record which one was used",
              "Superseded documents: keep them for history and audits, but exclude them from default retrieval",
            ],
          },
        ],
      },
      {
        title: "Permissions & ACL Sync",
        summary:
          "Every document must carry who may read it, captured from the source at ingest, or the retrieval layer has nothing to filter on. The access control list (ACL) usually names users and groups, often inherited from a folder, space or channel.\n\nThe hard part is that ACLs change independently of content. An ACL captured at ingest is a snapshot that starts going stale immediately, so permission changes need their own sync path, and the system should fail closed when it is unsure.",
        items: [
          {
            t: "Capture ACLs at ingest",
            d: "Record the principals (users, groups, domains, public links) that can read each document, plus where the permission came from (direct or inherited). Map source identities to your identity provider's ids so the query path can match them to the signed-in user.",
            sub: [
              "Link sharing: 'anyone with the link' is not the same as 'everyone in the company'; decide how to treat it and document it",
              "Slack and chat: access follows channel membership; private channels and direct messages need the member list, not the channel name",
            ],
          },
          {
            t: "Why ACL snapshots go stale",
            d: "Permissions change without the content changing, so content-based change detection misses them.",
            sub: [
              "Group membership changes in the identity provider, not in the document source",
              "Inherited permissions change when a parent folder or space is re-shared or a file is moved",
              "Some sources do not treat a permission change as a content modification, so a modified-since cursor skips it",
              "People leave: a deactivated account must lose access everywhere at once",
            ],
          },
          {
            t: "Group expansion strategy",
            d: "Store group ids on the document and expand the user's groups at query time, rather than expanding groups into user lists at ingest. A membership change then takes effect immediately without touching the index, at the cost of a group lookup per query.",
          },
          {
            t: "Fail closed",
            d: "A document with no ACL, a failed ACL fetch or an unknown principal is not indexed, or is indexed as visible to nobody. Record when each ACL was last synced and alert when it is older than the source's permission-sync SLA.",
          },
        ],
      },
      {
        title: "Structure, Provenance & Versioning",
        summary:
          "A prepared document is more than text: it keeps its hierarchy (document, section, paragraph, table), its links to attachments and threads, and a record of exactly which versions of which tools produced it.\n\nThat record is what makes the pipeline rebuildable. When a parser, classifier or embedding model changes, you query the metadata to find what is affected and re-process only that, from the raw store.",
        items: [
          {
            t: "Parent-child structure",
            d: "Keep the document tree: sections with their heading path, tables and figures with captions, attachments linked to their email or ticket, and replies linked to their thread. Chunking (module 4.2) uses this tree to keep context and to fetch the parent section for a matched child.",
          },
          {
            t: "Provenance on every element",
            d: "Each parsed element keeps its document id and version, page number or character offsets, and section path, so a citation can point to the exact page and the text can be checked against the original.",
          },
          {
            t: "Pipeline versioning",
            d: "Stamp every output with the version of each step that produced it: connector, parser or OCR engine, classifier, PII detector, and later chunker and embedding model. Without versions you cannot tell which documents a bad release touched.",
          },
          {
            t: "Re-processing triggers",
            d: "Decide what sends a document back through the pipeline, and how far.",
            sub: [
              "Content change (new hash): re-parse, re-enrich, re-chunk and re-embed that document",
              "Parser or OCR upgrade: re-parse every document of the affected types from the raw store",
              "Classifier or PII-rule change: re-enrich; re-chunk only if redaction changes the text",
              "ACL or effective-date change: update metadata in place; no re-parse or re-embed",
              "Embedding model change: re-embed everything (module 4.2)",
            ],
          },
          {
            t: "Chunk metadata record",
            d: "What each chunk inherits from its prepared document. Without it you cannot filter, cite, expire, reprocess, secure or debug.",
            example: `{
  "chunk_id": "chunk_7f31",
  "document_id": "policy_leave_2026", "document_version": "v4",
  "source_system": "google_drive", "source_url": "https://drive.example.com/...",
  "document_title": "Leave Policy", "owner_team": "People Operations",
  "updated_at": "2026-08-21T00:00:00Z",
  "effective_from": "2026-09-01", "effective_to": null,
  "access_groups": ["employees", "hr"], "acl_synced_at": "2026-09-30T06:00:00Z",
  "sensitivity": "internal", "pii": false,
  "section_path": ["Annual Leave"], "chunk_index": 12,
  "parser_version": "parser_3.2", "embedding_model": "embedding_model_v5",
  "content_hash": "sha256:9c1e..."
}`,
          },
        ],
      },
    ],
    mentalModels: [
      "Parsing sets the ceiling: no chunker or model recovers a table the parser flattened.",
      "Permissions change without content changing, so ACLs need their own sync and a fail-closed default.",
      "Keep the raw file and version every step, so any document can be rebuilt when a tool improves.",
    ],
    exercises: [
      {
        title: "Document-preparation system",
        d: "Sources: Google Drive, Notion, Slack, PDF contracts, scanned invoices, support articles, product docs, HR policies and sales playbooks.",
        steps: [
          "For each source, specify the connector, sync frequency, incremental strategy (change feed, webhook, modified-since) and how deletes and lost access are detected",
          "Specify parser and OCR needs per source, and the quality checks that quarantine a bad parse (empty text, low OCR confidence, missing tables)",
          "List the metadata each source provides and what you must enrich: type, owner, sensitivity, entities, PII, effective dates",
          "Describe each source's permission model, how ACLs are captured and re-synced, and the ACL freshness target",
          "Name the chunking strategy you will hand to module 4.2, the re-processing triggers, and the retention rule for each source",
        ],
      },
      {
        title: "Parser bake-off",
        d: "Collect ten hard documents: a two-column PDF, a scanned invoice, a contract with numbered clauses, a report with multi-page tables, a slide deck.",
        steps: [
          "Run them through two parsers, for example Docling and Unstructured, and a plain text extractor as a baseline",
          "Score each on reading order, heading detection, table fidelity and numeric accuracy for the invoice totals",
          "Record parse time and cost per page, and pick a parser per document type with the reasoning",
        ],
      },
      {
        title: "ACL staleness drill",
        steps: [
          "Index a small Drive or SharePoint folder with ACLs captured at ingest",
          "Remove a user from a group, un-share one file and move another into a restricted folder",
          "Measure how long each change takes to reach your index, and what a query as that user returns in the meantime",
          "Redesign the sync so the worst case is within a target you would defend to a security reviewer",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "Retrieve changes (Google Drive API)",
        url: "https://developers.google.com/workspace/drive/api/guides/manage-changes",
        free: true,
        note: "Start page tokens and the changes feed for incremental sync",
      },
      {
        kind: "docs",
        title: "Use delta query to track changes in Microsoft Graph data",
        url: "https://learn.microsoft.com/en-us/graph/delta-query-overview",
        free: true,
        note: "Delta tokens, @removed deletes, replays and the 410 full-resync case",
      },
      {
        kind: "docs",
        title: "Docling documentation",
        url: "https://docling-project.github.io/docling/",
        free: true,
        note: "Open-source layout-aware parsing of PDF, Office and image files, with table extraction and OCR",
      },
      {
        kind: "docs",
        title: "Partitioning (Unstructured)",
        url: "https://docs.unstructured.io/open-source/core-functionality/partitioning",
        free: true,
        note: "Typed document elements and the fast, hi_res and ocr_only strategies",
      },
      {
        kind: "docs",
        title: "Improving the quality of the output (Tesseract)",
        url: "https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html",
        free: true,
        note: "Image preprocessing that decides OCR accuracy",
      },
      {
        kind: "docs",
        title: "Presidio documentation",
        url: "https://presidio.dataprivacystack.org/",
        free: true,
        note: "Open-source PII detection and anonymisation for text and images",
      },
    ],
  },
];
