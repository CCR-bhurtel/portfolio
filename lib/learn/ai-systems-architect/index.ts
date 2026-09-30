import type { Roadmap } from "../model";
import { phase1 } from "./p1";
import { phase2 } from "./p2";
import { phase3 } from "./p3";
import { phase4 } from "./p4";
import { phase5 } from "./p5";
import { phase6 } from "./p6";
import { phase7 } from "./p7";
import { phase8 } from "./p8";
import { phase9 } from "./p9";

export const aiSystemsArchitect: Roadmap = {
  slug: "ai-systems-architect",
  title: "From Programmer to AI Systems Architect",
  summary:
    "A deep path from writing code to designing enterprise AI systems. Distributed-systems foundations first, then the four layers that make enterprise AI work: data made reliable, ML that turns history into predictions, RAG that turns governed knowledge into grounded context, and agents that combine context, reasoning and controlled actions. Then the services, cloud, security and cost around them, and four capstone designs.",
  duration: "14–16 months",
  phases: [phase1, phase2, phase3, phase4, phase5, phase6, phase7, phase8, phase9],
  method: [
    {
      title: "Read foundational material",
      points: [
        "Books, papers and official docs",
        "Focus on why, not how",
        "Understand the trade-offs, not just the features",
      ],
    },
    {
      title: "Study reference architectures",
      points: [
        "AWS Architecture Center and the Google Cloud Architecture Framework",
        "For each one, ask what problem it solves and what it trades away",
      ],
    },
    {
      title: "Read case studies",
      points: [
        "Engineering blogs from Netflix, Uber, Airbnb, Palantir and Stripe",
        "Extract the key decisions, the failure modes and the lessons learned",
      ],
    },
    {
      title: "Draw architecture diagrams",
      points: [
        "Practise visualising systems",
        "Use a consistent notation: boxes for services, arrows for data flow",
      ],
    },
    {
      title: "Write design docs",
      points: [
        "Practise articulating trade-offs, technology choices and failure modes",
        "Get feedback from experienced architects (LinkedIn, X, Discord communities)",
      ],
    },
    {
      title: "Do mock architecture reviews",
      points: [
        "Present your designs to peers",
        "Practise defending decisions under pressure",
        "Learn to say “it depends”, then explain what it depends on",
      ],
    },
  ],
};
