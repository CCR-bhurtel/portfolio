import type { Phase } from "../model";

export const phase4: Phase = {
  n: 4,
  title: "Kubernetes for AI & Launch",
  weeks: "Days 91–120",
  summary:
    "The last month moves the gateway and inference stack onto Amazon EKS, where GPU scheduling, fast node provisioning, queue-based autoscaling and GitOps delivery are the standard way teams run AI in production. Then it turns three months of labs into proof that someone else can check: three reproducible flagship repos, two case studies and rehearsed answers.\n\nThe final ten days are a job and contract launch run like an engineering project: a tracked pipeline, tailored outreach that leads with numbers, follow-ups, a negotiation sheet and a weekly rhythm that keeps going after Day 120.",
  modules: [
    {
      id: "4.1",
      title: "Amazon EKS, Karpenter & Kubernetes AI Ops",
      weeks: "Days 91–100",
      deliverable:
        "The LLM control plane and a vLLM inference pool running on EKS via GitOps, with GPU-only scheduling, Karpenter Spot/On-Demand GPU nodes, KEDA queue-based scaling, Pod Identity, NetworkPolicies, five on-call runbooks and a recorded end-to-end production simulation.",
      summary:
        "Kubernetes is where most AI platforms end up, because it gives one declarative API for CPU gateways, GPU inference pods, stateful caches and batch jobs. On AWS that means EKS, with Karpenter provisioning nodes directly through EC2, the NVIDIA device plugin exposing GPUs, and KEDA scaling on the metric that actually means load: the inference queue.\n\nThe hard parts are specific to AI workloads: pods that take minutes to load 30 GB of weights, long-lived SSE streams that must survive rolling updates, expensive GPU nodes that must never host CPU pods, and Spot capacity that disappears with two minutes' notice. Every day here ends with a failure injected and observed.",
      topics: [
        {
          title: "Day 91 · Kubernetes internals",
          summary:
            "When a pod is stuck Pending or a node goes NotReady, you debug by knowing which component owns which decision. Kubernetes is a set of control loops around one API server backed by etcd; everything else watches the API and acts.\n\nStudy the path of a pod from kubectl apply to a running container: API server admission, etcd write, scheduler filtering and scoring, kubelet and the container runtime, and the CNI giving it an IP. On EKS, learn how the VPC CNI hands out real VPC IPs and why that limits pod density.",
          items: [
            {
              t: "API server and etcd",
              d: "The API server is the only component that talks to etcd. It authenticates, authorises, runs admission (mutating, then validating) and persists objects; everything else watches it.",
              sub: [
                "etcd: a Raft-replicated key-value store holding all cluster state; on EKS AWS runs it for you",
                "Watches: controllers receive change events instead of polling",
                "Admission: webhooks and policies (Pod Security Admission, ValidatingAdmissionPolicy) run here",
              ],
            },
            {
              t: "Controllers and the scheduler",
              d: "The controller manager runs reconcile loops (Deployment → ReplicaSet → Pods). The scheduler assigns unbound pods to nodes in two steps.",
              sub: [
                "Filtering: drop nodes that lack resources, don't tolerate taints, or fail affinity rules",
                "Scoring: rank the rest (spread, image locality, resource balance) and bind to the best",
                "Pending pods: kubectl describe pod shows the filter that failed, e.g. 0/5 nodes available: insufficient nvidia.com/gpu",
              ],
            },
            {
              t: "kubelet, CRI and the runtime",
              d: "The kubelet on each node watches for pods bound to it, pulls images and starts containers through the Container Runtime Interface (containerd on EKS). It runs probes and reports status back.",
            },
            {
              t: "AWS VPC CNI and IP management",
              d: "On EKS each pod gets a real VPC IP from an ENI attached to the node, so pods are routable in the VPC with no overlay. The cost is that pod density depends on instance ENI and IP limits.",
              sub: [
                "Warm pool: the ipamd daemon keeps spare IPs ready; WARM_IP_TARGET and MINIMUM_IP_TARGET tune it",
                "Prefix delegation: assigns /28 prefixes to ENIs to raise pod density on small instances",
                "Subnet exhaustion: plan large private subnets (or a secondary CIDR) before the cluster grows",
              ],
            },
            {
              t: "Lab: kind cluster and EKS review",
              d: "Create a 3-node kind cluster, follow one pod through kube-scheduler and kubelet logs, and inspect its network namespace. Then write a one-page EKS architecture review: control plane ownership, subnet sizing and pod density per instance type you plan to use.",
            },
            {
              t: "Break-fix: unschedulable pod",
              d: "Request more CPU than any node has and a nonexistent node label. Read the scheduler events, explain each filter failure, and fix them one at a time.",
            },
          ],
        },
        {
          title: "Day 92 · Workloads, state & config",
          summary:
            "An AI platform mixes stateless gateway replicas, stateful vector stores and caches, and per-node agents such as the NVIDIA device plugin and log collectors. Each needs a different workload controller, and picking the wrong one causes data loss or silent drift.\n\nStudy Deployments, StatefulSets and DaemonSets, then config and secret hygiene: immutable ConfigMaps, rollouts triggered by config changes, and keeping secrets out of Git and environment dumps.",
          items: [
            {
              t: "Deployments",
              d: "For stateless replicas such as the gateway: rolling updates with maxSurge and maxUnavailable, revision history and rollback. Pods are interchangeable and get random names.",
            },
            {
              t: "StatefulSets",
              d: "For Redis, Qdrant or Postgres: stable pod names (qdrant-0), ordered rollout, and a PersistentVolumeClaim per replica through volumeClaimTemplates that survives pod restarts.",
              sub: [
                "Headless Service: gives each replica a stable DNS name",
                "Storage: EBS CSI driver with a gp3 StorageClass; volumes are AZ-bound, so pods stay in that AZ",
                "Deleting a StatefulSet doesn't delete its PVCs by default; set persistentVolumeClaimRetentionPolicy deliberately",
              ],
            },
            {
              t: "DaemonSets",
              d: "One pod per matching node: the NVIDIA device plugin and DCGM exporter on GPU nodes, Fluent Bit or the ADOT collector everywhere. Use nodeSelector or affinity to target node groups.",
            },
            {
              t: "ConfigMap and Secret hygiene",
              d: "Config changes should be versioned and roll out like code.",
              sub: [
                "immutable: true stops edits in place and reduces API server watch load",
                "Name config with a content hash (Kustomize configMapGenerator does this) so a change triggers a rollout",
                "Secrets are only base64 encoded; enable KMS envelope encryption on EKS and sync real values from Secrets Manager (External Secrets Operator or the Secrets Store CSI driver)",
              ],
            },
            {
              t: "Lab: Qdrant beside the gateway",
              d: "Deploy Qdrant as a 1-replica StatefulSet on a gp3 PVC and the gateway as a 3-replica Deployment. Write data, delete qdrant-0, and confirm it comes back with the same volume and data.",
            },
            {
              t: "Break-fix: lost config change",
              d: "Edit a mounted ConfigMap and observe that pods don't restart and env-var config never updates. Switch to a hashed, immutable ConfigMap and confirm the change rolls out.",
            },
          ],
        },
        {
          title: "Day 93 · GPU scheduling on Kubernetes",
          summary:
            "GPU nodes cost dollars per hour, so two rules matter: GPU pods land only on GPU nodes, and nothing else does. Kubernetes enforces this with an extended resource (nvidia.com/gpu) advertised by the device plugin, plus taints and tolerations.\n\nStudy the NVIDIA GPU Operator and device plugin, taints, tolerations and node affinity, and the ways to share one GPU (time-slicing, MIG) with their isolation trade-offs.",
          items: [
            {
              t: "Device plugin and GPU Operator",
              d: "The device plugin advertises nvidia.com/gpu on each node so pods can request whole GPUs. The GPU Operator manages the driver, container toolkit, device plugin, DCGM exporter and GPU feature discovery as one stack.",
              sub: [
                "EKS accelerated AMIs (AL2023 NVIDIA, Bottlerocket NVIDIA) ship the driver, so you often run only the device plugin or the Operator with driver install disabled",
                "GPUs are requested in limits and are not overcommitted: one GPU per request unless sharing is configured",
              ],
            },
            {
              t: "Taints and tolerations",
              d: "Taint GPU nodes so only pods that tolerate the taint can run there, and request the GPU so they must.",
              example:
                "# Node (set by Karpenter NodePool or node group)\ntaints:\n  - key: nvidia.com/gpu\n    value: \"present\"\n    effect: NoSchedule\n\n# Inference pod\nspec:\n  tolerations:\n    - key: nvidia.com/gpu\n      operator: Exists\n      effect: NoSchedule\n  containers:\n    - name: vllm\n      resources:\n        limits:\n          nvidia.com/gpu: 1",
            },
            {
              t: "Node affinity",
              d: "Tolerations allow a pod onto GPU nodes; they don't send it there. Use required node affinity on labels such as karpenter.k8s.aws/instance-family In [g5, g6] or GPU memory labels to pin the right hardware.",
            },
            {
              t: "Time-slicing vs MIG",
              d: "Ways to share one GPU across pods.",
              sub: [
                "Time-slicing: the device plugin advertises one GPU as N replicas; no memory isolation, so one pod can OOM the others",
                "MIG: hardware partitions with isolated memory and compute on A100/H100-class GPUs (p4d, p5); not on A10G or L4",
                "For LLM serving, one model server per GPU is usually right; sharing suits small embedding or dev workloads",
              ],
            },
            {
              t: "Lab: GPU-only placement",
              d: "Add a tainted GPU node group (or Karpenter pool), deploy vLLM with toleration, GPU limit and affinity, and deploy 10 gateway replicas. Confirm with kubectl get pods -o wide that no gateway pod lands on the GPU node.",
            },
            {
              t: "Break-fix: missing GPU resource",
              d: "Stop the device plugin DaemonSet and watch nvidia.com/gpu disappear from node allocatable and new GPU pods go Pending. Restore it and trace the recovery in events.",
            },
          ],
        },
        {
          title: "Day 94 · Karpenter for GPU & Spot",
          summary:
            "Inference load spikes faster than node groups can react. Karpenter watches unschedulable pods and launches the right EC2 instance directly, choosing from many instance types, with consolidation to remove waste when load drops.\n\nStudy the Karpenter v1 APIs (NodePool and EC2NodeClass), Spot-to-On-Demand fallback across g5 and g6, consolidation, and disruption budgets that stop Karpenter from draining a GPU node mid-stream.",
          items: [
            {
              t: "Why Karpenter over Cluster Autoscaler",
              d: "Cluster Autoscaler scales pre-defined node groups. Karpenter computes what pending pods need and launches instances through the EC2 Fleet API, picking from a flexible list of types, so GPU nodes arrive faster with fewer groups to maintain.",
            },
            {
              t: "NodePool and EC2NodeClass",
              d: "NodePool (karpenter.sh/v1) says what nodes may be created and how they are disrupted; EC2NodeClass (karpenter.k8s.aws/v1) says how: AMI, subnets, security groups, IAM role and disks.",
              example:
                "apiVersion: karpenter.sh/v1\nkind: NodePool\nmetadata: { name: gpu }\nspec:\n  template:\n    spec:\n      nodeClassRef: { group: karpenter.k8s.aws, kind: EC2NodeClass, name: gpu }\n      taints: [{ key: nvidia.com/gpu, value: \"present\", effect: NoSchedule }]\n      requirements:\n        - { key: karpenter.k8s.aws/instance-family, operator: In, values: [g5, g6] }\n        - { key: karpenter.sh/capacity-type, operator: In, values: [spot, on-demand] }\n  limits: { nvidia.com/gpu: 8 }\n  disruption:\n    consolidationPolicy: WhenEmpty\n    consolidateAfter: 10m\n    budgets: [{ nodes: \"1\" }]\n---\napiVersion: karpenter.k8s.aws/v1\nkind: EC2NodeClass\nmetadata: { name: gpu }\nspec:\n  role: KarpenterNodeRole-llm\n  amiSelectorTerms: [{ alias: al2023@latest }]\n  subnetSelectorTerms: [{ tags: { karpenter.sh/discovery: llm } }]\n  securityGroupSelectorTerms: [{ tags: { karpenter.sh/discovery: llm } }]\n  blockDeviceMappings:\n    - deviceName: /dev/xvda\n      ebs: { volumeSize: 200Gi, volumeType: gp3, throughput: 500 }",
            },
            {
              t: "Spot with On-Demand fallback",
              d: "Allowing both capacity types lets Karpenter prefer Spot and fall back to On-Demand when Spot is unavailable. Wide instance-type lists raise Spot availability; Karpenter handles interruption notices when given an SQS interruption queue.",
            },
            {
              t: "Consolidation and disruption budgets",
              d: "Consolidation removes empty or underused nodes; budgets cap how many nodes can be disrupted at once or in a time window.",
              sub: [
                "WhenEmpty is safer for GPU pools than WhenEmptyOrUnderutilized, which moves running pods",
                "karpenter.sh/do-not-disrupt: \"true\" on a pod blocks voluntary disruption of its node",
                "expireAfter recycles nodes for patching; pair it with budgets so they don't all go at once",
              ],
            },
            {
              t: "Lab: Spot GPU pool",
              d: "Apply the NodePool and EC2NodeClass above, scale vLLM from 0 to 2 replicas and time pending-to-ready. Record which instance type and capacity type Karpenter chose and why.",
            },
            {
              t: "Break-fix: no Spot capacity",
              d: "Restrict the pool to one scarce Spot instance type in one AZ and watch launches fail. Read the Karpenter controller logs, widen requirements to allow On-Demand and g6, and confirm the fallback.",
            },
          ],
        },
        {
          title: "Day 95 · Probes & stream-safe rollouts",
          summary:
            "A vLLM pod can take several minutes to load weights, and its clients hold SSE streams open for 30 seconds or more. Default probes kill slow starters, and default termination cuts streams mid-sentence.\n\nStudy startup, readiness and liveness probes, the termination sequence (endpoint removal, preStop, SIGTERM, grace period, SIGKILL) and how to make a rolling update invisible to streaming clients.",
          items: [
            {
              t: "startupProbe",
              d: "Gives a slow starter time before liveness takes over. Size failureThreshold × periodSeconds above your worst measured weight-load time.",
            },
            {
              t: "readinessProbe vs livenessProbe",
              d: "Readiness controls whether the pod receives traffic; liveness restarts it. Point readiness at the engine's /health and keep liveness lenient, or a busy GPU under load gets restarted and drops every stream.",
            },
            {
              t: "Termination sequence",
              d: "On delete, the pod is removed from endpoints while preStop runs, then SIGTERM is sent, and SIGKILL follows after terminationGracePeriodSeconds.",
              sub: [
                "preStop sleep covers the delay before load balancers and kube-proxy stop routing to the pod",
                "The app should stop accepting new requests on SIGTERM and finish in-flight streams",
                "Set the grace period above your longest expected stream",
                "ALB: target group deregistration delay must also cover in-flight streams",
              ],
            },
            {
              t: "Probe and drain config",
              d: "A starting point for a vLLM pod; tune from measured load and stream times.",
              example:
                "spec:\n  terminationGracePeriodSeconds: 180\n  containers:\n    - name: vllm\n      startupProbe:\n        httpGet: { path: /health, port: 8000 }\n        periodSeconds: 10\n        failureThreshold: 60   # up to 10 min to load weights\n      readinessProbe:\n        httpGet: { path: /health, port: 8000 }\n        periodSeconds: 5\n        failureThreshold: 2\n      livenessProbe:\n        httpGet: { path: /health, port: 8000 }\n        periodSeconds: 20\n        failureThreshold: 6\n      lifecycle:\n        preStop:\n          sleep: { seconds: 20 }",
            },
            {
              t: "PodDisruptionBudget",
              d: "minAvailable or maxUnavailable limits voluntary evictions (drains, Karpenter consolidation), so a node rollout can't take every replica down at once.",
            },
            {
              t: "Lab: rollout under SSE load",
              d: "Run a k6 or Python client holding 50 concurrent streams against the gateway, trigger a rolling update, and count broken streams. Target zero, then record the settings that achieved it.",
            },
            {
              t: "Break-fix: liveness kills a loader",
              d: "Remove the startupProbe so liveness fires during weight loading and watch the CrashLoopBackOff. Read the restart count and events, then restore it.",
            },
          ],
        },
        {
          title: "Day 96 · KEDA on inference queue depth",
          summary:
            "CPU utilisation says almost nothing about an inference server: the GPU can be saturated while CPU idles. The useful signal is how many requests are waiting, which vLLM exports as vllm:num_requests_waiting.\n\nStudy KEDA's ScaledObject, the Prometheus and SQS scalers, how KEDA drives the HPA, and how pod scale-out chains into Karpenter node scale-out. Tune for scale-in that doesn't cut active streams.",
          items: [
            {
              t: "How KEDA works",
              d: "KEDA reads an external metric and creates and feeds an HPA for the target, including scaling to and from zero. It doesn't replace the HPA; it gives it better inputs.",
            },
            {
              t: "ScaledObject on queue depth",
              d: "Scale on waiting requests per replica, from Prometheus (or Amazon Managed Prometheus with SigV4 auth).",
              example:
                "apiVersion: keda.sh/v1alpha1\nkind: ScaledObject\nmetadata: { name: vllm }\nspec:\n  scaleTargetRef: { name: vllm }\n  minReplicaCount: 1\n  maxReplicaCount: 3\n  cooldownPeriod: 300\n  triggers:\n    - type: prometheus\n      metadata:\n        serverAddress: http://prometheus.monitoring:9090\n        query: sum(vllm:num_requests_waiting{model_name=\"llama\"})\n        threshold: \"5\"   # target waiting requests per replica",
            },
            {
              t: "SQS scaler for async work",
              d: "For batch or async inference, scale workers on ApproximateNumberOfMessages with the aws-sqs-queue trigger, authenticated through Pod Identity via a TriggerAuthentication.",
            },
            {
              t: "Chaining with Karpenter",
              d: "KEDA adds pods, pods go Pending, Karpenter adds GPU nodes. End-to-end latency is metric scrape + HPA sync + node launch + image pull + weight load, so measure each step.",
            },
            {
              t: "Scale-in safety",
              d: "Scale-in must not cut streams or flap.",
              sub: [
                "HPA behavior.scaleDown stabilizationWindowSeconds damps flapping",
                "Graceful termination from Day 95 protects in-flight streams",
                "Keep minReplicaCount ≥ 1 for interactive traffic unless cold starts are acceptable",
              ],
            },
            {
              t: "Lab: 1 → 3 replicas on queue",
              d: "Drive load until num_requests_waiting crosses the threshold, record time from threshold to each new replica serving, then drop load and verify clean scale-in to 1 with no failed requests.",
            },
            {
              t: "Break-fix: dead metric source",
              d: "Break the Prometheus address and check the ScaledObject status, KEDA operator logs and HPA events. Decide and document the fallback replica count (the fallback setting) for when the metric is missing.",
            },
          ],
        },
        {
          title: "Day 97 · Helm, Kustomize & Argo CD",
          summary:
            "By now the platform is dozens of manifests across dev and prod. Applying them by hand means drift and no audit trail; GitOps makes Git the source of truth and an in-cluster agent the only deployer.\n\nStudy Helm charts and values, Kustomize bases and overlays, and Argo CD Applications, ApplicationSets, sync policies, health checks and sync waves.",
          items: [
            {
              t: "Helm",
              d: "A package format with templates and values. Use it to install third-party components (Karpenter, KEDA, GPU Operator, kube-prometheus-stack) with pinned chart versions.",
            },
            {
              t: "Kustomize",
              d: "Template-free overlays: a base plus patches per environment. Good for your own services, where you want plain YAML and small diffs between dev and prod.",
            },
            {
              t: "Argo CD Applications",
              d: "An Application points at a repo path and a destination cluster and namespace. Argo CD compares desired with live state and shows drift.",
              sub: [
                "automated sync with prune and selfHeal: Git changes apply and manual edits are reverted",
                "Health checks: Argo CD knows when Deployments, StatefulSets and custom resources are healthy",
                "Sync waves: argocd.argoproj.io/sync-wave orders CRDs and operators before the apps that use them",
              ],
            },
            {
              t: "ApplicationSets",
              d: "Generate many Applications from a template, for example one per environment or per directory under apps/, so adding a service is adding a folder.",
            },
            {
              t: "Repo layout",
              d: "Separate platform components (operators, Karpenter, KEDA) from workloads (gateway, vLLM, Qdrant), with overlays per environment and image tags bumped by CI commits rather than kubectl.",
            },
            {
              t: "Lab: whole stack via GitOps",
              d: "Bootstrap Argo CD, then deploy the control plane, inference pool, Qdrant and observability entirely from Git. Change the vLLM image tag by commit and watch it roll out with no kubectl apply.",
            },
            {
              t: "Break-fix: manual drift",
              d: "kubectl scale the gateway to 1 by hand and watch selfHeal revert it. Then push a broken manifest, see the sync fail, and recover by reverting the commit.",
            },
          ],
        },
        {
          title: "Day 98 · EKS security",
          summary:
            "The gateway needs Bedrock and S3; nothing else should. On EKS that means pod-level AWS identity, network isolation between namespaces, and admission rules that stop privileged pods.\n\nStudy EKS Pod Identity and how it compares with IRSA, Kubernetes NetworkPolicies (enforced by the VPC CNI network policy agent, Calico or Cilium) and Pod Security Standards enforced by namespace labels.",
          items: [
            {
              t: "EKS Pod Identity",
              d: "Maps a Kubernetes service account to an IAM role through an EKS API association. The Pod Identity Agent serves credentials to the pod, with no OIDC provider or annotation per cluster.",
              example:
                "aws eks create-pod-identity-association \\\n  --cluster-name llm \\\n  --namespace gateway \\\n  --service-account gateway \\\n  --role-arn arn:aws:iam::123456789012:role/gateway-bedrock\n\n# Role trust policy principal: pods.eks.amazonaws.com\n# Actions: sts:AssumeRole, sts:TagSession",
            },
            {
              t: "Pod Identity vs IRSA",
              d: "IRSA uses the cluster's OIDC provider and a role trust policy per cluster; it still works and is needed where Pod Identity isn't supported. Pod Identity is simpler to reuse roles across clusters and supports session tags for ABAC.",
            },
            {
              t: "NetworkPolicies",
              d: "Default-deny per namespace, then allow only needed flows: ingress controller → gateway, gateway → vLLM and Redis, vLLM → nothing but DNS and S3 endpoints.",
              sub: [
                "Enforcement needs a policy engine: the VPC CNI network policy agent, Calico or Cilium",
                "Remember to allow DNS (kube-dns on 53 UDP/TCP) or everything breaks",
              ],
            },
            {
              t: "Pod Security Standards",
              d: "Label namespaces pod-security.kubernetes.io/enforce=restricted to block privileged containers, host paths and root users. GPU system DaemonSets may need baseline or privileged in their own namespace.",
            },
            {
              t: "Other hardening",
              d: "KMS envelope encryption for Secrets, a private or IP-restricted API endpoint, EKS access entries instead of the aws-auth ConfigMap, and IMDSv2 with hop limit 1 so pods can't steal node credentials.",
            },
            {
              t: "Lab: least-privilege gateway",
              d: "Give the gateway service account a Pod Identity role allowing only bedrock:InvokeModel* and one S3 prefix. Prove it can call Bedrock, can't list other buckets, and that a pod in another namespace can't reach vLLM.",
            },
            {
              t: "Break-fix: blocked by default-deny",
              d: "Apply default-deny without a DNS rule and watch the gateway fail to resolve anything. Diagnose with a debug pod, then add the minimum allow rules.",
            },
          ],
        },
        {
          title: "Day 99 · Multi-region DR & runbooks",
          summary:
            "Regions fail, providers throttle, and on-call engineers act at 3 a.m. with whatever is written down. Disaster recovery is a design plus a set of runbooks that someone else can follow.\n\nStudy Route 53 health-checked failover, cross-region Bedrock inference profiles, gateway-level provider fallback, and how to write runbooks that start from a symptom and end with verified recovery.",
          items: [
            {
              t: "Route 53 failover",
              d: "Health checks on each region's gateway endpoint with failover or latency routing. Keep TTLs short, and remember clients and resolvers may cache longer.",
            },
            {
              t: "Cross-region Bedrock profiles",
              d: "Cross-region inference profiles route Bedrock requests across a set of regions to absorb capacity limits. Check data-residency rules before using geography-wide profiles.",
            },
            {
              t: "Gateway fallback chain",
              d: "Primary self-hosted vLLM → Bedrock in-region → Bedrock cross-region profile, driven by circuit breakers and TTFT timeouts. Decide per tenant whether fallback to a different model is acceptable.",
            },
            {
              t: "RTO and RPO for AI state",
              d: "Model weights rebuild from S3; Redis caches can be lost; budgets, prompt registry and cost ledgers can't. Replicate the ledgers (DynamoDB global tables, or S3 replication) and accept cold caches after failover.",
            },
            {
              t: "Runbook structure",
              d: "Each runbook: symptom and alert, impact, first checks with exact queries, mitigations in order of safety, verification, escalation, and follow-up.",
              sub: [
                "GPU OOM loop: KV cache sizing, max-num-seqs, recent config changes",
                "Bedrock 429 storm: quotas, fallback state, per-tenant limits",
                "Redis failure: fail-open vs fail-closed for budgets and cache",
                "Eval regression: which prompt or model version, roll back via registry alias",
                "Spend spike: top tenants and prompts, budget enforcement, kill switch",
              ],
            },
            {
              t: "Lab: five runbooks",
              d: "Write the five runbooks above in the repo, each with the dashboards and Logs Insights or PromQL queries it relies on. Have each one dry-run against your stack by following it literally.",
            },
            {
              t: "Break-fix: regional failover drill",
              d: "Fail the primary health check (block the health path) and measure time until Route 53 and the gateway route to the secondary. Note what broke that the runbook didn't cover.",
            },
          ],
        },
        {
          title: "Day 100 · End-to-end production simulation",
          summary:
            "Components that pass alone often fail together. This day runs the whole stack through a realistic day of operations and records whether it met its SLOs.\n\nRun a release, a traffic surge, a canary model rollout, a node failure and a cost audit in sequence, with dashboards recording throughout. The result is the evidence behind your flagship repos and interview stories.",
          items: [
            {
              t: "Scenario script",
              d: "Write the sequence with times and expected signals before starting: baseline 15 min, release, surge to 3× load, canary 10% → 50% → 100%, kill a GPU node, steady state, cost snapshot.",
            },
            {
              t: "SLOs to record",
              d: "p95 TTFT, p95 ITL, availability (non-5xx share of requests), gateway overhead, and cost per 1M tokens, all measured from the gateway's point of view.",
            },
            {
              t: "Node failure",
              d: "Terminate a GPU instance from EC2 (not a graceful drain) and measure time to replacement, failed requests, and whether the gateway's fallback absorbed them.",
            },
            {
              t: "Cost audit",
              d: "Compare GPU node-hours, Bedrock spend and per-tenant attribution from the ledger against Cost Explorer. Explain any gap above a few percent.",
            },
            {
              t: "Lab: run and record",
              d: "Run the full scenario and publish a report with SLO compliance per phase, Grafana screenshots and the measured cost per 1M tokens. Then tear down to zero GPU nodes.",
            },
            {
              t: "Break-fix: surprise fault",
              d: "Ask a friend, or a script with random choice, to inject one unannounced fault during the run (Redis kill, Bedrock quota cut, bad config commit). Follow the runbook and record time to detect and to mitigate.",
            },
          ],
        },
      ],
      mentalModels: [
        "Scale on the bottleneck: for inference that's queue depth and KV cache, not CPU.",
        "GPU nodes are expensive and scarce; make placement explicit with taints, tolerations and affinity.",
        "A rollout is only safe if in-flight streams survive it; test with real streaming load.",
        "Git is the deployer: if a change isn't in Git, it should be reverted.",
      ],
      exercises: [
        {
          title: "Cold start budget for a GPU replica",
          d: "Break down the time from 'queue crosses threshold' to 'new replica serves its first token' and cut it.",
          steps: [
            "Measure each phase: metric scrape, KEDA/HPA reaction, Karpenter launch, node ready, image pull, weight load, startup probe",
            "Pick the two largest phases and apply a fix (pre-pulled images or a cached AMI/EBS snapshot, weights on instance NVMe from S3 with s5cmd)",
            "Re-measure and write down before/after numbers per phase",
          ],
        },
        {
          title: "Platform failure-mode table",
          steps: [
            "List every component: ingress, gateway, Redis, Qdrant, vLLM, Karpenter, KEDA, Argo CD, Bedrock",
            "For each, write what users see when it fails, how you detect it and the automatic or manual mitigation",
            "Mark which failures you have actually tested this month, and test one that you haven't",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Kubernetes documentation: Concepts",
          url: "https://kubernetes.io/docs/concepts/",
          free: true,
          note: "Read Cluster Architecture, Workloads, Scheduling and Pod Lifecycle",
        },
        {
          kind: "docs",
          title: "Amazon EKS Best Practices Guide",
          url: "https://docs.aws.amazon.com/eks/latest/best-practices/introduction.html",
          free: true,
          note: "The networking, security, Karpenter and AI/ML sections are directly relevant",
        },
        {
          kind: "docs",
          title: "Karpenter documentation",
          url: "https://karpenter.sh/docs/",
          free: true,
          note: "Concepts: NodePools, NodeClasses and Disruption",
        },
        {
          kind: "docs",
          title: "KEDA documentation",
          url: "https://keda.sh/docs/",
          free: true,
          note: "See the Prometheus and AWS SQS scalers",
        },
        {
          kind: "docs",
          title: "Argo CD documentation",
          url: "https://argo-cd.readthedocs.io/en/stable/",
          free: true,
        },
        {
          kind: "docs",
          title: "NVIDIA GPU Operator documentation",
          url: "https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/index.html",
          free: true,
        },
        {
          kind: "docs",
          title: "Amazon EKS User Guide",
          url: "https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html",
          free: true,
          note: "Look up Pod Identity, access entries and network policies here",
        },
      ],
    },
    {
      id: "4.2",
      title: "Flagship Portfolio & Interview Mastery",
      weeks: "Days 101–110",
      deliverable:
        "Three reproducible flagship repos, two published case studies with real numbers, a rewritten resume and profiles, two consulting offers, and rehearsed system design, war-story and mock-interview answers.",
      summary:
        "Hiring managers and clients judge what they can check in a few minutes: a README with numbers, a diagram, a one-command deploy, and a person who can defend every choice. This block converts three months of labs into that evidence.\n\nThe second half is interview practice: two system designs with capacity and cost math, six incident stories told as root-cause narratives, and a full timed mock loop. Practise out loud and on a clock; reading answers is not the same skill.",
      topics: [
        {
          title: "Day 101 · Flagship repo 1: cloud platform",
          summary:
            "Repo 1 shows you can build and operate AWS infrastructure: Terraform modules, ECS and EKS, networking, security and teardown. A reviewer should understand it in five minutes and deploy it in under an hour.\n\nClean the modules, draw the architecture, write the security posture notes, and make deploy and destroy single commands that you have just tested from a clean account or workspace.",
          items: [
            {
              t: "README structure",
              d: "Problem, architecture diagram, key numbers (p95, cost per 100K requests, idle cost), how to deploy, how to destroy, trade-offs, what you'd do next.",
            },
            {
              t: "Module hygiene",
              d: "Pinned provider versions, variable validation, outputs documented, no hard-coded account IDs or regions, checkov or tfsec passing in CI.",
            },
            {
              t: "Security posture notes",
              d: "A short page: what is private, how identity works (OIDC, Pod Identity), encryption and key ownership, and known gaps you accepted.",
            },
            {
              t: "One-command deploy and destroy",
              d: "make up / make down (or scripts) that run in the right order and end with a check that nothing billable remains.",
            },
            {
              t: "Target: repo 1 at 10/10",
              d: "A fresh clone, following only the README, deploys, passes the smoke test and destroys cleanly, with no step you had to explain verbally.",
            },
            {
              t: "Review: stranger test",
              d: "Ask someone (or a fresh AI agent with no context) to follow the README exactly and list every place they got stuck. Fix each one.",
            },
          ],
        },
        {
          title: "Day 102 · Flagship repo 2: inference",
          summary:
            "Repo 2 shows you understand GPU inference from the math up: KV cache sizing, engine tuning and when self-hosting beats Bedrock or SageMaker. Its value is in the numbers and in whether others can reproduce them.\n\nPublish the benchmark harness, the VRAM and concurrency calculator, the tuning results and the cost-crossover charts, with the exact instance types, engine versions and flags used.",
          items: [
            {
              t: "Reproducibility metadata",
              d: "Record engine version, model and quantization, instance type, driver and CUDA versions, flags and workload definition next to every result.",
            },
            {
              t: "Headline charts",
              d: "Latency vs concurrency with the SLO knee marked, throughput vs cost, and the Bedrock vs SageMaker vs self-hosted crossover by daily volume.",
            },
            {
              t: "Calculator",
              d: "The KV cache and VRAM planner as a CLI or notebook, with a worked example in the README showing its estimate against the measured maximum batch.",
            },
            {
              t: "Tuning log",
              d: "Each knob (gpu-memory-utilization, max-num-seqs, chunked prefill, prefix caching, FP8/AWQ) with before/after numbers and an explanation of why it moved.",
            },
            {
              t: "Target: repo 2 at 10/10",
              d: "Someone with an AWS account can run one benchmark end to end from the README and get numbers within about 10% of yours, then tear down.",
            },
            {
              t: "Review: numbers hold up",
              d: "Check every number in the README traces to a committed raw result file, and that the cost math states its assumptions (utilisation, pricing date, region).",
            },
          ],
        },
        {
          title: "Day 103 · Flagship repo 3: gateway",
          summary:
            "Repo 3 shows you can build the control plane enterprises need around models: routing, limits, budgets, caching, guardrails, tracing and eval gates. It is the most directly sellable of the three.\n\nPublish the proxy, the Redis rate and budget engine, the dashboards and the GitHub Actions eval gate, with a demo that a reviewer can run locally in ten minutes.",
          items: [
            {
              t: "Local demo",
              d: "docker compose up starts the gateway, Redis, a mock or small model backend, Langfuse or Grafana, and a synthetic traffic generator with dashboards pre-loaded.",
            },
            {
              t: "Guarantees section",
              d: "State what the gateway guarantees and how it was tested: no budget overspend under concurrency, no cross-tenant cache bleed, measured p95 overhead, fail-open or fail-closed behaviour on Redis loss.",
            },
            {
              t: "Eval gate demo",
              d: "A linked pull request where a deliberate prompt regression was blocked by CI, with the posted diff table.",
            },
            {
              t: "API contract",
              d: "OpenAI-compatible endpoints, headers for tenant and routing hints, error codes for limits and budgets, documented with examples.",
            },
            {
              t: "Target: repo 3 at 10/10",
              d: "A reviewer launches the full platform locally in under 10 minutes and sees live per-tenant spend, cache hit rate and TTFT on the dashboard.",
            },
            {
              t: "Review: 5-minute skim",
              d: "Time yourself reading only the README top section and diagram. If the value and the numbers aren't clear in five minutes, rewrite the top.",
            },
          ],
        },
        {
          title: "Day 104 · Two case studies",
          summary:
            "Repos prove you can build; case studies prove you can explain decisions to people who won't read code. They also give you something specific to send in every outreach message.\n\nWrite two articles, one from the inference benchmarks and one from the control plane, each with real graphs, a failure post-mortem and the cost math.",
          items: [
            {
              t: "Case study shape",
              d: "Context and constraint, what you tried, the numbers, what broke and why, the decision and its trade-off, and what you'd do at 10× scale.",
            },
            {
              t: "Lead with a result",
              d: "Open with the outcome in one sentence with a number, e.g. the TTFT reduction from prefix caching on a shared 4,000-token prefix, then explain how.",
            },
            {
              t: "Post-mortem section",
              d: "One real failure from your labs told blamelessly: detection, impact, root cause, fix, and the guardrail added so it can't recur.",
            },
            {
              t: "Charts",
              d: "Two or three charts at most, each with labelled axes, units and the one conclusion it supports stated in the caption.",
            },
            {
              t: "Target: two published articles",
              d: "Both case studies live on your portfolio site (and cross-posted where your audience reads), each linking to its repo.",
            },
            {
              t: "Review: engineer and manager",
              d: "Have one engineer check the technical claims and one non-specialist summarise the article back to you in two sentences. Fix what either misread.",
            },
          ],
        },
        {
          title: "Day 105 · Resume for AI infrastructure",
          summary:
            "Recruiters and ATS filters scan for role keywords and evidence of impact. Your resume should read as production AI infrastructure and LLMOps experience, grounded in what you actually built and measured.\n\nRewrite it around outcomes, with numbers from your past work and from the flagship repos, and tailor variants for AI Infra, LLMOps and Cloud/Platform roles.",
          items: [
            {
              t: "Positioning line",
              d: "One line at the top that names the role you want and your strongest proof, e.g. software engineer focused on production LLM infrastructure on AWS. Only claim years and titles you actually have.",
            },
            {
              t: "Impact bullets",
              d: "Action + system + measured result: latency cut, cost per 1M tokens, uptime, incidents prevented. Mark lab results as projects, not employment.",
            },
            {
              t: "ATS-clean format",
              d: "Single column, standard headings, no tables or images for text, keywords from the job description (EKS, Terraform, vLLM, Bedrock, OpenTelemetry) where they are true.",
            },
            {
              t: "Variants",
              d: "Three versions differing in summary and bullet order: AI Infra (GPU serving, Kubernetes), LLMOps (gateway, evals, observability), Cloud/Platform (Terraform, networking, CI/CD).",
            },
            {
              t: "Target: final 1–2 page resume",
              d: "A finished PDF and plain-text version per variant, every bullet with a number or a concrete outcome.",
            },
            {
              t: "Review: six-second scan",
              d: "Give it to someone for six seconds and ask what role you're targeting and your best result. If they can't say, tighten the top third.",
            },
          ],
        },
        {
          title: "Day 106 · Profiles & consulting offers",
          summary:
            "People check GitHub and LinkedIn before replying. Those profiles should tell the same story as the resume and point to the flagship work.\n\nAlign headline, summary and pinned repos, then write two fixed-scope consulting offers, so contract leads have something concrete to buy.",
          items: [
            {
              t: "GitHub",
              d: "Pin the three flagship repos, add a profile README with one line per repo and its headline number, and archive or hide stale experiments.",
            },
            {
              t: "LinkedIn",
              d: "Headline naming AI infrastructure / LLMOps and AWS, an About section with your proof and contact, Featured links to the two case studies.",
            },
            {
              t: "Offer 1: inference cost & latency audit",
              d: "Fixed scope: measure current TTFT, throughput and cost per 1M tokens, identify the top levers, deliver a report with a prioritised plan. State inputs needed, duration and deliverables.",
            },
            {
              t: "Offer 2: AI gateway & eval setup",
              d: "Fixed scope: deploy a gateway with limits, budgets, tracing and a CI eval gate on the client's cloud, with handover docs and a runbook.",
            },
            {
              t: "Target: profiles and offer sheet",
              d: "Public profiles updated, and a one-page offer sheet (PDF or web page) describing both packages, outcomes, scope boundaries and how to start.",
            },
            {
              t: "Review: consistency check",
              d: "Read resume, GitHub, LinkedIn and offer sheet side by side and confirm role, claims and numbers match exactly.",
            },
          ],
        },
        {
          title: "Day 107 · System design: multi-tenant serving",
          summary:
            "The most common AI infrastructure design question is some version of: serve many tenants with LLMs, reliably and cheaply. Strong answers move from requirements to numbers to architecture to failure modes.\n\nPractise designing a platform for 100K+ requests a day, out loud, in 30 minutes, with capacity and cost math on the whiteboard.",
          items: [
            {
              t: "Requirements first",
              d: "Ask about traffic shape (peak vs average), prompt and output lengths, latency SLOs, tenant isolation, data residency and budget before drawing anything.",
            },
            {
              t: "Capacity math",
              d: "Convert requests a day to peak tokens per second, then to GPU count using measured per-GPU throughput at the SLO, then to monthly cost. Show the arithmetic.",
            },
            {
              t: "Architecture",
              d: "Ingress and auth → gateway (limits, budgets, cache, routing) → prefix-aware routing to vLLM pools, optional disaggregated prefill/decode → fallback to Bedrock. Observability and ledger alongside.",
            },
            {
              t: "Failure modes",
              d: "Spot loss, a noisy tenant, KV cache saturation, provider throttling, cache poisoning across tenants. Give the mitigation for each.",
            },
            {
              t: "Target: 30-minute walkthrough",
              d: "Deliver the full design in 30 minutes, recorded, including the capacity and cost math and three trade-offs you explicitly chose.",
            },
            {
              t: "Review: replay the recording",
              d: "Watch it back and note where you skipped requirements, hand-waved numbers or didn't name a trade-off. Redo the weakest five minutes.",
            },
          ],
        },
        {
          title: "Day 108 · System design: regulated RAG",
          summary:
            "Enterprise buyers in health, finance and legal ask the same thing: can we use LLMs on sensitive data without leaking it or regressing quality? The answer is mostly architecture, controls and evidence.\n\nPractise designing a SOC 2 / HIPAA-ready internal RAG platform on AWS and defending it on security, privacy and regression prevention.",
          items: [
            {
              t: "Private network path",
              d: "VPC with private subnets, PrivateLink endpoints for Bedrock, S3 and other services, no public egress from data or inference tiers.",
            },
            {
              t: "Data protection",
              d: "KMS customer-managed keys, PII redaction before logging and before any external call, S3 data capture with retention and access logging, Bedrock Guardrails on input and output.",
            },
            {
              t: "Access control in retrieval",
              d: "Document-level permissions enforced at query time so users only retrieve what they may see. Never rely on the prompt to hide data.",
            },
            {
              t: "Quality and FinOps",
              d: "Offline CI evals on a golden set gate every prompt, model or chunking change; per-department cost chargeback from the ledger.",
            },
            {
              t: "Target: 30-minute defence",
              d: "Present the design in 30 minutes and answer five hard questions (audit trail, data residency, breach containment, model change control, cost ownership).",
            },
            {
              t: "Review: controls map",
              d: "Check every security claim maps to a specific AWS control or code path, and that you can say how an auditor would verify it.",
            },
          ],
        },
        {
          title: "Day 109 · War-story drills",
          summary:
            "Interviewers trust engineers who can explain what broke, how they found out and what they changed. Your labs gave you real incidents; this day turns them into crisp stories.\n\nWrite and rehearse six two-minute root-cause narratives, each with a specific symptom, the diagnosis path, the fix and the prevention.",
          items: [
            {
              t: "Story skeleton",
              d: "Use a STAR shape weighted towards the diagnosis.",
              example:
                "Situation: streaming chat p95 TTFT jumped from 0.8 s to 6 s at peak.\nTask: restore the SLO without adding GPUs.\nAction: checked gateway vs engine timings → engine queue growing;\n        vllm num_requests_waiting rising, gpu_cache_usage_perc at 98%;\n        long RAG prompts stalling decodes → enabled chunked prefill,\n        lowered max-num-seqs, added KEDA scaling on waiting requests.\nResult: p95 TTFT back to 0.9 s at the same load; alert added on cache usage > 90%.",
            },
            {
              t: "The six incidents",
              d: "Prepare one story for each.",
              sub: [
                "KV cache OOM on long contexts",
                "SSE stalls caused by proxy buffering",
                "Spot GPU preemption cascade",
                "Cache poisoning across tenants",
                "Prompt drift after a model version change",
                "NAT Gateway bill shock from weight downloads",
              ],
            },
            {
              t: "Honesty about scope",
              d: "Say clearly which incidents happened in production work and which in your labs. Lab stories are still strong if the diagnosis is real and specific.",
            },
            {
              t: "Follow-up depth",
              d: "For each story, prepare answers to 'how did you know it was that?', 'what else did you rule out?' and 'what would you do differently?'.",
            },
            {
              t: "Target: six rehearsed answers",
              d: "All six written and spoken aloud in under two minutes each, recorded at least once.",
            },
            {
              t: "Review: specificity check",
              d: "Each story must name a metric, a tool or query, and a number. Rewrite any story that could have been told by someone who wasn't there.",
            },
          ],
        },
        {
          title: "Day 110 · Full timed mock loop",
          summary:
            "Interviews are a performance under time pressure, and the only way to practise that is under time pressure. A full mock loop shows which skill breaks first.\n\nRun a 45-minute AI infrastructure design, a 30-minute live debugging or Terraform/Python exercise and a 30-minute behavioural and trade-off round, then score yourself and drill the weakest part the same day.",
          items: [
            {
              t: "Design round",
              d: "45 minutes on a prompt you haven't prepared (ask a peer or an AI to pick one). Requirements, numbers, architecture, failures, trade-offs.",
            },
            {
              t: "Hands-on round",
              d: "30 minutes: debug a broken Kubernetes manifest or Terraform module, or write an async Python client that measures TTFT, while talking through your thinking.",
            },
            {
              t: "Behavioural round",
              d: "30 minutes: conflict, failure, ambiguity, and defending a technical trade-off to someone who disagrees.",
            },
            {
              t: "Scoring rubric",
              d: "Score 1–4 on requirements gathering, quantitative reasoning, depth on follow-ups, communication, and time management.",
            },
            {
              t: "Target: scored loop",
              d: "All three rounds completed on the clock and scored, with the lowest-scoring skill drilled for an hour the same day.",
            },
            {
              t: "Review: compare to Day 107",
              d: "Compare scores and recordings against your earlier design drill and note which habits improved and which didn't.",
            },
          ],
        },
      ],
      mentalModels: [
        "If it can't be reproduced, it doesn't count as proof.",
        "Lead with numbers; explain the method second.",
        "Interviews test reasoning out loud under time pressure; practise exactly that.",
        "Every claim on a resume should survive three follow-up questions.",
      ],
      exercises: [
        {
          title: "Portfolio review by a stranger",
          steps: [
            "Send the three repos and two case studies to an engineer who hasn't seen them",
            "Ask them to tell you, after 10 minutes, what you're good at and what they'd hire you for",
            "Compare their answer with your positioning line and fix the gap",
          ],
        },
        {
          title: "Question bank",
          d: "Build a bank of likely questions from 10 real AI Infra / LLMOps job descriptions.",
          steps: [
            "Extract the recurring requirements and tools",
            "Write one question per requirement that an interviewer might ask",
            "Answer each in three bullet points and mark the ones you can't answer yet as study items",
          ],
        },
      ],
      resources: [
        {
          kind: "book",
          title: "Designing Machine Learning Systems (Chip Huyen)",
          url: "https://www.oreilly.com/library/view/designing-machine-learning-systems/9781098107956/",
          note: "Deployment, monitoring and data distribution shifts; good material for design rounds",
        },
        {
          kind: "book",
          title: "AI Engineering (Chip Huyen)",
          url: "https://www.oreilly.com/library/view/ai-engineering/9781098166298/",
          note: "Evaluation, inference optimisation and architecture of foundation-model apps",
        },
        {
          kind: "book",
          title: "Site Reliability Engineering (Google)",
          url: "https://sre.google/sre-book/table-of-contents/",
          free: true,
          note: "Read the chapters on SLOs, postmortem culture and emergency response for war stories",
        },
        {
          kind: "book",
          title: "The Site Reliability Workbook (Google)",
          url: "https://sre.google/workbook/table-of-contents/",
          free: true,
        },
        {
          kind: "practice",
          title: "System Design Primer",
          url: "https://github.com/donnemartin/system-design-primer",
          free: true,
          note: "General system design practice; adapt the method to AI serving",
        },
      ],
    },
    {
      id: "4.3",
      title: "Market Launch, Outreach & Closing",
      weeks: "Days 111–120",
      deliverable:
        "A tracked pipeline of 45 targets, three waves of tailored applications and outreach, a published technical post, follow-ups and referrals sent, a negotiation sheet, and a weekly operating rhythm that continues until a contract or offer is signed.",
      summary:
        "Finding the right role or client is a pipeline problem: enough qualified targets, messages specific enough to get replies, consistent follow-up, and preparation for each stage. Treat it with the same measurement you used on latency.\n\nEvery message should point to one piece of proof relevant to the reader's stack. Track sends, replies and stages, and adjust the message, not just the volume, when conversion is low.",
      topics: [
        {
          title: "Day 111 · Build the target pipeline",
          summary:
            "Volume without targeting wastes your best proof on companies that don't need it. A good pipeline lists teams that run LLMs in production, on AWS or Kubernetes, and are hiring or buying help now.\n\nResearch 30 companies and 15 agencies or contract leads, find the actual decision makers, and set up a tracker you'll update daily.",
          items: [
            {
              t: "Target criteria",
              d: "Remote-friendly, runs or is building LLM features in production, AWS or Kubernetes in the stack, and an open AI Infra, LLMOps, ML Platform or Platform role (or visible pain such as cost or reliability).",
            },
            {
              t: "Where to find them",
              d: "Job boards filtered by stack, engineering blogs, funding announcements, conference speaker lists, open-source users of vLLM, LiteLLM or KEDA, and agencies that sell AI implementation.",
            },
            {
              t: "Finding contacts",
              d: "Hiring manager, head of platform or founder for small companies; note their public writing or talks so outreach can reference something real.",
            },
            {
              t: "Tracker layout",
              d: "One row per target with stages you'll actually update.",
              example:
                "Company | Type (FTE/contract) | Role/need | Stack signals | Contact | Source\n| Proof to send | Stage | Last touch | Next action | Next date | Notes\n\nStages: Researched → Applied/Pitched → Replied → Screen → Technical\n        → Final → Offer/Proposal → Closed (won/lost)",
            },
            {
              t: "Target: 45 qualified targets",
              d: "30 companies and 15 agency/contract leads in the tracker, each with a named contact, stack signals and the proof piece you'll send.",
            },
            {
              t: "Review: qualification check",
              d: "Remove any target where you can't name a specific reason your work is relevant to them; replace it with a better one.",
            },
          ],
        },
        {
          title: "Day 112 · Wave 1 applications & outreach",
          summary:
            "A tailored application paired with a short direct note to the hiring manager gets far more replies than an application alone. The note works when it shows you understand their problem and links proof.\n\nSend 12 tailored applications and 12 direct technical outreach notes, each pointing to the case study closest to their stack.",
          items: [
            {
              t: "Tailoring",
              d: "Pick the resume variant, reorder bullets to match the job's top three requirements, and use their terms where they are true for you.",
            },
            {
              t: "Outreach note",
              d: "Four short parts: why them (something specific), what you've done that matches (one number), a link to the proof, and a small ask (a 15-minute chat).",
            },
            {
              t: "Message length",
              d: "Under about 120 words. If it needs scrolling, it won't be read.",
            },
            {
              t: "Log everything",
              d: "Record each send in the tracker with date, version of message and proof sent, so you can see later what converts.",
            },
            {
              t: "Target: 12 + 12 sent",
              d: "12 tailored applications and 12 direct outreach notes sent and logged by end of day.",
            },
            {
              t: "Review: specificity test",
              d: "Before sending, swap the company name for another. If the note still makes sense, it isn't specific enough; rewrite it.",
            },
          ],
        },
        {
          title: "Day 113 · Publish a technical breakdown",
          summary:
            "A public post with real charts brings inbound interest and gives every later message something to point to. It works best when it teaches one concrete result rather than summarising everything.\n\nPublish an architectural breakdown from your benchmark data on LinkedIn and one developer community, and respond to technical comments.",
          items: [
            {
              t: "Pick one result",
              d: "One measured finding, e.g. how prefix caching and routing reduced cost per 1M tokens in your benchmark, with the setup stated honestly.",
            },
            {
              t: "Post structure",
              d: "Hook with the number, the setup in two lines, one chart, three takeaways, caveats, and a link to the full case study and repo.",
            },
            {
              t: "Where to post",
              d: "LinkedIn plus one community your target readers use (a relevant subreddit, Hacker News, a Discord or forum for vLLM, Kubernetes or MLOps), following each venue's rules on self-promotion.",
            },
            {
              t: "Engage",
              d: "Reply to technical comments within the day with substance; questions and corrections are a chance to show depth.",
            },
            {
              t: "Target: post live",
              d: "The post published in at least two places, with every comment answered within 24 hours.",
            },
            {
              t: "Review: claim check",
              d: "Confirm every number in the post matches the repo results and that caveats (hardware, model, workload) are stated in the post itself.",
            },
          ],
        },
        {
          title: "Day 114 · Wave 2 & contract proposals",
          summary:
            "Contract clients buy outcomes, not hours. A proposal that names their problem, a fixed scope and a measurable result stands out from generic bids.\n\nApply to 12 more roles and send 5 outcome-based proposals using the two consulting offers.",
          items: [
            {
              t: "Adjust from Wave 1",
              d: "Look at Wave 1 replies so far and change the message or targeting, not just the volume, before sending Wave 2.",
            },
            {
              t: "Proposal structure",
              d: "Their problem in their words, the outcome you'll deliver, scope and what's excluded, timeline, what you need from them, price or pricing basis, and proof.",
            },
            {
              t: "Scope boundaries",
              d: "Name what is out of scope (ongoing on-call, model training, application features) to prevent scope creep.",
            },
            {
              t: "Cloud costs",
              d: "State that cloud and model API costs during the engagement are billed to the client's account, not absorbed by you.",
            },
            {
              t: "Target: 17 submissions",
              d: "12 role applications and 5 contract proposals sent and tracked.",
            },
            {
              t: "Review: proposal read-back",
              d: "Read each proposal as the client: can you tell in 30 seconds what you get, when, and how success is measured?",
            },
          ],
        },
        {
          title: "Day 115 · Live coding & IaC speed drill",
          summary:
            "Technical screens often include a timed hands-on task. Knowing the material isn't enough if you're slow to write correct Terraform, manifests or async Python from scratch.\n\nDo two 45-minute drills with no copy-paste from your repos, then review for syntax, correctness and security mistakes.",
          items: [
            {
              t: "Drill A: Terraform",
              d: "From scratch: a VPC module with private subnets, an S3 bucket with KMS encryption and blocked public access, and an IAM role with a least-privilege policy.",
            },
            {
              t: "Drill B: manifests",
              d: "From scratch: a Deployment with probes, resources and security context, a Service, a PodDisruptionBudget and a NetworkPolicy.",
            },
            {
              t: "Drill C: async Python",
              d: "An asyncio script that sends concurrent streaming requests to an OpenAI-compatible endpoint and reports TTFT and ITL percentiles.",
            },
            {
              t: "Talk while coding",
              d: "Narrate decisions as you type, the way an interviewer expects, and say when you'd check the docs.",
            },
            {
              t: "Target: two clean drills",
              d: "Two drills completed within 45 minutes each, with zero syntax errors (terraform validate, kubectl apply --dry-run=server, script runs) and no security findings from checkov or kube-score.",
            },
            {
              t: "Review: diff against your repo",
              d: "Compare each drill with your polished version and list what you forgot; drill those parts again tomorrow.",
            },
          ],
        },
        {
          title: "Day 116 · Follow-ups & discovery prep",
          summary:
            "Many replies come after the second or third touch. A follow-up works when it adds something new rather than asking whether they saw the first message.\n\nSend value-add follow-ups to Wave 1 and prepare discovery questions for recruiters, engineering managers and contract clients.",
          items: [
            {
              t: "Value-add follow-up",
              d: "A short note with something new: a relevant result, a thought on their published architecture, or your new post. Two follow-ups maximum, spaced several days apart.",
            },
            {
              t: "Questions for recruiters",
              d: "Role level and scope, team size, interview stages, timeline, remote and location constraints, compensation band.",
            },
            {
              t: "Questions for engineering managers",
              d: "What's running in production today, the biggest infra pain, how they measure success in this role in six months, on-call expectations.",
            },
            {
              t: "Questions for contract clients",
              d: "Current stack and volumes, the outcome they need, who decides and signs, budget range, deadline, and access you'll need.",
            },
            {
              t: "Target: follow-ups and checklist",
              d: "Follow-ups sent to every unanswered Wave 1 target, and a discovery checklist saved for each of the three audiences.",
            },
            {
              t: "Review: follow-up adds value",
              d: "Each follow-up must contain one new piece of information or proof; delete any that only says 'checking in'.",
            },
          ],
        },
        {
          title: "Day 117 · Wave 3 & referrals",
          summary:
            "Referrals and warm introductions convert much better than cold applications. People help when you make it easy: a clear one-line summary of what you do and what you're looking for.\n\nSend Wave 3 applications and reach out to former clients, peers and communities.",
          items: [
            {
              t: "Warm list",
              d: "Former clients, colleagues, classmates and community contacts who know your work, especially anyone at or near a target company.",
            },
            {
              t: "Referral ask",
              d: "Short and specific: what you're focusing on, the role or company, a link to proof, and a ready-to-forward two-line blurb.",
            },
            {
              t: "Community presence",
              d: "Answer questions in vLLM, Kubernetes or MLOps communities with real help; it builds visibility that cold messages can't.",
            },
            {
              t: "Wave 3 applications",
              d: "Apply using what you've learned from Waves 1 and 2 about which roles and messages get replies.",
            },
            {
              t: "Target: Wave 3 + 10 check-ins",
              d: "Wave 3 applications sent and 10 warm network check-ins completed and logged.",
            },
            {
              t: "Review: pipeline metrics",
              d: "Compute reply rate and screen rate by channel (cold application, direct note, referral) and shift effort towards what converts.",
            },
          ],
        },
        {
          title: "Day 118 · Blind spots & take-home readiness",
          summary:
            "Early screens reveal gaps you didn't know you had. Closing each one quickly turns a weak answer into a strong one for the next interview.\n\nList every question you fumbled so far, pick the most important, and build a focused mini-lab or reference note that closes it. Prepare a template for take-home assignments.",
          items: [
            {
              t: "Gap log",
              d: "Every question you couldn't answer well, with who asked, what you said, and what a good answer would include.",
            },
            {
              t: "Mini-lab",
              d: "For the top gap, a small hands-on lab (an hour or two) producing a note or repo you can cite in the next conversation.",
            },
            {
              t: "Take-home template",
              d: "A repo skeleton with README sections (assumptions, design, how to run, trade-offs, what I'd do next), tests and a Makefile, so take-homes start fast and read well.",
            },
            {
              t: "Time-box take-homes",
              d: "Respect the stated time; document what you'd do with more time instead of overbuilding.",
            },
            {
              t: "Target: top gap closed",
              d: "The most important gap has a finished mini-lab or reference note, and the take-home template is committed.",
            },
            {
              t: "Review: re-answer the question",
              d: "Answer the original question aloud again in two minutes and check it now includes specifics and a trade-off.",
            },
          ],
        },
        {
          title: "Day 119 · Negotiation playbook",
          summary:
            "Negotiating without preparation means accepting the first number. Decide your bands and terms before an offer arrives, when you can think clearly.\n\nWrite a negotiation sheet covering salary bands, contract rates, scope, IP and cost terms, with scripts for the common conversations.",
          items: [
            {
              t: "Market research",
              d: "Gather compensation data for your target roles and regions from sources such as levels.fyi, Glassdoor, public salary ranges in job posts and peers. Write down sources and dates.",
            },
            {
              t: "Bands",
              d: "Target, acceptable and walk-away numbers for full-time salary and for remote contract day or monthly rates in USD, set from your research and your needs.",
            },
            {
              t: "Contract terms",
              d: "Scope boundaries and change process, payment schedule, IP ownership (yours for pre-existing tools, theirs for deliverables), confidentiality, termination notice, and cloud costs billed to the client.",
            },
            {
              t: "Scripts",
              d: "Short answers for: expected salary question before an offer, receiving an offer, countering, and declining politely while keeping the door open.",
            },
            {
              t: "Target: negotiation sheet",
              d: "A one-page sheet with bands, non-negotiables, trade-offs you'd accept, contract terms and four scripts, ready before the first offer.",
            },
            {
              t: "Review: role-play",
              d: "Role-play the offer and counter conversation with a friend or an AI playing a tough recruiter, and refine the scripts where you hesitated.",
            },
          ],
        },
        {
          title: "Day 120 · Retrospective & operating rhythm",
          summary:
            "Day 120 isn't the end; it's the start of steady execution until something is signed. A retrospective tells you what worked and what to change.\n\nAudit the three repos, the pipeline metrics and conversion rates, and lock in a weekly cadence of applications, pitches and one deep build or article.",
          items: [
            {
              t: "Skills audit",
              d: "Go back through the 120 days and mark each area strong, adequate or weak; pick the two weak areas that most affect your target roles.",
            },
            {
              t: "Repo audit",
              d: "Re-run each flagship repo's deploy and destroy, refresh any stale numbers or versions, and fix broken links.",
            },
            {
              t: "Pipeline metrics",
              d: "Sends, reply rate, screen rate and stage conversion by channel and by message version. Identify the stage where most targets drop.",
            },
            {
              t: "Weekly rhythm",
              d: "A fixed weekly plan: about 15 targeted applications or pitches, follow-ups, one deep engineering build or article, and a weekly metrics review.",
            },
            {
              t: "Target: retrospective done",
              d: "A written retrospective with metrics, the two weak areas and a calendar with the weekly rhythm booked until signed.",
            },
            {
              t: "Review: one change",
              d: "Name the single biggest change to make next week based on the data, and schedule it.",
            },
          ],
        },
      ],
      mentalModels: [
        "Job search is a funnel: measure each stage and fix the leakiest one.",
        "Specific beats volume: one message that references their stack beats ten generic ones.",
        "Sell outcomes with fixed scope, not hours.",
        "Decide your numbers before the conversation, not during it.",
      ],
      exercises: [
        {
          title: "Message A/B test",
          steps: [
            "Write two versions of the outreach note that differ in one thing (the proof linked, or the opening line)",
            "Send each to comparable halves of a wave",
            "Compare reply rates after a week and keep the better version",
          ],
        },
        {
          title: "Discovery call rehearsal",
          d: "Rehearse a contract discovery call end to end.",
          steps: [
            "Have someone play a client with a vague 'our LLM costs are too high' problem",
            "Use your checklist to reach a clear problem statement, success metric and budget range in 20 minutes",
            "Write a one-page proposal from the call within an hour",
          ],
        },
      ],
      resources: [
        {
          kind: "practice",
          title: "levels.fyi",
          url: "https://www.levels.fyi/",
          free: true,
          note: "Compensation data by company and level; check dates and regions",
        },
        {
          kind: "article",
          title: "The STAR method (MIT Career Advising & Professional Development)",
          url: "https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews/",
          free: true,
        },
        {
          kind: "book",
          title: "Never Split the Difference (Chris Voss)",
          url: "https://www.harpercollins.com/products/never-split-the-difference-chris-voss-tahl-raz",
          note: "Negotiation techniques for offer and contract conversations",
        },
        {
          kind: "book",
          title: "Site Reliability Engineering: Postmortem Culture (Google)",
          url: "https://sre.google/sre-book/postmortem-culture/",
          free: true,
          note: "A model for the post-mortem sections of case studies and war stories",
        },
      ],
    },
  ],
};
