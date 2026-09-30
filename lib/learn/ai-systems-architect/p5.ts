import type { Phase } from "../model";
import { modules5a } from "./p5a";
import { modules5b } from "./p5b";

export const phase5: Phase = {
  n: 5,
  title: "Agentic AI Systems",
  weeks: "Weeks 32–38",
  summary:
    "Agents combine context, reasoning and controlled actions. The useful mental model is not a chat window but a new employee with an API key: someone who needs an identity, scoped permissions, a manager's approval for irreversible steps, and an audit trail.\\n\\nMost tasks do not need an agent. Start with a deterministic workflow and add agency only where dynamic decisions pay for their cost in latency, unpredictability and evaluation effort. This phase covers the patterns, the engineering of tools, state and memory, the framework and protocol ecosystem, and the safety and evaluation that make agents fit for production.",
  modules: [...modules5a, ...modules5b],
};
