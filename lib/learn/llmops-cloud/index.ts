import type { Roadmap } from "../model";
import { phase1 } from "./p1";
import { phase2 } from "./p2";
import { phase3 } from "./p3";
import { phase4 } from "./p4";

export const llmopsCloud: Roadmap = {
  slug: "llmops-cloud",
  title: "AI Infrastructure & LLMOps on AWS",
  summary:
    "120 days at 5 hours a day: production depth across AWS cloud architecture, Terraform, GPU inference internals, managed vs self-hosted LLM stacks, an enterprise LLM control plane with guardrails and evals, and Kubernetes for AI. It ends with three flagship repos and a launch into AI infrastructure and LLMOps roles.",
  duration: "120 days · 5 h/day",
  phases: [phase1, phase2, phase3, phase4],
  method: [
    {
      title: "Hours 1–2: deep internals and architecture",
      points: [
        "Read official docs, architecture whitepapers or engine source code",
        "Work out the maths yourself: VRAM, subnet CIDR, token economics, network hops",
      ],
    },
    {
      title: "Hours 3–4: hands-on lab",
      points: [
        "Provision real AWS resources with Terraform",
        "Write deployment manifests, configure inference engines, or build gateway and eval middleware",
      ],
    },
    {
      title: "Hour 5: break-fix, telemetry and notes",
      points: [
        "Deliberately inject a failure: OOM, 429 throttle, broken route, bad prompt",
        "Inspect the logs, metrics and traces until you can explain what happened",
        "Commit a short engineering note or diagram to Git",
      ],
    },
    {
      title: "AWS services by layer",
      points: [
        "Networking and edge: VPC, subnets, NAT Gateway, Transit Gateway, VPC endpoints (PrivateLink), Route 53, ALB, NLB, CloudFront, WAF. For private model endpoints, S3 weight pulls with no egress, and SSE streaming without ALB timeouts",
        "Identity and security: IAM roles and policies, OIDC, IRSA and EKS Pod Identity, STS, KMS, Secrets Manager, Parameter Store, GuardDuty, CloudTrail. For keyless CI/CD, encrypted weights and logs, and least-privilege access to Bedrock and S3",
        "Compute and containers: EC2 (g5, g6, p4d, inf2), Auto Scaling groups, Spot, ECS (Fargate and EC2), EKS, Karpenter, Lambda. For vLLM and SGLang GPU nodes, fast GPU provisioning on queue spikes, and serverless workers",
        "Managed AI: Amazon Bedrock (Converse API, Guardrails, inference profiles, Knowledge Bases) and SageMaker AI (real-time, async, HyperPod, Neuron SDK). For frontier APIs vs fine-tuned endpoints, cross-region failover and Inferentia2 cost cuts",
        "Storage and state: S3 (multipart, lifecycle, Object Lock), EBS gp3, EFS, FSx for Lustre, ECR, ElastiCache (Redis/Valkey), DynamoDB. For weight caching, registries, cache state and tenant budget ledgers",
        "Observability and FinOps: CloudWatch, X-Ray and OpenTelemetry, Managed Prometheus and Grafana, AWS Budgets, Cost Explorer. For TTFT, ITL and KV-cache telemetry, GPU alerts, and per-tenant cost attribution",
      ],
    },
    {
      title: "Three rules",
      points: [
        "Never leave idle GPUs or NAT Gateways running overnight: automate terraform destroy or scheduled shutdowns at the end of every lab day",
        "Every artifact shows numbers: lead every repo and resume bullet with TTFT, ITL, throughput, p95 latency, cache hit rate and $/1M tokens",
        "Use AI coding agents to move fast, never to skip understanding: let them scaffold, then trace every packet, IAM policy and VRAM calculation yourself",
      ],
    },
  ],
};
