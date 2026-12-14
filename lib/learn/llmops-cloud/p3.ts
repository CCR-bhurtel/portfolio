import type { Phase } from "../model";

export const phase3: Phase = {
  n: 3,
  title: "LLM Control Plane, Gateways & Evals",
  weeks: "Days 61–90",
  summary:
    "Month 3 moves up from the GPU to the layer every application talks to: a gateway that gives all teams one API in front of many models, and the operations around it. Routing, retries, rate limits, budgets, caching, prompt versioning, structured output, token accounting and guardrails all live here, so a change made once applies to every product.\n\nThe second half is about knowing whether any of it works. Tracing with the OpenTelemetry GenAI conventions, cost dashboards, golden datasets, deterministic and LLM-as-a-judge evaluators, CI gates, canaries and a loop that turns production failures into regression tests. The month ends with a capstone that wires all of it into one control plane in front of Bedrock and your self-hosted vLLM or SGLang endpoints.",
  modules: [
    {
      id: "3.1",
      title: "Enterprise LLM Gateway, Routing, Caching & Guardrails",
      weeks: "Days 61–70",
      deliverable:
        "A gateway that serves streaming and non-streaming /v1/chat/completions across several backends, with YAML routing rules, failover, Redis rate limits and spend caps, exact and semantic caching, a versioned prompt registry, schema enforcement, accurate token accounting and input/output guardrails, plus a stress-test report showing its p95 overhead.",
      summary:
        "Once more than one team calls more than one model, every concern that is not the model itself starts repeating: keys, quotas, retries, logging, cost tracking, safety checks. A gateway pulls those into one service with one API (usually the OpenAI chat-completions shape), so applications stay simple and the platform team can change providers, limits and policies without touching product code.\n\nThe gateway is on the hot path of every request, so it has to be fast, correct under concurrency and safe when its own dependencies fail. This block builds each piece in turn and finishes by measuring what the gateway costs in latency and what it does under abuse.",
      topics: [
        {
          title: "Day 61 · LLM gateway architecture",
          summary:
            "Without a gateway, each application holds provider keys, writes its own retry logic and logs tokens in its own way, so nobody can answer how much a team spent, which model served a request, or how to switch providers in an outage. A gateway is the control point that makes those questions answerable and those changes cheap.\n\nStudy what a gateway owns and what it must not: the unified request schema, virtual keys mapped to tenants, streaming pass-through, and the telemetry every request emits. Compare an off-the-shelf proxy (LiteLLM), an Envoy-based gateway (Envoy AI Gateway) and a small custom FastAPI service, and decide what you would build versus adopt.",
          items: [
            {
              t: "Responsibilities of a gateway",
              d: "One API in front of many models, and the cross-cutting policy every request needs.",
              sub: [
                "Unified schema: accept OpenAI-style /v1/chat/completions and translate to Bedrock Converse, Anthropic, vLLM or SGLang",
                "Identity: virtual keys that map to a tenant, team, budget and allowed models; provider keys never leave the gateway",
                "Policy: rate limits, spend caps, routing, fallbacks, guardrails",
                "Telemetry: one log line, trace and cost record per request, in the same shape for every backend",
              ],
            },
            {
              t: "Build vs adopt",
              d: "Choose by who will run it and how much custom policy you need.",
              sub: [
                "LiteLLM proxy: Python, broad provider coverage, virtual keys, budgets and fallbacks out of the box; check its overhead and upgrade cadence at your load",
                "Envoy AI Gateway: built on Envoy Gateway and Kubernetes Gateway API; strong at traffic management and token-based rate limiting, with the operational weight of Envoy",
                "Custom FastAPI or Go service: full control and a small surface; you own every feature and every bug",
                "Managed options (cloud API gateways, vendor AI gateways): least work, least control over data paths",
              ],
            },
            {
              t: "Streaming pass-through",
              d: "The gateway must forward SSE chunks as they arrive, never buffer the whole response. That means an async server, no response buffering in any proxy in front of it, flushing each chunk, and propagating client disconnects upstream so the backend stops generating.",
            },
            {
              t: "Request lifecycle",
              d: "Fix the order of stages so every feature has a clear place.",
              example: `client
 -> authenticate virtual key -> load tenant policy
 -> input guardrails (PII, injection)
 -> rate limit + budget check (Redis)
 -> cache lookup (exact, then semantic)
 -> route: pick backend + model + prompt version
 -> call upstream (retry / breaker / fallback)
 -> stream chunks back, count tokens
 -> output guardrails / schema check
 -> write cost ledger + trace + log`,
            },
            {
              t: "Statelessness",
              d: "Keep gateway replicas stateless: counters, budgets and caches live in Redis, config in Git or a config store. Then you can scale horizontally and restart any replica at any time without losing quota state.",
            },
            {
              t: "Lab: streaming gateway",
              d: "Stand up a gateway (LiteLLM or your own FastAPI) serving streaming and non-streaming /v1/chat/completions against two backends, for example Bedrock and a local vLLM. Verify with curl -N that tokens arrive one by one and that virtual keys are enforced.",
            },
            {
              t: "Break-fix: buffered stream",
              d: "Put Nginx in front with proxy_buffering on (the default) and watch tokens arrive in one burst at the end. Measure time-to-first-byte at the client vs at the gateway, then fix it with proxy_buffering off or an X-Accel-Buffering: no header.",
            },
          ],
          assignment: {
            title: "Ship a minimal OpenAI-compatible gateway repo",
            brief:
              "Build a small FastAPI gateway that proxies /v1/chat/completions (streaming and non-streaming) to two upstreams behind one schema. Keep it under 400 lines so a reviewer can read it in one sitting.",
            steps: [
              "Define the request and response models once, matching the OpenAI chat schema including SSE chunks and the final usage chunk",
              "Add two upstream adapters: an OpenAI-compatible endpoint (vLLM or a hosted API) and Amazon Bedrock ConverseStream, translated into the same chunk format",
              "Add virtual API keys loaded from a file, a request id header, and one JSON log line per request",
              "Write a conformance test that runs the official OpenAI Python SDK against your gateway for both upstreams, streaming and not",
              "Publish the repo with a README that has a sequence diagram and a curl example for each mode",
            ],
            standout:
              "Shows you can design the contract layer every enterprise AI platform needs, and the SDK conformance test proves real clients work against it unchanged.",
          },
        },
        {
          title: "Day 62 · Model routing & cost tiers",
          summary:
            "Most requests do not need the most capable model. Classification, extraction and short rewrites run well on small, cheap models; only a fraction needs frontier reasoning. Routing by task can cut spend by a large factor without users noticing, as long as quality is measured per route.\n\nStudy rule-based routing (by tenant, route, task tag, prompt length), complexity-based routing (a cheap classifier or heuristic decides), and fallback chains. Keep routing rules in config, not code, so they can be changed and rolled back like any other release.",
          items: [
            {
              t: "Rule-based routing",
              d: "Match on request metadata the application already knows: a task header, tenant tier, endpoint, required context length, or whether tools or JSON mode are requested. Predictable, cheap and easy to audit.",
            },
            {
              t: "Complexity-based routing",
              d: "Estimate difficulty before choosing a model: heuristics (prompt length, number of documents, presence of code), a small classifier, or a learned router trained on which model's answers passed evals. Measure the router itself: a wrong downgrade is a quality incident.",
            },
            {
              t: "Cost and latency tiers",
              d: "Define two to four tiers instead of a model per use case, for example small (fast, cheap), standard and frontier. Applications ask for a tier; the platform maps tiers to models and can swap the model behind a tier after an eval run.",
            },
            {
              t: "Fallback chains",
              d: "Each route lists ordered alternatives to try when the primary fails or is too slow. Decide which errors trigger fallback (429, 5xx, timeout) and which must not (400 bad request, content filter), and check that fallback models support the same features (tools, JSON schema, context length).",
            },
            {
              t: "Routing rules as config",
              d: "Version the rules in Git, validate them on load, and hot-reload without a restart.",
              example: `routes:
  - name: extraction
    match: { task: [classify, extract], max_input_tokens: 4000 }
    tier: small
    targets:
      - model: bedrock/amazon.nova-lite
      - model: vllm/qwen-7b-instruct   # fallback
  - name: reasoning
    match: { task: [plan, analyze] }
    tier: frontier
    targets:
      - model: bedrock/anthropic.claude-sonnet
        timeout_ms: 30000
      - model: bedrock/anthropic.claude-sonnet
        region_profile: us-cross-region
  - name: default
    tier: standard
    targets: [{ model: vllm/llama-8b-instruct }]`,
            },
            {
              t: "Lab: router policy engine",
              d: "Build a router that loads YAML rules, matches requests to routes, and walks fallback chains. Unit-test 20 requests against expected targets and log the chosen route and tier on every request.",
            },
            {
              t: "Break-fix: bad rule ordering",
              d: "Put a broad rule above a specific one so all extraction traffic goes to the frontier tier. Find it from the per-route cost and request counts on your dashboard, not by reading the YAML, then add a config test that catches shadowed rules.",
            },
          ],
          assignment: {
            title: "Measure a complexity router against a fixed model",
            brief:
              "Add a YAML-driven router that sends easy requests to a small model and hard ones to a frontier model, then measure cost and quality against always using the big model on the same 100 prompts.",
            steps: [
              "Collect 100 prompts across classification, extraction, summarisation and multi-step reasoning, each with an expected answer or a rubric",
              "Write routing rules in YAML (task tag, input length, keyword or a cheap classifier score) with a fallback chain per tier",
              "Run all 100 prompts through the router and through the frontier model alone, recording tokens, cost, latency and pass/fail",
              "Plot cost against accuracy for both runs and list the prompts the router got wrong",
              "Publish the rules file, the results table and the chart in a short write-up in the repo",
            ],
            standout:
              "A cost-versus-quality chart from your own data is the evidence a client asks for before letting a router touch production traffic.",
          },
        },
        {
          title: "Day 63 · Retries, breakers & failover",
          summary:
            "Model providers throttle, return 5xx errors and sometimes just get slow. Naive retries multiply load on a struggling backend and stretch latency past what users will wait. Resilience is about failing fast, retrying selectively and moving traffic elsewhere before users notice.\n\nStudy jittered exponential backoff, retry budgets, circuit breakers with half-open probes, timeouts on time-to-first-token as well as total time, and failover between Bedrock regions and your own endpoints.",
          items: [
            {
              t: "What to retry",
              d: "Retry 429 and transient 5xx (502, 503, 504) and connection resets. Never retry 400s, auth failures or content-policy blocks. Honour Retry-After when the provider sends it. Never retry a stream once tokens have been sent to the client; fail over only before the first byte.",
            },
            {
              t: "Backoff with jitter",
              d: "Wait base * 2^attempt, capped, with random jitter so many clients don't retry in lockstep. Cap attempts and add a retry budget (for example retries may add at most 10% extra load) so retries can't amplify an outage.",
            },
            {
              t: "Circuit breaker",
              d: "Track failures per backend over a rolling window. When the error or timeout rate crosses a threshold, open the breaker and send traffic straight to the fallback; after a cool-down, let a few probe requests through (half-open) and close it if they succeed.",
            },
            {
              t: "TTFT timeouts",
              d: "A total timeout is not enough for streaming: a backend that hasn't produced a first token within, say, 3–5 seconds is effectively down for an interactive user. Time out on first token separately, then fail over, and set a longer idle timeout between chunks.",
            },
            {
              t: "Cross-region and cross-backend failover",
              d: "Bedrock cross-region inference profiles spread requests across regions inside one geography. Above that, the gateway can fail over between Bedrock and self-hosted vLLM/SGLang, or between providers, if prompts and output formats are portable. Test that the fallback actually has capacity.",
            },
            {
              t: "Lab: 429 storm failover",
              d: "Put a fault-injection proxy (Toxiproxy or a small mock) in front of the primary. Inject 429 storms and slow first tokens, and verify that requests fail over within a fixed latency budget (for example p95 under 2x normal) with no client-visible errors.",
            },
            {
              t: "Break-fix: retry amplification",
              d: "Remove jitter and the retry budget, then cause a partial outage. Watch upstream request rate climb to several times client rate in your metrics; restore the budget and compare.",
            },
          ],
          assignment: {
            title: "Publish a failover test harness with a fault proxy",
            brief:
              "Build a fault-injection proxy that returns 429s, 503s and slow first tokens on demand, and use it to prove your gateway's retries, circuit breaker and Bedrock-to-self-hosted failover stay inside a latency budget.",
            steps: [
              "Write a tiny proxy (or use Toxiproxy) with switches for 429 rate, 5xx rate and added TTFT delay",
              "Implement jittered exponential backoff that honours Retry-After, a per-upstream circuit breaker, and a TTFT timeout that triggers failover",
              "Run three scenarios with a load generator: 429 storm, hard outage and slow TTFT, recording success rate and p95 latency",
              "Graph breaker state and traffic share per upstream over time for each scenario",
              "Publish the harness and a results table with the latency budget you set and whether each scenario met it",
            ],
            standout:
              "Most candidates claim resilience; a reproducible fault harness with graphs shows exactly how your gateway behaves when a provider throttles.",
          },
        },
        {
          title: "Day 64 · Rate limits & spend budgets",
          summary:
            "Shared model capacity and shared bills need per-tenant limits, or one runaway script starves everyone and burns a month of budget overnight. LLM limits are measured in tokens and money as well as requests, and they must be enforced atomically across all gateway replicas.\n\nStudy the token bucket and sliding window algorithms, why a read-then-write check races under concurrency, and how a Redis Lua script makes the check and the decrement one atomic step. Learn to reserve tokens before the call and reconcile after it, since output length is unknown up front.",
          items: [
            {
              t: "RPM, TPM and USD limits",
              d: "Requests per minute protects the backend from call floods; tokens per minute matches how providers actually throttle; spend caps (daily, monthly, per team) protect the budget. Enforce all three per virtual key and per tenant.",
            },
            {
              t: "Token bucket vs sliding window",
              d: "A token bucket refills at a steady rate and allows bursts up to its size. A sliding window counts usage over the last N seconds and gives smoother limits. Fixed windows are simplest but allow double bursts at window edges.",
            },
            {
              t: "Atomicity with Lua",
              d: "Redis runs a Lua script atomically, so reading the bucket, refilling it and deducting the cost happen with no other command in between. Separate GET and SET calls from many replicas will overspend under load.",
              example: `-- KEYS[1] bucket key, ARGV: capacity, refill_per_sec, now_ms, cost
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local cap, rate = tonumber(ARGV[1]), tonumber(ARGV[2])
local now, cost = tonumber(ARGV[3]), tonumber(ARGV[4])
local tokens = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)
if tokens < cost then
  redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
  return 0
end
redis.call('HSET', KEYS[1], 'tokens', tokens - cost, 'ts', now)
redis.call('PEXPIRE', KEYS[1], 120000)
return 1`,
            },
            {
              t: "Reserve, then reconcile",
              d: "Before the call, reserve input tokens plus max_tokens (or an estimate); after it, refund the unused part using the actual usage. Without reservation, 100 concurrent requests all pass a check that only one of them should have passed.",
            },
            {
              t: "Spend ledger",
              d: "Keep a running USD counter per tenant per day and month in Redis (INCRBYFLOAT on micro-dollars as integers avoids float drift), and write every request's cost to a durable ledger (Postgres, DynamoDB or ClickHouse) for billing and reconciliation.",
            },
            {
              t: "Lab: concurrent budget test",
              d: "Set a tenant cap of $1.00 and fire 100 concurrent requests that each cost $0.02. Verify exactly 50 succeed (allowing for reservation rounding), no overspend, and that 429 responses carry a clear reason and Retry-After.",
            },
            {
              t: "Break-fix: non-atomic check",
              d: "Replace the Lua script with GET then SET from Python and rerun the 100-request test. Count the overspend, then explain it from the interleaving of commands in redis-cli MONITOR output.",
            },
          ],
          assignment: {
            title: "Open-source a Redis Lua rate limiter with a race test",
            brief:
              "Package an atomic RPM, TPM and daily USD budget limiter as a small library, with a test that fires concurrent requests and proves there is no overspend.",
            steps: [
              "Write one Lua script that checks and debits requests, tokens and dollars in a single atomic call, keyed by tenant",
              "Add a reconcile step that corrects the token debit once the real output token count is known",
              "Write a test that fires 100 to 500 concurrent requests against a small budget and asserts the final spend never exceeds the cap",
              "Run the same test against a naive GET-then-SET version to show the race you avoided",
              "Publish it as a package (PyPI or npm) with the race test results in the README",
            ],
            standout:
              "A side-by-side race test turns a common interview question into working code, and a published package is easy for a reviewer to install and try.",
          },
        },
        {
          title: "Day 65 · Exact & semantic caching",
          summary:
            "Many LLM workloads repeat themselves: the same FAQ, the same classification of the same ticket, the same agent step. A cache answers those in milliseconds for almost nothing. The danger is serving the wrong answer: another tenant's data, a stale fact, or a semantically close but different question.\n\nStudy exact caching on a hash of the normalized request, semantic caching on embeddings with a similarity threshold, and the key design, TTLs and isolation rules that keep both safe.",
          items: [
            {
              t: "Exact cache",
              d: "Hash a canonical form of everything that affects the output: model, prompt version, messages, tools, temperature, response format. Only cache deterministic-enough requests (temperature 0 or explicitly cacheable). Lookups take a few milliseconds in Redis.",
            },
            {
              t: "Semantic cache",
              d: "Embed the user query, search a vector index (Redis, Qdrant, pgvector) for a past query above a similarity threshold, and return its answer. It raises hit rate but can return a wrong answer for a question that is similar in wording and different in meaning; tune the threshold on labelled pairs and restrict it to suitable routes.",
            },
            {
              t: "Key design and tenant isolation",
              d: "Put the tenant in the key and in the vector filter, never just in the prompt.",
              example: `exact key:
  llmcache:v1:{tenant_id}:{route}:{model}:{prompt_version}:sha256(canonical_json(
    messages, tools, temperature, response_format))

semantic entry:
  vector: embed(normalized_user_query)
  filter fields: tenant_id, route, model, prompt_version, data_version
  payload: response, created_at, source_doc_ids
  query: KNN k=1 WHERE tenant_id = :t AND route = :r AND score >= 0.92`,
            },
            {
              t: "Freshness",
              d: "Set TTLs per route; include a data or index version in the key so a re-indexed knowledge base invalidates old answers; and never cache answers that depend on live data or user-specific context unless that context is in the key.",
            },
            {
              t: "Provider prompt caching",
              d: "Separate from response caching: Bedrock, Anthropic and OpenAI can cache a long shared prefix on their side and bill it at a discount, and vLLM/SGLang do prefix caching on the GPU. Order prompts with stable content first to benefit from both.",
            },
            {
              t: "Lab: two-tier cache",
              d: "Add exact then semantic caching to the gateway. Benchmark hit latency (target under 15 ms for exact, measure semantic including embedding time), and run a test where two tenants send identical prompts to prove zero cross-tenant hits.",
            },
            {
              t: "Break-fix: cache bleed",
              d: "Drop tenant_id from the semantic filter and replay a mixed-tenant workload. Find the leaked responses from the logs by comparing request tenant to cached-entry tenant, then add an assertion that fails closed on mismatch.",
            },
          ],
          assignment: {
            title: "Benchmark exact vs semantic cache on a replay",
            brief:
              "Add a two-tier cache (SHA-256 exact plus vector semantic) to the gateway and measure hit rate, latency and wrong-answer rate on a realistic replay with near-duplicate questions.",
            steps: [
              "Build a replay set of 300 or more requests with exact repeats, paraphrases and look-alike questions that need different answers",
              "Key the exact cache on tenant, model, prompt version and normalised messages; store semantic entries per tenant namespace",
              "Sweep the similarity threshold and record hit rate and false hits (cached answer judged wrong) at each value",
              "Add a test that proves tenant A can never receive tenant B's cached response",
              "Publish the threshold curve, the chosen setting and the cross-tenant test in a short note",
            ],
            standout:
              "The false-hit curve shows you understand the real risk of semantic caching, not just the hit rate, which is what a careful reviewer looks for.",
          },
        },
        {
          title: "Day 66 · Prompt & config registry",
          summary:
            "Prompts, tool schemas and model parameters change more often than code, and a bad prompt is as damaging as a bad deploy. When they are hard-coded, every tweak needs a release and there is no clean rollback or record of which version produced which answer.\n\nStudy how to store prompts and configs as versioned bundles, reference them by alias (prod, canary), roll back by moving an alias, and log the exact version on every request so evals and incidents can be tied to it.",
          items: [
            {
              t: "What goes in a bundle",
              d: "System prompt, templates, few-shot examples, tool JSON schemas, response schema, model, temperature, max_tokens and stop sequences. Version them together, because a prompt is only tested with a specific model and settings.",
            },
            {
              t: "Git-backed storage",
              d: "Keep bundles as files in Git so changes get review, diffs and history. Publish immutable versions (a tag or content hash) to a store the gateway can read quickly, such as S3, Parameter Store or Redis.",
              example: `prompts/support-answer/
  v7/
    bundle.yaml   # model, params, schema refs
    system.md
    tools.json
aliases.yaml:
  support-answer:
    prod: v7
    canary: v8
    previous: v6`,
            },
            {
              t: "Aliases and rollback",
              d: "Applications ask for support-answer@prod; the registry resolves it to v7. Rolling back means pointing prod at v6, which takes effect on the next config reload with no code deploy.",
            },
            {
              t: "Hot reload safely",
              d: "Poll or subscribe for changes, validate the new bundle (schema, template variables, referenced model exists) before swapping it in, keep the last good version if validation fails, and log the version change.",
            },
            {
              t: "Version in every trace",
              d: "Record prompt name and resolved version on each request's log and trace, so an eval regression or a complaint can be traced to the exact text the model saw.",
            },
            {
              t: "Lab: alias-based loader",
              d: "Build a loader that resolves v1/v2 and prod/canary aliases, hot-reloads, and serves requests with the resolved version in response headers. Demonstrate a rollback from v2 to v1 with no restart.",
            },
            {
              t: "Break-fix: broken template",
              d: "Publish a bundle with a missing template variable. Confirm validation rejects it and the gateway keeps serving the previous version; if it doesn't, find where the error surfaces in logs.",
            },
          ],
          assignment: {
            title: "Build a prompt registry with instant rollback",
            brief:
              "Store prompts, tool schemas and model settings as versioned bundles in Git, load them by alias at runtime, and demonstrate a rollback from v2 to v1 with no redeploy.",
            steps: [
              "Define a bundle format (YAML or JSON) holding system prompt, tool schemas, model id and parameters, with a content hash",
              "Write a loader that resolves aliases like support-bot@prod to a hash and hot-reloads when the alias moves",
              "Log the bundle hash on every request so traces show which prompt version answered",
              "Record a short screen capture or log excerpt of moving the alias back and traffic switching within seconds",
              "Publish the loader, the format spec and the rollback demo in the repo README",
            ],
            standout:
              "Rolling back a bad prompt in seconds without a deploy is a real production need, and logging the bundle hash shows you think about auditability.",
          },
        },
        {
          title: "Day 67 · Structured output enforcement",
          summary:
            "Downstream code needs valid JSON with the right fields, every time. A 2% parse-failure rate on an extraction pipeline is thousands of broken records a day. There are two complementary approaches: constrain the model while it decodes so invalid output is impossible, or validate afterwards and repair.\n\nStudy grammar and FSM-guided decoding in vLLM and SGLang (xgrammar, Outlines, llguidance backends), provider-side JSON schema modes, and Pydantic validation with bounded repair retries.",
          items: [
            {
              t: "Constrained decoding",
              d: "The engine compiles a JSON schema or grammar into a state machine and masks out tokens that would break it at each step, so output always parses. vLLM and SGLang support this through guided or structured-output parameters; xgrammar is the default backend in recent versions of both.",
            },
            {
              t: "Limits of constraints",
              d: "Valid syntax is not correct content: the model can still fill fields with wrong or invented values. Very complex schemas compile slowly or are partially supported, and forcing JSON too early can hurt reasoning quality. Keep schemas flat and test them.",
            },
            {
              t: "Provider JSON modes",
              d: "Hosted APIs offer JSON schema or strict tool-calling modes, and Bedrock's Converse API supports tool use with input schemas. Check which schema keywords each provider supports before relying on it as a guarantee.",
            },
            {
              t: "Validate and repair",
              d: "Parse with Pydantic (or JSON Schema), and on failure send the error back to the model once or twice with the invalid output. Cap retries, log every repair, and fail clearly when repair doesn't work.",
            },
            {
              t: "Adversarial test set",
              d: "Build prompts designed to break structure: inputs containing JSON or code fences, very long fields, missing information, instructions to ignore the format, and non-English text. Track parse success and field accuracy separately.",
            },
            {
              t: "Lab: 200 adversarial prompts",
              d: "Run 200 adversarial extraction prompts with constrained decoding on vLLM/SGLang and with validate-and-repair on a hosted model. Target 100% schema-valid output, and report repair rate, extra latency and field accuracy for each approach.",
            },
            {
              t: "Break-fix: schema drift",
              d: "Change a required field in the Pydantic model without updating the prompt bundle's schema. Watch repair rates spike in metrics, then add a test that the bundle schema and application model match.",
            },
          ],
          assignment: {
            title: "Publish a structured-output comparison on 200 prompts",
            brief:
              "Compare constrained decoding (vLLM or SGLang with a JSON schema) against post-hoc Pydantic validation with bounded repair retries on the same adversarial extraction set.",
            steps: [
              "Write 200 extraction prompts including tricky ones: missing fields, nested arrays, injected text asking for prose, very long inputs",
              "Run them with constrained decoding and record validity, field accuracy, latency and tokens",
              "Run them unconstrained with validation plus up to two repair retries and record the same metrics, plus retry counts",
              "Compare the results in one table and note where schema-valid output was still factually wrong",
              "Publish the dataset, the harness and the comparison table",
            ],
            standout:
              "Separating schema validity from field accuracy shows you know that valid JSON is not the same as correct JSON.",
          },
        },
        {
          title: "Day 68 · Streaming token accounting",
          summary:
            "Billing tenants and enforcing budgets depends on counting tokens correctly, including for streams that clients abandon halfway. Providers bill for what was generated, not what the client received, and some backends only report usage at the end of a stream, if at all.\n\nStudy where usage numbers come from for each backend, how to count tokens yourself with the right tokenizer, and how to reconcile your ledger against provider invoices.",
          items: [
            {
              t: "Usage sources",
              d: "Prefer usage reported by the backend. OpenAI-compatible servers, including vLLM, return usage in a final chunk when stream_options include_usage is set; Bedrock ConverseStream sends usage in a metadata event at the end. Treat your own count as a fallback and a cross-check.",
            },
            {
              t: "Tokenizer-based counting",
              d: "Count input tokens with the model's own tokenizer, including the chat template and special tokens, and count output tokens from the streamed text or token ids. Different model families tokenize the same text differently, so one tokenizer for all models gives wrong numbers.",
            },
            {
              t: "Aborted streams",
              d: "When the client disconnects, cancel the upstream request immediately, then record what was generated so far. Self-hosted engines stop and free KV cache when the connection closes; hosted providers may still bill tokens already produced. Mark the record as aborted.",
            },
            {
              t: "Cost calculation",
              d: "cost = input_tokens * input_price + output_tokens * output_price, with separate rates for cached input, cache writes and batch where they apply. Keep prices in versioned config with an effective date, not in code, because they change.",
            },
            {
              t: "Reconciliation",
              d: "Each day, sum your ledger per model and account, and compare with provider usage reports (Bedrock invocation metrics in CloudWatch, Cost Explorer, provider dashboards). Investigate any gap above about 1%.",
            },
            {
              t: "Lab: 1% reconciliation",
              d: "Run a mixed workload including 20% client aborts. Reconcile gateway-logged tokens and cost against provider-reported usage and get within 1%; document every source of difference you found.",
            },
            {
              t: "Break-fix: lost final chunk",
              d: "Disable include_usage (or drop the final metadata event) and see how far your fallback counts drift. Then kill clients mid-stream and check whether those requests appear in the ledger at all.",
            },
          ],
          assignment: {
            title: "Reconcile gateway token counts with provider usage",
            brief:
              "Implement tokenizer-based counting for streams, including clients that disconnect mid-generation, and reconcile your ledger against provider-reported usage to within 1%.",
            steps: [
              "Count input tokens with the model's tokenizer and output tokens per streamed chunk, and prefer the provider's final usage block when it arrives",
              "Handle aborted streams: record the partial output count and mark the row as aborted",
              "Run 500 requests, a fifth of them cancelled at random points, and store your counts beside the provider's numbers",
              "Report the error distribution per model and explain any gaps above 1%",
              "Publish the reconciliation script and the report in the repo",
            ],
            standout:
              "Billing accuracy is a finance question as much as an engineering one; a reconciliation report shows you can be trusted with chargeback.",
          },
        },
        {
          title: "Day 69 · Guardrails, injection & PII",
          summary:
            "LLM applications take untrusted text in and produce untrusted text out. Prompt injection, especially indirect injection hidden in retrieved documents, can make a model ignore its instructions or leak data, and logs and third-party APIs are an easy way to spread personal data you were never meant to store.\n\nStudy where input and output checks sit in the gateway, what Bedrock Guardrails, Llama Guard, Prompt Guard and Presidio each do, and what each check costs in latency. Guardrails reduce risk; they don't remove it, so pair them with least privilege on tools.",
          items: [
            {
              t: "Threats to cover",
              d: "Direct prompt injection and jailbreaks from the user; indirect injection from documents, web pages or tool results; sensitive data leaving in prompts to external APIs, in logs or in outputs; unsafe or off-topic content. See OWASP's Top 10 for LLM Applications.",
            },
            {
              t: "Amazon Bedrock Guardrails",
              d: "Managed policies for content filters, denied topics, word filters, sensitive-information (PII) detection and masking, contextual grounding checks and prompt-attack detection. Apply them in Converse calls or on any text through the standalone ApplyGuardrail API, which works for self-hosted models too.",
            },
            {
              t: "Open models: Llama Guard and Prompt Guard",
              d: "Llama Guard classifies prompts and responses against a safety taxonomy; Prompt Guard is a small classifier for injection and jailbreak attempts. Both can run on your own GPU or CPU with predictable latency; check the current versions and their false-positive rate on your traffic.",
            },
            {
              t: "PII redaction with Presidio",
              d: "Microsoft Presidio detects entities (emails, phone numbers, card numbers, national IDs) with regex, checksums and NER, and anonymizes them by masking, replacing or hashing. Redact before logging and before sending to external APIs; add custom recognizers for local ID formats.",
            },
            {
              t: "Placement and latency",
              d: "Run cheap checks inline (regex, small classifiers) and expensive ones selectively. Check inputs before the model call; for streams, output checks either buffer (adding latency) or check in windows and cut the stream if something fails. Measure added p95 per guardrail.",
            },
            {
              t: "Lab: block and redact",
              d: "Add an input guardrail that blocks indirect injections planted in retrieved documents and a Presidio step that redacts emails, phone numbers and IDs before logging and before external calls. Report block rate, false positives on benign prompts, and added latency.",
            },
            {
              t: "Break-fix: PII in logs",
              d: "Log the raw request before the redaction step by mistake. Search CloudWatch Logs Insights for email patterns to find the leak, then move logging after redaction and add a test that fails if raw PII reaches the log sink.",
            },
          ],
          assignment: {
            title: "Release a small prompt-injection and PII test suite",
            brief:
              "Wire input and output guardrails (Bedrock Guardrails or Llama Guard / Prompt Guard, plus Presidio) into the gateway and test them with your own labelled attack set.",
            steps: [
              "Write 60 or more labelled cases: direct jailbreaks, indirect injection hidden in retrieved documents, benign look-alikes, and texts with emails, phones and IDs",
              "Run each case through the guardrails and record block rate, false positives and added latency per stage",
              "Make sure redaction happens before logging and before any external API call, and add a test that asserts it",
              "Write down the cases the guardrails miss and what you would add for each",
              "Publish the suite as JSONL with labels, plus the results table",
            ],
            standout:
              "Reporting false positives and misses alongside blocks shows honest security thinking, and a reusable labelled suite is useful to other teams.",
          },
        },
        {
          title: "Day 70 · Gateway stress & security test",
          summary:
            "Every millisecond the gateway adds is paid on every request, and as the single entry point it is an obvious target. Before calling it production-ready, measure its overhead under load and see what it does with malformed, oversized and hostile input.\n\nStudy how to isolate gateway overhead from model latency with a mock upstream, how to profile CPU and memory in an async service, and which headers and payloads to attack.",
          items: [
            {
              t: "Measure overhead in isolation",
              d: "Point the gateway at a mock upstream that streams fixed tokens with known delays. Gateway overhead is client-observed latency minus mock latency; compare p50, p95 and p99 at increasing RPS.",
            },
            {
              t: "Profiling",
              d: "Use py-spy or a similar sampling profiler on the running service to find hot paths: JSON serialization, tokenization, synchronous Redis calls, logging. Watch event-loop lag in async services, since one blocking call stalls every stream on that worker.",
            },
            {
              t: "Header and key hygiene",
              d: "Strip client Authorization and internal headers before calling upstream, never forward virtual keys to providers, never echo keys in errors or logs, and reject requests with unknown or revoked keys in constant time.",
            },
            {
              t: "Malformed payload resilience",
              d: "Send invalid JSON, huge bodies, deeply nested objects, thousands of messages, wrong content types and slow-loris uploads. Expect fast 4xx responses, bounded memory and no crashed workers.",
            },
            {
              t: "Lab: 500 RPS overhead",
              d: "Load the gateway at 500 RPS with k6 or Locust against a mock upstream. Confirm it adds under 10 ms at p95 (excluding external guardrail calls), and record CPU and memory per replica.",
            },
            {
              t: "Break-fix: blocking call",
              d: "Add a synchronous Redis client or time.sleep in the request path and rerun the load test. Watch p99 explode and event-loop lag rise, then find the call with the profiler.",
            },
          ],
          assignment: {
            title: "Publish gateway overhead numbers at 500 RPS",
            brief:
              "Load-test the gateway against a mock upstream with fixed latency so you can isolate exactly how much time and CPU the gateway itself adds.",
            steps: [
              "Build a mock upstream that streams a fixed response with a known delay",
              "Run k6 or Locust at 100, 250 and 500 RPS, measuring p50, p95 and p99 added latency plus gateway CPU and memory",
              "Profile the hot path (py-spy or similar) and fix the largest cost you find",
              "Fuzz the API with malformed JSON, huge bodies and bad headers, and confirm keys never appear in logs or errors",
              "Publish before-and-after overhead charts and the profiling finding in a short write-up",
            ],
            standout:
              "A measured p95 overhead figure with a flame graph behind it answers the first question any platform team asks about a new gateway.",
          },
        },
      ],
      mentalModels: [
        "The gateway is the one place to change policy for every application; anything copied into each app will drift.",
        "Fail fast, retry selectively, fail over before the first byte: once a stream has started, you own its outcome.",
        "Anything shared across tenants (cache, limits, logs) must carry the tenant in its key, or it will leak.",
        "Prompts and routing rules are releases: version them, review them and roll them back like code.",
      ],
      exercises: [
        {
          title: "Gateway design review",
          d: "Write a two-page design doc for the gateway you built this block, as if a platform team had to approve it.",
          steps: [
            "Draw the request lifecycle with every stage, its datastore and its latency budget",
            "For Redis, the vector store and each guardrail service, decide fail-open or fail-closed and justify it",
            "List the per-request telemetry fields and where each one is stored",
            "Name the three biggest risks (data leak, overspend, outage) and the control for each",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "LiteLLM proxy documentation",
          url: "https://docs.litellm.ai/",
          free: true,
          note: "Virtual keys, budgets, routing and fallbacks; useful even if you build your own, as a feature checklist",
        },
        {
          kind: "docs",
          title: "Envoy AI Gateway",
          url: "https://aigateway.envoyproxy.io/",
          free: true,
          note: "Kubernetes Gateway API based; read the token rate limiting and provider fallback docs",
        },
        {
          kind: "docs",
          title: "Redis: scripting with Lua",
          url: "https://redis.io/docs/latest/develop/interact/programmability/eval-intro/",
          free: true,
        },
        {
          kind: "docs",
          title: "Amazon Bedrock Guardrails",
          url: "https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html",
          free: true,
        },
        {
          kind: "docs",
          title: "Microsoft Presidio",
          url: "https://microsoft.github.io/presidio/",
          free: true,
        },
        {
          kind: "docs",
          title: "OWASP Top 10 for LLM Applications",
          url: "https://genai.owasp.org/llm-top-10/",
          free: true,
        },
        {
          kind: "docs",
          title: "vLLM: structured outputs",
          url: "https://docs.vllm.ai/en/latest/features/structured_outputs.html",
          free: true,
          note: "Docs paths move between releases; search the docs for 'structured outputs' if this link has changed",
        },
      ],
    },
    {
      id: "3.2",
      title: "LLM Observability, Tracing, Evals & Feedback",
      weeks: "Days 71–80",
      deliverable:
        "Nested gen_ai traces for a RAG and tool-calling workflow, a cost dashboard by tenant, feature and model, a versioned 60-case golden dataset, deterministic and calibrated judge evaluators, a CI gate that blocks a regressed PR, a canary with automatic rollback, drift alerts, and a pipeline that turns a production failure into a regression test.",
      summary:
        "Traditional monitoring tells you a request succeeded in 2 seconds. It doesn't tell you the answer was wrong, cost five times what it should, or used the wrong tool. LLM systems need traces that capture prompts, tokens and steps, cost broken down by who and what, and evaluations that measure quality before and after every change.\n\nThis block builds that loop: observe in production, measure offline against a golden dataset, gate releases in CI, roll out gradually, watch for drift, and feed real failures back into the dataset so the same mistake can't ship twice.",
      topics: [
        {
          title: "Day 71 · OTel GenAI tracing",
          summary:
            "A single user request to an agent can involve several model calls, retrievals and tool calls. Without traces, a slow or wrong answer is a mystery. With traces that follow a shared vocabulary, every step has its model, tokens, latency and finish reason attached, and any backend can display them.\n\nStudy the OpenTelemetry GenAI semantic conventions for model, agent and tool spans, and the tools that emit and display them: Langfuse, Arize Phoenix, OpenLLMetry. The conventions are still marked as in development and attribute names have changed between versions, so pin a version and expect migrations.",
          items: [
            {
              t: "GenAI semantic conventions",
              d: "OpenTelemetry defines span names, attributes, metrics and events for model calls, agents and tools, so traces look the same across providers and tools. As of late 2026 they are still in development (not stable); instrumentations use an opt-in setting to emit the latest version.",
            },
            {
              t: "Core span attributes",
              d: "The attributes that answer most production questions.",
              example: `span name: "chat {gen_ai.request.model}"
gen_ai.operation.name        = chat | embeddings | execute_tool | invoke_agent
gen_ai.provider.name         = aws.bedrock | openai | ...  (older: gen_ai.system)
gen_ai.request.model         = requested model id
gen_ai.response.model        = model that actually served it
gen_ai.request.temperature / max_tokens
gen_ai.usage.input_tokens / gen_ai.usage.output_tokens
gen_ai.response.finish_reasons = ["stop"] | ["length"] | ["tool_calls"]
gen_ai.response.id
custom: tenant.id, prompt.name, prompt.version, cache.hit, ttft_ms`,
            },
            {
              t: "Content capture",
              d: "Prompts and completions are opt-in in the conventions because they hold sensitive data. Capture them only after redaction, sample them, store them separately with shorter retention, and keep the metadata attributes on every span.",
            },
            {
              t: "Nested traces for agents",
              d: "Structure an agent run as a root span with child spans for each model call, retrieval and tool execution, propagating W3C traceparent through queues and services. Then you can see which step was slow, which tool failed and how many tokens each step used.",
            },
            {
              t: "Tooling choices",
              d: "Langfuse (open source, traces plus prompt management and evals), Arize Phoenix (open source, OTel-native, strong for evals and RAG debugging), OpenLLMetry (OTel instrumentation libraries for many SDKs). Most accept OTLP, so you can switch backends without re-instrumenting.",
            },
            {
              t: "Lab: nested RAG agent trace",
              d: "Instrument a RAG plus tool-calling agent so one request produces a trace with retrieval, two model calls and a tool call, each carrying gen_ai.* attributes, tenant and prompt version. View it in Langfuse or Phoenix.",
            },
            {
              t: "Break-fix: broken propagation",
              d: "Drop the traceparent header when a step goes through a queue. Find the orphaned spans in the trace backend, then fix propagation and confirm the trace is whole again.",
            },
          ],
          assignment: {
            title: "Instrument a RAG agent with GenAI semantic conventions",
            brief:
              "Add OpenTelemetry gen_ai.* spans to a small RAG plus tool-calling agent and export them to Langfuse or Phoenix, so one trace shows retrieval, tool calls and model usage.",
            steps: [
              "Pick or build a small agent that retrieves documents and calls at least one tool",
              "Emit spans for each model call with request and response model, token counts, finish reason and time to first token, following the current GenAI conventions",
              "Add spans for retrieval and tool execution with their inputs and outputs, redacting sensitive fields",
              "Check the traces in two backends, or one backend plus a raw OTLP dump, to make sure they are vendor-neutral",
              "Publish the instrumented code and an annotated screenshot of a full trace in the README",
            ],
            standout:
              "Vendor-neutral traces that follow the spec show you can plug into whatever observability stack a client already runs.",
          },
        },
        {
          title: "Day 72 · FinOps & token unit economics",
          summary:
            "Total LLM spend is a useless number on its own. To act, you need cost per tenant, feature, model and successful task, plus the ratios that reveal waste: cache hit rate, prompt-to-completion ratio, and how much of every prompt is repeated boilerplate.\n\nStudy which dimensions to attach to each request's cost record, which SQL and dashboard views answer real questions, and the usual levers for cutting spend: caching, prompt trimming, shorter outputs and cheaper routes.",
          items: [
            {
              t: "Cost record dimensions",
              d: "Each request's ledger row needs tenant, team, feature or route, model, prompt version, input, cached and output tokens, cost, cache hit, latency and outcome (success, error, aborted). Without the dimension at write time, you can't slice by it later.",
            },
            {
              t: "Unit economics",
              d: "Measure cost per successful task, not per request: a cheap model that needs three retries or a human fix is not cheap. Track cost per active user and per tenant against revenue for that tenant.",
            },
            {
              t: "Waste signals",
              d: "High prompt-to-completion ratios (huge prompts for short answers), low cache hit rates on repetitive routes, long system prompts repeated on every call, max_tokens set far above actual output, and retries or fallbacks that double-bill.",
            },
            {
              t: "Dashboard views",
              d: "Build panels and queries that answer specific questions.",
              example: `-- top 10 prompts by spend, last 7 days
SELECT prompt_name, prompt_version,
       count(*)               AS requests,
       sum(cost_usd)          AS spend,
       avg(input_tokens)      AS avg_in,
       avg(output_tokens)     AS avg_out,
       avg(cache_hit::int)    AS hit_rate
FROM llm_requests
WHERE ts > now() - interval '7 days'
GROUP BY 1, 2
ORDER BY spend DESC
LIMIT 10;`,
            },
            {
              t: "Cost levers",
              d: "Prompt caching for shared prefixes, response caching, trimming instructions and few-shot examples, limiting retrieved context, tighter max_tokens, routing to cheaper tiers, and batch APIs for offline work. Re-run evals after each change.",
            },
            {
              t: "Lab: cut spend by 35%",
              d: "Using a sample app's ledger, find the top three token-wasting prompts and cut total spend by more than 35% with caching and prompt trimming, while golden-dataset scores stay within tolerance. Show before and after on the dashboard.",
            },
            {
              t: "Break-fix: missing dimension",
              d: "Ship a new feature that forgets to set the feature tag. Watch spend appear as 'unknown' on the dashboard, trace it back, and add a gateway check that rejects or flags untagged requests.",
            },
          ],
          assignment: {
            title: "Cut a sample app's token spend and show the receipts",
            brief:
              "Take a sample LLM app, find the three most wasteful prompts from its traces, and cut spend by at least 35% with caching and prompt trimming while keeping quality steady.",
            steps: [
              "Run a fixed workload and build a dashboard of spend by feature, model, prompt version and cache hit rate",
              "Rank prompts by total cost and inspect the top three for repeated context, oversized system prompts and unused tool schemas",
              "Apply fixes one at a time (prompt caching, trimming, a smaller model where safe) and rerun the workload after each",
              "Check quality with a small eval set before and after, so savings don't hide regressions",
              "Publish a before-and-after table per fix with cost, latency and eval score",
            ],
            standout:
              "A spend reduction broken down per change, with quality held, is exactly the outcome clients pay an LLMOps consultant for.",
          },
        },
        {
          title: "Day 73 · Golden dataset engineering",
          summary:
            "Every evaluation is only as good as the cases it runs on. A golden dataset is a versioned set of inputs with expected outcomes that covers the situations you care about, including the rare and hostile ones. It is what lets you say a change made things better or worse, rather than guessing from a few manual tries.\n\nStudy how to stratify cases, what to store as ground truth for different task types, how to tag and version the set, and how to keep it from going stale.",
          items: [
            {
              t: "Stratification",
              d: "Cover distinct slices and report scores per slice, so a regression in one isn't hidden by an average.",
              sub: [
                "Happy path: common, representative requests",
                "Multi-turn: answers that depend on earlier messages",
                "Long-context needle: the key fact buried deep in a long input",
                "Edge cases: empty, ambiguous, out-of-scope or multilingual inputs",
                "Adversarial: injections, jailbreaks, PII extraction attempts",
              ],
            },
            {
              t: "Ground truth types",
              d: "Exact answers for extraction, required facts or key points for open answers, expected tool name and arguments for agents, expected document ids for retrieval, and expected refusal for out-of-scope or unsafe requests.",
            },
            {
              t: "Case format",
              d: "Store cases as JSONL with ids, tags and expectations, one case per line.",
              example: `{"id":"rag-017","slice":"long_context_needle","tags":["rag","billing"],"input":{"messages":[{"role":"user","content":"What is the late fee on enterprise plans?"}]},"expected":{"must_include":["1.5% per month"],"cited_doc_ids":["policy-billing-v3#s4"],"refusal":false},"max_output_tokens":300,"source":"manual","added":"2026-12-01"}`,
            },
            {
              t: "Versioning",
              d: "Keep the dataset in Git (or a dataset store with versions), bump a version when cases or expectations change, and record the dataset version in every eval result so scores are comparable.",
            },
            {
              t: "Keeping it honest",
              d: "Write cases from real traffic and real failures, not only from imagination. Have someone other than the prompt author review expectations, retire cases that no longer reflect the product, and don't tune prompts on the exact cases you report on: keep a held-out slice.",
            },
            {
              t: "Lab: 60-case golden set",
              d: "Author a 60-case JSONL dataset across all five slices with metadata tags, a schema for the file, and a validator script that checks every case before it's committed.",
            },
            {
              t: "Break-fix: wrong ground truth",
              d: "Plant three cases with incorrect expected answers. Run evals, inspect the failures by hand, and find which failures are the model's fault and which are the dataset's. Write down how you'd catch this in review.",
            },
          ],
          assignment: {
            title: "Publish a versioned golden dataset with a datasheet",
            brief:
              "Build a 60-case stratified golden dataset for one realistic app and publish it with a datasheet explaining how it was built and what it does not cover.",
            steps: [
              "Choose strata: happy path, multi-turn, long-context needle, edge cases, adversarial, and refusals that should happen",
              "Write each case in JSONL with input, expected output or rubric, tags and a source note",
              "Have a second person (or a second pass a day later) review a sample and record disagreements",
              "Write a datasheet: purpose, strata counts, labelling rules, known gaps and version history",
              "Publish the dataset and datasheet in the repo, tagged as v1",
            ],
            standout:
              "A datasheet signals evaluation maturity; most teams have test prompts, few have a documented, versioned dataset.",
          },
        },
        {
          title: "Day 74 · Deterministic evaluators",
          summary:
            "Many quality checks don't need a model to judge them. Is the JSON valid, does the code run, is the cited document real, is the answer under the token limit, did it refuse when it should? These checks are fast, cheap, reproducible and suitable for every commit.\n\nStudy which properties can be checked in code, how to sandbox code execution, simple grounding checks, and how to report results in a form CI can act on.",
          items: [
            {
              t: "Schema and format checks",
              d: "Validate output against JSON Schema or Pydantic, check required fields, enums and value ranges, and check formatting rules such as no markdown when plain text is required.",
            },
            {
              t: "Code execution sandboxes",
              d: "For generated code or SQL, run it in an isolated container or sandbox with no network, a time limit and resource limits, then compare results against expected output. Parse with an AST first to reject obviously dangerous code.",
            },
            {
              t: "Citation grounding",
              d: "Check that cited document ids exist in the retrieved context, that quoted spans actually appear in the source, and that required key facts appear in the answer (exact match, normalized match or token overlap). Crude, but catches many hallucinated citations.",
            },
            {
              t: "Budget ceilings",
              d: "Fail a case if latency, input tokens, output tokens or cost exceed per-case limits. Regressions in cost and speed are regressions too.",
            },
            {
              t: "Refusal accuracy",
              d: "Measure both directions: the model refuses unsafe or out-of-scope requests, and it doesn't refuse legitimate ones. Over-refusal is a quality failure users notice quickly.",
            },
            {
              t: "Lab: 60 evals in 5 seconds",
              d: "Run all 60 golden cases through deterministic graders (using cached model outputs) in under 5 seconds, producing a structured JSON report with pass/fail per case, per check and per slice.",
            },
            {
              t: "Break-fix: flaky grader",
              d: "Write a grader that depends on dict ordering or exact whitespace and watch it flip between runs. Make it deterministic and add a test that runs the grader twice and compares results.",
            },
          ],
          assignment: {
            title: "Ship a fast deterministic eval runner",
            brief:
              "Write a CLI that runs JSON schema checks, citation overlap, code execution, refusal checks and token or latency ceilings over the golden set in under five seconds.",
            steps: [
              "Define a grader interface so each check returns pass, fail and a reason",
              "Implement at least five graders, running code in a sandbox (a subprocess with limits or a container)",
              "Run all 60 cases in parallel and print a pass/fail table with per-tag totals",
              "Emit a JSON report other tools can consume, and time the run",
              "Publish the runner with its timing and a sample report in the README",
            ],
            standout:
              "Fast, deterministic checks are what teams can afford to run on every commit, and showing the run time proves it.",
          },
        },
        {
          title: "Day 75 · LLM-as-a-judge",
          summary:
            "Some qualities, such as helpfulness, faithfulness and tone, can't be checked with code. A model can grade them at scale, but judges have known biases: they favour the first answer, longer answers and their own outputs. An uncalibrated judge gives confident numbers that may not match what humans think.\n\nStudy pairwise versus rubric grading, the documented biases and how to reduce them, and how to measure agreement with human labels before trusting a judge in a gate.",
          items: [
            {
              t: "Pairwise vs rubric",
              d: "Pairwise asks which of two answers is better and suits comparing a candidate with a baseline. Rubric grading scores one answer against explicit criteria and suits absolute quality tracking. Rubric scores on small integer scales or pass/fail are more reliable than 1–10 scores.",
            },
            {
              t: "Known biases",
              d: "Position bias (preferring the first or second slot), verbosity bias (preferring longer answers), self-preference (favouring its own model family) and limited ability to check facts or maths it can't verify. Zheng et al. 2023 documented these in detail.",
            },
            {
              t: "Mitigations",
              d: "Swap positions and only count consistent verdicts, tell the judge length is not a criterion, give it reference answers or source documents, ask for reasoning before the score, use a different model family from the one under test, and keep temperature at 0.",
            },
            {
              t: "Rubric design",
              d: "Make criteria specific and observable.",
              example: `Grade the ANSWER using the SOURCES. Reason step by step, then output JSON.
faithful (pass/fail): every factual claim is supported by SOURCES.
complete (0-2): 0 misses the main point, 1 partial, 2 covers all key points in REFERENCE.
cited (pass/fail): each claim cites a source id that exists in SOURCES.
Do not reward length or style. If SOURCES do not contain the answer,
a correct refusal is faithful=pass, complete=2.
Output: {"reasoning": "...", "faithful": "pass|fail", "complete": 0-2, "cited": "pass|fail"}`,
            },
            {
              t: "Calibration against humans",
              d: "Label a subset by hand (ideally two raters), run the judge, and measure agreement percentage and Cohen's kappa, which corrects for chance agreement. Revise the rubric where the judge disagrees with humans, and re-check calibration when you change the judge model.",
            },
            {
              t: "Lab: calibrated judge",
              d: "Build a rubric judge for faithfulness and completeness, hand-grade 30 items, and iterate until judge and human agree on more than 85% of items. Report kappa and the cases that still disagree.",
            },
            {
              t: "Break-fix: verbosity bias",
              d: "Pad candidate answers with irrelevant but plausible text and see if scores rise. If they do, change the rubric or add a length-control instruction and re-measure.",
            },
          ],
          assignment: {
            title: "Calibrate an LLM judge against human labels",
            brief:
              "Build a rubric judge, label 30 items yourself, and report agreement and Cohen's kappa before and after fixing position and verbosity bias.",
            steps: [
              "Write a rubric with clear scale anchors and ask the judge for reasoning before the score",
              "Label 30 items blind, without seeing the judge's output",
              "Measure agreement and kappa, then test position bias by swapping pairwise order and verbosity bias with padded answers",
              "Change the rubric or prompt to reduce the biases and measure again",
              "Publish the rubric, the labels and a before-and-after calibration table",
            ],
            standout:
              "Most people trust a judge blindly; a kappa figure against your own labels shows you know how to make one trustworthy.",
          },
        },
        {
          title: "Day 76 · RAG & agent trajectory evals",
          summary:
            "An end-to-end score tells you something is wrong, not where. A bad RAG answer can come from retrieval missing the right document, the model ignoring it, or the model inventing facts. A failed agent task can come from picking the wrong tool, passing wrong arguments or misreading the result.\n\nStudy how to evaluate each stage separately: retrieval metrics against labelled relevant documents, faithfulness of the answer to the retrieved context, and tool selection and argument accuracy along an agent's trajectory.",
          items: [
            {
              t: "Retrieval metrics",
              d: "With labelled relevant documents per query, measure recall@k (was the right document retrieved at all), precision@k, MRR and nDCG (was it ranked near the top). If recall is low, no amount of prompt work will fix the answer.",
            },
            {
              t: "Faithfulness and hallucination",
              d: "Check whether each claim in the answer is supported by the retrieved context, using an NLI model or a judge with the context. Report the hallucination rate separately from answer correctness: a correct-looking answer not grounded in the context is a risk.",
            },
            {
              t: "Answer relevance and correctness",
              d: "Separately score whether the answer addresses the question and whether it matches the reference. Frameworks such as Ragas and DeepEval package these metrics; know what each one actually computes before trusting it.",
            },
            {
              t: "Tool selection and arguments",
              d: "For each agent step, compare the chosen tool and its arguments with the expected ones: exact match for ids and enums, tolerant match for free text. Also check the order of steps where it matters, and the number of steps against a budget.",
            },
            {
              t: "Failure attribution",
              d: "Tag each failed case with the stage that broke: retrieval, tool choice, tool arguments, tool result handling or final synthesis. A table of failures by stage tells you where to spend the next week.",
            },
            {
              t: "Lab: stage-level attribution",
              d: "Run your golden set through a RAG plus tool-calling agent with per-stage evaluators, and produce a report that attributes every failure to retrieval, tool parameters or synthesis.",
            },
            {
              t: "Break-fix: degraded retriever",
              d: "Lower top-k to 1 or swap in a worse embedding model. Confirm retrieval recall drops and that your report blames retrieval, not synthesis; if it blames the wrong stage, fix the evaluators.",
            },
          ],
          assignment: {
            title: "Write a failure-attribution report for a RAG agent",
            brief:
              "Evaluate retrieval, tool arguments and final answer separately for a RAG agent, and attribute each failed case to the stage that caused it.",
            steps: [
              "Add retrieval metrics (recall@k, precision@k) using gold document ids in the dataset",
              "Score tool selection and argument accuracy against expected tool calls",
              "Score faithfulness of the final answer to the retrieved context",
              "For every failing case, record which stage failed first and summarise the counts",
              "Publish the attribution table and two worked examples of tracing a failure to its root",
            ],
            standout:
              "Knowing whether to fix chunking, tools or the prompt saves teams weeks; a stage-by-stage report shows you debug systems, not just prompts.",
          },
        },
        {
          title: "Day 77 · Eval gates in CI/CD",
          summary:
            "Prompt and model changes look harmless in a diff and can quietly break answers for thousands of users. Running evals automatically on every pull request that touches prompts, model versions, routing or chunking turns quality into a reviewable number, and blocking merges on regressions stops them reaching production.\n\nStudy which evals to run on each PR (fast and deterministic) versus nightly (judge-based and larger), how to compare against a baseline, and how to keep the gate fast and not flaky.",
          items: [
            {
              t: "Trigger on the right paths",
              d: "Run the eval job when files under prompts/, routing config, model config, retrieval or chunking code change. Skip it for unrelated changes to keep CI fast.",
            },
            {
              t: "Baseline comparison",
              d: "Compare the PR's scores with the main branch's stored results on the same dataset version, per slice. Gate on regressions beyond a tolerance, not on absolute scores, and report cost and latency changes alongside quality.",
            },
            {
              t: "Diff table on the PR",
              d: "Post a comment with a table of metrics per slice (baseline, candidate, change) and links to failing cases, so reviewers see quality impact the way they see a code diff.",
            },
            {
              t: "Workflow step",
              d: "A gate is a job that fails when the comparison fails.",
              example: `- name: Run offline evals
  run: |
    python -m evals.run \\
      --dataset golden/v4.jsonl \\
      --config prompts/ --out results/pr.json
    python -m evals.compare \\
      --baseline results/main.json --candidate results/pr.json \\
      --max-drop 0.03 --max-cost-increase 0.10 \\
      --markdown results/diff.md
- name: Comment diff
  if: always()
  run: gh pr comment "$PR" --body-file results/diff.md`,
            },
            {
              t: "Cost and flakiness control",
              d: "Cache model outputs keyed by prompt version and input, run judges at temperature 0, use a small fixed subset on PRs and the full set nightly, and repeat borderline cases to separate real regressions from noise.",
            },
            {
              t: "Lab: blocked regression",
              d: "Open a PR with a deliberate prompt regression (for example, remove the citation instruction). Verify CI posts a diff table showing the drop and that branch protection blocks the merge.",
            },
            {
              t: "Break-fix: stale baseline",
              d: "Let the main-branch baseline go stale after a dataset version bump, so every PR looks like a regression. Detect the version mismatch in the compare step and make the job refuse to compare different dataset versions.",
            },
          ],
          assignment: {
            title: "Publish a GitHub Action that posts eval diffs on PRs",
            brief:
              "Package your eval runner as a reusable GitHub Action that compares a PR's results against main, comments a diff table, and fails on quality or cost regressions.",
            steps: [
              "Run evals for the base and the PR head, caching base results to keep runs fast",
              "Compute per-tag deltas for pass rate, judge score, tokens and cost",
              "Post or update a single PR comment with the diff table and links to failing cases",
              "Fail the check when thresholds are crossed and prove it with a deliberate regression PR",
              "Publish the Action with a usage example and a screenshot of the blocked PR",
            ],
            standout:
              "A reusable Action other repos can adopt is concrete proof that you can put quality gates into a team's existing workflow.",
          },
        },
        {
          title: "Day 78 · Shadow & canary model rollouts",
          summary:
            "Offline evals never cover everything real users send. Before switching a model or prompt for everyone, run it on real traffic: in shadow mode, where the candidate's output is recorded but not shown, or as a canary, where a small share of users actually get it. Both need automatic comparison and a fast way back.\n\nStudy traffic splitting at the gateway, how to compare candidate and baseline on latency, cost, errors and judge scores, and how to automate rollback when the canary is worse.",
          items: [
            {
              t: "Shadow mode",
              d: "Send a copy of a sample of requests to the candidate asynchronously and record both outputs; users only see the baseline. No user risk, but it doubles cost for that sample and doesn't capture how users react. Never run side-effecting tools in shadow.",
            },
            {
              t: "Canary",
              d: "Route a small percentage of real traffic, for example 5–10%, to the candidate, keeping each user or session sticky to one variant. You learn real user behaviour, at the cost of exposing some users to a worse version if it is worse.",
            },
            {
              t: "Comparison metrics",
              d: "Compare variants on TTFT and total latency percentiles, error and fallback rates, cost per request, refusal rate, output length, judge scores on sampled traces and user feedback. Decide the thresholds before the rollout starts.",
            },
            {
              t: "Automated rollback",
              d: "A controller checks canary metrics every few minutes and moves the weight back to 0% if latency, errors or scores breach thresholds, then alerts. Promotion steps (10% to 50% to 100%) should also be automatic when metrics hold.",
            },
            {
              t: "Statistical care",
              d: "Small canaries produce noisy numbers. Wait for enough requests per variant before deciding, compare against the baseline over the same time window, and be suspicious of judge-score differences of a point or two.",
            },
            {
              t: "Lab: 90/10 canary",
              d: "Run a 90/10 canary between two models at the gateway with sticky assignment, a dashboard comparing both, and an automated rollback that fires when you inject extra latency or errors into the candidate.",
            },
            {
              t: "Break-fix: non-sticky split",
              d: "Assign variants per request instead of per session and watch multi-turn conversations switch models halfway. Find it in traces by grouping on session id, then switch to hashing the session id.",
            },
          ],
          assignment: {
            title: "Run a shadow-then-canary rollout and write it up",
            brief:
              "Send a slice of gateway traffic to a candidate model in shadow mode, then canary it at 10%, with automatic rollback on latency, errors or judge score.",
            steps: [
              "Add shadow mode: copy 10% of requests asynchronously to the candidate and store both responses without affecting users",
              "Compare shadow results on latency, cost and judge score with the incumbent",
              "Switch to a 90/10 canary with rollback rules, then inject a latency regression into the candidate",
              "Capture the automatic rollback in logs and metrics",
              "Publish a short rollout report: comparison table, rollback timeline and the rules you used",
            ],
            standout:
              "A documented rollback drill shows you can change models in production safely, which is the main fear blocking model upgrades.",
          },
        },
        {
          title: "Day 79 · Drift detection & sampling",
          summary:
            "LLM behaviour changes without any deploy: providers update models behind the same name, users start asking different things, and the documents behind RAG change. Drift shows up first in indirect signals such as output length, refusal rate and user feedback, long before anyone files a bug.\n\nStudy which signals to monitor, how to detect shifts against a rolling baseline, and how to sample traces for human review, focusing on the ones most likely to be wrong.",
          items: [
            {
              t: "Signals to monitor",
              d: "Output token length distribution, refusal rate, error and fallback rates, tool-call rate, cache hit rate, average judge score on sampled traffic, and thumbs-down or regenerate rates. Track each per route and per model.",
            },
            {
              t: "Input drift",
              d: "Embed incoming queries and compare their distribution with a reference window (for example distance between centroids, or cluster share changes). New clusters often mean a new use case your prompts and dataset don't cover.",
            },
            {
              t: "Anomaly detection",
              d: "Alert on deviations from a rolling baseline with seasonality in mind (weekday vs weekend), not on fixed thresholds alone. Simple methods such as z-scores on hourly aggregates work well enough to start.",
            },
            {
              t: "Online sampling for review",
              d: "Send a small random sample plus targeted samples (low judge score, user thumbs-down, guardrail near-misses, long outputs, fallbacks) to a review queue. Targeted sampling finds problems far faster than random sampling alone.",
            },
            {
              t: "Pinned model versions",
              d: "Pin dated model versions where the provider offers them, record the served model on every span (gen_ai.response.model), and treat a provider model update like a release that needs an eval run.",
            },
            {
              t: "Lab: drift alerts",
              d: "Configure alerts on refusal-rate spikes and output-token-length drift against a 7-day baseline, and a sampler that sends low-confidence traces to a review queue. Trigger both alerts with synthetic traffic.",
            },
            {
              t: "Break-fix: silent model change",
              d: "Swap the model behind an alias without telling anyone. See which of your signals catch it and how long it takes; if none do, add the served-model check.",
            },
          ],
          assignment: {
            title: "Build drift alerts and test them with synthetic drift",
            brief:
              "Monitor output length, refusal rate and embedding drift on production-like traffic, then inject synthetic drift to prove each alert fires.",
            steps: [
              "Compute rolling baselines for output tokens, refusal rate and the centroid distance of input embeddings",
              "Define alert rules with thresholds and minimum sample sizes to avoid noise",
              "Inject three drifts: a prompt change that lengthens answers, a model that refuses more, and a shift in user topics",
              "Record time to alert and any false alarms over a quiet baseline period",
              "Publish the alert rules, the injected-drift results and a dashboard screenshot",
            ],
            standout:
              "Proving alerts fire on controlled drift, with false-alarm counts, shows monitoring you can trust rather than dashboards nobody reads.",
          },
        },
        {
          title: "Day 80 · Failure harvesting loop",
          summary:
            "The most valuable test cases are real failures. If every production failure that someone reports or a monitor flags becomes a regression case, the dataset grows toward real usage and the same failure can't silently come back.\n\nStudy how to capture failed traces, sanitize them, turn them into golden cases with expectations, and route them through review into the dataset that CI runs.",
          items: [
            {
              t: "Failure sources",
              d: "User feedback (thumbs-down, regenerate, escalation to a human), guardrail blocks, schema repair failures, low judge scores in online sampling, and incident reports.",
            },
            {
              t: "Sanitization",
              d: "Before a trace becomes a test case, redact PII with Presidio, replace customer-specific values with realistic placeholders, and confirm the tenant's data terms allow it. Keep a link to the original trace id only in a restricted store.",
            },
            {
              t: "From trace to case",
              d: "Extract the input messages, retrieved context ids and tool calls, then write the expectation: what the right answer, tool or refusal should have been. This step needs a human; automation drafts it, a reviewer confirms it.",
            },
            {
              t: "Review and merge",
              d: "Open a pull request to the dataset with the new cases, tagged by source and slice. Merging bumps the dataset version; the case should fail on the current prompt (proving it captures the bug) and pass after the fix.",
            },
            {
              t: "Closing the loop",
              d: "Track time from failure to regression case and from case to fix. Report the share of incidents that now have a covering test.",
            },
            {
              t: "Lab: trace to passing test",
              d: "Take a real or simulated production failure trace, sanitize it automatically, convert it into a JSONL case through a reviewed PR, show it failing in CI, fix the prompt, and show it passing.",
            },
            {
              t: "Break-fix: PII in dataset",
              d: "Disable one Presidio recognizer and push a trace with a phone number through the pipeline. Add a dataset validator that scans every case for PII patterns and blocks the merge.",
            },
          ],
          assignment: {
            title: "Turn a production failure into a CI test end to end",
            brief:
              "Automate the path from a failed trace to a sanitised regression case in the golden dataset, and show the case failing then passing in CI.",
            steps: [
              "Pick failed traces by low judge score, user thumbs-down or errors",
              "Strip PII with Presidio and replace identifiers with stable placeholders",
              "Convert the trace into a dataset case with input, expected behaviour and tags, then open a PR automatically",
              "Show CI failing on the new case, fix the prompt, and show it passing",
              "Publish the pipeline and a walkthrough of one failure becoming a test",
            ],
            standout:
              "A closed feedback loop is what separates a demo from an operated system, and the walkthrough makes it easy for a reviewer to follow.",
          },
        },
      ],
      mentalModels: [
        "If it isn't traced with tokens, cost and version, it can't be debugged or billed.",
        "Measure per slice and per stage: averages hide the regressions that matter.",
        "A judge is a model too: calibrate it against humans before letting it block a release.",
        "Every production failure should become a test, so it can only happen once.",
      ],
      exercises: [
        {
          title: "Quality and cost scorecard",
          d: "Design the weekly scorecard a team lead would read for one LLM feature.",
          steps: [
            "Pick five metrics: one quality, one safety, one latency, one cost, one user signal",
            "Define how each is computed, from which data, and its target",
            "Decide which changes trigger an investigation and who owns it",
            "Mock the scorecard with numbers from your labs",
          ],
        },
        {
          title: "Eval strategy document",
          steps: [
            "Map each failure mode of your RAG agent to the evaluator that catches it (deterministic, judge or human)",
            "Decide what runs per PR, nightly and in production sampling",
            "Estimate the monthly cost of the judge evals and how to cap it",
            "Describe how the golden dataset grows and who reviews new cases",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "OpenTelemetry semantic conventions for generative AI",
          url: "https://opentelemetry.io/docs/specs/semconv/gen-ai/",
          free: true,
          note: "Still in development as of late 2026; attribute names have changed between versions, so pin the version you emit",
        },
        {
          kind: "docs",
          title: "Langfuse documentation",
          url: "https://langfuse.com/docs",
          free: true,
        },
        {
          kind: "docs",
          title: "Arize Phoenix documentation",
          url: "https://arize.com/docs/phoenix",
          free: true,
        },
        {
          kind: "paper",
          title: "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (Zheng et al., 2023)",
          url: "https://arxiv.org/abs/2306.05685",
          free: true,
          note: "The reference for position, verbosity and self-enhancement bias in model judges",
        },
        {
          kind: "docs",
          title: "Ragas documentation",
          url: "https://docs.ragas.io/",
          free: true,
          note: "Read how each RAG metric is computed before relying on it",
        },
        {
          kind: "article",
          title: "Your AI product needs evals (Hamel Husain)",
          url: "https://hamel.dev/blog/posts/evals/",
          free: true,
        },
      ],
    },
    {
      id: "3.3",
      title: "LLM Control Plane Capstone",
      weeks: "Days 81–90",
      deliverable:
        "A unified control plane in front of Bedrock and self-hosted vLLM/SGLang with auth, routing, limits, budgets, failover, two-tier caching, a prompt registry, guardrails, schema enforcement, gen_ai tracing, a cost ledger, CI evals and canaries; launched by one command, with chaos results, runbooks and a skill-gap list for Days 91–100.",
      summary:
        "The capstone joins the month's pieces into one platform: a control plane that sits in front of both managed (Bedrock) and self-hosted (vLLM or SGLang) backends and gives every application the same API, limits, safety checks, telemetry and release process. The point is not more features but showing they work together under load and failure.\n\nEach day adds one layer and verifies it before moving on. The last days are about proving it: a chaos and security audit, a demo a reviewer can launch in ten minutes, and an honest comparison of your skills against senior AI infrastructure job descriptions.",
      topics: [
        {
          title: "Day 81 · Control plane architecture",
          summary:
            "A design written down before building catches the expensive mistakes: a datastore on the hot path that can't fail open, a stage order that logs PII, an API that can't express what clients need. It is also the document a hiring manager or client will read first.\n\nStudy how to present a platform: a component diagram, sequence diagrams for the key flows, the API contract, and the decisions with their trade-offs and failure behaviour.",
          items: [
            {
              t: "Component diagram",
              d: "Show clients, the gateway replicas, Redis (limits, budgets, exact cache), the vector store (semantic cache), the prompt registry, guardrail services, Bedrock, self-hosted vLLM/SGLang behind a private load balancer, the trace backend, the cost ledger and CI.",
            },
            {
              t: "Sequence diagrams",
              d: "Draw at least three flows: a normal streaming request with a cache miss, a request that hits a 429 and fails over, and a canary request with shadow evaluation.",
            },
            {
              t: "API contract",
              d: "OpenAI-compatible /v1/chat/completions and /v1/embeddings, plus headers or metadata for tenant, task tag and prompt alias; error codes with reasons (rate_limited, budget_exceeded, guardrail_blocked, upstream_unavailable); response headers for request id, served model and prompt version.",
            },
            {
              t: "Failure behaviour per dependency",
              d: "For each dependency, state what happens when it is down or slow: fail open or closed, the fallback and the alert. This table is what reviewers question first.",
            },
            {
              t: "Lab: architecture pack",
              d: "Publish the component diagram, three sequence diagrams, the API contract (OpenAPI) and a decisions table in the capstone repo.",
            },
            {
              t: "Break-fix: design review",
              d: "Ask a peer, or a model given only the diagrams, to find a single point of failure or a data leak path. Fix the design for every valid finding and record it in the decisions table.",
            },
          ],
          assignment: {
            title: "Start the control-plane repo with an ADR set",
            brief:
              "Create the public capstone repo with the architecture diagram, sequence diagrams, API contract and architecture decision records that the next eight days will implement.",
            steps: [
              "Draw the system: clients, gateway, Redis, cache, guardrails, Bedrock, self-hosted vLLM, tracing and ledger",
              "Write sequence diagrams for a streaming request, a failover and a cache hit",
              "Write the OpenAPI contract for the public endpoints and the admin API",
              "Write five short ADRs: language, state store, cache design, fail-open vs fail-closed, and tracing backend",
              "Publish the repo skeleton with docs, a roadmap issue per day 82 to 89 and a CI stub",
            ],
            standout:
              "Starting with ADRs shows architectural judgement, and reviewers can read the decisions before reading any code.",
          },
        },
        {
          title: "Day 82 · Proxy, auth & multi-backend",
          summary:
            "The core proxy is the foundation everything else plugs into. It has to authenticate tenants, translate one API into each backend's format, and stream responses without adding noticeable latency.\n\nStudy virtual key storage and lookup, schema translation between OpenAI format and Bedrock Converse, and routing across backends with different capabilities.",
          items: [
            {
              t: "Virtual keys",
              d: "Store only a hash of each key with its tenant, allowed models, limits and status; look it up with a short in-memory cache; support rotation and immediate revocation.",
            },
            {
              t: "Tenant metadata",
              d: "Attach tenant, team and feature to the request context at authentication time, so every later stage (limits, cache keys, ledger, traces) reads them from one place.",
            },
            {
              t: "Schema translation",
              d: "Map OpenAI messages, tools and response formats to Bedrock Converse and back, including stream events and usage. Keep translation in one adapter per backend, with tests for tool calls and system prompts.",
            },
            {
              t: "Capability-aware routing",
              d: "Record what each backend supports (context length, tools, JSON schema, vision) and never route a request to a backend that can't serve it, including on fallback.",
            },
            {
              t: "Lab: concurrent multi-backend",
              d: "Serve concurrent streaming traffic from several tenants across Bedrock and self-hosted backends, and verify per-tenant isolation and correct schema translation in traces.",
            },
            {
              t: "Break-fix: revoked key",
              d: "Revoke a key while a client is using it. Measure how long until requests are rejected given your key cache TTL, and decide whether that window is acceptable.",
            },
          ],
          assignment: {
            title: "Implement multi-backend streaming with contract tests",
            brief:
              "Build the core proxy in the capstone repo: virtual keys, tenant metadata, SSE streaming and routing across Bedrock and self-hosted backends, covered by contract tests.",
            steps: [
              "Implement key auth that maps a virtual key to tenant, allowed models and limits",
              "Route by model alias to Bedrock or vLLM, normalising both into OpenAI-style chunks",
              "Add contract tests run against the OpenAPI spec and against recorded upstream fixtures",
              "Run a concurrent streaming load and confirm no stream mixing between tenants",
              "Merge with a changelog entry and a demo GIF of two backends streaming side by side",
            ],
            standout:
              "Contract tests against a published spec show the discipline teams expect from a shared platform service.",
          },
        },
        {
          title: "Day 83 · Limits, budgets & failover",
          summary:
            "With traffic flowing through the proxy, add the controls that protect capacity and money, and the resilience that keeps requests succeeding when a backend doesn't.\n\nStudy how the Day 64 limiter and Day 63 breaker interact: a request rejected by a limit must not count as a backend failure, and a failover must still charge the right budget.",
          items: [
            {
              t: "Wire RPM, TPM and USD limits",
              d: "Apply the Lua token bucket per key and tenant, reserve tokens before the call, refund after, and increment the spend ledger with the actual cost.",
            },
            {
              t: "Breaker per backend",
              d: "Keep breaker state per backend and model, shared across replicas through Redis or computed per replica from local error rates; decide which and document why.",
            },
            {
              t: "Failover accounting",
              d: "When a request fails over, bill the tenant for the backend that actually served it, record both attempts in the trace, and count the failure only against the primary's breaker.",
            },
            {
              t: "Lab: zero-drop outage",
              d: "Simulate a primary backend outage under steady load and verify zero dropped requests, with failover visible in traces and budgets still enforced exactly.",
            },
            {
              t: "Break-fix: limiter trips breaker",
              d: "Make the gateway's own 429s count as backend failures and watch the breaker open on a healthy backend. Separate the two error paths and confirm with metrics.",
            },
          ],
          assignment: {
            title: "Add limits and failover with a zero-drop proof",
            brief:
              "Wire your Redis Lua limiter, budgets and circuit breakers into the capstone and prove no requests are dropped during a simulated primary outage.",
            steps: [
              "Integrate the RPM, TPM and USD limiter with clear 429 responses and Retry-After headers",
              "Add per-backend circuit breakers and a fallback chain from Bedrock to self-hosted or the reverse",
              "Kill the primary backend during a steady load test and record success rate and latency",
              "Add the outage test to CI using the fault proxy from Day 63",
              "Merge with the outage graph in the README",
            ],
            standout:
              "A zero-drop outage graph in CI is a concrete reliability guarantee, not a claim.",
          },
        },
        {
          title: "Day 84 · Caching & prompt registry",
          summary:
            "Caching and versioned prompts deliver most of the cost savings and most of the release safety. Wiring them into the full platform means getting the keys right: a cache that ignores prompt version serves answers from the old prompt after a release.\n\nStudy the interaction between cache keys, prompt versions and tenant isolation, and how to measure savings honestly.",
          items: [
            {
              t: "Cache keys include prompt version",
              d: "Make the resolved prompt version part of every exact and semantic cache key, so a new prompt or a rollback can't serve stale answers.",
            },
            {
              t: "Hot reload end to end",
              d: "Changing an alias in the registry should change served prompts within one reload interval on every replica, visible in response headers and traces.",
            },
            {
              t: "Measuring savings",
              d: "Replay a recorded workload with caching off and on, and compare spend, latency and quality scores. Report savings per route, since some routes shouldn't be cached at all.",
            },
            {
              t: "Lab: 40% savings replay",
              d: "Replay a repetitive workload and demonstrate more than 40% cost savings from the two-tier cache, with zero cross-tenant hits and unchanged eval scores.",
            },
            {
              t: "Break-fix: stale after rollback",
              d: "Remove prompt version from the exact cache key, release v2, then roll back to v1. Find the v2 answers still being served, and restore the key.",
            },
          ],
          assignment: {
            title: "Add caching and the registry, then measure savings",
            brief:
              "Integrate the two-tier cache and prompt registry into the capstone and measure cost savings on a repetitive workload replay.",
            steps: [
              "Add the exact and semantic caches with tenant isolation and TTLs per route",
              "Load prompts and model configs from the registry by alias and log the bundle hash",
              "Replay a repetitive workload and compare cost and latency with caching off and on",
              "Add a cache-bypass header and a purge endpoint for operators",
              "Merge with a savings table in the README",
            ],
            standout:
              "A measured savings figure on a replay is the number a buyer remembers, and the purge endpoint shows you thought about operating it.",
          },
        },
        {
          title: "Day 85 · Guardrails & schema enforcement",
          summary:
            "Safety and structure checks now run on every request in the platform, so their false positives, latency and failure behaviour affect all tenants. They also need their own test suite, since a guardrail that silently stops working looks exactly like one that is working on benign traffic.\n\nStudy per-tenant guardrail policies, ordering checks against caching and logging, and building a red-team suite you can rerun.",
          items: [
            {
              t: "Per-tenant policies",
              d: "Let tenants choose stricter policies (for example PII masking for regulated data) without changing code, and log which policy version applied to each request.",
            },
            {
              t: "Ordering",
              d: "Redact before logging, caching and any external call; run injection checks on retrieved content as well as user input; validate schema before returning output or caching it.",
            },
            {
              t: "Red-team suite",
              d: "A versioned set of injection, jailbreak and PII-exfiltration prompts, including indirect injections inside documents and tool results, run in CI against the full platform.",
            },
            {
              t: "Lab: red-team pass",
              d: "Pass the adversarial red-team suite (injection plus PII leak attempts) with strict JSON schema repair loops enabled, and report false positives on a benign set.",
            },
            {
              t: "Break-fix: guardrail timeout",
              d: "Make the guardrail service time out. Check that your declared fail-open or fail-closed policy is what actually happens, and that the alert fires.",
            },
          ],
          assignment: {
            title: "Add guardrails and pass a red-team suite in CI",
            brief:
              "Integrate injection detection, PII redaction and schema repair into the capstone, and run your Day 69 suite plus new cases as a CI job.",
            steps: [
              "Add input and output guardrail stages with per-tenant policy",
              "Add schema enforcement with bounded repair retries for routes that need JSON",
              "Extend the red-team suite with gateway-specific attacks: header injection and smuggled system prompts",
              "Run the suite in CI and fail the build on any new leak",
              "Merge with the suite results and added latency per stage in the README",
            ],
            standout:
              "Red-team tests that block merges show security is part of delivery, which regulated clients look for.",
          },
        },
        {
          title: "Day 86 · Tracing & cost ledger",
          summary:
            "The platform now does a lot per request; tracing and the cost ledger are how you show what it did and what it cost. They also feed the dashboards that tenants and finance will use.\n\nStudy how to export gen_ai traces from every stage and write a durable per-request cost record efficiently, without slowing the hot path.",
          items: [
            {
              t: "Span per stage",
              d: "Emit child spans for auth, guardrails, limits, cache, routing, each upstream attempt and output checks, with gen_ai.* attributes on model spans and tenant and prompt version on all of them.",
            },
            {
              t: "Async ledger writes",
              d: "Write cost records through a queue or batched inserts (Postgres or ClickHouse), never synchronously on the request path, and make writes idempotent on request id so retries don't double-bill.",
            },
            {
              t: "Live dashboard",
              d: "Grafana or Langfuse panels for per-tenant spend, cache hit rate, TTFT percentiles, error breakdown by reason and backend, and budget usage.",
            },
            {
              t: "Lab: live tenant dashboard",
              d: "Display live per-tenant spend, cache hit rate, TTFT and error breakdown from traces and the ledger while a synthetic traffic generator runs.",
            },
            {
              t: "Break-fix: duplicate ledger rows",
              d: "Retry ledger writes without an idempotency key and watch spend double for some tenants. Add the key and a daily check for duplicate request ids.",
            },
          ],
          assignment: {
            title: "Add tracing and a per-tenant cost ledger dashboard",
            brief:
              "Export gen_ai traces and write one ledger row per request with tenant, model, tokens, cost and cache status, then build the live dashboard.",
            steps: [
              "Emit OTel spans for every hop and export to Langfuse or Grafana Tempo",
              "Write ledger rows to Postgres or ClickHouse with idempotent inserts keyed by request id",
              "Build a dashboard with spend per tenant, cache hit rate, TTFT and error breakdown",
              "Reconcile ledger totals with your Day 68 method",
              "Merge with a dashboard screenshot and the provisioning files committed",
            ],
            standout:
              "A live per-tenant cost view is what finance and engineering leaders both ask for, and committing the dashboard as code makes it reproducible.",
          },
        },
        {
          title: "Day 87 · CI evals & canary engine",
          summary:
            "Releases of prompts, routes and models now go through the same path: eval gate in CI, then a canary in production, then promotion or rollback. This day connects Days 73–78 to the platform.\n\nStudy how the CI results, the prompt registry and the gateway's traffic splitting work together, so that a merged PR can roll out and roll back without manual steps.",
          items: [
            {
              t: "CI gate on platform config",
              d: "Run the golden dataset with deterministic graders and the calibrated judge on any PR that changes prompts, routes or model mappings, and block on regressions.",
            },
            {
              t: "Canary from registry alias",
              d: "Merging sets the canary alias to the new version; the gateway sends a configured percentage of traffic to it with sticky assignment.",
            },
            {
              t: "Promotion and rollback controller",
              d: "A scheduled job compares canary and baseline metrics and either promotes the alias step by step or resets it, recording each decision.",
            },
            {
              t: "Lab: canary drill",
              d: "Run an end-to-end release: PR, CI gate, canary at 10%, then a deliberate degradation that triggers automatic rollback, all visible in CI logs and dashboards.",
            },
            {
              t: "Break-fix: gate bypass",
              d: "Change a model mapping in a file the CI path filter doesn't watch. Notice the gate didn't run, and widen the filter or move all release config under one directory.",
            },
          ],
          assignment: {
            title: "Wire CI evals and canary into the capstone",
            brief:
              "Add the golden dataset, graders and PR eval Action to the capstone, plus percentage-based traffic splitting with automated rollback.",
            steps: [
              "Add the eval workflow so prompt or config changes post a diff and can block merge",
              "Add a traffic-split config per route with candidate and incumbent targets",
              "Run a canary end to end and trigger a rollback with a deliberate regression",
              "Record the drill as a short timeline in docs",
              "Merge with links to the blocked PR and the rollback timeline",
            ],
            standout:
              "Showing evals and canaries in the same repo proves you can run a full change-management loop for AI, not just pieces of it.",
          },
        },
        {
          title: "Day 88 · Chaos & security audit",
          summary:
            "Claims about resilience only count once they've been tested. Inject the failures you designed for and check the platform does what the design says, then audit it the way an attacker or security reviewer would.\n\nStudy fail-open versus fail-closed choices for each dependency, how to inject faults safely, and what a basic security review of an LLM gateway covers.",
          items: [
            {
              t: "Redis outage",
              d: "Decide per feature: rate limits might fail open (with local fallback limits) to keep service up, budgets might fail closed for high-cost tenants, caches fail open (just miss). Test each and document the guarantee.",
            },
            {
              t: "Upstream 429 storm",
              d: "Throttle the primary backend and verify backoff, breakers and failover behave as designed, with no retry amplification.",
            },
            {
              t: "Malformed SSE",
              d: "Have a mock backend send broken chunks, missing done events or truncated JSON. The gateway should close the stream cleanly with an error event and record the failure.",
            },
            {
              t: "Key-leak prevention",
              d: "Search logs, traces, error bodies and response headers for provider keys and virtual keys; check secrets come from Secrets Manager and that provider keys never reach clients.",
            },
            {
              t: "Lab: resilience report",
              d: "Run the four scenarios, record behaviour and recovery times, and document the resilience guarantees with an incident runbook for each.",
            },
            {
              t: "Break-fix: unexpected fail-open",
              d: "Find one dependency whose real failure behaviour differs from the design doc. Fix whichever is wrong, the code or the doc.",
            },
          ],
          assignment: {
            title: "Write the resilience guarantees doc from chaos runs",
            brief:
              "Run Redis outage, 429 storm, malformed SSE and key-leak tests against the capstone, then write a resilience guarantees page backed by the results.",
            steps: [
              "Test Redis down under both fail-open and fail-closed policies and record what users see",
              "Run an upstream 429 storm and malformed SSE chunks and record success rate and error handling",
              "Scan logs, traces and error bodies for keys and PII after the runs",
              "Write runbooks for the three most likely incidents",
              "Merge a RESILIENCE.md listing each guarantee, the test that proves it and its result",
            ],
            standout:
              "A guarantees page where every claim links to a test is rare and makes your capstone credible to senior reviewers.",
          },
        },
        {
          title: "Day 89 · Engineering guide & demo",
          summary:
            "A platform nobody can run is not a portfolio piece. A reviewer should go from clone to working dashboards in about ten minutes, with traffic flowing and a clear story of what they're looking at.\n\nStudy how to package a multi-service system with Docker Compose for local use and Terraform for AWS, generate realistic traffic, and write a guide that leads with numbers.",
          items: [
            {
              t: "One-command launch",
              d: "Docker Compose for the gateway, Redis, vector store, trace backend, Grafana and a mock or small local model; Terraform for the AWS version. Provide make up and make down.",
            },
            {
              t: "Synthetic traffic generator",
              d: "A script that sends a realistic mix of tenants, routes, repeats, aborts and adversarial prompts, so dashboards and caches show meaningful numbers within minutes.",
            },
            {
              t: "Pre-built dashboards",
              d: "Ship Grafana dashboards and Langfuse or Phoenix project setup as code, so nothing needs clicking after launch.",
            },
            {
              t: "Guide structure",
              d: "Lead with results (overhead, savings, failover time, eval scores), then architecture, then how to run it, then the decisions and trade-offs, then known limits.",
            },
            {
              t: "Lab: ten-minute launch",
              d: "Have someone else (or a fresh machine) launch the whole platform locally or on AWS from the README in ten minutes, and fix every step they stumble on.",
            },
            {
              t: "Break-fix: clean-room failure",
              d: "Run the launch with no cached images and no local env files. Fix any hidden dependency on your machine.",
            },
          ],
          assignment: {
            title: "Make the capstone launch in ten minutes for a stranger",
            brief:
              "Package the capstone as a one-command Docker Compose demo with synthetic traffic and prebuilt dashboards, and test it with someone who has never seen it.",
            steps: [
              "Write a compose file with gateway, Redis, mock and real backends, tracing, ledger and Grafana",
              "Add a traffic generator that exercises caching, limits, failover and guardrails",
              "Write a demo script: what to run and what to look at in each dashboard",
              "Ask a friend to follow the README cold and time them, fixing every point where they get stuck",
              "Publish a short demo video and pin the repo",
            ],
            standout:
              "A demo a stranger can run in ten minutes gets reviewed; one that needs a call to explain usually does not.",
          },
        },
        {
          title: "Day 90 · Review & skill-gap calibration",
          summary:
            "Three months in, check your skills against what the market actually asks for, not against the plan. Senior AI infrastructure and LLMOps roles list specific tools and scale expectations, and the gaps you find decide what Month 4 should emphasise.\n\nStudy ten to fifteen real job descriptions, map their requirements to evidence in your repos, and pick the three gaps most worth closing in Days 91–100.",
          items: [
            {
              t: "Collect job descriptions",
              d: "Gather 10–15 current postings for AI infrastructure, LLMOps and ML platform roles at companies you'd target. Extract every skill and tool they list.",
            },
            {
              t: "Evidence matrix",
              d: "For each requirement, link the repo, lab or write-up that proves it, or mark it as a gap. Be strict: having read about it is not evidence.",
            },
            {
              t: "Pick three gaps",
              d: "Choose the gaps that appear most often and that Month 4 can close, likely around Kubernetes, GPU autoscaling and GitOps at scale. Write a concrete deliverable for each.",
            },
            {
              t: "Lab: gap list",
              d: "Commit the evidence matrix and a list of the top three Kubernetes or scale gaps, each with the Days 91–100 lab that will close it.",
            },
            {
              t: "Break-fix: tear down",
              d: "Tear down every AWS resource from the month, check Cost Explorer and the console for anything left running, and confirm the idle run rate is zero.",
            },
          ],
          assignment: {
            title: "Map your capstone against ten real job descriptions",
            brief:
              "Collect ten senior AI infrastructure or LLMOps job descriptions, map each requirement to proof in your repos, and plan Days 91 to 100 around the gaps.",
            steps: [
              "Copy the requirements from ten current postings into one sheet",
              "Mark each requirement as proven (link to code or write-up), partly proven or missing",
              "Rank the missing items by how often they appear and how fast you can close them",
              "Turn the top three gaps into concrete tasks for Days 91 to 100",
              "Publish a short skills matrix in your portfolio README linking each skill to its proof",
            ],
            standout:
              "A skills matrix that links every claim to code lets a hiring manager verify you in minutes instead of taking your word for it.",
          },
        },
      ],
      mentalModels: [
        "A platform is proven by its failure tests, not its feature list.",
        "Decide fail-open or fail-closed per dependency in the design, then test that the code agrees.",
        "If a reviewer can't run it in ten minutes, it doesn't count as a portfolio piece.",
      ],
      exercises: [
        {
          title: "Control plane architecture defence",
          d: "Present the capstone as if to a staff engineer who wants to find its weaknesses.",
          steps: [
            "Give a ten-minute walkthrough of the architecture and the numbers",
            "Answer: what happens when Redis, the guardrail service or Bedrock is down?",
            "Answer: how do you know a prompt change didn't make answers worse?",
            "Answer: how is each tenant billed, and how accurate is it?",
            "Record the questions you couldn't answer well and fix the design or the docs",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Amazon Bedrock Converse API",
          url: "https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html",
          free: true,
        },
        {
          kind: "docs",
          title: "Amazon Bedrock cross-Region inference",
          url: "https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html",
          free: true,
        },
        {
          kind: "book",
          title: "The Site Reliability Workbook: Alerting on SLOs",
          url: "https://sre.google/workbook/alerting-on-slos/",
          free: true,
          note: "Burn-rate alerting for the control plane's latency and availability SLOs",
        },
        {
          kind: "docs",
          title: "Toxiproxy",
          url: "https://github.com/Shopify/toxiproxy",
          free: true,
          note: "Inject latency, timeouts and connection drops for the chaos tests",
        },
        {
          kind: "docs",
          title: "Grafana k6 documentation",
          url: "https://grafana.com/docs/k6/latest/",
          free: true,
        },
      ],
    },
  ],
};
