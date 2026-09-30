import type { Phase } from "../model";

export const phase3: Phase = {
  n: 3,
  title: "ML Systems",
  weeks: "Weeks 19–24",
  summary:
    "RAG retrieves content at query time. Classic ML does something different: it turns historical data into features and learns to predict an outcome, such as which lead will convert or which account will churn. Agents may use both, calling a model's score as one tool and a retrieval index as another.\n\nML systems rarely fail because the algorithm was wrong. They fail on data and operations: a target that doesn't match the decision, a feature that leaks the future, a pipeline that silently goes stale, a model nobody monitors after launch. This phase follows one running case, lead scoring and churn for a B2B SaaS company, from framing to features to deployment to monitoring.",
  modules: [
    {
      id: "3.1",
      title: "ML Problem Framing",
      weeks: "Week 19",
      deliverable:
        "A one-page framing doc for lead scoring and one for churn: target, unit, horizon, prediction time, decision, error costs, metrics, leakage risks and the non-ML baseline.",
      summary:
        "Framing turns a business question into a prediction the system can actually make: what is predicted, for which unit, at what moment, over what horizon, and which decision changes because of it.\n\nMost failed ML projects were framed wrongly rather than modelled badly: the label doesn't match the decision, the training data used information that won't exist at prediction time, or nobody defined what success means in business terms. The central trade-off is between a target that is easy to label and one that matches what the business actually wants.",
      topics: [
        {
          title: "From Question to Prediction",
          summary:
            "A business question (\"which leads should sales prioritise?\") is not yet a prediction. You have to pin down the target, the unit, the horizon, the moment you predict, and the action that follows.\n\nWrite these down before anyone opens a notebook. Every later choice, from features to monitoring, depends on them.",
          items: [
            {
              t: "Target, unit and horizon",
              d: "The target is the outcome you predict, the unit is the entity and moment each prediction is about, and the horizon is how far ahead the outcome is counted.",
              sub: [
                "Target: 'converted' needs a precise event, such as an opportunity created or a closed-won deal; each gives a different model",
                "Unit: one lead as of one prediction time, not one lead forever; the same lead appears many times in training, once per prediction date",
                "Horizon: 30 days for lead conversion, perhaps 90 days for churn; longer horizons are more useful but labels take longer to arrive",
              ],
            },
            {
              t: "Prediction time and decision",
              d: "Fix when the prediction is made and what happens next. A score that changes no decision is a dashboard, not a product.",
              sub: [
                "Prediction time: for example daily at 09:00 UTC, which also defines what data is allowed as input",
                "Decision: reps see a ranked queue; customer success gets a churn-risk list; an agent drafts an outreach email for approval",
              ],
            },
            {
              t: "Error costs",
              d: "False positives and false negatives almost never cost the same, and their costs set the threshold and the metric.",
              sub: [
                "Lead scoring: a false positive wastes rep time; a false negative delays follow-up on a high-intent lead",
                "Churn: a false positive spends a retention offer on a happy customer; a false negative loses the account",
                "Capacity: if reps can call only 20 leads a day, what matters is the quality of the top 20, not the whole ranking",
              ],
            },
            {
              t: "Lead-scoring framing",
              d: "The running example, written as a framing doc. Note that the success metric is a business outcome measured against the current process, not a model metric.",
              example: `Business question  Which leads should reps call today?
Unit               one open lead, as of the prediction time
Prediction time    daily, 09:00 UTC (batch)
Target             opportunity created within 30 days of prediction time
Horizon            30 days, so each label matures 30 days later
Allowed inputs     only data available before 09:00 UTC that day
Decision           top 20 leads per rep shown in the CRM; reps may skip
False positive     rep time spent on a low-intent lead
False negative     high-intent lead contacted late or never
Offline metric     precision@20 per rep, PR-AUC, calibration
Online metric      contact rate, time to first touch
Business metric    30-day conversion uplift vs the manual queue (holdout)
Baseline           current rule: demo requests first, then most recent`,
            },
            {
              t: "Baseline first",
              d: "Record what the current process or a simple rule achieves before building a model. Without a baseline you cannot tell whether the model adds anything, and a good heuristic is often hard to beat at first.",
            },
          ],
        },
        {
          title: "Labels, Time & Leakage",
          summary:
            "A label is a business event turned into a column, and time is where framing usually breaks. Labels arrive late, features are only known at certain moments, and data that looks harmless can encode the answer.\n\nLeakage is the most expensive framing error because it hides: the model looks excellent offline and disappoints in production. The defence is to reason about when every value became known.",
          items: [
            {
              t: "Label definition",
              d: "Write the label as a query over source events, with its edge cases decided: reopened deals, merged leads, duplicate contacts, deals created by partners. Two teams with different definitions will get two incompatible models.",
            },
            {
              t: "Label delay",
              d: "A 30-day conversion label is only known 30 days after the prediction. Rows whose window hasn't closed are not negatives; exclude them from training, or you teach the model that recent leads never convert.",
              sub: [
                "Right-censoring: the outcome is still unknown when you build the dataset, which is common for churn and long sales cycles",
                "Consequence for monitoring: you can't measure true performance for at least one horizon after launch (see 3.4)",
              ],
            },
            {
              t: "Feature availability time",
              d: "For each feature, record when its value becomes known in the system that serves predictions, not just when the underlying event happened. A CRM field that sales-ops backfills weekly is not available on the day the event happened.",
            },
            {
              t: "Leakage",
              d: "Any input that carries information about the label which won't exist at prediction time.",
              sub: [
                "Target leakage: a field set because of the outcome, such as 'opportunity owner' or a stage that only exists after conversion",
                "Temporal leakage: using the latest value of a feature for historical rows instead of the value as of the prediction time",
                "Split leakage: the same lead or account in both training and test sets, or a random split where a time-based split was needed",
                "Preprocessing leakage: scalers, encoders or imputers fitted on the whole dataset before splitting",
              ],
            },
            {
              t: "Detecting leakage",
              d: "Suspiciously high offline scores are the first signal. Inspect the top features, ask how each is populated and when, and evaluate on a time-based split that mirrors production (train on the past, test on a later period).",
            },
          ],
        },
        {
          title: "Bias in the Training Data",
          summary:
            "Historical data records what happened under past decisions, not what would have happened otherwise. A model trained on it inherits the choices, gaps and imbalances of the old process.\n\nThe architect's job is to ask which rows are missing and why, and to design the data collection so the model can learn from outcomes it didn't cause.",
          items: [
            {
              t: "Selection bias",
              d: "The training data covers only the cases the old process chose. If reps only called leads from large companies, you have almost no evidence about how small-company leads convert when called.",
            },
            {
              t: "Survivorship bias",
              d: "Records that disappeared are missing from history: deleted leads, merged duplicates, churned accounts purged from the CRM. The survivors look healthier than the population the model will score.",
            },
            {
              t: "Feedback loops",
              d: "Once deployed, the model decides which leads get attention, and attention drives conversion. Future training data then confirms the model's own choices.",
              sub: [
                "Mitigation: keep a small random or holdout slice that is worked without the model, so you keep collecting unbiased outcomes",
                "Log exposure: record which leads were shown and acted on, not just the score",
              ],
            },
            {
              t: "Class imbalance",
              d: "If 2% of leads convert, a model that predicts 'no' for everyone is 98% accurate and useless. Choose metrics and training methods that respect the rare class.",
              sub: [
                "Metrics: precision, recall, PR-AUC and precision@k are more informative than accuracy and often more than ROC-AUC when positives are rare",
                "Training: class weights or resampling can help, but they distort predicted probabilities, so recalibrate afterwards",
                "Evaluation: never rebalance the test set; it must look like production",
              ],
            },
          ],
        },
        {
          title: "Metrics, Thresholds & Decisions",
          summary:
            "Three families of metric answer three different questions: is the model good at ranking (offline), does the system behave well live (online), and did the business outcome improve (business)? They often disagree, and the business metric wins.\n\nA model outputs a score; the decision needs a threshold or a cut-off, and people need to trust the number enough to act on it or overrule it.",
          items: [
            {
              t: "Offline metrics",
              d: "Measured on held-out historical data before launch: PR-AUC, log loss, precision@k, recall at a fixed capacity. Cheap to compute, but only as good as the labels and the split.",
            },
            {
              t: "Online and business metrics",
              d: "Online metrics describe live behaviour (contact rate, time to first touch, latency, score coverage). Business metrics are the reason the model exists (conversion uplift, pipeline value, retained revenue), and usually need a controlled comparison to measure.",
              sub: [
                "Guardrail metrics: things that must not get worse, such as rep workload or complaints, even if the main metric improves",
              ],
            },
            {
              t: "Thresholds",
              d: "Pick the cut-off from error costs and capacity, not the default 0.5. For a ranked queue the 'threshold' is often simply the top k per rep per day.",
            },
            {
              t: "Calibration",
              d: "A calibrated model's 0.3 means about 30% of such leads convert. Calibration matters whenever a number is shown to people, compared across segments or used in expected-value calculations.",
              sub: [
                "Check: a reliability diagram (predicted vs observed rate by bin) and the Brier score",
                "Fix: Platt scaling or isotonic regression fitted on held-out data",
                "Ranking vs calibration: a model can rank well and still be badly calibrated; they are separate properties",
              ],
            },
            {
              t: "Human override",
              d: "Let reps and managers overrule the score, and log every override with a reason. Overrides are both a safety valve and a valuable signal of where the model is wrong.",
            },
          ],
        },
        {
          title: "When Not to Use ML",
          summary:
            "ML adds data pipelines, monitoring and retraining to a system forever. It is worth that cost only when the pattern is too complex for rules, there is enough labelled history, and a better prediction actually changes a decision.\n\nGoogle's first rule of ML is not to be afraid to launch without it.",
          items: [
            {
              t: "Rules are enough",
              d: "If a few clear rules capture most of the value (demo requested, from a target industry), ship the rules, measure them, and use them as the baseline a model must beat.",
            },
            {
              t: "Too few labels",
              d: "A few hundred historical conversions rarely support a reliable model with many features. Collect labels first, or use a simpler model with strong priors.",
            },
            {
              t: "No decision changes",
              d: "If sales will call every lead anyway, or capacity isn't the constraint, a better ranking changes nothing.",
            },
            {
              t: "Errors are unacceptable",
              d: "Where a wrong answer is costly and must be fully explainable (legal eligibility, pricing rules set by contract), a deterministic rule or a human decision is usually the better design.",
            },
            {
              t: "No feedback available",
              d: "If you can never observe the outcome, you can neither evaluate nor retrain the model. Fix the instrumentation before building the model.",
            },
          ],
        },
      ],
      mentalModels: [
        "Frame the decision first; the model is the last thing you choose.",
        "Every value has a time at which it became known: never train on a value from after the prediction time.",
        "A model that beats no baseline has not proved anything.",
      ],
      exercises: [
        {
          title: "Frame lead scoring and churn",
          d: "Two framing docs for the B2B SaaS company in the capstone, using the lead-scoring example as a template.",
          steps: [
            "Write the business question, target, unit, horizon, prediction time and decision for lead scoring and for churn (for example, cancel or not renew within 90 days, scored weekly per account)",
            "Write each label as pseudo-SQL over source tables, and list the edge cases you had to decide (merged leads, reopened deals, downgrades)",
            "State the cost of a false positive and a false negative, and choose an offline, an online and a business metric for each model",
            "Describe the non-ML baseline and how you would measure the model against it",
          ],
        },
        {
          title: "Leakage and bias hunt",
          d: "Review a candidate feature list as if you were the sceptical reviewer.",
          steps: [
            "List 20 candidate features for lead scoring from CRM, marketing, product and billing data",
            "For each, record when its value becomes available and whether it could be set because of the outcome",
            "Mark which rows would be missing from history and why (selection, survivorship)",
            "Design a holdout or exploration slice that keeps collecting outcomes the model didn't influence",
          ],
        },
      ],
      resources: [
        {
          kind: "course",
          title: "Introduction to Machine Learning Problem Framing (Google)",
          url: "https://developers.google.com/machine-learning/problem-framing",
          free: true,
          note: "Short course on turning a problem into an ML task, and on deciding whether ML is needed",
        },
        {
          kind: "article",
          title: "Rules of Machine Learning (Google)",
          url: "https://developers.google.com/machine-learning/guides/rules-of-ml",
          free: true,
          note: "Martin Zinkevich's practical rules; start with the section before you use ML",
        },
        {
          kind: "book",
          title: "Designing Machine Learning Systems (Chip Huyen)",
          url: "https://www.oreilly.com/library/view/designing-machine-learning/9781098107956/",
          note: "The core text for this phase; chapters 2 and 4 cover framing, labels and class imbalance",
        },
        {
          kind: "docs",
          title: "Probability calibration (scikit-learn)",
          url: "https://scikit-learn.org/stable/modules/calibration.html",
          free: true,
          note: "Reliability diagrams, Platt scaling and isotonic regression",
        },
        {
          kind: "course",
          title: "Machine Learning Crash Course: Classification (Google)",
          url: "https://developers.google.com/machine-learning/crash-course/classification",
          free: true,
          note: "Thresholds, the confusion matrix, precision, recall and ROC vs PR curves",
        },
      ],
    },
    {
      id: "3.2",
      title: "Features & Feature Stores",
      weeks: "Weeks 20–21",
      deliverable:
        "A lead-scoring feature spec: every feature with its source, entity, window, availability time, freshness, leakage risk, sensitivity and batch or online path, plus a written feature-store decision.",
      summary:
        "Features are the inputs a model sees, and many production ML bugs are really feature bugs. The architecture question is how to compute each feature once, correctly as of any past moment for training, and fresh enough at prediction time for serving.\n\nA feature store is one answer, not the default. The central trade-off is freshness and reuse against cost and operational complexity: many first models run well on a daily warehouse table.",
      topics: [
        {
          title: "Feature Types",
          summary:
            "Features come from entities (a lead, a company), from events (visits, emails, product usage) and from other models (embeddings). Each type has its own encoding, storage and freshness needs.\n\nFor enterprise data, behavioural and time-window features usually carry most of the signal, and they are also where the time bugs live.",
          items: [
            {
              t: "Raw, derived and aggregated",
              d: "Raw features are copied from a source (industry, country). Derived features combine or transform them (seniority from a job title). Aggregated features summarise many events (emails opened in 30 days).",
            },
            {
              t: "Numerical and categorical",
              d: "The basic types, each with transformations that must run identically in training and serving.",
              sub: [
                "Numerical: counts, amounts, ratios; often need log transforms or scaling for linear and neural models (tree models care less)",
                "Categorical: plans, countries, industries; one-hot for low cardinality, target or hashing encoding for high cardinality",
                "Unseen values: decide in advance how serving handles a category that didn't exist in training",
              ],
            },
            {
              t: "Time-window features",
              d: "Aggregates over a sliding window ending at the prediction time: activity in the last 24 hours, visits in the last 7 days, the 7-day vs 30-day trend. The window must be anchored to the prediction time, not to 'now' when the training set is built.",
            },
            {
              t: "Behavioural features",
              d: "What an entity did: demo requested, pricing page viewed, trial usage, support articles read, days since last activity. Usually the strongest signal for conversion and churn, and the most sensitive to tracking changes.",
            },
            {
              t: "Embeddings as features",
              d: "Dense vectors from another model, for example an embedding of a company description or of a lead's recent support tickets. They can add signal from text, but they are hard to explain, and changing the embedding model changes every value, so version them like any other feature.",
            },
          ],
        },
        {
          title: "Point-in-Time Correctness",
          summary:
            "A training row must see only the feature values that existed at its prediction time. A point-in-time join enforces this; a naive join on the latest values leaks the future into training.\n\nThe same discipline, applied between training and serving, is what prevents training-serving skew: the model must see the same feature, computed the same way, in both places.",
          items: [
            {
              t: "Point-in-time joins",
              d: "For each label row, take the most recent feature value whose timestamp is at or before the row's prediction time, usually within a maximum age (a TTL). DuckDB and Snowflake support this directly as an ASOF JOIN; Feast does it when you build a historical training set.",
              example: `labels: one row per lead per prediction date
lead_id  as_of               converted_30d
L1       2026-03-01 09:00    1
L1       2026-03-08 09:00    0

feature: visits_7d for L1
feature_ts           value
2026-02-28 23:00     4
2026-03-01 11:00     9    <- after 03-01 09:00, invisible to row 1
2026-03-07 23:00     2

point-in-time result
L1  2026-03-01 09:00  visits_7d=4  converted_30d=1
L1  2026-03-08 09:00  visits_7d=2  converted_30d=0

naive join on today's value: both rows get today's visits_7d`,
            },
            {
              t: "Availability lag",
              d: "Join on when the value landed in the system, not only on when the event happened. If yesterday's events arrive in the warehouse at 10:00, a 09:00 prediction cannot use them, and the training set must reflect that lag.",
            },
            {
              t: "Training-serving skew",
              d: "Any difference between the features a model trained on and the ones it receives at prediction time.",
              sub: [
                "Different code: a Python transformation in training, a SQL or Java reimplementation in serving",
                "Different freshness: training used complete daily data, serving sees a partial day",
                "Different defaults: missing values filled with 0 in one path and the mean in the other",
              ],
            },
            {
              t: "Offline/online parity",
              d: "Compute each feature from one definition and serve it from both the offline store (history for training) and the online path (latest values for scoring). Log the features actually used at serving time, so you can compare them with offline values for the same entity and moment.",
            },
          ],
        },
        {
          title: "Feature Pipelines & Operations",
          summary:
            "Features are data products with owners, schedules and failure modes. They need to be fresh enough for the decision, traceable to their sources, reproducible when logic changes, and recomputable for history.\n\nBatch computation is simpler and cheaper; streaming buys freshness at the cost of state, backfills and on-call load.",
          items: [
            {
              t: "Batch vs streaming",
              d: "Batch jobs recompute features on a schedule (hourly or daily) in the warehouse or Spark. Streaming jobs update them as events arrive (Kafka with Flink or Spark Structured Streaming). Choose streaming only when a decision needs minute-level freshness.",
            },
            {
              t: "Freshness",
              d: "The age of a feature value when it is used. Set a freshness SLA per feature from the decision it serves, and alert when a pipeline misses it, because a stale feature fails silently: the model still returns a score.",
            },
            {
              t: "Materialisation",
              d: "The job that computes feature values and writes the latest ones into the online store (or the scoring table). A failed or late materialisation is one of the most common causes of stale predictions.",
            },
            {
              t: "Backfills",
              d: "Recomputing a feature for past dates, after a new feature is added or a bug is fixed. Backfills must use the same point-in-time logic as the live pipeline, and streaming features are notoriously hard to backfill consistently.",
            },
            {
              t: "Lineage and versioning",
              d: "Record which sources and code produced each feature, and version the definition. A changed definition is a new feature version, and a model must be retrained or explicitly checked before it consumes it.",
              sub: [
                "Undeclared consumers: models or dashboards that read a feature nobody knows they depend on; one of the debt patterns in 'Hidden Technical Debt in ML Systems'",
                "Upstream changes: a renamed CRM field or a new tracking script can silently change a feature; data contracts from Phase 2 are the guard",
              ],
            },
          ],
        },
        {
          title: "The Feature-Store Decision",
          summary:
            "A feature store bundles a registry of feature definitions, an offline store for training sets, an online store for low-latency serving, and the materialisation between them. It solves real problems, but only some teams have them.\n\nDecide from the requirements, not from the architecture diagrams of large tech companies. For a first model scored in a daily batch, a curated warehouse table plus a model registry is often enough.",
          items: [
            {
              t: "What a feature store does",
              d: "Keeps one definition of each feature, serves it in bulk for training and by key for online scoring, and handles point-in-time retrieval.",
              sub: [
                "Offline store: large historical scans; typically a warehouse or lakehouse (BigQuery, Snowflake, Delta Lake)",
                "Online store: key-value lookups in milliseconds; Redis, DynamoDB, Cassandra",
                "Registry: feature names, owners, entities and versions, which makes features discoverable",
              ],
            },
            {
              t: "When it is warranted",
              d: "Several of these conditions hold at once.",
              sub: [
                "Many models share the same features, so a single definition saves duplicated work and inconsistency",
                "Models need both offline training sets and low-latency online inference",
                "Point-in-time correctness is critical and hard to get right by hand",
                "Features are streaming or updated frequently",
                "Many teams need to discover, reuse and govern features",
              ],
            },
            {
              t: "When a table is enough",
              d: "One or two models, scored in a daily batch, owned by one team: a dbt-built feature table keyed by entity and date, a point-in-time training query, and a model registry. Add a feature store when a second team or an online use case appears.",
            },
            {
              t: "Tool landscape",
              d: "Feast is the main open-source option; it focuses on the registry, point-in-time retrieval and serving, with transformations usually computed upstream. Managed options include Databricks, Vertex AI and SageMaker feature stores, and Tecton.",
            },
          ],
        },
      ],
      mentalModels: [
        "A feature is a value at a time, not just a value.",
        "Compute once, serve twice: training and serving must share one definition.",
        "Adopt a feature store when the reuse and online-serving problems exist, not before.",
      ],
      exercises: [
        {
          title: "Lead-scoring feature spec",
          d: "Specify the features for the lead-scoring model (entity: lead) as a table, one row per feature.",
          steps: [
            "Static features: industry, company size, country, seniority; record the source and system of record for each",
            "Behavioural: website visits over 7 days, demo requested, emails opened over 30 days, support articles viewed, trial usage over 7 days",
            "Sales-process: days since last activity, number of calls, pipeline stage, previous deal outcomes for the company; mark any that could leak the label",
            "Time-sensitive: activity count over 24 hours and over 7 days, and the 7-day vs 30-day trend",
            "For every feature answer: when is it available, could it leak, is batch scoring enough, is it sensitive or potentially discriminatory, how would you explain it to a rep, and what change in it would trigger retraining",
          ],
        },
        {
          title: "Build a point-in-time training set",
          d: "Prove to yourself that naive joins leak.",
          steps: [
            "Generate a small synthetic events table and a labels table with one row per lead per prediction date",
            "Build the training set twice: once with a join on the latest feature values, once with an ASOF join (DuckDB) or Feast's historical retrieval",
            "Train the same model on both and compare offline scores on a later time period",
            "Write down which features differed and why",
          ],
        },
        {
          title: "Write the feature-store decision",
          d: "A one-page decision record for the capstone company.",
          steps: [
            "List the models planned for the next year (lead scoring, churn, perhaps expansion) and which features they share",
            "Decide which need online scoring and which are fine in a daily batch",
            "Choose: warehouse table plus registry, Feast, or a managed store, and state what would make you change the decision",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Point-in-time joins (Feast)",
          url: "https://docs.feast.dev/getting-started/concepts/point-in-time-joins",
          free: true,
          note: "A short, clear explanation with diagrams of how feature values are joined to label timestamps",
        },
        {
          kind: "docs",
          title: "Feast documentation",
          url: "https://docs.feast.dev/",
          free: true,
          note: "Read the overview and architecture pages for the offline store, online store, registry and materialisation",
        },
        {
          kind: "article",
          title: "Real-time machine learning: challenges and solutions (Chip Huyen)",
          url: "https://huyenchip.com/2022/01/02/real-time-machine-learning-challenges-and-solutions.html",
          free: true,
          note: "Batch vs online features and when streaming is worth it",
        },
        {
          kind: "paper",
          title: "Hidden Technical Debt in Machine Learning Systems (Sculley et al., NeurIPS 2015)",
          url: "https://papers.nips.cc/paper_files/paper/2015/hash/86df7dcfd896fcaf2674f757a2463eba-Abstract.html",
          free: true,
          note: "Data dependencies, undeclared consumers, pipeline jungles and feedback loops",
        },
        {
          kind: "article",
          title: "Meet Michelangelo: Uber's Machine Learning Platform",
          url: "https://www.uber.com/blog/michelangelo-machine-learning-platform/",
          free: true,
          note: "The 2017 post that popularised the shared feature store; read it as history and as a scale reference",
        },
      ],
    },
    {
      id: "3.3",
      title: "Training, Deployment & Serving",
      weeks: "Weeks 22–23",
      deliverable:
        "A training and deployment design for lead scoring: dataset versioning, experiment tracking, registry and approval gates, a daily batch serving path, a rollout plan and a rollback procedure.",
      summary:
        "This module covers the path from a dataset to a model that is live and safe to replace: reproducible training, a registry that records what each version is, a serving pattern that fits the decision, and a rollout that limits the damage when a new model is worse.\n\nThe central trade-off is rigour against speed. Versioning, gates and staged rollouts cost time up front and pay it back at the first incident, when someone asks which model made a decision and whether you can go back.",
      topics: [
        {
          title: "Reproducible Training",
          summary:
            "A training pipeline turns data, code and configuration into a model artefact. If you can't rebuild last month's model, you can't debug it, audit it or roll back to it with confidence.\n\nPin the data, the code, the parameters and the environment for every run, and validate the dataset before you train on it.",
          items: [
            {
              t: "Data and dataset versioning",
              d: "Pin the exact dataset each model was trained on, so a result can be reproduced and a regression traced to a data change.",
              sub: [
                "Table time travel: Delta Lake and Apache Iceberg snapshots let you read a table as of a past version",
                "DVC: Git-style versioning for large files and pipelines, with the data itself kept in object storage",
                "Snapshot the training set: store the point-in-time query, its parameters and a hash of the result",
              ],
            },
            {
              t: "Dataset validation",
              d: "Check the training set before training: row counts, label rate, null rates, value ranges and schema against the previous run. A pipeline that trains on a broken dataset and passes evaluation is worse than one that stops.",
            },
            {
              t: "Experiment tracking",
              d: "Record parameters, metrics, code version, dataset version and artefacts for every run, so you can compare runs and know exactly what produced a model. MLflow (open source) and Weights & Biases (hosted) are the common choices.",
            },
            {
              t: "Hyperparameter search",
              d: "Searching for the training settings (learning rate, tree depth, regularisation) that give the best validation score.",
              sub: [
                "Grid search: try every combination; exhaustive, but cost grows exponentially with the number of parameters",
                "Random search: sample combinations at random; usually finds good settings faster than grid search when only a few parameters really matter",
                "Bayesian optimisation: model score as a function of the settings and pick the next trial where improvement looks likely; fewer trials, but chosen one after another",
                "Early stopping (Hyperband, ASHA): kill unpromising trials early so compute goes to the good ones",
              ],
            },
            {
              t: "Distributed training",
              d: "Spreading training across devices when the data or the model outgrows one. Most tabular models, lead scoring included, never need it; large neural networks do.",
              sub: [
                "Data parallelism: each device holds a full copy of the model and trains on a different slice of each batch; gradients are averaged every step",
                "Model parallelism: split the model itself across devices, by layers (pipeline parallelism) or within layers (tensor parallelism)",
                "Sharded data parallelism (ZeRO, PyTorch FSDP): shard parameters, gradients and optimiser state across data-parallel workers to cut memory per device",
              ],
            },
          ],
        },
        {
          title: "Registry & Approval Gates",
          summary:
            "The registry is the system of record for models: which versions exist, what each was trained on, and which one is live. Without it, \"which model made this decision?\" has no reliable answer.\n\nApproval gates add the checks and sign-offs that customer-facing decisions need, and make promotion and rollback a registry change rather than a code deploy.",
          items: [
            {
              t: "Model versioning",
              d: "Every trained artefact gets an immutable version. Applications load a named pointer, such as an alias 'champion', so promoting or rolling back means moving the pointer. MLflow now recommends aliases and tags over its older fixed stages.",
            },
            {
              t: "Metadata and lineage",
              d: "Store with each version its dataset version, feature definitions and versions, code commit, hyperparameters, evaluation results, owner and approver. This lineage is what makes audits, debugging and reproduction possible.",
            },
            {
              t: "Approval gates",
              d: "Promotion checks between environments: automated gates first, then a human sign-off where the stakes justify it.",
              sub: [
                "Automated: beats the champion on the agreed offline metric on a recent time period, calibration within tolerance, no segment worse by more than an agreed margin",
                "Operational: scores the full batch within the time window, feature schema matches, latency and memory within budget",
                "Human: a model card reviewed by the owner and, for sensitive uses, by risk or legal",
              ],
            },
            {
              t: "The lifecycle",
              d: "The end-to-end flow the next topics and module 3.4 fill in.",
              example: `training data (point-in-time query, versioned)
  -> dataset validation        stop on schema, volume or label-rate anomalies
  -> training + tracking       params, metrics, data and code versions
  -> evaluation + bias checks  vs champion, by segment, calibration
  -> registry                  immutable version + lineage
  -> approval gate             automated checks, then human sign-off
  -> deployment                shadow -> canary or A/B -> champion
  -> monitoring                latency, errors, drift, outcome quality
  -> retrain, or roll back     move the alias to the previous version`,
            },
          ],
        },
        {
          title: "Serving & Inference",
          summary:
            "Choose the serving pattern from when the prediction is needed, not from the model. If the answer can be computed before anyone asks, batch is cheaper, simpler and easier to monitor than a live API.\n\nInference optimisation then trades a little accuracy or latency for large gains in cost and throughput, which matters most for large neural models and LLMs.",
          items: [
            {
              t: "Serving patterns",
              d: "When predictions are computed, relative to when they are needed.",
              sub: [
                "Batch: pre-compute predictions on a schedule and store them for lookup; cheap and simple, but stale, and wasted on entities nobody looks at",
                "Real-time: a synchronous API call per request; freshest inputs, strictest latency and availability requirements",
                "Streaming: consume events and emit predictions continuously; suits fraud detection or alerting, where reaction time matters",
              ],
            },
            {
              t: "When daily batch is enough",
              d: "When the decision happens on a daily rhythm and the inputs don't change meaningfully within the day. Lead scoring for a morning call queue and weekly churn lists both fit; scores are written back to the CRM or a table that tools and agents read.",
              sub: [
                "Hybrid: batch scores for everyone, plus an event-triggered rescore for a few high-signal events such as a demo request",
                "Fallback: if today's batch fails, serve yesterday's scores with a staleness flag rather than none",
              ],
            },
            {
              t: "Request batching",
              d: "For real-time serving, group requests to use the hardware efficiently, trading a little latency for much higher throughput.",
              sub: [
                "Dynamic batching: the server groups requests that arrive within a short time window (NVIDIA Triton supports this)",
                "Continuous batching: for LLM generation; new sequences join and finished ones leave the batch at every decoding step (vLLM, SGLang)",
              ],
            },
            {
              t: "Quantisation and distillation",
              d: "Two ways to make a model cheaper to serve.",
              sub: [
                "Quantisation: store weights, and sometimes activations, at lower precision; FP32 to FP16 or BF16 is usually close to lossless, while INT8 and below need calibration and an accuracy check on your own evaluation set",
                "Distillation: train a smaller student model to imitate a larger teacher's outputs; a one-off training cost for a cheaper, faster model, usually with some loss in quality",
              ],
            },
            {
              t: "Prediction caching",
              d: "Cache results for repeated inputs, keyed on the input or a hash of its features. Works well for popular items and deterministic models; needs a TTL or explicit invalidation when the model or its features change.",
            },
          ],
        },
        {
          title: "Rollout & Rollback",
          summary:
            "Offline metrics are a prediction of live performance, not proof. Staged rollouts expose a new model to real traffic in steps, so a bad model is caught while its blast radius is small.\n\nRollback is only fast if it was designed in: the previous model must still be deployable and its features must still exist.",
          items: [
            {
              t: "Shadow mode",
              d: "The new model scores live traffic alongside the old one, but only the old model's output is used. It catches errors, latency problems and score-distribution surprises with no user impact; it cannot measure the effect on outcomes.",
            },
            {
              t: "Canary",
              d: "Send a small, growing share of traffic or users to the new model, and watch errors and key metrics before full rollout. For batch scoring, the equivalent is giving the new scores to a subset of reps or territories.",
            },
            {
              t: "A/B test",
              d: "Randomly split users (for lead scoring, usually reps or teams rather than leads) between models long enough to measure a business metric with statistical confidence. Decide the metric, sample size and duration before starting.",
            },
            {
              t: "Champion-challenger",
              d: "The live champion keeps serving while one or more challengers are evaluated on the same traffic or the same recent data. A challenger replaces the champion only when it wins on the agreed metrics.",
            },
            {
              t: "Rollback",
              d: "Keep the previous version deployable and its features still computed, so rollback means moving an alias or shifting traffic back. It fails when the old model depends on features or schemas that have since changed, so test it before you need it.",
            },
          ],
        },
        {
          title: "Explaining Scores",
          summary:
            "A rep won't act on a number they don't understand, and a manager can't challenge one. Explanations turn a score into reasons someone can check.\n\nThey explain the model's behaviour, not the causes of conversion, and presenting them as causal is the common mistake.",
          items: [
            {
              t: "SHAP values",
              d: "SHAP assigns each feature a contribution to one prediction, based on Shapley values from game theory. The contributions add up to the difference between this prediction and the model's average output.",
              sub: [
                "TreeSHAP: fast, exact computation for tree ensembles such as XGBoost and LightGBM, which suits tabular lead scoring",
                "Output scale: for boosted-tree classifiers, contributions are often in log-odds, not probability; convert or label them carefully",
              ],
            },
            {
              t: "Reason codes",
              d: "Show the top two or three contributions in plain language next to the score: 'requested a demo 2 days ago', 'company in a target segment', 'no activity for 21 days'. Precompute them in the batch job alongside the score.",
            },
            {
              t: "Limits of explanations",
              d: "Attributions describe how the model uses features, not why customers convert. Correlated features split credit between them, and an explanation can look reasonable while the model relies on a leaked or proxy feature.",
            },
            {
              t: "Global explanations",
              d: "Aggregate attributions across many predictions to see which features drive the model overall. Review them at every approval gate: a surprising top feature is often a leakage or data bug.",
            },
          ],
        },
      ],
      mentalModels: [
        "If you can't rebuild it, you can't debug it, audit it or roll back to it.",
        "Pick the serving pattern from when the decision happens; batch is the default until it isn't.",
        "Every deployment needs a tested way back.",
      ],
      exercises: [
        {
          title: "Track and register a lead-scoring model",
          d: "A small end-to-end run with MLflow on synthetic or public data.",
          steps: [
            "Build a versioned training set with a point-in-time query and log its version and hash",
            "Train two or three candidate models (a logistic regression baseline and a gradient-boosted model), tracking parameters and metrics",
            "Register the best model, set it as the 'champion' alias, and record its dataset version and feature list",
            "Compute SHAP values and generate the top three reason codes for ten leads",
            "Promote a retrained challenger, then roll back by moving the alias, and time how long rollback takes",
          ],
        },
        {
          title: "Design the rollout",
          d: "A rollout plan for replacing the rule-based queue with the model.",
          steps: [
            "Run the model in shadow for two weeks: what do you compare, and what would stop the rollout?",
            "Choose the randomisation unit for the A/B test (rep, team or territory) and explain why not individual leads",
            "Estimate how long the test must run given the 30-day label horizon",
            "Write the rollback runbook: trigger, who decides, the steps, and how you confirm it worked",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "MLflow Model Registry",
          url: "https://mlflow.org/docs/latest/ml/model-registry/",
          free: true,
          note: "Versions, aliases, tags and lineage; read the note on why stages were replaced by aliases",
        },
        {
          kind: "docs",
          title: "MLflow Tracking",
          url: "https://mlflow.org/docs/latest/ml/tracking/",
          free: true,
          note: "Runs, parameters, metrics and artefacts",
        },
        {
          kind: "article",
          title: "MLOps: Continuous delivery and automation pipelines in machine learning (Google Cloud)",
          url: "https://cloud.google.com/architecture/mlops-continuous-delivery-and-automation-pipelines-in-machine-learning",
          free: true,
          note: "The MLOps maturity levels, from manual training to automated pipelines",
        },
        {
          kind: "paper",
          title: "The ML Test Score: A Rubric for ML Production Readiness (Breck et al., 2017)",
          url: "https://research.google/pubs/the-ml-test-score-a-rubric-for-ml-production-readiness-and-technical-debt-reduction/",
          free: true,
          note: "A checklist of tests for data, models, infrastructure and monitoring; use it at approval gates",
        },
        {
          kind: "book",
          title: "Interpretable Machine Learning: SHAP (Christoph Molnar)",
          url: "https://christophm.github.io/interpretable-ml-book/shap.html",
          free: true,
          note: "How SHAP works, what it can and can't tell you",
        },
        {
          kind: "book",
          title: "Designing Machine Learning Systems (Chip Huyen)",
          url: "https://www.oreilly.com/library/view/designing-machine-learning/9781098107956/",
          note: "Chapters 6 and 7: model development, offline evaluation and deployment",
        },
      ],
    },
    {
      id: "3.4",
      title: "Monitoring, Drift & Retraining",
      weeks: "Week 24",
      deliverable:
        "A production ML architecture for lead scoring and churn: the full lifecycle, a monitoring plan with owners and actions, a retraining policy and a rollback runbook.",
      summary:
        "A deployed model starts decaying on day one, because the world it learned from keeps changing. Ordinary service monitoring (latency, errors) will not notice: a model with stale features or a shifted population still returns confident scores.\n\nML monitoring watches the inputs, the outputs and, once labels arrive, the outcomes. The central trade-off is sensitivity against noise: alert on every statistical wobble and people stop reading the alerts; alert too little and the model rots quietly.",
      topics: [
        {
          title: "Prediction Logging & Labels",
          summary:
            "You can only monitor and retrain what you logged. Every prediction should be stored with its inputs, model version and time, so it can later be joined with the outcome.\n\nFor lead scoring and churn, outcomes arrive weeks or months later, and some never arrive, so the design has to cope with delayed and missing labels.",
          items: [
            {
              t: "Prediction log",
              d: "One immutable record per prediction, joinable to the outcome later.",
              example: `{
  "prediction_id": "pred_2026-03-01_L1",
  "entity": {"type": "lead", "id": "L1"},
  "as_of": "2026-03-01T09:00:00Z",
  "model": "lead_score", "version": "14", "alias": "champion",
  "features": {"visits_7d": 4, "demo_requested": true, "...": "..."},
  "feature_snapshot": "features_2026-03-01",
  "score": 0.31, "rank_for_rep": 3,
  "reasons": ["demo requested 2 days ago", "target segment"],
  "shown": true, "action": "called", "override": null
}`,
            },
            {
              t: "Delayed labels",
              d: "A 30-day conversion label arrives 30 days after the prediction; a 90-day churn label, 90 days after. Until then, true performance is unknown, so monitor leading signals and measure performance on each cohort as its labels mature.",
            },
            {
              t: "Missing and biased labels",
              d: "Outcomes are only observed for some predictions: leads that were never called may never convert, whatever their true intent. Labels collected under the model's influence are biased, which is why a holdout slice matters.",
            },
            {
              t: "Performance without labels",
              d: "Some tools estimate performance before labels arrive. NannyML's confidence-based performance estimation (CBPE) uses the model's own probabilities, so it only works if the model is well calibrated and the relationship between features and outcome hasn't changed.",
            },
          ],
        },
        {
          title: "Drift Types & Detection",
          summary:
            "Drift means the data or the relationship the model learned has changed. Different kinds of drift need different detectors, and only some of them hurt performance.\n\nDrift alerts are a prompt to investigate, not an automatic verdict. The question is always whether the change affects the decision.",
          items: [
            {
              t: "Data (covariate) drift",
              d: "The distribution of inputs P(X) changes while the input-to-outcome relationship stays the same, for example after marketing starts targeting a new region. Detect it by comparing recent feature distributions with the training reference.",
            },
            {
              t: "Feature drift from pipelines",
              d: "A feature changes because the pipeline broke, not because the world changed: a renamed source field, a new tracking script, a unit change, a join producing nulls. Often sudden, and the most common drift in practice; detect it with data quality checks as well as statistics.",
            },
            {
              t: "Concept drift",
              d: "The relationship P(Y|X) changes: the same behaviour no longer means the same intent, for example after a pricing change or a new competitor. Input monitoring cannot see it; you need labels or strong proxies.",
            },
            {
              t: "Prediction drift",
              d: "The distribution of scores changes, such as far more leads in the top band. Cheap to monitor with no labels, and a good early warning that something upstream changed.",
            },
            {
              t: "Performance drift",
              d: "The model's measured quality (precision@k, calibration, business uplift) declines on matured labels. It is the signal that matters most and the one that arrives last.",
            },
            {
              t: "Detection methods",
              d: "Statistical distances between a reference window and a current window, per feature and for predictions.",
              sub: [
                "Tests and distances: Kolmogorov-Smirnov and Wasserstein for numerical features, chi-squared for categorical, Jensen-Shannon divergence, and PSI (the population stability index)",
                "PSI thresholds: 0.1 and 0.25 are widely used rules of thumb, not statistical laws; tune them on your own history",
                "Large samples: with enough rows, tests flag tiny, irrelevant differences; judge by effect size and by feature importance",
                "Multivariate: a classifier trained to tell reference data from current data detects combined shifts that single-feature checks miss",
              ],
            },
          ],
        },
        {
          title: "Calibration & Fairness Monitoring",
          summary:
            "A model can keep ranking well while its probabilities drift away from reality, and it can perform well on average while failing a segment. Both need their own monitoring.\n\nFairness is a design choice as much as a metric: decide up front which groups you compare and which kind of equality you are checking.",
          items: [
            {
              t: "Calibration monitoring",
              d: "Compare predicted and observed conversion rates by score decile on each matured cohort. When a model that ranks well drifts out of calibration, recalibrating can be enough without a full retrain.",
            },
            {
              t: "Segment performance",
              d: "Track the key metrics by region, industry, company size, channel and rep team. An average can hide one segment where the model is useless or harmful.",
            },
            {
              t: "Fairness metrics",
              d: "Several definitions exist, and when base rates differ between groups they generally cannot all hold at once.",
              sub: [
                "Demographic parity: similar rates of positive decisions across groups",
                "Equalised odds: similar true-positive and false-positive rates across groups",
                "Calibration within groups: a score means the same probability in every group",
              ],
            },
            {
              t: "Sensitive and proxy features",
              d: "Excluding a protected attribute doesn't remove its effect when other features act as proxies, such as location or name. For B2B lead scoring the direct risk is lower than for credit or hiring, where regulation such as the EU AI Act treats the use as high-risk, but seniority and location features still deserve review.",
            },
          ],
        },
        {
          title: "Retraining Strategy",
          summary:
            "Retraining keeps a model current, but every retrain is a new model that can be worse than the old one. The policy decides when to retrain and, more importantly, what a retrained model must pass before it goes live.\n\nScheduled retraining is predictable; triggered retraining reacts faster. Neither is safe without the same gates as the first deployment.",
          items: [
            {
              t: "Scheduled retraining",
              d: "Retrain on a fixed cadence, such as monthly, on the latest matured labels. Simple and predictable, but it can waste compute when nothing changed and can automatically learn from a bad month of data.",
            },
            {
              t: "Triggered retraining",
              d: "Retrain when a monitored signal crosses a threshold: performance decline, sustained drift in important features, or a known business change. It reacts faster, but noisy triggers cause churn, and retraining cannot fix a pipeline bug.",
            },
            {
              t: "Risks of retraining",
              d: "What can go wrong when models retrain themselves.",
              sub: [
                "Training on broken data: a pipeline bug becomes a model bug; validate every dataset first",
                "Feedback loops: the model's own decisions shaped the new labels",
                "Label lag: with a 30-day horizon, the newest data can't be used yet, so a retrain may not reflect a recent change",
                "Silent regressions: a retrain that improves the average but breaks a segment",
              ],
            },
            {
              t: "Retrain gate",
              d: "Treat a retrained model as a challenger: same validation, evaluation, segment checks and approval as a new model, then shadow or canary before it becomes champion.",
            },
          ],
        },
        {
          title: "Human Review & Incidents",
          summary:
            "ML incidents rarely look like outages. They look like a gradual complaint (\"the scores feel wrong lately\") or a sudden change in what reps see.\n\nDesign the human loop and the playbook before launch: who reviews what, what signals trigger an incident, and how you fall back safely.",
          items: [
            {
              t: "Human-in-the-loop review",
              d: "Route uncertain or high-impact predictions to people, and sample routine ones for review. Reviews, overrides and rep feedback become labelled evidence for the next model.",
            },
            {
              t: "Incident playbook",
              d: "A written runbook for model incidents.",
              sub: [
                "Detect: which alerts page someone, and which go to a weekly review",
                "Triage: pipeline or data problem, model problem, or a real change in the world?",
                "Mitigate: serve yesterday's scores, roll back to the previous version, or fall back to the rule-based queue",
                "Communicate: tell sales and customer success what changed and what to do meanwhile",
                "Learn: a blameless post-mortem with a monitoring or gate change as the outcome",
              ],
            },
            {
              t: "Safe fallbacks",
              d: "Every model needs a non-ML fallback that the business can live with for a few days, such as the old rule-based ranking. Test that switching to it works.",
            },
            {
              t: "Monitoring plan",
              d: "A starting point for lead scoring; thresholds are illustrative and should be tuned on your own history.",
              example: `signal              check                              cadence  action
pipeline            rows scored vs open leads, +/-5%   daily    block publish
feature freshness   newest feature < 26h old           daily    serve yesterday, alert
feature quality     null rate, ranges, new categories  daily    alert data owner
prediction drift    share of leads in top band         daily    investigate on 2x change
feature drift       PSI on top 20 features             weekly   investigate > 0.25
calibration         predicted vs observed by decile    monthly  recalibrate
performance         precision@20 on matured labels     monthly  challenger or retrain
business            conversion vs holdout queue        monthly  review model value
segments            precision@20 by region, size       monthly  review with RevOps`,
            },
          ],
        },
      ],
      mentalModels: [
        "Models decay as the world changes: plan monitoring, retraining and replacement from day one.",
        "Most drift is a broken pipeline, not a changed world: check the data before the model.",
        "A retrained model is a new model and passes the same gates.",
      ],
      exercises: [
        {
          title: "Production ML architecture",
          d: "The design doc for lead scoring and churn in the capstone company, built on 3.1 to 3.3.",
          steps: [
            "Draw the lifecycle for both models, from the curated data products to the prediction log, marking what is versioned at each step",
            "Write the monitoring plan: every signal with its check, cadence, owner and action, including how you handle the 30-day and 90-day label delays",
            "Define the retraining policy: schedule, triggers and the retrain gate",
            "Write the rollback runbook and the non-ML fallback for each model",
            "Answer the capstone question: how do you roll back a bad lead-scoring model, and how do you keep a deleted customer out of the next training set?",
          ],
        },
        {
          title: "Model failure post-mortem",
          d: "Learn how ML systems fail in practice, then write one yourself.",
          steps: [
            "Find three real incident write-ups of ML failures, for example in the AI Incident Database or engineering blogs",
            "For each, write the root cause, time to detection, how the team recovered and what would have prevented it",
            "Note which failures ordinary service monitoring would have missed, and which ML-specific check would have caught them",
            "Write a blameless post-mortem for this scenario: a HubSpot field rename makes 'demo_requested' null for two weeks, scores quietly shift, and reps notice before any alert fires",
          ],
        },
        {
          title: "Simulate drift",
          d: "See which detectors fire, and when.",
          steps: [
            "Take a trained model and a reference dataset, then create three altered copies: a covariate shift, a broken feature (all nulls) and a concept change (flipped relationship)",
            "Run Evidently or NannyML drift reports on each",
            "Record which kind each detector catches, and which needs labels to see",
          ],
        },
      ],
      resources: [
        {
          kind: "article",
          title: "Data Distribution Shifts and Monitoring (Chip Huyen)",
          url: "https://huyenchip.com/2022/02/07/data-distribution-shifts-and-monitoring.html",
          free: true,
          note: "Types of shift, detection and what to monitor; a long free version of the DMLS chapter",
        },
        {
          kind: "docs",
          title: "Evidently documentation",
          url: "https://docs.evidentlyai.com/",
          free: true,
          note: "Open-source data drift and model quality reports; read the data drift method notes",
        },
        {
          kind: "docs",
          title: "NannyML documentation",
          url: "https://nannyml.readthedocs.io/en/stable/",
          free: true,
          note: "Performance estimation without labels (CBPE) and multivariate drift detection",
        },
        {
          kind: "docs",
          title: "Fairlearn user guide",
          url: "https://fairlearn.org/main/user_guide/index.html",
          free: true,
          note: "Fairness metrics, assessment by group, and the trade-offs between definitions",
        },
        {
          kind: "paper",
          title: "Operationalizing Machine Learning: An Interview Study (Shankar et al., 2022)",
          url: "https://arxiv.org/abs/2209.09125",
          free: true,
          note: "How ML engineers actually monitor, retrain and respond to incidents",
        },
        {
          kind: "practice",
          title: "AI Incident Database",
          url: "https://incidentdatabase.ai/",
          free: true,
          note: "Real AI failures to use for the post-mortem exercise",
        },
      ],
    },
  ],
};
