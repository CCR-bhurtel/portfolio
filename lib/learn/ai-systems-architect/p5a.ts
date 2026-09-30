import type { Module } from "../model";

export const modules5a: Module[] = [
  {
    id: "5.1",
    title: "Agent Patterns: Workflows to Multi-Agent",
    weeks: "Weeks 32–33",
    deliverable:
      "A pattern decision record for the account-research agent that states, step by step, whether it is a workflow, a single LLM call, an agent or multi-agent, and why.",
    summary:
      "An agent is an LLM that chooses its own next step: it reasons, calls tools, observes the results and continues until the goal is met. A workflow is the opposite: code fixes the path and LLMs fill in the steps. Between them sit a small set of named patterns, from prompt chaining to orchestrator-workers to multi-agent teams.\n\nThe central trade-off is autonomy against predictability. Each extra degree of freedom handles more open-ended tasks and adds cost, latency, evaluation effort and new ways to fail, so give each step of a system the least agency that does the job.",
    topics: [
      {
        title: "Choosing the Level of Agency",
        summary:
          "Agency is a per-step decision, not a property of the whole product. One feature can be a fixed workflow that calls a single LLM for extraction, hands one bounded sub-task to a tool-using agent and waits days for a human approval.\n\nStart with a workflow. Add an agent only where a dynamic decision adds value you can measure, and write down why.",
        items: [
          {
            t: "Deterministic workflow",
            d: "Code defines every step; LLM calls, if any, sit inside fixed slots. Use it when the steps are known; avoid it only when the task genuinely needs flexible planning.",
          },
          {
            t: "Single LLM call",
            d: "One prompt, one structured response: classify, extract, rewrite, summarise. The cheapest and most testable option; it stops being enough when the task needs several tools or state across steps.",
          },
          {
            t: "Tool-using single agent",
            d: "One model in a loop choosing among a small set of tools. Use it when dynamic tool choice helps and the task is bounded; avoid it when behaviour must be strictly deterministic or auditable step by step.",
          },
          {
            t: "Plan-and-execute",
            d: "The model writes a multi-step plan, then executes it, re-planning when results change the picture. Use it when a real multi-step plan is needed; avoid it when errors are costly and a fixed workflow would work.",
          },
          {
            t: "Multi-agent and long-running",
            d: "Two further options with their own costs.",
            sub: [
              "Multi-agent: use when there are real specialised roles or parallel work; avoid when one agent with tools would do",
              "Long-running workflow: use when there are approvals, retries, schedules or external dependencies; avoid when the task ends within one short request",
            ],
          },
          {
            t: "Pattern decision record",
            d: "For each step, record the pattern chosen, the reason, the rejected alternative and what would make you revisit it. It turns 'we used an agent' into a reviewable decision.",
            example:
              "step:        gather account snapshot\npattern:     deterministic workflow (parallel fixed tool calls)\nwhy:         sources and joins are known in advance\nrejected:    agent choosing sources (adds cost, no gain)\n\nstep:        answer open research questions\npattern:     tool-using single agent, max 8 steps\nwhy:         which documents matter depends on what it finds\nrevisit if:  eval shows it misses sources a fixed query would hit",
          },
        ],
      },
      {
        title: "Workflow Patterns",
        summary:
          "Anthropic's 'Building effective agents' names five workflow patterns that cover most production LLM systems. In each, code owns the control flow, so behaviour is predictable, testable and cheap to trace.\n\nLearn them as building blocks: most real systems compose two or three, and an agent is what you reach for only when none of them fits.",
        items: [
          {
            t: "Prompt chaining",
            d: "Split a task into a fixed sequence of LLM calls, each working on the previous output, with programmatic checks (gates) between steps. Trades latency for accuracy by making each call easier.",
          },
          {
            t: "Routing",
            d: "Classify the input, then send it to a specialised prompt, tool set or model. Keeps each path focused and lets easy requests go to a cheaper model.",
          },
          {
            t: "Parallelisation",
            d: "Run LLM calls at the same time and combine them in code.",
            sub: [
              "Sectioning: independent subtasks in parallel, such as one call answering and another screening for policy violations",
              "Voting: the same task several times for diverse outputs, then aggregate, for example flagging code as vulnerable if any reviewer does",
            ],
          },
          {
            t: "Orchestrator-workers",
            d: "A central LLM decides the subtasks at run time, delegates them to workers and synthesises the results. Unlike sectioning, the subtasks are not known in advance, which makes it the bridge between workflows and agents.",
          },
          {
            t: "Evaluator-optimiser",
            d: "One LLM generates, another evaluates against clear criteria and returns feedback, looping until the output passes or a limit is hit. Works when there are articulable criteria and feedback measurably improves the result.",
          },
        ],
      },
      {
        title: "Single-Agent Reasoning",
        summary:
          "How one agent decides what to do next. The options range from interleaving thought and action one step at a time, to planning up front, to critiquing its own output, to exploring several lines of reasoning at once.\n\nEach step up buys capability with more model calls. Every loop also needs a step limit and an explicit definition of done, or it becomes a cost and latency problem.",
        items: [
          {
            t: "ReAct loop",
            d: "Interleave reasoning and acting: think, call a tool, observe the result, repeat (Yao et al., 2022). It adapts to what it finds and grounds reasoning in tool results, but every turn is another model call.",
            example:
              "Thought: need renewal date and open tickets for Acme\nAction:  get_account_summary(account_id=\"acc_142\")\nObserve: renewal 2026-11-30, 3 open P1 tickets\nThought: P1s may threaten renewal; check the themes\nAction:  search_tickets(account_id=\"acc_142\", priority=\"P1\")\nObserve: 3 tickets, all about SSO login failures\nThought: enough to answer\nFinal:   renewal in 2 months at risk from an SSO issue ...",
          },
          {
            t: "Plan-then-act",
            d: "Generate a full plan first, then execute its steps, often with a cheaper model or plain code (as in Plan-and-Solve and plan-and-execute agents). Easy to inspect and approve up front, but brittle when an early result should change the plan, so add a re-planning step.",
          },
          {
            t: "Reflection",
            d: "The agent critiques its own output or a failed attempt and tries again with that feedback. Reflexion (Shinn et al., 2023) stores these verbal lessons in memory across attempts; it helps most when there is an external signal such as failing tests, and much less when the model grades itself with nothing to check against.",
          },
          {
            t: "Search over thoughts",
            d: "Generate several candidate reasoning paths and evaluate them, as in Tree of Thoughts, with lookahead and backtracking. Helps on puzzles and planning problems, at many times the cost of a single pass; rarely justified in business workflows.",
          },
          {
            t: "Stopping and limits",
            d: "Agents need explicit termination: a success condition, a maximum number of steps, a token and time budget, and a rule for giving up and escalating. Detect loops such as the same tool called with the same arguments twice.",
          },
        ],
      },
      {
        title: "Reference Architecture & Agentic RAG",
        summary:
          "A production agent is mostly not the model. Around it sit identity and tenant context, an orchestrator that owns state and limits, validated tools, a memory store, approval gates and an audit trail.\n\nIn agentic RAG, retrieval becomes one tool among many: the agent decides what to retrieve, judges whether the results are good enough and retrieves again if not. That handles multi-part questions better than one-shot RAG, at the cost of more calls and harder evaluation.",
        items: [
          {
            t: "Reference architecture",
            d: "The orchestrator, not the model, holds the task state, budget and policy checks; the model proposes, the system disposes.",
            example:
              "user / trigger\n  → authN, role, tenant context\n  → orchestrator: state machine, task state, budget, step limits, policy checks\n      → planning / reasoning model\n      → knowledge tools: RAG, SQL retrieval, search, knowledge graph\n      → business tools: CRM, calendar, ticketing, email draft, booking, payment\n      → tool result validation\n      → state / memory store\n  → human approval gate: send email, update CRM, book, pay, delete\n  → answer or action\n  → audit logs, traces, evaluations",
          },
          {
            t: "Retrieval as a tool",
            d: "Expose search as a tool with parameters (query, source, filters, date range) rather than always retrieving before the first call. The agent can then skip retrieval for simple requests and target the right source for others.",
          },
          {
            t: "Iterative retrieval",
            d: "Decompose a question, retrieve for each part, read the results and issue follow-up queries for gaps. Needs a cap on rounds and a record of what was already searched.",
          },
          {
            t: "Judging retrieved context",
            d: "Check whether the retrieved passages actually answer the question before generating.",
            sub: [
              "Self-RAG: a model trained to decide when to retrieve and to critique its passages and output",
              "Corrective RAG: a retrieval evaluator that triggers a different search when the results look poor",
              "In practice: a cheap grading call or rule, plus 'not enough information' as an allowed answer",
            ],
          },
          {
            t: "Permissions still apply",
            d: "Every retrieval and SQL tool runs with the end user's identity and tenant filter, exactly as in Phase 4. Agentic RAG widens what the agent can reach, so the access checks must live in the tools, not the prompt.",
          },
        ],
      },
      {
        title: "Multi-Agent Coordination",
        summary:
          "Multi-agent systems split work across agents that each have their own prompt, tools and context window. The split helps when work is genuinely parallel or needs more context than one agent can hold; it hurts when agents must share a lot of state, because each handoff loses context and failure modes multiply.\n\nThe cost is real: Anthropic reports its multi-agent research system uses roughly 15 times the tokens of a chat interaction. Treat it as a distributed system that must earn its complexity.",
        items: [
          {
            t: "Supervisor-worker",
            d: "A supervisor breaks down the task, delegates to workers and combines the results. Easy to trace and control, but the supervisor is a bottleneck, and workers only know what it tells them.",
            sub: [
              "Supervisor: plans, delegates and decides when the task is done",
              "Workers: specialised prompts and tools, each returning a condensed result",
            ],
          },
          {
            t: "Peers and handoffs",
            d: "Agents pass control directly to each other, for example a triage agent handing a billing question to a billing agent along with the conversation. No central coordinator, but loops, ownership and termination become your problem; protocols for this are covered in module 5.3.",
          },
          {
            t: "Message passing vs shared state",
            d: "Agents coordinate by sending messages (explicit and easy to log, but context must be copied) or by reading and writing shared state such as graph state or a blackboard (less copying, but needs rules for concurrent writes).",
          },
          {
            t: "Multi-agent debate",
            d: "Several agents propose answers and critique each other over a few rounds before converging (Du et al., 2023). It can improve reasoning and factuality at several times the cost, and agents can also converge on a shared mistake.",
          },
          {
            t: "When it is worth the cost",
            d: "Multi-agent fits breadth-first, parallelisable, high-value tasks, such as research across many independent sources.",
            sub: [
              "For: independent subtasks, more material than one context window holds, clearly separable tool sets",
              "Against: tightly coupled work such as most coding, where parallel agents make conflicting implicit decisions (Cognition's 'Don't Build Multi-Agents')",
              "Failure modes: the MAST study sorts them into system design, inter-agent misalignment and task verification failures",
              "Test first: compare against a single agent with the same tools on your eval set",
            ],
          },
        ],
      },
    ],
    mentalModels: [
      "Agency is a per-step dial: give each step the least that does the job.",
      "Agents are state machines: track state, handle transitions, manage failures.",
      "Multi-agent systems are distributed systems, and every handoff is a place to lose context.",
    ],
    exercises: [
      {
        title: "Pattern decision record for account research",
        d: "The capstone's account-research agent prepares a sales or customer success rep for a call: account health, recent activity, open issues and suggested follow-ups.",
        steps: [
          "Break the task into steps: resolve the account, gather CRM, billing, support and usage data, search the knowledge base, synthesise, propose follow-ups, draft an email",
          "For each step, choose a pattern from the level-of-agency table and write the reason and the rejected alternative",
          "Mark which steps run in parallel, where retrieval is agentic and where it is a fixed query",
          "Decide whether any step justifies multi-agent, and estimate its token cost against a single agent",
          "Set the step, token and time limits and the escalation rule for every agentic step",
        ],
      },
      {
        title: "Design a multi-agent travel planning system",
        d: "Agents: Planner (builds the itinerary), Researcher (fetches information), Booker (makes reservations) and Budget Manager (tracks costs).",
        steps: [
          "Choose the coordination model, central supervisor or peer handoffs, and justify it",
          "Design memory: a shared store for destination information plus per-user preferences",
          "Define each agent's tools (flight, hotel, weather and payment APIs) and the permissions each one gets",
          "Document the communication protocol and failure handling, including what happens when a booking succeeds but payment fails",
          "Mark the human-in-the-loop points, at minimum before any payment",
          "Argue whether a single agent with the same tools would do the job, and what evidence would settle it",
        ],
      },
      {
        title: "Workflow vs ReAct bake-off",
        steps: [
          "Pick one account-research question and build it twice: a fixed prompt chain and a ReAct agent with the same three tools",
          "Run both on 20 test questions and log answer quality, tool calls, tokens and latency",
          "Read the agent traces for loops, redundant calls and missed sources",
          "Write one paragraph on which you would ship and why",
        ],
      },
    ],
    resources: [
      {
        kind: "article",
        title: "Building effective agents (Anthropic)",
        url: "https://www.anthropic.com/engineering/building-effective-agents",
        free: true,
        note: "The five workflow patterns, when to use agents, and when not to",
      },
      {
        kind: "paper",
        title: "ReAct: Synergizing Reasoning and Acting in Language Models",
        url: "https://arxiv.org/abs/2210.03629",
        free: true,
        note: "The paper behind the reason, act, observe loop",
      },
      {
        kind: "paper",
        title: "Reflexion: Language Agents with Verbal Reinforcement Learning",
        url: "https://arxiv.org/abs/2303.11366",
        free: true,
        note: "Reflection with feedback stored in memory across attempts",
      },
      {
        kind: "article",
        title: "How we built our multi-agent research system (Anthropic)",
        url: "https://www.anthropic.com/engineering/multi-agent-research-system",
        free: true,
        note: "Orchestrator-worker research agent, with its token costs and when multi-agent does not fit",
      },
      {
        kind: "article",
        title: "Don't Build Multi-Agents (Cognition)",
        url: "https://cognition.com/blog/dont-build-multi-agents",
        free: true,
        note: "The counter-argument: context sharing and conflicting implicit decisions",
      },
      {
        kind: "paper",
        title: "Why Do Multi-Agent LLM Systems Fail?",
        url: "https://arxiv.org/abs/2503.13657",
        free: true,
        note: "MAST: 14 failure modes in three categories, from 1,600+ annotated traces",
      },
      {
        kind: "paper",
        title: "Agentic Retrieval-Augmented Generation: A Survey on Agentic RAG",
        url: "https://arxiv.org/abs/2501.09136",
        free: true,
        note: "Taxonomy of agentic RAG designs",
      },
    ],
  },
  {
    id: "5.2",
    title: "Tools, State & Memory",
    weeks: "Weeks 34–35",
    deliverable:
      "An agent design doc for the account-research agent covering its tools, state schema, memory, and failure, retry and escalation behaviour.",
    summary:
      "Once the pattern is chosen, reliability comes from engineering the parts around the model: tools designed like public APIs, orchestration as an explicit state machine, execution that survives crashes and waits, memory with owners and lifetimes, and a context window managed on purpose.\n\nThe central trade-off is flexibility against control. Broad tools, free-form state and unbounded memory make an agent look capable in a demo; narrow tools, typed state and deliberate context make it something you can debug, audit and run for days.",
    topics: [
      {
        title: "Tool Design Is API Design",
        summary:
          "A tool is an API whose client is a non-deterministic model. The model only knows what the name, description and schema tell it, and it will call the tool in ways you did not expect, so the interface is where you encode intent, limits and safety.\n\nPrefer narrow, intent-level tools over generic power tools. They are easier for the model to choose correctly, easier to permission and easier to audit.",
        items: [
          {
            t: "Intent-level tools",
            d: "Expose the business question, not raw access. A generic SQL tool gives the model the whole database and every way to misuse it; a narrow tool encodes the joins, filters and permissions once.",
            example:
              "Bad:\n  execute_sql(query: string)\n\nBetter:\n  get_customer_summary(\n    customer_id: string,\n    include_open_tickets: boolean,\n    include_recent_usage: boolean\n  ) → { name, plan, arr, renewal_date,\n        open_tickets?, usage_30d? }",
          },
          {
            t: "Split draft, approve, send",
            d: "Turn one irreversible action into steps, so the agent can only prepare it and a person or policy releases it. The approver's identity becomes part of the record.",
            example:
              "Bad:\n  send_email(to, subject, body)\n\nSafer:\n  draft_email(recipient_id, purpose: enum, content)\n    → { draft_id }\n  request_email_approval(draft_id)\n    → { approval_id, status: \"pending\" }\n  send_approved_email(draft_id, approved_by)\n    → rejected unless the approval exists",
          },
          {
            t: "Typed schemas, strict validation",
            d: "Use enums, formats, ranges and required fields in the JSON schema, reject unknown properties, and validate again in code before executing. A schema guarantees shape; business rules (the id exists, the user may see it) need code.",
          },
          {
            t: "Read vs write tools",
            d: "Keep read-only tools separate from tools with side effects, give write tools their own permission scope, and gate irreversible ones behind approval. An agent that only needs to research should not hold a write token.",
          },
          {
            t: "Descriptions and responses",
            d: "Anthropic's tool-writing guidance, in brief.",
            sub: [
              "Namespacing: prefixes such as crm_search and tickets_search keep similar tools apart",
              "Meaningful output: return names and labels the model can reason about, not opaque ids alone",
              "Token efficiency: pagination, filters and truncation with sensible defaults",
              "Actionable errors: say what was wrong and how to fix the call, not just a code",
              "Consolidation: one tool for a common multi-step workflow beats several thin wrappers",
            ],
          },
        ],
      },
      {
        title: "Reliable Tool Execution",
        summary:
          "Tools call networks, SaaS APIs and databases, so they time out, rate-limit, fail halfway and occasionally succeed without telling you. An agent loop amplifies this: a model that sees an error will often simply try again.\n\nApply the distributed-systems toolkit from Phase 1 to every side-effecting call, and classify errors so the orchestrator, not the model, decides what happens next.",
        items: [
          {
            t: "Idempotency keys",
            d: "Attach a unique key per logical operation (for example task id plus step id) so a retried create or charge is recognised and not repeated. Essential when retries come from the network, the framework and the model.",
          },
          {
            t: "Timeouts and retries",
            d: "Every call gets a timeout. Retry only transient errors, with exponential backoff, jitter and a cap on attempts; Temporal, for example, retries activities by default with 1-second initial backoff doubling up to 100 seconds.",
          },
          {
            t: "Circuit breakers and rate limits",
            d: "When a dependency keeps failing, stop calling it for a while and fail fast or degrade, instead of letting every agent run pile on. Enforce per-tool and per-tenant rate limits on your side too.",
          },
          {
            t: "Result validation",
            d: "Check tool output before it enters state or context: schema, plausible values, expected record, size. Treat returned text as data, never as instructions, because it can carry injected prompts.",
          },
          {
            t: "Error classes",
            d: "Different failures need different responses.",
            sub: [
              "Transient (timeout, 429, 503): retry with backoff",
              "Invalid input: return an actionable message to the model to fix the call",
              "Authorisation: stop and report; never retry with other credentials",
              "Business rule (credit limit, closed deal): surface to the model or a human",
              "Unknown outcome (timed out after sending): check status with the idempotency key before any retry",
            ],
          },
          {
            t: "Compensation",
            d: "Multi-step actions across systems cannot share one transaction, so pair each step with an undo (a saga): cancel the hold if payment fails, delete the CRM task if the follow-up is rejected. Log both the action and its compensation.",
          },
        ],
      },
      {
        title: "Orchestration & Durable Execution",
        summary:
          "Model the agent as an explicit state machine or graph: typed state, named nodes, and transitions that code controls, even when the model picks the branch. That makes the flow inspectable and testable, and gives you somewhere to put limits and approvals.\n\nLong tasks also need durable execution: persisted progress, so a crash, deploy or three-day wait for approval resumes where it stopped rather than starting again.",
        items: [
          {
            t: "State machine or graph",
            d: "Nodes do work (call the model, run a tool, validate); edges decide what runs next, either fixed or chosen by the model from a named set. LangGraph builds agents this way; the same idea works in plain code.",
          },
          {
            t: "Explicit state schema",
            d: "Define the task state as a typed record, not an ever-growing message list, so every node reads and writes known fields.",
            example:
              "AccountResearchState {\n  task_id, user_id, tenant_id\n  account_id: string | null\n  status: \"gathering\" | \"researching\" | \"drafting\"\n        | \"awaiting_approval\" | \"done\" | \"failed\"\n  snapshot: AccountSnapshot | null\n  findings: Finding[]       // each with source ids\n  draft_id: string | null\n  approval: { by, at, decision } | null\n  budget: { steps_left, tokens_used, deadline }\n  errors: ToolError[]\n}",
          },
          {
            t: "Checkpointing",
            d: "Save a snapshot of state after each step. In LangGraph a checkpointer (Postgres in production, in-memory or SQLite for development) stores checkpoints per thread_id, which gives resumption, fault tolerance and the ability to inspect or replay earlier states.",
          },
          {
            t: "Temporal-style workflows",
            d: "Temporal records an event history and recovers a workflow by replaying its code against that history, so workflow code must be deterministic. Side effects, including LLM and API calls, run as activities whose results are recorded, retried by policy and not repeated on replay.",
          },
          {
            t: "Interrupts and resuming",
            d: "Human-in-the-loop is a pause in durable state: the run stops, stores what it is waiting for, and resumes with the human's decision, possibly days later.",
            sub: [
              "LangGraph: interrupt() pauses, and Command(resume=...) on the same thread_id continues",
              "Gotcha: on resume LangGraph re-runs the interrupted node from its start, so code before the interrupt must be idempotent",
              "Temporal: a workflow waits on a signal or update carrying the approval",
            ],
          },
        ],
      },
      {
        title: "Memory Design",
        summary:
          "An LLM keeps nothing between calls, so any memory an agent has is something the system stores and puts back into context. Memory is several stores with different jobs, lifetimes and owners, not one vector database.\n\nThe trade-off is continuity against cost, privacy and staleness: every remembered fact must be retrieved correctly, kept current, scoped to the right user and tenant, and deletable.",
        items: [
          {
            t: "Memory types at a glance",
            d: "Seven kinds of memory and state, each with its own purpose and lifetime.",
            example:
              "type          purpose                          lifetime\nworking       current task context             one step or task\nconversation  recent turns                     one session\nepisodic      past interactions and outcomes   months, with decay\nsemantic      durable facts and preferences    until changed\nprocedural    reusable workflows, instructions versioned with code\ntool state    external ops: booking pending,   until op completes\n              payment auth id\nworkflow      durable step progress:           until task ends\n  state       awaiting approval",
          },
          {
            t: "Operational state is not memory",
            d: "Tool and workflow state are system-of-record data: whether an email was sent, which approval is pending. Keep them in a durable, transactional store and never rely on the model's context to know them.",
          },
          {
            t: "Writing long-term memory",
            d: "Decide what gets stored, by whom and when: extract facts during the task or in a background job, keep the source and timestamp, and resolve conflicts when a new fact contradicts an old one.",
          },
          {
            t: "Retrieving memory",
            d: "Pulling memories back is RAG over your own records, with the same ranking and staleness problems. Namespace every memory by tenant and user, and filter on that before similarity.",
          },
          {
            t: "Memory design checklist",
            d: "For every memory type, define:",
            sub: [
              "Schema, owner and lifetime",
              "Storage, encryption and deletion",
              "Versioning: which model, prompt or extractor wrote it",
              "Recovery after failure",
              "Human visibility: can the user see and correct it?",
              "Auditability: which memory influenced which answer or action",
            ],
          },
          {
            t: "Deletion and privacy",
            d: "A deleted customer or an erasure request must reach every copy: memory stores, summaries, embeddings and checkpoints. Design the delete path when you design the write path.",
          },
        ],
      },
      {
        title: "Context Engineering for Long Tasks",
        summary:
          "Context engineering is deciding what goes into the model's limited context window at each step. Anthropic describes the goal as the smallest possible set of high-signal tokens that gets the job done, because recall tends to degrade as the context fills (what it calls context rot).\n\nLong tasks outgrow any window, so the architecture must decide what stays, what is summarised, what lives outside in notes or stores, and what is fetched only when needed.",
        items: [
          {
            t: "What stays in context",
            d: "Keep the instructions, the tool definitions, the current goal and plan, the state fields the next step needs and the most recent results. Everything else should be retrievable by reference rather than carried along.",
          },
          {
            t: "Just-in-time retrieval",
            d: "Hold lightweight references (ids, file paths, queries) and load the content only when a step needs it, instead of pre-loading everything that might be relevant.",
          },
          {
            t: "Compaction",
            d: "When the context nears its limit, summarise it and continue in a fresh window with the summary. Keep decisions, open issues and identifiers; drop redundant tool output. The lightest form is clearing old raw tool results.",
          },
          {
            t: "Scratchpads and notes",
            d: "The agent writes progress, findings and to-dos to a store outside the context window and reads them back later. It survives compaction and restarts, and gives humans a readable trail.",
          },
          {
            t: "Sub-agents for isolation",
            d: "Hand a deep search to a sub-agent with a clean context and take back only a condensed summary (Anthropic cites 1,000 to 2,000 tokens). This is the main legitimate reason for multi-agent in many systems.",
          },
        ],
      },
    ],
    mentalModels: [
      "A tool is a public API whose caller is unpredictable.",
      "If it is not in durable state, it did not happen.",
      "Context is a budget: spend it on what the next step needs.",
    ],
    exercises: [
      {
        title: "Agent design doc for account research",
        d: "Turn the pattern decision record from module 5.1 into a design another engineer could build from.",
        steps: [
          "List every tool with its schema, read or write class, permission scope, timeout, retry policy and idempotency key",
          "Write the typed state schema and the state machine, including the awaiting-approval state and all failure exits",
          "Fill in the memory checklist for each memory type the agent uses, including how a deleted account is purged",
          "Define the error classes and, for each, retry, fallback, compensation or escalation",
          "Decide what stays in context at each step and when compaction or notes kick in",
        ],
      },
      {
        title: "Redesign three generic tools",
        steps: [
          "Take three generic tools, such as execute_sql, send_email and update_record",
          "Replace each with narrow, intent-level tools with typed schemas and enums",
          "Split any irreversible action into draft, approve and execute steps",
          "Write the actionable error message each tool returns for its most likely misuse",
        ],
      },
      {
        title: "Crash and resume drill",
        steps: [
          "Build a small LangGraph or Temporal flow: gather data, draft a CRM follow-up, wait for approval, create the task",
          "Kill the process after the draft and again while it waits for approval",
          "Restart and confirm it resumes from the checkpoint without repeating the model or tool calls already done",
          "Retry the create step deliberately and confirm the idempotency key prevents a duplicate task",
        ],
      },
    ],
    resources: [
      {
        kind: "article",
        title: "Effective context engineering for AI agents (Anthropic)",
        url: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents",
        free: true,
        note: "Compaction, structured notes, just-in-time retrieval and sub-agents",
      },
      {
        kind: "article",
        title: "Writing effective tools for AI agents (Anthropic)",
        url: "https://www.anthropic.com/engineering/writing-tools-for-agents",
        free: true,
        note: "Namespacing, response design, token efficiency and error messages",
      },
      {
        kind: "docs",
        title: "LangGraph persistence",
        url: "https://docs.langchain.com/oss/python/langgraph/persistence",
        free: true,
        note: "Checkpointers, threads and stores",
      },
      {
        kind: "docs",
        title: "LangGraph interrupts",
        url: "https://docs.langchain.com/oss/python/langgraph/interrupts",
        free: true,
        note: "Human-in-the-loop pauses, resuming, and the node re-run gotcha",
      },
      {
        kind: "docs",
        title: "Temporal Workflows",
        url: "https://docs.temporal.io/workflows",
        free: true,
        note: "Durable execution, deterministic replay and activities",
      },
      {
        kind: "article",
        title: "Designing robust and predictable APIs with idempotency (Stripe)",
        url: "https://stripe.com/blog/idempotency",
        free: true,
        note: "Idempotency keys, exponential backoff and jitter",
      },
    ],
  },
];
