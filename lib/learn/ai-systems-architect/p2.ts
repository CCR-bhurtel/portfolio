import type { Phase } from "../model";
import { modules2a } from "./p2a";
import { modules2b } from "./p2b";
import { modules2c } from "./p2c";

export const phase2: Phase = {
  n: 2,
  title: "Enterprise Data Foundation for AI",
  weeks: "Weeks 7–18",
  summary:
    "Most of the difficulty in enterprise AI is not calling a model. It is turning fragmented, inconsistent, permissioned data from dozens of systems into something trustworthy: data you can trace to its source, trust to be current and correct, restrict to the right people, and rebuild when a rule changes.\n\nThis phase builds that foundation. It covers the source contracts, a layered raw-to-serving architecture, reliable ingestion, cleaning and entity resolution, document preparation, and governance, all aimed at the three things the later phases consume: ML features, RAG indexes and agent tool APIs.",
  modules: [...modules2a, ...modules2b, ...modules2c],
};
