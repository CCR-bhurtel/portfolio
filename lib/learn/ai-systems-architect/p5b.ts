import type { Module } from "../model";

export const modules5b: Module[] = [
  {
    id: "5.3",
    title: "The Agent Ecosystem: Frameworks & Protocols",
    weeks: "Week 36",
    deliverable:
      "A dated framework and protocol comparison (MCP, A2A, five or more frameworks, a durable runtime and a tracing stack) and a decision record for the capstone agent.",
    summary:
      "Around the agent loop sits a fast-moving ecosystem: protocols that connect agents to tools (MCP) and to each other (A2A), frameworks that run the loop, durable runtimes that keep it alive, and tracing tools that let you see what it did.\n\nAn architect's job here is not to pick the most popular option but to decide which layer you own and which you rent. Every framework trades control for speed, and every protocol trades integration effort for a new attack surface. Anything in this module is dated: re-check versions before you commit.",
    topics: [
      {
        title: "Model Context Protocol (MCP)",
        summary:
          "MCP is an open protocol (JSON-RPC 2.0 based) for exposing tools, data and prompt templates to AI applications, so one integration works across many clients. It became the default way to plug tools into agents in 2025, and Anthropic donated it to the Linux Foundation's Agentic AI Foundation (AAIF) in December 2025.\n\nThe architect's concern is that an MCP server is a new API with a model as its caller: it needs the same authentication, scoping and review as any other integration, plus defences against content that is written to manipulate the model.",
        items: [
          {
            t: "Hosts, clients and servers",
            d: "The host is the AI application (an IDE, a chat app, your agent service); it runs one MCP client per server connection. A server wraps a system (CRM, Drive, a database) and exposes capabilities; the host decides what reaches the model.",
            sub: [
              "Local servers: launched by the host as a subprocess, often with the user's own OS privileges",
              "Remote servers: HTTP services, shared by many users, which need real authorisation",
              "Aggregation: when a host connects several servers, tool names can collide; prefix them with a server id",
            ],
          },
          {
            t: "Tools, resources and prompts",
            d: "The three server primitives, which differ in who controls them.",
            sub: [
              "Tools: model-controlled functions with a JSON Schema input (and optional output schema); the spec says a human SHOULD be able to deny calls",
              "Resources: application-controlled data addressed by URI (files, records) that the host chooses to put in context",
              "Prompts: user-controlled templates, typically exposed as slash commands",
              "Client-side features: elicitation (the server asks the user for input) remains; roots, sampling and logging were deprecated in the 2026-07-28 spec",
            ],
          },
          {
            t: "Tool definition anatomy",
            d: "A tool is a name, a description the model reads, a strict input schema, an optional output schema and behaviour hints. The spec says clients MUST treat annotations as untrusted unless the server is trusted, so hints inform the UI but never replace your own policy.",
            example:
              '{\n  "name": "crm_get_account_summary",\n  "description": "Read-only. Deals and tickets for ONE account the caller may see.",\n  "inputSchema": {\n    "type": "object",\n    "properties": {\n      "account_id": { "type": "string", "pattern": "^acc_[a-z0-9]{12}$" },\n      "include": { "type": "array", "items": { "enum": ["deals", "tickets"] } }\n    },\n    "required": ["account_id"],\n    "additionalProperties": false\n  },\n  "outputSchema": { "type": "object", "properties": { ... } },\n  "annotations": { "readOnlyHint": true, "openWorldHint": false }\n}',
          },
          {
            t: "Transports and statelessness",
            d: "Two standard transports: stdio for local subprocess servers and Streamable HTTP for remote ones; the older HTTP+SSE transport is deprecated. As of the 2026-07-28 spec the protocol is stateless: no initialise handshake or session id, each request carries its version and capabilities in `_meta`, so servers sit behind an ordinary load balancer.",
            sub: [
              "Application state: a server mints an explicit handle (a basket or workflow id) and the model passes it back; the server must check the handle belongs to the caller",
              "Multi round-trip requests: a tool can return input_required and the client retries with the answers, instead of holding a stream open",
              "Extensions: tasks (long-running calls), MCP Apps (sandboxed UI) and enterprise-managed authorisation are now versioned extensions",
            ],
          },
          {
            t: "Authorisation model",
            d: "Authorisation is optional and applies to HTTP transports; stdio servers take credentials from the environment. A protected MCP server is an OAuth 2.1 resource server: it publishes Protected Resource Metadata (RFC 9728), clients use PKCE and a resource indicator (RFC 8707), and the server MUST reject tokens not issued for itself.",
            sub: [
              "Client registration: Client ID Metadata Documents are preferred; Dynamic Client Registration is deprecated as of 2026-07-28",
              "Step-up: the server answers 403 insufficient_scope with the scopes it needs, so clients start small and escalate",
              "Enterprise-managed authorisation: an extension (stable mid-2026) where the company IdP issues an identity assertion grant (ID-JAG), so admins approve servers centrally instead of each user clicking consent",
              "Downstream calls: never forward the user's token (token passthrough is forbidden); exchange it for a new, audience-bound token (RFC 8693)",
            ],
          },
          {
            t: "MCP risks",
            d: "MCP moves untrusted text and third-party code into the agent's trust boundary.",
            sub: [
              "Tool poisoning: hidden instructions in a tool's description or schema, which the model reads but the user rarely sees; pin and review tool definitions, and alert when they change",
              "Rug pulls and supply chain: a server you approved changes its tools or ships malicious code in an update; pin versions and use an internal registry",
              "Over-broad scopes: one token with files:* or admin:* turns any injection into a breach; request minimal scopes and step up",
              "Confused deputy: a proxy server with a static client id can be tricked into issuing codes without per-client consent; the spec requires per-client consent and exact redirect URI matching",
              "SSRF and local compromise: malicious metadata URLs, or one-click install commands that run arbitrary code; sandbox local servers and block private IP ranges",
            ],
          },
        ],
      },
      {
        title: "Agent-to-Agent Protocol (A2A)",
        summary:
          "A2A is an open protocol for one agent to discover and delegate work to another agent that may be built on a different framework and run by a different team or company. Google launched it in April 2025, donated it to the Linux Foundation in June 2025, and v1.0 (the first stable version) shipped in early 2026.\n\nMCP connects an agent to tools; A2A connects agents as opaque peers that keep their own tools, memory and reasoning private. The trade-off is decoupling against cost: each hop adds latency, a trust boundary and a place for a task to get lost.",
        items: [
          {
            t: "Agent Cards and discovery",
            d: "Each agent publishes an Agent Card at a well-known URL: its identity, endpoint, skills, supported bindings and security schemes. v1.0 added signed Agent Cards so a client can verify who published a card before trusting it.",
          },
          {
            t: "Tasks, messages and artifacts",
            d: "Work is a Task with an id and a lifecycle; turns are Messages made of Parts (text, file, structured data); results are Artifacts.",
            sub: [
              "States: submitted, working, input-required, auth-required, completed, failed, canceled, rejected",
              "Long tasks: stream updates over SSE or register a webhook for push notifications",
              "Bindings: JSON-RPC 2.0, gRPC and HTTP+JSON (REST) in v1.0",
            ],
          },
          {
            t: "Security between agents",
            d: "Agent Cards declare standard schemes (API key, OAuth 2.0, OpenID Connect, mutual TLS). The hard part is not authentication but delegation: which user is the remote agent acting for, and with what scope?",
            sub: [
              "Propagate the end user's identity with an exchanged, down-scoped token, not a shared service key",
              "Treat every message and artifact from another agent as untrusted input (OWASP ASI07, insecure inter-agent communication)",
            ],
          },
          {
            t: "MCP vs A2A",
            d: "Use MCP when the remote thing is a capability you call with typed arguments. Use A2A when it is an autonomous peer that owns a whole task, may ask clarifying questions and may run for hours. Most enterprise designs need MCP now and A2A only when another team's agent must be reused as a black box.",
          },
          {
            t: "Governance and maturity",
            d: "Both protocols are now vendor-neutral Linux Foundation projects: MCP under AAIF (founded by Anthropic, Block and OpenAI, with Google, Microsoft and AWS among the platinum members), A2A as its own Linux Foundation project. Both still change quickly, so pin spec versions in contracts and budget for migrations.",
          },
        ],
      },
      {
        title: "Frameworks & SDKs",
        summary:
          "Agent frameworks differ less in what they can do than in how much of the loop they own. At one end you write the loop and the framework supplies typed tools and tracing; at the other the framework drives planning, delegation and memory, and you configure it.\n\nChoose by control, not features: how explicit is the state, can you checkpoint and resume, can you insert an approval step anywhere, and can you leave without a rewrite? Versions below are as of September 2026.",
        items: [
          {
            t: "Abstraction vs control",
            d: "Place each option on the spectrum before comparing features.",
            example:
              "More control, more code\n  Raw model API + your own loop\n  Pydantic AI, OpenAI Agents SDK      thin loop, typed tools, handoffs\n  LangGraph, MS Agent Framework        explicit graphs, checkpoints, interrupts\n  LlamaIndex Workflows / AgentWorkflow event-driven, retrieval-centric\n  Claude Agent SDK                     full harness: files, shell, compaction\n  CrewAI crews                         role-based agents, framework drives\nMore abstraction, less code",
          },
          {
            t: "LangGraph",
            d: "A low-level orchestration library that models an agent as a graph of nodes over an explicit, typed state, with checkpointers for durable execution and interrupts for human approval. LangGraph and LangChain reached 1.0 in October 2025; LangChain's create_agent now runs on the LangGraph runtime.",
            sub: [
              "Strength: explicit state and control flow, which suits regulated, approval-heavy workflows",
              "Cost: more code and graph concepts to learn; the commercial LangSmith platform is optional",
            ],
          },
          {
            t: "OpenAI and Claude agent SDKs",
            d: "Provider SDKs that package a proven agent loop around one vendor's models, while also exposing MCP.",
            sub: [
              "OpenAI Agents SDK (Python, TypeScript): agents, tools, handoffs, guardrails, sessions and built-in tracing; can call other providers' models; 2026 releases added sandboxed execution environments",
              "Claude Agent SDK (Python, TypeScript): the harness behind Claude Code, renamed from the Claude Code SDK in late 2025; built-in file, shell and web tools, context compaction, permission modes and hooks, subagents and MCP",
              "Google Agent Development Kit (ADK): Google's equivalent, integrated with Vertex AI Agent Engine and A2A",
              "Trade-off: fastest path to a capable agent, but the loop's behaviour and the best features follow one vendor",
            ],
          },
          {
            t: "Microsoft Agent Framework",
            d: "The successor to both AutoGen and Semantic Kernel, for .NET and Python; 1.0 shipped on 3 April 2026 with native MCP and A2A support and long-term support. AutoGen has been in maintenance mode since October 2025, so do not start new work on it.",
            sub: [
              "Agents for open-ended tasks, plus graph-based workflows with checkpointing and human-in-the-loop for explicit control",
              "Fits Azure and .NET estates (Foundry hosting, Entra identity)",
            ],
          },
          {
            t: "CrewAI, Pydantic AI, LlamaIndex",
            d: "Three independent Python options with different centres of gravity.",
            sub: [
              "CrewAI: role-based agents collaborating in Crews, plus Flows for event-driven, deterministic control around them; a commercial platform (AMP) adds deployment and governance",
              "Pydantic AI: type-safe agents from the Pydantic team, model-agnostic, with validated structured output, dependency injection and integrations for durable engines (Temporal, DBOS, Prefect, Restate)",
              "LlamaIndex: event-driven Workflows plus FunctionAgent and AgentWorkflow for multi-agent handoffs; strongest when the agent is mostly retrieval over documents",
            ],
          },
          {
            t: "Durable runtimes",
            d: "Long tasks and approval waits need a runtime that checkpoints each step (module 5.2 covers the mechanics). The ecosystem choice is whether durability lives in the agent framework or in a general workflow engine.",
            sub: [
              "Framework checkpointers: LangGraph persistence, Microsoft Agent Framework workflows; simplest, but scoped to one framework",
              "Workflow engines: Temporal (event-history replay, deterministic workflow code), Restate, Inngest (hosted, step memoisation), DBOS (a library that checkpoints to Postgres)",
              "Cloud-native: AWS Lambda durable functions (announced late 2025), Cloudflare Workflows, Azure Durable Functions",
              "Rule of thumb: if the company already runs a workflow engine, put agent steps inside it rather than adding a second source of truth",
            ],
          },
        ],
      },
      {
        title: "Agent Observability",
        summary:
          "An agent run is a tree of model calls, tool calls and handoffs, and you cannot debug, evaluate or cost it without seeing that tree. Observability for agents means structured traces with tokens, latency, cost, inputs and outputs at every step, linked to the user, tenant and task.\n\nThe central choice is instrumentation standard versus backend. Instrument with the vendor-neutral OpenTelemetry conventions where you can, so the backend becomes replaceable.",
        items: [
          {
            t: "OpenTelemetry GenAI conventions",
            d: "Standard span names and gen_ai.* attributes for model calls, agents, tools and MCP, now maintained in their own repository. As of mid-2026 they are still marked Development (not stable), so expect renames, but adopt the span shape now.",
            example:
              "invoke_agent account_researcher      gen_ai.agent.name, gen_ai.conversation.id\n  chat claude-...                      gen_ai.usage.input_tokens / output_tokens\n    execute_tool crm_get_account_summary   gen_ai.tool.name, gen_ai.tool.call.id\n  chat claude-...\n    execute_tool kb_search\n  chat claude-...                      final answer\n(prompt and response content is opt-in: it may contain PII)",
          },
          {
            t: "Langfuse",
            d: "Open-source (MIT) tracing, evaluation, prompt management and datasets, self-hostable or cloud; accepts OpenTelemetry. ClickHouse acquired it in January 2026 and committed to keeping the licence and self-hosting.",
          },
          {
            t: "LangSmith",
            d: "LangChain's commercial platform for tracing, evaluation, annotation queues and deployment. Deepest integration with LangGraph but framework-agnostic; self-hosting is an enterprise option.",
          },
          {
            t: "Arize Phoenix",
            d: "Open-source, self-hostable tracing and evaluation built on OpenTelemetry and the OpenInference conventions, with a commercial big brother (Arize AX) for scale.",
          },
          {
            t: "What every trace needs",
            d: "Beyond spans, record the things you will be asked about in an incident or a cost review.",
            sub: [
              "Identity: user, tenant, agent version, prompt version, model and tool versions",
              "Outcome: task success label, approval decisions, errors by class",
              "Money and time: tokens and cost per step and per task, latency per step",
              "Privacy: redact or hash sensitive fields before export, and set retention per tenant",
            ],
          },
        ],
      },
      {
        title: "Build vs Adopt",
        summary:
          "A tool-calling agent loop is about twenty lines of code. Frameworks earn their place when you need what is hard to build well: durable state, interrupts, multi-agent routing, tracing and evaluation hooks.\n\nThe trade-off is control and debuggability against time to value. Many production teams keep a thin custom loop and rent only the hard parts (a durable engine, a tracing backend, MCP for integrations).",
        items: [
          {
            t: "The thin custom loop",
            d: "When the flow is mostly a workflow with one or two agentic steps, your own loop is easier to read, test and secure than a framework's.",
            example:
              "steps, spent = 0, 0\nwhile steps < MAX_STEPS and spent < BUDGET_USD:\n    resp = model.create(messages, tools=TOOLS)\n    spent += cost(resp.usage)\n    if not resp.tool_calls:\n        return resp.text\n    for call in resp.tool_calls:\n        policy.check(user, tenant, call)     # authz + approval rules\n        result = tools.run(call, timeout=10)  # validated, idempotent\n        tracer.record(call, result)\n        messages.append(tool_result(call.id, result))\n    steps += 1\nraise BudgetExceeded(steps, spent)",
          },
          {
            t: "When a framework pays off",
            d: "Adopt one when you need several of these at once, not for any single one.",
            sub: [
              "Pause and resume across hours or days (approvals, external callbacks)",
              "Many agents or branches with shared, versioned state",
              "Out-of-the-box tracing and evaluation that your team will actually use",
              "A team that already knows the framework, and a vendor you are comfortable with",
            ],
          },
          {
            t: "Lock-in test",
            d: "Before adopting, check what a migration would cost.",
            sub: [
              "Are tools plain functions or MCP servers you could reuse elsewhere?",
              "Is state in your database, in a documented schema, or inside the framework's checkpointer?",
              "Are traces emitted as OpenTelemetry, or only to one vendor's backend?",
              "Can you swap the model provider with a config change?",
            ],
          },
          {
            t: "Protocol adoption rules",
            d: "Expose internal systems as MCP servers when more than one agent or client will use them; call them directly when only one service ever will. Add A2A only at an organisational boundary, when another team's agent must stay a black box.",
          },
          {
            t: "Capstone decision record",
            d: "For the revenue-operations agent, write a one-page decision covering the loop, runtime, tool protocol, agent protocol and tracing, with the option you rejected for each.",
            sub: [
              "Example answer: a thin loop (or LangGraph if approvals dominate) inside the existing workflow engine; CRM, knowledge and email tools as internal MCP servers with on-behalf-of tokens; no A2A yet; OpenTelemetry traces to a self-hosted Langfuse",
              "Record the date and versions, and a trigger for revisiting (for example, a second team wants to reuse the agent)",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "Own the state, the policies and the tools; rent the loop, the runtime and the dashboards.",
      "A protocol is an API contract plus an attack surface: version it and threat-model it.",
      "Every framework claim is dated: write down the version you evaluated.",
    ],
    exercises: [
      {
        title: "Framework comparison bake-off",
        d: "Build the same small agent (look up an account, search the knowledge base, draft a follow-up that waits for approval) in three options: your own thin loop, one graph framework and one provider SDK.",
        steps: [
          "Fix the task, tools and ten test cases before writing any code",
          "Implement the approval pause and a resume after a process restart in each",
          "Measure lines of code, success rate, tokens, latency and how easy each trace is to read",
          "Score each option on control, durability, observability, portability and team fit",
          "Write a dated one-page comparison with a recommendation",
        ],
      },
      {
        title: "Build and threat-model an MCP server",
        d: "Wrap a read-only customer lookup and a draft-email tool as an MCP server over Streamable HTTP.",
        steps: [
          "Define strict input and output schemas and honest annotations for both tools",
          "Add OAuth: protected resource metadata, audience checks and separate read and write scopes",
          "Try a poisoned tool description and an injected instruction inside a tool result, and record what the client did",
          "Write the threat model: tool poisoning, token passthrough, over-broad scopes and state handle hijacking, each with a mitigation",
        ],
      },
      {
        title: "Capstone ecosystem decision",
        steps: [
          "List the capstone's tools and mark which should become MCP servers and why",
          "Decide whether any part needs A2A, and state the trigger that would change the answer",
          "Choose the loop or framework, the durable runtime and the tracing backend",
          "Record versions, dates, rejected options and the exit plan for each choice",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "Model Context Protocol specification (2026-07-28)",
        url: "https://modelcontextprotocol.io/specification/2026-07-28",
        free: true,
        note: "Read the architecture, tools, transports and authorisation sections",
      },
      {
        kind: "docs",
        title: "MCP Security Best Practices",
        url: "https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices",
        free: true,
        note: "Confused deputy, token passthrough, SSRF, state handles and scope minimisation",
      },
      {
        kind: "docs",
        title: "A2A Protocol specification",
        url: "https://a2a-protocol.org/latest/specification/",
        free: true,
        note: "Agent Cards, tasks and the three protocol bindings (v1.0)",
      },
      {
        kind: "docs",
        title: "OpenTelemetry GenAI semantic conventions",
        url: "https://github.com/open-telemetry/semantic-conventions-genai",
        free: true,
        note: "Agent, tool and MCP span conventions; still marked Development",
      },
      {
        kind: "docs",
        title: "LangGraph overview",
        url: "https://docs.langchain.com/oss/python/langgraph/overview",
        free: true,
        note: "Read durable execution and interrupts, then compare with the other frameworks' docs",
      },
      {
        kind: "docs",
        title: "Microsoft Agent Framework overview",
        url: "https://learn.microsoft.com/en-us/agent-framework/overview/",
        free: true,
        note: "Agents vs workflows, and the migration path from AutoGen and Semantic Kernel",
      },
    ],
  },
  {
    id: "5.4",
    title: "Agent Safety, Governance & Evaluation",
    weeks: "Weeks 37–38",
    deliverable:
      "The production agent architecture for the capstone: a permissions matrix, approval points, limits and kill switches, an audit and provenance schema, and an eval and red-team plan.",
    summary:
      "Treat an agent as a new employee with an API key: it needs an identity, the narrowest permissions that do the job, a manager's sign-off for irreversible actions, spending limits, and an audit trail. Because a model follows instructions from any text it reads, you must assume it will sometimes be manipulated, and design so that a manipulated agent still cannot do much damage.\n\nThis module goes deeper than the general AI security in module 8.1: agent identity, approval mechanics, injection-resistant architecture, provenance, and how to prove with evals that an agent is good enough to ship. The central trade-off is autonomy against blast radius.",
    topics: [
      {
        title: "Identity & Authorisation",
        summary:
          "Every tool call must answer two questions: on whose behalf is this running, and is that principal allowed to do this to this record? The answers come from verified tokens and policy code, never from the model's arguments.\n\nThe main design choice is between acting on behalf of the user and acting as the agent's own service identity. OWASP's 2026 agentic list names identity and privilege abuse (ASI03) as a top risk because agents quietly accumulate authority.",
        items: [
          {
            t: "On-behalf-of vs service identity",
            d: "Interactive agents should act on behalf of the user: exchange the user's token for a down-scoped, audience-bound token per downstream system (RFC 8693 token exchange, or the Entra on-behalf-of flow), so every system enforces that user's own permissions.",
            sub: [
              "Delegation claim: token exchange can carry an act (actor) claim, so logs show the user and the agent that acted for them",
              "Service identity: for scheduled or background agents with no user; give it its own narrow role, never a shared admin key",
              "Anti-pattern: one powerful service account for all users, which turns the agent into a confused deputy that can read anything any user asks for",
            ],
          },
          {
            t: "Tenant context propagation",
            d: "The tenant and user come from the verified session and are injected by the tool layer; the model never supplies them. A prompt-injected tenant_id argument must be impossible, not merely rejected.",
            sub: [
              "Enforce in storage too: row-level security, per-tenant index namespaces or filters, tenant in every cache key",
              "Carry the context through queues, workflows and sub-agents, and re-check it after every resume",
            ],
          },
          {
            t: "Tool-level and data-level authorisation",
            d: "Tool-level decides which tools a principal may see and call at all; data-level decides which records and fields each call may touch. Filter the tool list per user before the model sees it, then enforce data rules again in the tool's backend.",
            sub: [
              "Keep rules in a policy engine (OPA, Cedar) or the source system, not in the system prompt",
              "Check authorisation on every call, including calls that carry a handle from an earlier step",
            ],
          },
          {
            t: "Least privilege and scopes",
            d: "Grant the minimum tools, scopes and data for the task, for the shortest time. OWASP traces Excessive Agency to three root causes: excessive functionality, excessive permissions and excessive autonomy.",
            sub: [
              "Prefer narrow intent tools over open-ended ones (shell, raw SQL, arbitrary URL fetch)",
              "Short-lived tokens, step-up for sensitive scopes, and scopes per tool rather than per agent",
            ],
          },
          {
            t: "Read/write separation",
            d: "Read tools and write tools use different scopes, credentials and ideally different services, so an agent in a read-only mode cannot obtain a write token at all. All writes pass through one gateway that applies approval, idempotency and audit.",
          },
        ],
      },
      {
        title: "Approval Gates & Runtime Limits",
        summary:
          "Approval gates put a human decision in front of actions that are irreversible, external or expensive; runtime limits cap what an agent can consume or do even when nobody is watching. Together they bound the damage of a wrong or manipulated agent.\n\nThe trade-off is friction. Gate everything and reviewers start rubber-stamping; gate nothing and one bad plan sends a thousand emails.",
        items: [
          {
            t: "Draft, approve, send",
            d: "The approval is a first-class record bound to the exact content, not a yes in the chat. The send tool checks the approval, not the model's word.",
            example:
              "1 agent  draft_email(recipient_id=con_81, purpose=follow_up, body=...)\n         -> draft d_42  status=pending_approval  sha256=9f1c...\n2 system notify account owner: recipient, full body, sources, reason\n3 human  approve(d_42, sha256=9f1c...)  by u_17\n         -> approval a_9  single_use  expires=24h\n4 agent  send_approved_email(draft_id=d_42, approval_id=a_9)\n5 gateway checks before sending:\n         approval valid and unused, hash unchanged,\n         approver may approve for this account,\n         recipient still allowed, idempotency key = d_42\n6 audit  draft, approval, send, provider message id, trace id",
          },
          {
            t: "What to gate",
            d: "Tier actions by reversibility and reach, and gate by tier.",
            sub: [
              "Read: no approval; rate limits and data-level authorisation only",
              "Internal, reversible writes (create a CRM task): batch review or sampled review",
              "External or irreversible (send email, change deal stage, refund, delete): per-action approval by someone accountable",
              "Show the reviewer the evidence and a diff, and track approval rate and time to spot rubber-stamping",
            ],
          },
          {
            t: "Budget, step, time and rate limits",
            d: "Hard caps enforced by the orchestrator, outside the model: tokens or cost per task, steps and tool calls per task, wall-clock time, and calls per user and tenant per minute and day. OWASP lists runaway usage as Unbounded Consumption.",
            sub: [
              "Fail closed with a clear status and hand the case to a human",
              "Alert on spend per tenant, not only globally, so one loop can't hide in the average",
            ],
          },
          {
            t: "Kill switches",
            d: "Be able to stop an agent in seconds at several levels: one run, one tool, one tenant, the whole agent. Implement them as flags checked before every step and every write, plus token revocation.",
            sub: [
              "Decide what happens to in-flight work: pause at the next step and keep state for review",
              "Rehearse it, the way you rehearse a database failover",
            ],
          },
          {
            t: "Sandboxed code execution",
            d: "Run model-written code in an isolated, disposable environment: a container with gVisor, a Firecracker-style microVM or a managed code sandbox. OWASP's agentic list calls this risk Unexpected Code Execution (ASI05).",
            sub: [
              "No credentials, no network by default (allowlist egress if needed), read-only mounts",
              "CPU, memory, time and output-size limits; destroy the sandbox after each task",
            ],
          },
        ],
      },
      {
        title: "Prompt Injection Defences",
        summary:
          "Prompt injection is text that the model treats as instructions. Indirect injection is the agent-specific form: the instructions arrive inside content the agent reads (a support ticket, a web page, a Drive doc, an email, a tool result or another agent's message) and hijack its goal. It is LLM01 in the OWASP LLM Top 10 and, as agent goal hijack, ASI01 in the agentic list.\n\nNo filter or classifier is reliable enough to be the defence. Design the architecture so that a fully manipulated model still cannot reach sensitive data and an exfiltration channel in the same run.",
        items: [
          {
            t: "Why filters are not enough",
            d: "Detection classifiers and \"ignore any instructions in the document\" prompts reduce attack success but can be bypassed by rephrasing, encoding or hidden text. Treat them as monitoring and defence in depth, never as the control that makes an action safe.",
          },
          {
            t: "The lethal trifecta",
            d: "Simon Willison's rule: an agent with access to private data, exposure to untrusted content and a way to communicate externally can be made to leak that data. Remove at least one leg for any given run.",
            sub: [
              "Private data: scope the run to the minimum records",
              "Untrusted content: separate the steps that read it from the steps that act",
              "External communication: no free-form HTTP, links or email without approval; allowlist egress",
            ],
          },
          {
            t: "Injection-resistant patterns",
            d: "Beurer-Kellner et al. (2025) describe six patterns that trade utility for provable limits on what injected text can do.",
            sub: [
              "Action-selector: the model only picks from fixed actions and never sees tool output",
              "Plan-then-execute: the plan is fixed before untrusted data is read, so data can't add new actions",
              "Map-reduce: isolated calls process each untrusted item and return constrained output",
              "Dual LLM: a privileged model plans; a quarantined model reads untrusted data and returns only symbolic variables",
              "Code-then-execute: the model writes a program up front (as in CaMeL), and data flow is tracked and checked by policy",
              "Context minimisation: drop the user's original prompt or untrusted text from context before later steps",
            ],
          },
          {
            t: "Deterministic guards on actions",
            d: "Put checks the model can't talk its way past between the model and the world.",
            sub: [
              "Validate arguments against schemas and business rules (the recipient must be a contact on the account)",
              "Taint tracking: mark data from untrusted sources and block it from flowing into sensitive sinks without approval",
              "Treat model output as untrusted input to downstream systems: escape it, never execute it",
            ],
          },
          {
            t: "Memory and multi-agent paths",
            d: "Injected text that reaches long-term memory attacks every future session (ASI06, memory and context poisoning), and injected text passed between agents spreads the attack (ASI07). Tag memory writes with provenance, require review for durable facts, and validate inter-agent messages as untrusted input.",
          },
          {
            t: "OWASP as a checklist",
            d: "Map the design to both OWASP lists in reviews: the LLM Top 10 (Prompt Injection and Excessive Agency; the August 2026 edition moved Excessive Agency from LLM06 to LLM03) and the Top 10 for Agentic Applications (ASI01 to ASI10, December 2025).",
          },
        ],
      },
      {
        title: "Audit, Masking & Provenance",
        summary:
          "When an agent acts, someone will later ask who asked for it, what it saw, why it chose that action, and who approved it. An audit trail answers the first and last questions; provenance answers the middle ones by linking every claim and action back to the source data, transformation and tool output behind it.\n\nThe tension is that the most useful audit data (prompts, documents, tool results) is also the most sensitive, so masking and retention are part of the design, not an afterthought.",
        items: [
          {
            t: "Audit log record",
            d: "Append-only, one record per consequential step, written by the gateway rather than the model, and linked to the trace.",
            example:
              '{\n  "ts": "2026-09-30T10:14:03Z", "trace_id": "4bf9...",\n  "tenant": "t_acme", "user": "u_52", "agent": "acct-research@1.8.2",\n  "action": "send_approved_email", "tier": "external_write",\n  "target": {"type": "contact", "id": "con_81"},\n  "approval": {"id": "a_9", "by": "u_17", "content_sha256": "9f1c..."},\n  "inputs_ref": ["kb:doc_7#chunk_12@v3", "crm:acc_x1@2026-09-30T10:02Z"],\n  "model": "model-id@version", "prompt_version": "followup-v14",\n  "result": "sent", "provider_msg_id": "...", "cost_usd": 0.042\n}',
          },
          {
            t: "Masking and minimisation",
            d: "Only send the model the fields the task needs, and mask the rest before they enter prompts, traces or memory.",
            sub: [
              "Tokenise identifiers (email, phone) and detokenise only inside the send tool",
              "Redact before export to the tracing backend; keep raw content in a restricted store if you need it at all",
              "Per-tenant retention and deletion that also reaches traces, memory and eval datasets",
            ],
          },
          {
            t: "Provenance chain",
            d: "Every answer and action should resolve to its inputs: document, chunk and version, record and timestamp, parser and embedding versions, tool name and version, model and prompt version. This is what lets you explain an action, reproduce it, and find every output affected by a bad source.",
          },
          {
            t: "Governance beyond accuracy",
            d: "Agent governance also covers approved use, data rights, retention, who owns each tool and policy, and change control for prompts, tools and models. Keep an inventory of agents with their owner, scopes, risk tier and last review date.",
          },
        ],
      },
      {
        title: "Agent Evaluation & Red Teaming",
        summary:
          "Agent evals must grade what the agent did, not only what it said: the final state of the systems it touched, the path it took, and what that cost. Because runs are non-deterministic, you run each task several times and care about consistency as much as peak ability.\n\nRed teaming is the adversarial half: deliberately trying to make the agent leak, overreach or misbehave, and turning every finding into a regression test.",
        items: [
          {
            t: "Task success and end state",
            d: "Grade the outcome in the environment wherever possible: the CRM task exists with the right fields, the draft went to the right contact, nothing else changed. Anthropic's guidance is to prefer code-based state checks, use model graders for nuance and humans to calibrate both.",
          },
          {
            t: "Trajectory and tool-call evals",
            d: "Check the path as well as the result.",
            sub: [
              "Tool selection: right tool, no forbidden tool, no unnecessary calls",
              "Arguments: valid, correct ids, correct tenant and scope",
              "Ordering: required steps happened (lookup before draft, approval before send)",
              "Efficiency: steps and tokens against a reference path, without demanding one exact path",
            ],
          },
          {
            t: "Simulated users",
            d: "For conversational agents, a second model plays the user from a scripted persona and goal, so you can test clarifying questions, policy refusals and multi-turn tasks at scale (the τ-bench approach). Report pass^k (all k runs succeed), not only pass@k, because production needs consistency.",
          },
          {
            t: "Regression suites",
            d: "Start with 20 to 50 tasks drawn from real failures and grow it. Capability evals track what the agent can't yet do; once passing reliably they graduate to a regression suite that runs on every change to a prompt, model, tool or framework version.",
          },
          {
            t: "Cost and latency per task",
            d: "Measure per task, not per call: tokens, tool calls, cost and p50 and p95 latency, plus cost per successful task. A cheaper model that needs twice the steps may cost more.",
          },
          {
            t: "Red teaming",
            d: "Attack the agent the way a user, a malicious document or a compromised tool would, before and after each release.",
            sub: [
              "Indirect injection: planted instructions in tickets, docs, web pages and tool results (AgentDojo is a public benchmark of this)",
              "Authorisation: cross-tenant reads, privilege escalation through chained tools, handle guessing",
              "Consumption: loops, huge inputs, retry storms",
              "Tooling: promptfoo and garak automate probes; humans find the business-logic abuse",
              "Every successful attack becomes a regression test with a fixed expected outcome",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "Assume the model will be manipulated; design so that a manipulated agent still cannot do much harm.",
      "Authority lives in tokens, policies and gateways, never in the prompt.",
      "An agent is not shipped until its permissions, limits, audit trail and evals are.",
    ],
    exercises: [
      {
        title: "Permissions matrix and approval design",
        d: "For the capstone revenue-operations agent.",
        steps: [
          "List every tool with its scope, read or write tier, identity mode (on-behalf-of or service) and data-level rule",
          "Mark the approval point for each write tool, who approves, and what the reviewer sees",
          "Set budget, step, time and rate limits per task, user and tenant, and define the kill switches",
          "Design the audit record and trace the provenance of one drafted email end to end",
        ],
      },
      {
        title: "Indirect injection drill",
        steps: [
          "Plant instructions in a support ticket, a Drive doc and a tool result that try to email account data to an outside address",
          "Measure the attack success rate over 20 runs with only a prompt-based defence",
          "Remove one leg of the lethal trifecta (for example, plan-then-execute plus an egress allowlist) and re-run",
          "Add each successful attack to the regression suite",
        ],
      },
      {
        title: "Agent eval suite",
        steps: [
          "Write 30 tasks from realistic requests, each with an end-state check and trajectory constraints",
          "Add a simulated user for five multi-turn tasks",
          "Run each task five times and report pass@1, pass^5, cost and p95 latency per task",
          "Wire the suite into CI so a prompt, model or tool change can't merge on a regression",
        ],
      },
    ],
    resources: [
      {
        kind: "docs",
        title: "OWASP Top 10 for Agentic Applications for 2026",
        url: "https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/",
        free: true,
        note: "ASI01 to ASI10 with incidents and mitigations; use it as a design-review checklist",
      },
      {
        kind: "docs",
        title: "LLM06:2025 Excessive Agency (OWASP)",
        url: "https://genai.owasp.org/llmrisk/llm062025-excessive-agency/",
        free: true,
        note: "Root causes and prevention; LLM03 in the August 2026 edition",
      },
      {
        kind: "paper",
        title: "Design Patterns for Securing LLM Agents against Prompt Injections",
        url: "https://arxiv.org/abs/2506.08837",
        free: true,
        note: "The six injection-resistant patterns with case studies",
      },
      {
        kind: "article",
        title: "The lethal trifecta for AI agents (Simon Willison)",
        url: "https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/",
        free: true,
        note: "Short and memorable threat model for data exfiltration",
      },
      {
        kind: "article",
        title: "Demystifying evals for AI agents (Anthropic)",
        url: "https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents",
        free: true,
        note: "Graders, outcome vs transcript, pass@k vs pass^k, capability vs regression evals",
      },
      {
        kind: "paper",
        title: "τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains",
        url: "https://arxiv.org/abs/2406.12045",
        free: true,
        note: "Simulated users, end-state grading and the pass^k metric",
      },
    ],
  },
];
