import type { Phase } from "../model";

export const phase1: Phase = {
  n: 1,
  title: "Linux, Networking, AWS Core & IaC",
  weeks: "Days 1–30",
  summary:
    "Every LLM platform problem eventually becomes a Linux, network or cloud problem: a model server killed by the OOM killer, a token stream stalled by a buffering proxy, a NAT Gateway bill from pulling weights, a deploy role with too much access. This month builds the layer underneath everything that follows, on CPU workloads where mistakes are cheap.\n\nThe first ten days cover the kernel, the network stack and the AWS primitives (VPC, endpoints, load balancers, IAM, KMS, storage, containers). The next ten put them into Terraform, ECS, CI/CD and the three pillars of observability. The last ten combine everything into a production API platform you deploy, break, load-test and tear down to a $0.00/hr idle bill.",
  modules: [
    {
      id: "1.1",
      title: "Linux Systems, Network Internals & AWS Core Primitives",
      weeks: "Days 1–10",
      deliverable:
        "A Git repo of ten engineering notes with diagrams: a systemd-managed streaming service that drains on SIGTERM, OOM and SSE captures, a 3-AZ VPC with private endpoints, keyless GitHub-to-AWS deploys, KMS-encrypted storage benchmarks and a hardened distroless image in ECR.",
      summary:
        "Inference servers are long-running processes that hold huge amounts of memory and stream bytes over long-lived connections. Knowing how Linux schedules, kills and limits them, and how TCP, TLS and HTTP carry their tokens, is what lets you explain a failure instead of restarting until it goes away.\n\nOn the AWS side these ten days cover the primitives that every later service is built from: the VPC and its routing, private endpoints, load balancers, IAM, KMS, storage throughput and container images. Each is studied for its cost and failure behaviour, not only its feature list.",
      topics: [
        {
          title: "Day 1 · Processes, signals & systemd",
          summary:
            "A model server that is killed mid-stream drops every user's response at once. Graceful shutdown (stop accepting work, finish what is in flight, then exit) is what makes rolling deploys, Spot interruptions and autoscaling invisible to users, and it starts with how Linux delivers signals to processes.\n\nStudy how processes are created and reaped, how the scheduler shares CPU, what each signal means, and how systemd supervises and sandboxes a service. Read the man pages for fork(2), execve(2), signal(7) and systemd.exec(5).",
          items: [
            {
              t: "fork, exec and process lifecycle",
              d: "fork() copies the calling process (copy-on-write), execve() replaces its program, and the parent must wait() for children or they linger as zombies.",
              sub: [
                "Zombie: a dead child whose exit status hasn't been collected; it holds a PID slot but no memory",
                "Orphan: a child whose parent died; it is re-parented to PID 1 (or a subreaper), which must reap it",
                "PID 1 in containers: your app may be PID 1 and must reap children and handle signals, or use tini / --init",
              ],
            },
            {
              t: "Scheduling basics",
              d: "The Linux scheduler (EEVDF since kernel 6.6, CFS before) shares CPU between runnable threads by weight; nice values and cgroup cpu.weight change the shares, cpu.max sets a hard quota.",
              sub: [
                "Run queue length vs CPU count: load average above core count means work is waiting",
                "CPU throttling: a cgroup that exhausts cpu.max is paused until the next period, which shows up as latency spikes, not high CPU",
              ],
            },
            {
              t: "SIGTERM drain vs SIGKILL",
              d: "SIGTERM asks a process to exit and can be caught; SIGKILL (9) cannot be caught or ignored. Orchestrators send SIGTERM, wait a grace period, then SIGKILL.",
              sub: [
                "Drain sequence: stop accepting new connections, fail readiness checks, finish in-flight streams, close, exit 0",
                "SIGINT: Ctrl-C; SIGHUP: often used to reload config",
                "Grace periods: systemd TimeoutStopSec, ECS stopTimeout, Kubernetes terminationGracePeriodSeconds",
              ],
            },
            {
              t: "ulimit and file descriptors",
              d: "Every socket, file and pipe is a file descriptor. A busy streaming server can run out of them long before CPU or memory.",
              sub: [
                "Check: ulimit -n, /proc/<pid>/limits, ls /proc/<pid>/fd | wc -l",
                "systemd sets limits per unit with LimitNOFILE=, not /etc/security/limits.conf",
                "Symptom: 'Too many open files' (EMFILE) on accept()",
              ],
            },
            {
              t: "systemd units and sandboxing",
              d: "systemd supervises services, restarts them on failure and can confine them with namespace and cgroup options.",
              example:
                "[Service]\nExecStart=/opt/app/bin/server\nUser=app\nRestart=on-failure\nKillSignal=SIGTERM\nTimeoutStopSec=60\nLimitNOFILE=65536\nMemoryMax=2G\nProtectSystem=strict\nProtectHome=true\nPrivateTmp=true\nNoNewPrivileges=true\nReadWritePaths=/var/lib/app",
            },
            {
              t: "Lab: SIGTERM-draining streaming service",
              d: "Build a multi-worker Python (uvicorn/gunicorn) or Node service that streams tokens over SSE, run it as a systemd unit, then `systemctl stop` it while 10 clients are mid-stream. Every stream must complete; new connections must be refused; log the drain duration.",
            },
            {
              t: "Break-fix: ignored SIGTERM",
              d: "Remove the signal handler and set TimeoutStopSec=10. Stop the service mid-stream and read `journalctl -u <unit>` to see the SIGKILL after the timeout and the broken client streams. Note the exit status systemd records.",
            },
          ],
          assignment: {
            title: "graceful-drain: a SIGTERM drain test harness",
            brief:
              "Build a small open-source tool that starts a streaming HTTP service, opens N live SSE streams, sends SIGTERM, and reports how many streams finished cleanly versus were cut. It must work against any service given a start command and a URL.",
            steps: [
              "Write a reference Python or Node service that streams tokens over SSE and drains on SIGTERM: stop accepting, finish in-flight streams, exit within a deadline",
              "Write the harness: launch the service, open 50 concurrent streams, send SIGTERM mid-stream, record per-stream completion and the time to exit",
              "Run it against a naive version (no handler) and your draining version, under systemd with TimeoutStopSec set",
              "Add a results table: streams completed, streams cut, exit time, and what happens when the drain exceeds the deadline (SIGKILL)",
              "Publish the repo with a README that shows the before/after table and the systemd unit you used",
            ],
            standout:
              "Most candidates can say 'graceful shutdown'; few can show 50 of 50 streams surviving a deploy signal, and a tool that tests anyone's service for it.",
          },
        },
        {
          title: "Day 2 · Memory, page cache & the OOM killer",
          summary:
            "Model weights, KV caches and tokenizers make inference processes some of the most memory-hungry you will run. When memory runs out the kernel picks a process to kill, and if you don't understand how it chooses, it will pick the wrong one. Weight loading is also an I/O problem: page cache and disk queues decide how fast a 16 GB file reaches RAM.\n\nStudy virtual memory, the difference between resident and mapped memory, how the page cache works, how cgroup v2 memory limits trigger OOM kills, and how to read I/O statistics.",
          items: [
            {
              t: "RSS vs VSZ",
              d: "VSZ is all virtual address space a process has mapped; RSS is what is actually resident in RAM. A memory-mapped 16 GB safetensors file inflates VSZ immediately, RSS only as pages are touched.",
              sub: [
                "PSS: proportional share of shared pages; better for summing across processes",
                "Check: ps -o pid,rss,vsz,cmd, /proc/<pid>/status, /proc/<pid>/smaps_rollup",
              ],
            },
            {
              t: "Anonymous pages vs page cache",
              d: "Anonymous memory (heap, stacks) has no file behind it and can only be swapped; page cache holds file contents and can be dropped and re-read. `free` counts page cache as buff/cache; 'available' is what matters.",
              sub: [
                "Dirty pages: written but not yet flushed to disk",
                "cgroup memory accounting includes page cache, so a container reading large files can hit its limit",
              ],
            },
            {
              t: "Hugepages and swap",
              d: "Hugepages (2 MB or 1 GB) reduce TLB misses for large allocations; transparent hugepages (THP) do it automatically but can cause latency stalls. Swap thrashing turns memory pressure into disk-bound slowness.",
              sub: [
                "Check THP mode: /sys/kernel/mm/transparent_hugepage/enabled",
                "Most container platforms run without swap; on GPU hosts, swapping model memory is never acceptable",
              ],
            },
            {
              t: "OOM killer and oom_score_adj",
              d: "When memory can't be reclaimed, the kernel kills the process with the highest oom_score (mostly its memory use, adjusted by oom_score_adj from -1000 to 1000). In a cgroup, memory.max triggers a cgroup-local OOM kill.",
              sub: [
                "-1000 exempts a process; use for critical agents, never for the main workload",
                "memory.high throttles and reclaims before memory.max kills",
                "Evidence: `dmesg -T | grep -i oom`, memory.events (oom_kill counter) in the cgroup directory",
              ],
            },
            {
              t: "Block I/O and observability tools",
              d: "Read I/O behaviour with standard tools before guessing.",
              sub: [
                "vmstat 1: run queue (r), swap in/out (si/so), I/O wait (wa)",
                "iostat -x 1: per-device throughput, await and %util",
                "perf / bpftrace: where CPU time and syscalls actually go",
              ],
            },
            {
              t: "Lab: cgroup-capped OOM",
              d: "Run a process that allocates memory in a loop inside `systemd-run --scope -p MemoryMax=256M` (or a cgroup v2 directory you create). Capture the kernel OOM log, the memory.events counters, and show how oom_score_adj changes which of two processes dies.",
            },
            {
              t: "Break-fix: page-cache pressure",
              d: "Set MemoryMax low and `cat` a multi-GB file to /dev/null inside the cgroup while your service runs. Watch memory.current and memory.stat (file vs anon) to see page cache being reclaimed, and confirm whether anything gets OOM-killed.",
            },
          ],
          assignment: {
            title: "OOM post-mortem: reproduce and explain a cgroup kill",
            brief:
              "Reproduce a memory-limit kill inside a cgroup v2 slice, capture every signal the kernel leaves, and write it up as a real post-mortem. The point is reading the evidence, not just causing the crash.",
            steps: [
              "Run a Python process that grows RSS inside a systemd scope with MemoryMax set, and a second process with a different oom_score_adj",
              "Capture dmesg/journalctl OOM lines, memory.events counters, /proc/<pid>/status and vmstat output before and during the kill",
              "Show which process the kernel chose and why, then change oom_score_adj and memory.high and show the change in behaviour",
              "Repeat once with page cache pressure (read a large file) to show cache being reclaimed before anonymous memory is killed",
              "Publish a one-page post-mortem in your notes repo: timeline, annotated log lines, root cause, and the settings you would ship",
            ],
            standout:
              "GPU inference servers die from host OOM more often than people admit; an annotated kill log shows you can debug it from evidence, the way on-call work actually happens.",
          },
        },
        {
          title: "Day 3 · TCP, TLS 1.3, HTTP/2 & SSE",
          summary:
            "Every token a user sees travels over TCP, inside TLS, framed by HTTP. Handshake round-trips add directly to time-to-first-byte, connection pooling decides whether those round-trips repeat, and SSE framing is what proxies and load balancers must pass through without buffering.\n\nStudy the TCP handshake and congestion control, socket buffers and accept queues, the TLS 1.3 handshake and ALPN, and how HTTP/1.1, HTTP/2 and Server-Sent Events carry a stream.",
          items: [
            {
              t: "TCP handshake and congestion control",
              d: "A TCP connection costs one round-trip before data flows. Congestion control (CUBIC by default on Linux, BBR optional) limits how fast a new connection can send, which is why reusing warm connections matters.",
              sub: [
                "Slow start: the congestion window starts small and grows per round-trip",
                "Inspect live connections: ss -tin shows cwnd, rtt and retransmits",
              ],
            },
            {
              t: "Socket buffers and accept queues",
              d: "net.core.somaxconn caps the accept queue for listening sockets; when it overflows, new connections are dropped or reset under load. Send and receive buffers (net.ipv4.tcp_rmem/wmem) bound in-flight data.",
              sub: [
                "Check overflows: `nstat -az | grep -i listen` (ListenOverflows, ListenDrops)",
                "The application's listen() backlog is capped by somaxconn",
              ],
            },
            {
              t: "TLS 1.3 handshake and ALPN",
              d: "TLS 1.3 completes in one round-trip (zero with 0-RTT resumption, which is replayable and best avoided for non-idempotent requests). ALPN negotiates HTTP/2 vs HTTP/1.1 inside the handshake.",
              sub: [
                "New connection cost: TCP (1 RTT) + TLS 1.3 (1 RTT) before the first request byte",
                "Check: `openssl s_client -connect host:443 -alpn h2` and `curl -w` timing variables",
              ],
            },
            {
              t: "HTTP/1.1 vs HTTP/2 keep-alive",
              d: "HTTP/1.1 keep-alive reuses a connection for sequential requests; HTTP/2 multiplexes many concurrent streams over one connection. Client-side connection pools decide how many handshakes you pay for.",
              sub: [
                "HTTP/1.1 chunked transfer encoding: lets a server send a response of unknown length piece by piece",
                "HTTP/2 head-of-line blocking still exists at the TCP level when packets are lost",
              ],
            },
            {
              t: "SSE framing",
              d: "Server-Sent Events use Content-Type: text/event-stream; each event is `data:` lines followed by a blank line. OpenAI-style APIs send one JSON chunk per event and finish with `data: [DONE]`.",
              example:
                'HTTP/1.1 200 OK\nContent-Type: text/event-stream\nCache-Control: no-cache\nX-Accel-Buffering: no\n\ndata: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[{"delta":{"content":"lo"}}]}\n\ndata: [DONE]\n',
            },
            {
              t: "Lab: capture a TLS + SSE stream",
              d: "Run your Day 1 service behind TLS. Capture a streamed response with `tcpdump -i any -w sse.pcap port 443` and `curl -N -w '%{time_connect} %{time_appconnect} %{time_starttransfer}'`. Report TCP connect, TLS handshake and first-byte times separately, then repeat over a reused connection.",
            },
            {
              t: "Break-fix: accept queue overflow",
              d: "Set the server backlog and somaxconn very low, then open hundreds of connections at once with a load tool. Watch ListenOverflows climb in nstat and see client-side connection resets or timeouts; restore the values and confirm the counters stop rising.",
            },
          ],
          assignment: {
            title: "Annotated packet capture of one LLM token stream",
            brief:
              "Capture a full TLS 1.3 SSE request from TCP handshake to last token and turn it into an annotated timing diagram. Measure where the first-byte time actually goes.",
            steps: [
              "Stream from a local or hosted OpenAI-compatible endpoint with curl, capturing with tcpdump and exporting TLS keys via SSLKEYLOGFILE",
              "Open it in Wireshark and mark TCP SYN, TLS ClientHello/ServerHello, ALPN result, request, first data frame and stream end",
              "Measure handshake time, time to first byte and inter-chunk gaps; repeat with a reused keep-alive connection and compare",
              "Draw a sequence diagram with the measured milliseconds on each arrow",
              "Publish the diagram and a short post 'Where the first 300 ms of an LLM request go' with your real numbers",
            ],
            standout:
              "It shows you can separate network cost from model cost in TTFT, which is the first question in any latency escalation.",
          },
        },
        {
          title: "Day 4 · VPC, subnets, routing & NAT",
          summary:
            "The VPC decides what can reach your model endpoints and what they can reach. A poor CIDR plan runs out of IP addresses when the cluster grows, and a NAT Gateway in the wrong path quietly bills you per gigabyte for every model weight download.\n\nStudy CIDR arithmetic, multi-AZ subnet tiers, route tables, internet and NAT gateways, how NAT is priced, and VPC Flow Logs.",
          items: [
            {
              t: "CIDR math",
              d: "A /16 holds 65,536 addresses, a /20 holds 4,096, a /24 holds 256. AWS reserves 5 addresses in every subnet (network, VPC router, DNS, future use, broadcast).",
              sub: [
                "Size for growth: Kubernetes with the AWS VPC CNI gives every pod a VPC IP, so private subnets need room",
                "Avoid overlapping ranges with other VPCs and on-premises networks you may later peer with",
              ],
            },
            {
              t: "Public, private and isolated subnets",
              d: "Public subnets route 0.0.0.0/0 to an internet gateway; private subnets route outbound traffic through NAT; isolated subnets have no internet route at all. Spread each tier across three AZs.",
              example:
                "VPC 10.0.0.0/16 (3 AZs)\n  public    10.0.0.0/22   10.0.4.0/22   10.0.8.0/22    ALB, NAT\n  private   10.0.32.0/19  10.0.64.0/19  10.0.96.0/19   app, GPU nodes, pods\n  isolated  10.0.128.0/22 10.0.132.0/22 10.0.136.0/22  databases, inference (no internet)\n  spare     10.0.140.0 – 10.0.255.255 for later tiers",
            },
            {
              t: "Route tables, IGW and NAT Gateway",
              d: "Each subnet has one route table; the most specific route wins. A NAT Gateway lives in a public subnet and is zonal, so use one per AZ to avoid cross-AZ data charges and a single point of failure.",
            },
            {
              t: "NAT economics",
              d: "NAT Gateways bill per hour per gateway plus per GB processed, on top of normal data transfer. Large, repeated downloads through NAT add up fast. Rates below are approximate us-east-1 list prices; check current pricing.",
              example:
                "10 TB/month of model weights pulled through NAT (approx. us-east-1)\n  data processing  10,240 GB × $0.045/GB ≈ $461\n  3 NAT gateways   3 × $0.045/h × 730 h  ≈ $99\n  total            ≈ $560/month, before internet data transfer\nSame pulls from S3 via a Gateway endpoint: $0 processing charge",
            },
            {
              t: "VPC Flow Logs",
              d: "Record accepted and rejected connections at the ENI, subnet or VPC level to CloudWatch Logs or S3. They show who talked to whom and how many bytes moved, not packet contents.",
              sub: [
                "Use them to find unexpected NAT traffic and verify that private paths are actually used",
                "Custom formats can add fields like pkt-srcaddr and flow-direction",
              ],
            },
            {
              t: "Lab: 3-AZ VPC and NAT cost sheet",
              d: "Build a 3-AZ VPC with public, private and isolated tiers (console or CLI today; Terraform later). Write down the CIDR plan, route tables and the NAT cost calculation for 10 TB/month of weight downloads, and estimate how much a single shared NAT would save and risk.",
            },
            {
              t: "Break-fix: missing route",
              d: "Remove the 0.0.0.0/0 route from one private subnet's route table and try `curl https://example.com` from an instance there. Confirm the timeout, find the REJECT or missing entries in Flow Logs, and restore the route.",
            },
          ],
          assignment: {
            title: "NAT cost calculator for model-weight traffic",
            brief:
              "Build a small calculator (CLI or one-page web tool) that estimates monthly NAT Gateway, endpoint and data transfer cost for a given VPC layout and traffic profile. Pair it with a reusable 3-AZ VPC Terraform layout.",
            steps: [
              "Write the 3-AZ public/private/isolated CIDR plan and a Terraform layout for it, with one NAT per AZ as a variable",
              "Write the calculator: inputs are AZ count, GB/month through NAT, GB to S3, and whether gateway endpoints exist; output is hourly plus per-GB cost",
              "Load current us-east-1 prices from a config file you date-stamp, so the numbers can be updated",
              "Run three scenarios: 10 TB/month of weights through NAT, the same with an S3 gateway endpoint, and a single shared NAT",
              "Publish the repo with the scenario table in the README and a note on the cross-AZ trade-off of a single NAT",
            ],
            standout:
              "Teams get surprised by NAT bills; a tool that shows the monthly saving of one endpoint in dollars is the kind of thing a CTO forwards to their team.",
          },
        },
        {
          title: "Day 5 · VPC endpoints & PrivateLink",
          summary:
            "VPC endpoints let private subnets reach AWS services over the AWS network without NAT or a public IP. For LLM workloads that means model weights from S3, images from ECR and calls to Bedrock never cross the internet, and the NAT processing charge disappears.\n\nStudy the two endpoint types, private DNS, endpoint policies, and which services a typical private inference subnet needs.",
          items: [
            {
              t: "Gateway endpoints",
              d: "Available for S3 and DynamoDB only. They add a route (a prefix list) to your route tables and have no hourly or data charge.",
              sub: [
                "Same-region only: S3 buckets in other regions still go through NAT",
                "Endpoint policies can restrict which buckets are reachable",
              ],
            },
            {
              t: "Interface endpoints (PrivateLink)",
              d: "An ENI with a private IP in your subnets that fronts an AWS service (ECR, STS, Secrets Manager, CloudWatch Logs, Bedrock runtime and many more) or a partner/own service. Billed per AZ per hour plus per GB.",
              sub: [
                "Private DNS: the service's normal hostname resolves to the endpoint's private IPs inside the VPC",
                "Security groups on the endpoint ENI control which sources may use it",
              ],
            },
            {
              t: "Endpoints a private ECS/EKS subnet needs",
              d: "To pull images and run without NAT: ECR API (ecr.api), ECR Docker (ecr.dkr), S3 gateway (image layers live in S3), STS, CloudWatch Logs, plus Secrets Manager / SSM / KMS if used, and bedrock-runtime for Bedrock calls.",
            },
            {
              t: "Endpoint policies",
              d: "A resource policy on the endpoint that limits what can be done through it, for example only your organisation's buckets, which helps prevent data exfiltration to attacker-owned buckets.",
              example:
                '{\n  "Statement": [{\n    "Effect": "Allow",\n    "Principal": "*",\n    "Action": ["s3:GetObject", "s3:ListBucket"],\n    "Resource": ["arn:aws:s3:::my-model-weights", "arn:aws:s3:::my-model-weights/*"]\n  }]\n}',
            },
            {
              t: "Endpoints vs NAT cost",
              d: "Interface endpoints cost per AZ-hour per endpoint, so ten endpoints in three AZs are a fixed monthly bill. Compare that against NAT processing for your expected traffic; the S3 gateway endpoint is almost always worth it.",
            },
            {
              t: "Lab: private S3 and ECR pulls",
              d: "Add an S3 gateway endpoint and ECR API, ECR DKR and STS interface endpoints to the Day 4 VPC. From an instance in an isolated subnet, `dig` the ECR hostname to show private IPs, pull an image and an S3 object, and confirm in Flow Logs that no traffic goes to a NAT Gateway.",
            },
            {
              t: "Break-fix: private DNS off",
              d: "Disable private DNS on the ECR interface endpoint and retry the image pull from the isolated subnet. Diagnose with `dig` (public IPs returned) and the pull timeout, then re-enable it.",
            },
          ],
          assignment: {
            title: "Terraform module: private endpoints bundle",
            brief:
              "Package the S3 gateway endpoint plus ECR, STS, Secrets Manager, CloudWatch Logs and Bedrock interface endpoints into one reusable Terraform module with sane security groups. Prove traffic stays private.",
            steps: [
              "Write the module with a variable list of interface services, one shared security group, and private DNS enabled",
              "Add an endpoint policy option for S3 that restricts access to named buckets",
              "Deploy into your Day 4 VPC with no NAT, then pull an image from ECR and an object from S3 from a private instance",
              "Prove it with dig (private IPs) and VPC Flow Logs, and note the hourly cost per interface endpoint per AZ",
              "Publish the module with a usage example, an architecture diagram and the cost-per-endpoint table in the README",
            ],
            standout:
              "A working 'no NAT' private subnet that can still pull images and call Bedrock is a common enterprise requirement; a module that does it on day one is directly reusable for clients.",
          },
        },
        {
          title: "Day 6 · ALB vs NLB & reverse proxies",
          summary:
            "Load balancers and proxies sit between users and token streams, and each has timeouts and buffers that can break streaming. An ALB idle timeout shorter than a slow generation, or an Nginx proxy that buffers responses, turns a smooth stream into a long pause followed by a burst, or a cut-off reply.\n\nStudy how Layer 7 and Layer 4 load balancers differ, their timeout and stickiness settings, and how Nginx and Envoy must be configured to pass SSE through unbuffered.",
          items: [
            {
              t: "ALB (Layer 7)",
              d: "Terminates HTTP(S), routes by host, path, header or query, supports weighted target groups, WebSockets, gRPC and WAF. Adds a few milliseconds and is billed per hour plus LCU.",
              sub: [
                "Idle timeout: default 60 s, configurable up to 4,000 s; it closes the connection if no bytes flow, so a model that thinks for 90 s before the first token needs a longer timeout or heartbeats",
                "Sticky sessions: cookie-based affinity, useful for prefix-cache locality but uneven under load",
              ],
            },
            {
              t: "NLB (Layer 4)",
              d: "Forwards TCP/UDP/TLS with very low latency, static IPs per AZ, and preserves client IPs. No path routing. Its TCP idle timeout is 350 s by default (configurable on listeners).",
              sub: [
                "Good for: gRPC/TCP backends, PrivateLink endpoint services, static-IP allowlists",
                "Cross-zone load balancing is off by default for NLB and on for ALB",
              ],
            },
            {
              t: "Nginx buffering and SSE",
              d: "By default Nginx buffers upstream responses, which holds tokens back. Turn buffering off for streaming routes and raise the read timeout.",
              example:
                'location /v1/ {\n  proxy_pass http://app;\n  proxy_http_version 1.1;\n  proxy_set_header Connection "";\n  proxy_buffering off;\n  proxy_cache off;\n  proxy_read_timeout 600s;\n  # or let the app send: X-Accel-Buffering: no\n}',
            },
            {
              t: "Envoy upstream settings",
              d: "Envoy streams by default but has route and stream idle timeouts (route timeout defaults to 15 s for the whole request) that cut long generations; set timeout: 0s or a large value on streaming routes.",
            },
            {
              t: "Health checks and deregistration",
              d: "Target health checks decide when traffic is sent; deregistration_delay (default 300 s) lets in-flight requests finish when a target leaves. Match it to your longest expected stream.",
            },
            {
              t: "Lab: ALB + Nginx streaming",
              d: "Put an ALB in front of Nginx in front of your SSE service. With `curl -N`, record the arrival time of each token and show they arrive steadily. Then raise the ALB idle timeout and confirm a 2-minute stream with a long initial pause completes.",
            },
            {
              t: "Break-fix: buffered stream",
              d: "Turn proxy_buffering back on and lower the ALB idle timeout to 10 s. Show the burst-at-end behaviour, then a 504 from the ALB on a slow stream; read the ALB access logs (elb_status_code, target_processing_time) to identify which layer closed the connection.",
            },
          ],
          assignment: {
            title: "SSE-through-proxies test matrix",
            brief:
              "Test token streaming through every common proxy setup and publish which configurations buffer, time out or break. Measure delivery gaps, not just whether it works.",
            steps: [
              "Stand up a streaming backend that emits one token every 200 ms for 3 minutes",
              "Put it behind: Nginx default, Nginx with proxy_buffering off, ALB with default idle timeout, ALB with a raised timeout, and NLB",
              "Record for each the gap between token emission and client receipt, and whether the stream survived the full 3 minutes",
              "Add a heartbeat comment line every 15 seconds and rerun the configs that failed",
              "Publish the matrix as a README table plus the exact Nginx and ALB settings that work",
            ],
            standout:
              "Buffered or dropped streams are one of the most common LLM production bugs; a measured matrix proves you have seen and fixed it, not just read about it.",
          },
        },
        {
          title: "Day 7 · IAM evaluation, STS & OIDC",
          summary:
            "IAM decides what every deploy pipeline, container and model endpoint can do. Long-lived access keys in CI are the most common way AWS accounts get compromised, and over-broad roles turn one bug into a full breach. Short-lived, federated credentials and bounded roles are the baseline for production.\n\nStudy how AWS evaluates a request, the policy types, role assumption through STS, external IDs, and OIDC federation from GitHub Actions.",
          items: [
            {
              t: "Policy evaluation logic",
              d: "Requests are denied by default; an explicit Deny anywhere wins; otherwise an Allow is needed from the applicable policies, and every limiting layer (SCPs, RCPs, permissions boundaries, session policies) must also allow it.",
              sub: [
                "Identity policies: attached to users, groups, roles",
                "Resource policies: attached to buckets, keys, queues; can grant cross-account access",
                "SCPs and RCPs: organisation-level guardrails that only restrict",
              ],
            },
            {
              t: "STS AssumeRole and session policies",
              d: "sts:AssumeRole returns temporary credentials for a role, constrained by the role's trust policy. A session policy passed at assume time can narrow permissions further for that session.",
              sub: [
                "External ID: a value third parties must pass to assume your role, preventing the confused-deputy problem",
                "Session duration: 1 hour by default, up to the role's max session duration",
              ],
            },
            {
              t: "Permissions boundaries",
              d: "A managed policy that sets the maximum permissions an identity can have. Use it to let a CI role create roles without letting it create roles more powerful than itself.",
            },
            {
              t: "GitHub Actions OIDC",
              d: "GitHub issues a signed OIDC token per job; AWS trusts token.actions.githubusercontent.com and exchanges it for role credentials with sts:AssumeRoleWithWebIdentity. No secrets stored in GitHub.",
              example:
                '{\n  "Effect": "Allow",\n  "Principal": {"Federated": "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"},\n  "Action": "sts:AssumeRoleWithWebIdentity",\n  "Condition": {\n    "StringEquals": {"token.actions.githubusercontent.com:aud": "sts.amazonaws.com"},\n    "StringLike": {"token.actions.githubusercontent.com:sub": "repo:my-org/my-repo:ref:refs/heads/main"}\n  }\n}',
            },
            {
              t: "Least privilege in practice",
              d: "Start from what the workload actually calls. IAM Access Analyzer can generate a policy from CloudTrail activity and flag unused permissions and external access.",
            },
            {
              t: "Lab: keyless deploy with a boundary",
              d: "Create the GitHub OIDC provider and a deploy role whose trust policy only accepts your repo's main branch, attach a permissions boundary, and run a workflow that calls `aws sts get-caller-identity` and writes to one S3 bucket. Show that the same workflow on another branch is denied.",
            },
            {
              t: "Break-fix: explicit deny",
              d: "Add an explicit Deny for s3:PutObject in the boundary while the identity policy still allows it. Run the workflow, read the AccessDenied message and the CloudTrail event, and explain which layer denied the call.",
            },
          ],
          assignment: {
            title: "Keyless deploy template: GitHub OIDC to AWS",
            brief:
              "Create a public template repo that deploys to AWS from GitHub Actions with no stored keys, scoped to one repo and branch, with a permissions boundary on the role.",
            steps: [
              "Terraform the OIDC provider, a deploy role with a trust policy restricted by sub to repo:<owner>/<repo>:ref:refs/heads/main, and a permissions boundary",
              "Write a workflow that assumes the role and runs aws sts get-caller-identity plus a terraform plan",
              "Prove the negatives: a run from another branch or a fork is denied, and an action outside the boundary is denied",
              "Capture the CloudTrail AssumeRoleWithWebIdentity event and annotate its fields",
              "Publish the template with a README section 'What this blocks', listing each denied case with its error",
            ],
            standout:
              "Showing the denied cases, not just the happy path, signals real IAM understanding; long-lived CI keys are a finding in almost every security review.",
          },
        },
        {
          title: "Day 8 · KMS envelope encryption & secrets",
          summary:
            "Model weights, prompts, logs and API keys all need encryption with keys you control, and credentials need rotating without redeploying. KMS is the root of almost all of it: S3, EBS, Secrets Manager and CloudWatch Logs all call it.\n\nStudy KMS key types, envelope encryption, S3 SSE-KMS with bucket keys, key policies with condition keys, and Secrets Manager vs SSM Parameter Store.",
          items: [
            {
              t: "KMS keys",
              d: "Customer managed keys (you control the key policy and rotation) vs AWS managed keys (aws/s3 etc., less control). Key material never leaves KMS unencrypted; you call Encrypt, Decrypt and GenerateDataKey.",
              sub: [
                "Key policy: every KMS key has one, and it must grant access before IAM policies can",
                "Automatic rotation: yearly by default for symmetric customer managed keys, configurable period",
              ],
            },
            {
              t: "Envelope encryption",
              d: "KMS generates a data key; you encrypt the data locally with the plaintext data key and store the data key encrypted by the KMS key next to the data. Only small data keys go to KMS, so large files stay fast.",
              example:
                "GenerateDataKey(KeyId) → { Plaintext: dk, CiphertextBlob: enc_dk }\nciphertext = AES-GCM(dk, file); discard dk\nstore { ciphertext, enc_dk }\nlater: Decrypt(enc_dk) → dk → AES-GCM-decrypt(file)",
            },
            {
              t: "S3 SSE-KMS and bucket keys",
              d: "SSE-KMS encrypts each object with a KMS-derived key. S3 Bucket Keys cache a bucket-level key so S3 makes far fewer KMS calls, cutting KMS request cost and throttling risk for high-volume buckets.",
            },
            {
              t: "Condition keys on decrypt",
              d: "Restrict who can decrypt and how, for example only via a specific service or with a matching encryption context.",
              sub: [
                "kms:ViaService: allow use only when called through s3.<region>.amazonaws.com",
                "kms:EncryptionContext:<key>: require a context such as tenant=acme",
                "aws:PrincipalTag / aws:SourceVpce: tie use to tags or a VPC endpoint",
              ],
            },
            {
              t: "Secrets Manager vs Parameter Store",
              d: "Secrets Manager stores secrets with built-in rotation (Lambda-based, managed for RDS and others) and cross-account sharing, priced per secret per month. SSM Parameter Store SecureString is cheaper for config and simple secrets but has no native rotation.",
            },
            {
              t: "Lab: KMS-encrypted bucket and secret",
              d: "Create a customer managed key, an S3 bucket with SSE-KMS and a bucket key, and a Secrets Manager secret encrypted with the same key. Write a key policy that allows decrypt only via S3 and Secrets Manager for one role, and prove a second role can list the bucket but not read objects.",
            },
            {
              t: "Break-fix: missing kms:Decrypt",
              d: "Remove kms:Decrypt from the reader role and fetch an object. Note that the error says AccessDenied from S3 while the cause is KMS; find the Decrypt failure in CloudTrail to confirm.",
            },
          ],
          assignment: {
            title: "Envelope encryption demo with a decrypt audit",
            brief:
              "Write a short script that does envelope encryption by hand with KMS (GenerateDataKey, encrypt locally, store the wrapped key) and a matching IAM setup where only one role can decrypt. Show the audit trail.",
            steps: [
              "Terraform a customer managed key with a key policy, and a bucket using SSE-KMS with bucket keys enabled",
              "Write the script: generate a data key, encrypt a file with AES-GCM, store ciphertext plus wrapped key, then decrypt",
              "Add a kms:ViaService or encryption-context condition so decrypt only works for the intended service and context",
              "Show a denied decrypt from a second role and find both the allowed and denied calls in CloudTrail",
              "Publish a short write-up with a diagram of the key hierarchy and the CloudTrail evidence",
            ],
            standout:
              "Regulated clients ask 'who can read the model logs?'; answering with a working key policy and an audit trail is far stronger than naming services.",
          },
        },
        {
          title: "Day 9 · S3, EBS gp3 & FSx throughput",
          summary:
            "Cold-start time for a model server is dominated by moving tens of gigabytes from storage into GPU memory. The difference between a 30-second and a 5-minute start is usually storage throughput: parallel S3 downloads, EBS volumes provisioned for bandwidth, or a shared high-throughput filesystem.\n\nStudy S3 request and multipart behaviour, EBS gp3 baseline and provisioned performance, instance bandwidth limits, and when EFS or FSx for Lustre fit.",
          items: [
            {
              t: "S3 parallel and multipart transfer",
              d: "S3 scales per prefix (at least 3,500 writes and 5,500 reads per second) and a single stream is limited, so throughput comes from many parallel ranged GETs. Tools like s5cmd or the AWS CRT-based clients do this well.",
              sub: [
                "Multipart upload: required above 5 GB, parts 5 MB to 5 GB",
                "Byte-range GETs: download one large object in parallel chunks",
              ],
            },
            {
              t: "EBS gp3 performance",
              d: "gp3 gives a baseline of 3,000 IOPS and 125 MB/s regardless of size; you can provision more IOPS and throughput separately (check the current per-volume maximums). Reading a 40 GB file at 125 MB/s takes over 5 minutes.",
              example:
                "40 GB weights, sequential read\n  gp3 baseline  125 MB/s → ~328 s\n  gp3 1,000 MB/s provisioned → ~41 s\n  instance EBS bandwidth caps this too: check the instance's EBS-optimized limit",
            },
            {
              t: "Instance limits and NVMe instance store",
              d: "Each instance type has network and EBS bandwidth caps, often 'up to' burst values. GPU instances like g5 and g6 include local NVMe instance store, the fastest place to cache weights, but it is wiped on stop.",
            },
            {
              t: "EFS and FSx for Lustre",
              d: "EFS is a managed NFS filesystem shared across instances, simple but with throughput that depends on mode. FSx for Lustre is a parallel filesystem that can link to an S3 bucket and serve many GPU nodes at very high aggregate throughput.",
            },
            {
              t: "Measuring throughput",
              d: "Measure, don't trust the spec sheet.",
              sub: [
                "fio: sequential and random read tests with direct I/O",
                "time s5cmd cp 's3://bucket/model/*' /mnt/data/ vs aws s3 cp",
                "Drop the page cache between runs (echo 3 > /proc/sys/vm/drop_caches) or results measure RAM",
              ],
            },
            {
              t: "Lab: S3 → gp3 benchmark",
              d: "Upload a 10–20 GB file to S3. On one instance, time `aws s3 cp` vs s5cmd, then fio-read it from gp3 at 3,000 IOPS/125 MB/s and again after modifying the volume to 10,000 IOPS and higher throughput. Put the four numbers in a table with the cost of each configuration.",
            },
            {
              t: "Break-fix: hidden bandwidth cap",
              d: "Repeat the download on a small instance type with 'up to' network bandwidth until the burst credits run out. Graph throughput over time in CloudWatch (NetworkIn) and document where the limit came from.",
            },
          ],
          assignment: {
            title: "Model-weight load benchmark: S3 to GPU-ready disk",
            brief:
              "Benchmark how long it takes to get a 15–20 GB model checkpoint from S3 onto local disk and read it, across tools and volume settings. Publish the numbers as a reproducible script.",
            steps: [
              "Upload a public safetensors checkpoint to S3 in your region",
              "Time aws s3 cp, s5cmd with high concurrency, and a multipart range-GET script on the same instance type",
              "Write to gp3 at 3,000 IOPS / 125 MB/s, then at raised IOPS and throughput, and to instance-store NVMe if available",
              "Time a cold sequential read of the files (drop caches first) for each volume configuration",
              "Publish a results table and chart with instance type, region and date, plus the script so others can rerun it",
            ],
            standout:
              "Cold start is a real cost in GPU autoscaling; a chart that shows the minutes saved by one gp3 setting is concrete, reusable evidence.",
          },
        },
        {
          title: "Day 10 · Containers & hardened images",
          summary:
            "Inference servers ship as containers, often several gigabytes each. Image size drives pull time and cold starts, and every package in the image is attack surface. Knowing what a container really is (namespaces, cgroups, layered filesystems) makes resource limits and debugging understandable.\n\nStudy Linux namespaces and cgroups v2, OverlayFS layers, BuildKit cache mounts and multi-stage builds, non-root distroless images, and ECR scanning and lifecycle rules.",
          items: [
            {
              t: "Namespaces",
              d: "A container is a process with its own view of the system: pid, net, mnt, ipc, uts, user and cgroup namespaces. Inspect them with `lsns` and `nsenter -t <pid> -n ip addr`.",
            },
            {
              t: "cgroups v2",
              d: "One unified hierarchy controls CPU (cpu.max, cpu.weight), memory (memory.max, memory.high), I/O and PIDs. Container runtimes and Kubernetes write these files for you; read them under /sys/fs/cgroup to see actual limits.",
            },
            {
              t: "OverlayFS layers",
              d: "Each Dockerfile instruction adds a read-only layer; the running container gets a thin writable layer on top. Deleting a file in a later layer doesn't shrink the image, so clean up in the same RUN step or use multi-stage builds.",
            },
            {
              t: "BuildKit and multi-stage builds",
              d: "Build in a full image, copy only the result into a minimal runtime image. BuildKit cache mounts keep package caches between builds without baking them into layers.",
              example:
                '# syntax=docker/dockerfile:1\nFROM python:3.12-slim AS build\nRUN --mount=type=cache,target=/root/.cache/pip \\\n    pip install --prefix=/install -r requirements.txt\nCOPY app/ /app\n\nFROM gcr.io/distroless/python3-debian12:nonroot\nCOPY --from=build /install /usr/local\nCOPY --from=build /app /app\nWORKDIR /app\nUSER nonroot\nENTRYPOINT ["python", "-m", "server"]',
            },
            {
              t: "Distroless and non-root",
              d: "Distroless images contain the runtime and nothing else: no shell, no package manager. Running as a non-root user and with a read-only root filesystem limits what an attacker can do after a compromise. Debug with ephemeral debug containers instead of a shell.",
              sub: [
                "Match the Python minor version in the build and runtime images, or compiled wheels break",
              ],
            },
            {
              t: "ECR scanning and lifecycle",
              d: "ECR basic scanning or enhanced scanning (Amazon Inspector) reports CVEs on push; lifecycle policies expire untagged and old images so storage doesn't grow forever. Enable tag immutability for release tags.",
            },
            {
              t: "Lab: sub-80 MB distroless image",
              d: "Build your streaming service into a non-root distroless image under 80 MB, scan it with Trivy locally and ECR on push, and fix or justify every HIGH/CRITICAL finding. Push it to ECR with a lifecycle policy that keeps the last 10 tagged images.",
            },
            {
              t: "Break-fix: memory limit in a container",
              d: "Run the image with `docker run --memory=128m` and drive it until it is OOM-killed. Find the evidence in `docker inspect` (OOMKilled: true), exit code 137, and the container's memory.events file.",
            },
          ],
          assignment: {
            title: "From 1 GB to under 80 MB: a hardened image write-up",
            brief:
              "Take a typical Python inference-gateway image, shrink and harden it step by step, and record the size and CVE count after each change.",
            steps: [
              "Start from a naive python:3.x Dockerfile for a FastAPI service and record size and Trivy findings",
              "Apply multi-stage build, BuildKit cache mounts, a slim or distroless runtime and a non-root user, measuring after each step",
              "Inspect the layers with dive and the namespaces of the running container with lsns",
              "Push to ECR with scan-on-push and a lifecycle policy, and show the final scan result",
              "Publish a table of size, build time and CVE count per step, with the final Dockerfile, in a repo and a short post",
            ],
            standout:
              "A step-by-step table showing size and critical CVEs going down is easy for a reviewer to verify and maps directly to supply-chain requirements.",
          },
        },
      ],
      mentalModels: [
        "Every failure has a layer: kernel, network, load balancer, IAM, or application. Find the layer before you change anything.",
        "Graceful shutdown is a feature: anything that runs long-lived streams must drain on SIGTERM.",
        "Private by default: traffic to AWS services should take a VPC endpoint, not a NAT Gateway and the internet.",
        "Measure the bottleneck: storage, network and CPU limits are per instance and per volume, and spec sheets list best cases.",
      ],
      exercises: [
        {
          title: "Network and identity design note",
          d: "A 2-page note you will reuse in the Month 1 capstone.",
          steps: [
            "Draw the 3-AZ VPC: subnets with CIDRs, route tables, NAT gateways, endpoints, ALB",
            "List every outbound dependency of a private inference task and how it is reached (endpoint or NAT)",
            "Estimate monthly NAT, endpoint and data-transfer cost for 10 TB of weight pulls and 1 TB of other egress",
            "Document the IAM roles (deploy, task, execution) with their trust policies and boundaries",
          ],
        },
        {
          title: "End-of-block teardown check",
          steps: [
            "Delete every lab resource: instances, NAT gateways, endpoints, load balancers, volumes, snapshots, Elastic IPs",
            "Check Cost Explorer for the last 10 days grouped by service and note anything unexpected",
            "Set an AWS Budgets alert at a monthly amount you are comfortable with, if you haven't yet",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Linux man pages (man7.org)",
          url: "https://man7.org/linux/man-pages/",
          free: true,
          note: "Read signal(7), fork(2), proc(5), tcp(7) and cgroups(7)",
        },
        {
          kind: "docs",
          title: "Control Group v2 (Linux kernel docs)",
          url: "https://docs.kernel.org/admin-guide/cgroup-v2.html",
          free: true,
          note: "The memory and cpu controller sections explain memory.max, memory.high and cpu.max",
        },
        {
          kind: "docs",
          title: "systemd.exec — execution environment and sandboxing",
          url: "https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html",
          free: true,
        },
        {
          kind: "article",
          title: "Linux Performance (Brendan Gregg)",
          url: "https://www.brendangregg.com/linuxperf.html",
          free: true,
          note: "The tool maps show which tool observes which part of the system",
        },
        {
          kind: "book",
          title: "High Performance Browser Networking (Ilya Grigorik)",
          url: "https://hpbn.co/",
          free: true,
          note: "TCP, TLS and HTTP/2 chapters; older than TLS 1.3 in places but the fundamentals hold",
        },
        {
          kind: "docs",
          title: "Amazon VPC User Guide",
          url: "https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html",
          free: true,
          note: "Read the sections on subnets, route tables, NAT gateways, endpoints and Flow Logs",
        },
        {
          kind: "docs",
          title: "IAM policy evaluation logic",
          url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html",
          free: true,
        },
      ],
    },
    {
      id: "1.2",
      title: "Terraform, ECS/Fargate & Production CI/CD",
      weeks: "Days 11–20",
      deliverable:
        "A Terraform repo with remote encrypted state and reusable modules, an ECS Fargate service deployed by a GitHub Actions pipeline over OIDC with canary rollback, an SQS worker pipeline with a DLQ, and logs, metrics and traces wired into CloudWatch and Grafana with a SEV-1/SEV-2 runbook.",
      summary:
        "Clicking resources together in the console doesn't survive a second environment or a second engineer. These ten days turn the primitives from Days 1–10 into code, review and automation: Terraform for infrastructure, ECS for running containers, GitHub Actions for delivery, and event-driven glue for asynchronous work.\n\nThe last three days build the observability you will rely on for the rest of the plan. Structured logs, metrics and traces are how you will measure TTFT, cache hit rates and costs in later months, so the habits start here on simple services.",
      topics: [
        {
          title: "Day 11 · Terraform state, locking & import",
          summary:
            "Terraform's state file is the map between your code and real resources. Lose it, corrupt it or let two applies write it at once, and Terraform will try to recreate or orphan production infrastructure. Safe state handling is the first thing to get right.\n\nStudy how Terraform builds a dependency graph, how remote state and locking work, the lifecycle meta-arguments, and how to refactor and import without destroying resources.",
          items: [
            {
              t: "Dependency graph",
              d: "Terraform builds a DAG from references between resources and walks it in parallel (10 at a time by default). Implicit dependencies come from references; depends_on adds explicit ones and should be rare.",
              sub: ["Visualise: terraform graph | dot -Tsvg > graph.svg"],
            },
            {
              t: "S3 remote state with native locking",
              d: "Store state in an encrypted, versioned S3 bucket. The S3 backend supports native locking with a lock file in the bucket (use_lockfile); DynamoDB-based locking is deprecated.",
              example:
                'terraform {\n  backend "s3" {\n    bucket       = "acme-tfstate"\n    key          = "platform/prod/terraform.tfstate"\n    region       = "us-east-1"\n    encrypt      = true\n    kms_key_id   = "alias/tfstate"\n    use_lockfile = true\n  }\n}',
            },
            {
              t: "Lifecycle meta-arguments",
              d: "Control how changes are applied to a resource.",
              sub: [
                "create_before_destroy: build the replacement first, for zero-downtime swaps",
                "prevent_destroy: fail any plan that would delete the resource (state buckets, databases)",
                "ignore_changes: let something else (an autoscaler, a deploy tool) own an attribute",
                "replace_triggered_by: force replacement when another resource changes",
              ],
            },
            {
              t: "moved and removed blocks",
              d: "A moved block tells Terraform a resource was renamed or moved into a module, so it updates state instead of destroying and recreating. A removed block drops a resource from state without destroying it.",
              example:
                "moved {\n  from = aws_s3_bucket.logs\n  to   = module.logging.aws_s3_bucket.this\n}",
            },
            {
              t: "import blocks",
              d: "Bring an existing resource under management declaratively; `terraform plan -generate-config-out=generated.tf` can draft the configuration for you to clean up.",
              example:
                'import {\n  to = aws_s3_bucket.weights\n  id = "acme-model-weights"\n}',
            },
            {
              t: "Lab: remote state and clean import",
              d: "Create a KMS-encrypted, versioned state bucket with use_lockfile, migrate a local state into it with `terraform init -migrate-state`, then import a bucket you created by hand on Day 8. The final plan must show 'No changes'.",
            },
            {
              t: "Break-fix: concurrent apply",
              d: "Run two `terraform apply` commands against the same state at once. Read the lock error, find the lock file in S3, and practise `terraform force-unlock` only after confirming no apply is running.",
            },
          ],
          assignment: {
            title: "State surgery playbook with recorded runs",
            brief:
              "Write a playbook for the five state operations teams fear most, each demonstrated on a throwaway stack with the exact commands and plan output.",
            steps: [
              "Set up an encrypted S3 backend with use_lockfile = true and show a lock conflict from two concurrent applies",
              "Demonstrate: import an existing bucket with an import block, rename a resource with a moved block, and remove a resource from state without destroying it",
              "Demonstrate create_before_destroy and prevent_destroy blocking a destructive change",
              "Recover from a deliberately corrupted state using S3 versioning",
              "Publish the playbook as a repo with each case's commands and the plan output showing 'no changes' where it should",
            ],
            standout:
              "Being calm with state is a senior signal; plan outputs proving zero-diff imports and refactors show it better than any claim on a resume.",
          },
        },
        {
          title: "Day 12 · Terraform modules & environments",
          summary:
            "Once a second environment exists, copy-pasted Terraform drifts apart and production becomes the place where changes are tested. Versioned modules with validated inputs let dev and prod run the same code with different values and separate state.\n\nStudy module design, input validation, for_each over count, and how to lay out repositories and state for multiple environments.",
          items: [
            {
              t: "Module design",
              d: "A good module wraps one concept (network, service, IAM role) with a small set of inputs and clear outputs. Pin module versions (Git tags or a registry) so a change to the module doesn't silently change every environment.",
            },
            {
              t: "Input validation",
              d: "validation blocks reject bad inputs at plan time with a clear message.",
              example:
                'variable "azs" {\n  type = list(string)\n  validation {\n    condition     = length(var.azs) >= 2\n    error_message = "Use at least two AZs."\n  }\n}',
            },
            {
              t: "for_each over count",
              d: "count indexes resources by position, so removing an item from the middle shifts and recreates everything after it. for_each keys resources by a stable string.",
            },
            {
              t: "Environment layout",
              d: "Separate root configurations per environment (envs/dev, envs/prod), each with its own backend key and credentials, calling the same versioned modules. CLI workspaces are not a good isolation boundary when environments need different access.",
              example:
                "modules/\n  vpc/  iam-role/  ecs-service/\nenvs/\n  dev/   main.tf  backend.tf  dev.tfvars\n  prod/  main.tf  backend.tf  prod.tfvars",
            },
            {
              t: "Outputs and remote state data",
              d: "Expose what other stacks need (subnet IDs, role ARNs) as outputs. Prefer passing values through SSM parameters or explicit inputs over terraform_remote_state, which couples stacks tightly.",
            },
            {
              t: "Lab: VPC and IAM modules for dev and prod",
              d: "Turn the Day 4–7 work into a vpc module and an iam-role module with validation, then instantiate dev (2 AZs, 1 NAT) and prod (3 AZs, NAT per AZ) from the same module versions with separate state. Show both plans.",
            },
            {
              t: "Break-fix: count reorder",
              d: "Create three subnets with count, remove the first item from the list and read the plan (destroy and recreate). Refactor to for_each with moved blocks and confirm the plan shows no replacement.",
            },
          ],
          assignment: {
            title: "Publish a versioned VPC + IAM module pair",
            brief:
              "Turn your network and IAM code into versioned modules with input validation, examples and automated tests, ready for someone else to consume.",
            steps: [
              "Split the code into modules/vpc and modules/iam-deploy-role with typed variables and validation blocks",
              "Add examples/dev and examples/prod that differ only in inputs, each with its own backend",
              "Write terraform test files that assert subnet counts, tags and that no security group allows 0.0.0.0/0 ingress",
              "Tag v0.1.0 and generate input/output docs with terraform-docs",
              "Publish the repo with the docs, examples and a CHANGELOG",
            ],
            standout:
              "Tested, versioned modules show you design for other engineers, which is what platform roles are hired for.",
          },
        },
        {
          title: "Day 13 · OpenTofu, Terragrunt & policy checks",
          summary:
            "Infrastructure code needs the same gates as application code: static analysis before merge and checks that the real world still matches the code. Misconfigurations like public buckets or wide-open security groups are caught far more cheaply in a pull request than in an audit.\n\nStudy OpenTofu and its state encryption, Terragrunt for keeping stacks DRY, static scanners like checkov, and scheduled drift detection.",
          items: [
            {
              t: "OpenTofu",
              d: "The open-source fork of Terraform under the Linux Foundation, largely compatible with Terraform configurations. It adds features such as client-side state encryption and early variable evaluation in backend blocks.",
            },
            {
              t: "OpenTofu state encryption",
              d: "Encrypts state and plan files before they reach the backend, using keys from a passphrase, AWS KMS or other providers, so the state bucket alone doesn't reveal secrets.",
              example:
                'terraform {\n  encryption {\n    key_provider "aws_kms" "main" {\n      kms_key_id = "alias/tofu-state"\n      region     = "us-east-1"\n      key_spec   = "AES_256"\n    }\n    method "aes_gcm" "main" {\n      keys = key_provider.aws_kms.main\n    }\n    state { method = method.aes_gcm.main }\n  }\n}',
            },
            {
              t: "Terragrunt",
              d: "A wrapper that generates backend and provider config and wires dependencies between stacks, reducing repetition across many environments and regions. Worth it with many stacks; overhead for a few.",
            },
            {
              t: "Static security scanning",
              d: "checkov, Trivy (which absorbed tfsec) and similar tools flag insecure settings in Terraform before apply.",
              sub: [
                "Typical findings: unencrypted buckets, missing versioning, 0.0.0.0/0 ingress, IAM wildcards, missing logging",
                "Suppress with an inline comment and a reason, never globally",
              ],
            },
            {
              t: "Drift detection",
              d: "Run `terraform plan -detailed-exitcode` on a schedule; exit code 2 means the real world differs from the code. Alert on it and decide whether to revert or codify the change.",
            },
            {
              t: "Lab: checkov clean repo",
              d: "Run checkov over your Terraform repo, fix every finding or suppress it with a written justification, and add the scan to a pre-commit hook. Keep the before/after finding counts in your notes.",
            },
            {
              t: "Break-fix: manual drift",
              d: "Change a security group rule in the console, run the scheduled-plan command and read the drift. Decide whether to revert it with apply or add it to code, and record the decision.",
            },
          ],
          assignment: {
            title: "Policy-as-code gate with zero open findings",
            brief:
              "Add Checkov (or tfsec/Trivy config) to your Terraform repo as a CI gate, fix every finding, and document each suppression you keep.",
            steps: [
              "Run checkov on your modules and record the initial findings by severity",
              "Fix each one, or add an inline suppression with a written reason",
              "Add a scheduled drift-detection workflow that runs plan and fails if it is not empty",
              "Try OpenTofu state encryption on one stack and note what changes in your workflow",
              "Publish a before/after table of findings and a short note on the suppressions you accepted and why",
            ],
            standout:
              "A repo that goes from N findings to zero with justified exceptions shows security judgement, not just tool use.",
          },
        },
        {
          title: "Day 14 · ECS on Fargate vs EC2",
          summary:
            "ECS is the simplest way to run containers on AWS in production, and Fargate removes the servers entirely. Gateways, eval workers and other CPU services in this plan can run here, while GPU inference later needs EC2 capacity. Choosing between them means understanding their cost, density and networking limits.\n\nStudy task definitions, the two IAM roles, awsvpc networking and ENI limits, capacity providers including Fargate Spot, Service Connect and service autoscaling.",
          items: [
            {
              t: "Task definitions",
              d: "Describe one or more containers: image, CPU and memory, ports, environment, secrets, logging and health checks. Each revision is immutable; services run a specific revision.",
            },
            {
              t: "Task role vs execution role",
              d: "The execution role lets the ECS agent pull images from ECR, write logs and fetch secrets at start. The task role is what your application code uses to call AWS (S3, Bedrock). Mixing them up is a common source of AccessDenied errors.",
            },
            {
              t: "awsvpc networking and ENI density",
              d: "Each task gets its own ENI and private IP with its own security groups. On EC2 capacity, the instance's ENI limit caps tasks per host unless ENI trunking is enabled.",
            },
            {
              t: "Capacity providers",
              d: "Fargate, Fargate Spot (up to around 70% cheaper, can be interrupted with a 2-minute warning) and EC2 Auto Scaling groups. A capacity provider strategy can mix them, for example a base of on-demand tasks plus Spot for burst.",
              sub: [
                "Fargate: no hosts, per-second billing for vCPU and memory, no GPUs",
                "EC2: GPUs, larger instances, daemon tasks, more density; you patch and scale the hosts",
              ],
            },
            {
              t: "Service Connect",
              d: "Gives services short names (http://redis:6379) with a managed Envoy proxy per task, plus retries, timeouts and per-service metrics, without running a separate service mesh.",
            },
            {
              t: "Service autoscaling",
              d: "Target tracking on CPU, memory or ALB requests per target, or step scaling on custom CloudWatch metrics such as queue depth.",
            },
            {
              t: "Lab: API + Redis on Fargate",
              d: "Deploy your API and a Redis service on ECS Fargate in private subnets with Terraform, connected through Service Connect, with logs in CloudWatch and target-tracking autoscaling on CPU. Show a request flowing from the ALB through the API to Redis.",
            },
            {
              t: "Break-fix: wrong role",
              d: "Move the S3 permission from the task role to the execution role and call S3 from the app. Read the error and the role ARN in CloudTrail to confirm which role the code used.",
            },
          ],
          assignment: {
            title: "Fargate vs EC2 capacity cost and density comparison",
            brief:
              "Deploy the same API + Redis service on Fargate and on an EC2 capacity provider, then compare cost per month and task density at the same load.",
            steps: [
              "Write task definitions with separate task and execution roles, and Service Connect between API and Redis",
              "Deploy once on Fargate (and Fargate Spot) and once on an EC2 capacity provider with awsvpc networking",
              "Note ENI limits per instance type and how many tasks fit per host",
              "Run the same small load test on both and record p95 latency and monthly cost at current prices",
              "Publish the comparison table and the Terraform for both setups",
            ],
            standout:
              "'Fargate or EC2?' is a question every team asks; answering it with your own cost and density numbers is consulting-grade evidence.",
          },
        },
        {
          title: "Day 15 · Blue/green & canary deploys",
          summary:
            "Model, prompt and gateway changes all need to reach users gradually, with a fast way back. The mechanics are the same for a container image now and for a new model version in Month 3: shift a slice of traffic, watch the signals, then continue or roll back automatically.\n\nStudy weighted target groups, blue/green and canary strategies on ECS, alarm-based rollback and connection draining.",
          items: [
            {
              t: "Blue/green",
              d: "Run the new version (green) alongside the old (blue), then switch traffic. Rollback is switching back. Costs double capacity during the deploy.",
            },
            {
              t: "Canary and linear shifting",
              d: "Move a small percentage of traffic first, wait, then the rest (canary), or in equal steps (linear). ALB weighted target groups make the split.",
              sub: [
                "ECS supports blue/green natively in the service deployment configuration, as well as through CodeDeploy",
                "Pick bake times long enough to see real traffic, including slow streams",
              ],
            },
            {
              t: "Alarm-based rollback",
              d: "Attach CloudWatch alarms (5xx rate, p95 latency on the new target group) to the deployment so it rolls back automatically when they fire. The ECS deployment circuit breaker also rolls back tasks that fail to start or stay healthy.",
            },
            {
              t: "Connection draining",
              d: "deregistration_delay lets the old targets finish in-flight requests before they are removed. Too short cuts streams; too long slows every deploy.",
            },
            {
              t: "Lab: 10% → 50% → 100% canary",
              d: "Deploy a new image version with a canary shift through 10%, 50% and 100% on the ALB, recording the target group weights at each step. Keep a load generator running and show zero failed requests in a good deploy.",
            },
            {
              t: "Break-fix: 5xx spike rollback",
              d: "Ship a version that returns 500 on 20% of requests. Confirm the alarm fires during the 10% step and the deployment rolls back on its own; note the time from bad deploy to full rollback.",
            },
          ],
          assignment: {
            title: "Canary rollback demo recorded end to end",
            brief:
              "Run a 10% → 50% → 100% canary on ALB weighted target groups, inject a 5xx spike, and record the automatic rollback with timestamps.",
            steps: [
              "Set up two target groups and a CloudWatch alarm on target 5xx rate",
              "Wire the shift with CodeDeploy or ECS native blue/green, with the alarm as a rollback trigger",
              "Deploy a version that returns 5xx on 20% of requests while a load generator runs",
              "Record the timeline: shift start, alarm state change, rollback complete, and failed requests seen by users",
              "Publish a short screen recording or annotated timeline plus the config in the repo",
            ],
            standout:
              "Showing the number of user-visible errors during a bad deploy, and how quickly it reverted, is exactly how SRE managers judge delivery systems.",
          },
        },
        {
          title: "Day 16 · CI/CD with GitHub Actions",
          summary:
            "A deployment pipeline is the only safe way to change production repeatedly. It also becomes the place where later checks plug in: image scans, Terraform plans, and in Month 3, eval gates that block prompt and model regressions.\n\nStudy pipeline stages, OIDC credentials, Terraform plans on pull requests, multi-architecture image builds, environments with approvals, and post-deploy smoke tests.",
          items: [
            {
              t: "Pipeline stages",
              d: "Fast checks first, slow and risky steps last, each gating the next.",
              example:
                "on PR:   lint + typecheck → unit tests → integration tests → terraform plan (comment on PR) → trivy scan\non main: build (buildx, multi-arch) → push to ECR (immutable tag = git SHA)\n         → deploy staging → smoke test → manual approval → deploy prod (canary)",
            },
            {
              t: "OIDC in workflows",
              d: "Grant `permissions: id-token: write` and use aws-actions/configure-aws-credentials with role-to-assume. Use different roles for plan (read-only) and apply (write), scoped to branches or GitHub environments.",
            },
            {
              t: "Terraform plan on PRs",
              d: "Run `terraform plan` with a read-only role and post the summary as a PR comment, so reviewers see infrastructure changes next to code changes. Apply only from main, from the saved plan.",
            },
            {
              t: "Docker Buildx multi-arch",
              d: "Build linux/amd64 and linux/arm64 images in one manifest so the same tag runs on Graviton and x86. Use the GitHub Actions cache backend to keep builds fast.",
            },
            {
              t: "Environments and approvals",
              d: "GitHub environments add required reviewers, wait timers and environment-scoped secrets. The OIDC subject claim includes the environment, so the AWS trust policy can require it.",
            },
            {
              t: "Lab: end-to-end pipeline",
              d: "Build the full workflow for your ECS stack: checks and a plan comment on PR, multi-arch build and push on merge, staging deploy with smoke test, approval, prod canary. All AWS access via OIDC; no access keys in the repo settings.",
            },
            {
              t: "Break-fix: failing smoke test",
              d: "Break the health endpoint in a commit and merge it. Confirm the pipeline stops after staging, prod is untouched, and the failure is obvious from the run summary.",
            },
          ],
          assignment: {
            title: "Reusable CI/CD workflow for ECS",
            brief:
              "Build a GitHub Actions pipeline you can reuse across services: checks, tests, Terraform plan comment, multi-arch build, deploy, smoke test.",
            steps: [
              "Write a reusable workflow (workflow_call) with lint, typecheck and tests as the first job",
              "Post the terraform plan as a PR comment and require it before merge",
              "Build multi-arch images with Buildx and cache, push to ECR via OIDC, and scan them",
              "Deploy to staging, run a smoke test that checks a streaming endpoint, then promote",
              "Publish the workflow with a diagram of the stages and the total pipeline time",
            ],
            standout:
              "A reusable pipeline with plan comments and a streaming smoke test shows you think about the team's delivery, not just your own deploys.",
          },
        },
        {
          title: "Day 17 · EventBridge, SQS, SNS & Lambda",
          summary:
            "Batch inference, document ingestion, eval runs and notifications are all asynchronous work. Queues decouple the caller from the worker, absorb spikes and let failures retry, but only if visibility timeouts, retries and dead-letter queues are set correctly.\n\nStudy SQS standard and FIFO queues, visibility timeouts, DLQs, SNS fan-out, EventBridge rules and Lambda concurrency.",
          items: [
            {
              t: "SQS standard vs FIFO",
              d: "Standard queues offer near-unlimited throughput with at-least-once delivery and best-effort ordering. FIFO queues give ordering within a message group and deduplication, with lower throughput limits.",
              sub: [
                "Design consumers to be idempotent either way: duplicates happen",
              ],
            },
            {
              t: "Visibility timeout",
              d: "A received message is hidden for the visibility timeout; if the worker doesn't delete it in time, it reappears and another worker processes it. Set it longer than your slowest job, or extend it while working.",
            },
            {
              t: "Dead-letter queues",
              d: "After maxReceiveCount failed receives, SQS moves the message to a DLQ instead of retrying forever. Alarm on DLQ depth and use DLQ redrive to replay messages after a fix.",
            },
            {
              t: "SNS and EventBridge",
              d: "SNS fans one message out to many subscribers (queues, Lambdas, email). EventBridge routes events by content with rules, from AWS services, SaaS and your apps, and supports schedules and archives with replay.",
            },
            {
              t: "Lambda concurrency",
              d: "Each concurrent invocation is one execution environment. Reserved concurrency caps a function (and protects downstream systems); provisioned concurrency keeps environments warm to avoid cold starts.",
            },
            {
              t: "Lab: async job pipeline",
              d: "Build API → SQS → worker (ECS or Lambda) → result in S3/DynamoDB, with a DLQ after 3 receives and a CloudWatch alarm on DLQ depth > 0. Send 100 normal jobs and confirm all complete exactly once in your results table.",
            },
            {
              t: "Break-fix: poison message",
              d: "Send a malformed message that always crashes the worker. Watch it retry, land in the DLQ and trigger the alarm while other jobs keep flowing, then fix the worker and redrive it.",
            },
          ],
          assignment: {
            title: "Poison-message lab for an async LLM job queue",
            brief:
              "Build an async pipeline (API → SQS → worker → DLQ) for long LLM jobs, then test it against malformed, slow and duplicate messages.",
            steps: [
              "Build the queue with a DLQ, a maxReceiveCount, and a visibility timeout longer than the worst job",
              "Make the worker idempotent with a job id stored in DynamoDB",
              "Send malformed, slow (longer than visibility timeout) and duplicate messages and record what happens to each",
              "Add a DLQ depth alarm and a redrive script",
              "Publish a table of each failure case, the outcome and the fix, with the code",
            ],
            standout:
              "Duplicate processing of a paid LLM job costs real money; proving idempotency and DLQ handling under bad input is a mature backend signal.",
          },
        },
        {
          title: "Day 18 · Structured logs & Logs Insights",
          summary:
            "Logs are where you start every investigation, and in an LLM platform they also hold token counts, model names and costs per request. Unstructured text logs can't be queried at scale; one JSON line per request with consistent fields can.\n\nStudy canonical log lines, correlation IDs, PII scrubbing, CloudWatch Logs subscription filters and the Logs Insights query language.",
          items: [
            {
              t: "Canonical log lines",
              d: "Emit one wide JSON event per request at the end, with everything needed to debug it.",
              example:
                '{"ts":"2026-12-14T10:22:31Z","level":"info","request_id":"req_8f2","trace_id":"4bf9...","tenant_id":"acme","route":"/v1/chat","status":200,"duration_ms":2310,"ttft_ms":420,"model":"llama-3.1-8b","input_tokens":812,"output_tokens":240}',
            },
            {
              t: "Correlation IDs",
              d: "Generate or accept a request ID at the edge, pass it through every service and queue message, and log it everywhere, so one search finds the whole request. Include the trace ID too once tracing is in place.",
            },
            {
              t: "PII scrubbing",
              d: "Never log raw prompts, emails or tokens by default. Redact at the logger (allowlist fields) rather than hoping to filter later; CloudWatch Logs data protection policies can mask sensitive patterns as a second layer.",
            },
            {
              t: "Subscription filters and retention",
              d: "Subscription filters stream matching log events to Kinesis, Firehose or Lambda for archiving or alerting. Set retention on every log group; the default is to keep logs forever and pay for them.",
            },
            {
              t: "Logs Insights queries",
              d: "A pipe-based query language over log groups, billed per GB scanned.",
              example:
                "fields route, duration_ms\n| filter status >= 200\n| stats count(*) as requests,\n        pct(duration_ms, 95) as p95,\n        sum(status >= 500) as errors\n  by route\n| sort p95 desc\n| limit 10",
            },
            {
              t: "Lab: error and latency queries",
              d: "Switch your services to canonical JSON lines, generate traffic with some errors, and save Logs Insights queries for error breakdown by route and status, top-10 slowest endpoints, and per-tenant request counts over 5-minute bins.",
            },
            {
              t: "Break-fix: leaked PII",
              d: "Log a request body containing a fake email and phone number. Find it with a query, then add redaction in the logger and a CloudWatch data protection policy, and show the next event is masked.",
            },
          ],
          assignment: {
            title: "Logs Insights query pack for API and LLM services",
            brief:
              "Write and publish a set of Logs Insights queries every API team needs, built on canonical JSON logs with PII scrubbed.",
            steps: [
              "Emit one canonical JSON line per request: request id, tenant, route, status, duration, tokens in/out",
              "Add a scrubber that removes emails, phone numbers and keys before logging, with tests",
              "Write queries: error breakdown by route, top 10 slowest endpoints, p95 per tenant, token use per tenant",
              "Save them as CloudWatch saved queries via Terraform",
              "Publish the query pack with sample output screenshots and the log schema",
            ],
            standout:
              "A ready-to-use query pack plus a tested PII scrubber is something teams can adopt the same day, which is a strong portfolio piece.",
          },
        },
        {
          title: "Day 19 · OpenTelemetry metrics & Grafana",
          summary:
            "Metrics answer 'is it healthy right now?' cheaply and continuously. Later you will graph TTFT, queue depth and GPU memory the same way you graph request rates today, so learning the metric types and the cardinality trap now saves a lot of pain.\n\nStudy pull vs push collection, counters, gauges and histograms, RED metrics, cardinality, the OpenTelemetry SDK and Collector (ADOT on AWS), Amazon Managed Service for Prometheus and Amazon Managed Grafana.",
          items: [
            {
              t: "Metric types",
              d: "Counters only go up (requests, tokens); gauges go up and down (queue depth, memory); histograms bucket observations so you can compute percentiles (latency, TTFT).",
              sub: [
                "Percentiles can't be averaged across instances; aggregate histograms, then compute the percentile",
              ],
            },
            {
              t: "Pull vs push",
              d: "Prometheus scrapes /metrics endpoints on a schedule (pull); OTLP exporters send metrics to a collector (push). The OpenTelemetry Collector can do both and forward to AMP via remote write.",
            },
            {
              t: "RED metrics",
              d: "For every service: Rate (requests per second), Errors (failed requests per second), Duration (latency distribution). Add saturation (queue depth, utilisation) for resources.",
            },
            {
              t: "Cardinality explosion",
              d: "Every unique combination of label values is a separate time series. Labels like user_id, request_id or raw prompt text create millions of series and huge bills. Keep labels bounded: route, status class, model, tenant tier.",
            },
            {
              t: "OpenTelemetry SDK and ADOT",
              d: "Instrument with the OTel SDK (auto-instrumentation for common frameworks plus custom metrics), export OTLP to the AWS Distro for OpenTelemetry (ADOT) collector, which sends metrics to AMP or CloudWatch and traces to X-Ray.",
            },
            {
              t: "Lab: RED dashboard",
              d: "Instrument your API with the OTel SDK, run an ADOT collector sidecar on ECS, remote-write to Amazon Managed Service for Prometheus, and build a Grafana dashboard with request rate, error rate and p50/p95/p99 latency per route.",
            },
            {
              t: "Break-fix: cardinality bomb",
              d: "Add request_id as a metric label and send traffic. Watch active series climb in AMP and the cost metric grow, then remove the label and record how you would detect this automatically.",
            },
          ],
          assignment: {
            title: "RED dashboard as code with a cardinality budget",
            brief:
              "Instrument a service with OpenTelemetry metrics, ship them through ADOT to Prometheus, and define the Grafana dashboard as code. Keep label cardinality under an explicit budget.",
            steps: [
              "Instrument rate, errors and duration as histograms with a small fixed label set",
              "Run the ADOT collector and send metrics to Amazon Managed Prometheus or a local Prometheus",
              "Build the Grafana RED dashboard and export it as JSON in the repo",
              "Add a deliberately bad label (user id) and show the series count explode, then remove it",
              "Publish the dashboard JSON, a screenshot and a note on your cardinality budget",
            ],
            standout:
              "Cardinality explosions are a costly, common mistake; demonstrating one and the guardrail you set shows real observability experience.",
          },
        },
        {
          title: "Day 20 · Distributed tracing & runbooks",
          summary:
            "A single LLM request may cross a gateway, a cache, a queue, a retriever and a model server. Traces show where the time went; runbooks make sure whoever is on call knows what to do when it goes wrong.\n\nStudy W3C trace context propagation, spans across async boundaries, X-Ray and OpenTelemetry backends, sampling, and how to write severity-graded incident runbooks.",
          items: [
            {
              t: "W3C traceparent",
              d: "The traceparent header carries a trace ID, the parent span ID and flags across HTTP calls. Message queues need the context copied into message attributes so the consumer can continue the trace.",
              example:
                "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
            },
            {
              t: "Spans and attributes",
              d: "A span records one operation with start, end, status and attributes. Name spans by operation (POST /v1/chat, sqs.process), and add bounded attributes like tenant tier and model.",
            },
            {
              t: "Trace backends",
              d: "AWS X-Ray accepts OTLP and integrates with CloudWatch (Application Signals, Transaction Search); Grafana Tempo and Jaeger are open-source options. Keep instrumentation vendor-neutral with OpenTelemetry.",
            },
            {
              t: "Sampling",
              d: "Head sampling decides at the start (cheap, may miss errors); tail sampling decides after the trace completes in the collector, so you can keep all errors and slow requests and a fraction of the rest.",
            },
            {
              t: "Severity levels and runbooks",
              d: "Define severities by user impact and pair each with a response.",
              sub: [
                "SEV-1: major outage or data exposure; page immediately, incident commander, status updates every 30 min",
                "SEV-2: degraded service or one feature down; page during defined hours, fix or mitigate within hours",
                "Runbook sections: symptoms, dashboards and queries to check, likely causes, mitigation steps, escalation, how to verify recovery",
              ],
            },
            {
              t: "Lab: trace across 3 services",
              d: "Trace one request from the API through SQS to the worker and into DynamoDB as a single trace, propagating context through the message attributes. Then write the SEV-1/SEV-2 triage playbook for this system, linking the dashboards and queries from Days 18–19.",
            },
            {
              t: "Break-fix: broken propagation",
              d: "Stop copying trace context into the SQS message. Show the trace splitting into two unrelated traces, then use the request ID in logs to reconnect them and fix propagation.",
            },
          ],
          assignment: {
            title: "Trace-driven incident runbook",
            brief:
              "Trace one async request across three services with W3C traceparent, then write SEV-1 and SEV-2 runbooks that start from that trace.",
            steps: [
              "Propagate traceparent through HTTP and through SQS message attributes",
              "View the end-to-end trace in X-Ray or Tempo and mark the slowest span",
              "Inject a slow dependency and show how the trace points at it",
              "Write runbooks: detection, first five checks, mitigation, escalation and communication template",
              "Publish the runbooks plus the trace screenshots in your notes repo",
            ],
            standout:
              "Runbooks tied to real traces show you can run production, not just build it, which is what on-call hiring panels look for.",
          },
        },
      ],
      mentalModels: [
        "If it isn't in code and review, it isn't production: console changes are drift waiting to be overwritten.",
        "State is the most dangerous file you own: remote, encrypted, locked and versioned, always.",
        "Every deploy is a canary until the signals say otherwise, and rollback should need no human.",
        "Logs explain, metrics alert, traces locate: build all three, and keep metric labels bounded.",
      ],
      exercises: [
        {
          title: "Pipeline and rollback drill",
          steps: [
            "Open a PR that changes both Terraform and the app; check the plan comment and scan results",
            "Merge, watch the staging deploy and smoke test, approve prod",
            "Ship a deliberately bad version and time the automatic rollback",
            "Write a one-page note on what each gate caught and what it would miss",
          ],
        },
        {
          title: "Observability review",
          d: "Pick one request path and check you can answer the standard questions without SSH.",
          steps: [
            "How many requests failed in the last hour, on which routes? (metrics)",
            "Why did request X fail? (logs by request ID)",
            "Where did the time go in the slowest request? (traces)",
            "Which alarm would page someone, and which runbook would they open?",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Terraform S3 backend",
          url: "https://developer.hashicorp.com/terraform/language/backend/s3",
          free: true,
          note: "Covers use_lockfile and the deprecation of DynamoDB locking",
        },
        {
          kind: "docs",
          title: "Terraform language documentation",
          url: "https://developer.hashicorp.com/terraform/language",
          free: true,
          note: "Read modules, meta-arguments, moved/import/removed blocks and validation",
        },
        {
          kind: "docs",
          title: "OpenTofu state and plan encryption",
          url: "https://opentofu.org/docs/language/state/encryption/",
          free: true,
        },
        {
          kind: "docs",
          title: "Checkov",
          url: "https://www.checkov.io/",
          free: true,
        },
        {
          kind: "docs",
          title: "Amazon ECS Developer Guide",
          url: "https://docs.aws.amazon.com/AmazonECS/latest/developerguide/Welcome.html",
          free: true,
          note: "Task definitions, IAM roles, capacity providers, Service Connect and deployment types",
        },
        {
          kind: "docs",
          title: "GitHub Actions documentation",
          url: "https://docs.github.com/en/actions",
          free: true,
          note: "Search for 'OpenID Connect in Amazon Web Services' for the OIDC setup guide",
        },
        {
          kind: "docs",
          title: "OpenTelemetry documentation",
          url: "https://opentelemetry.io/docs/",
          free: true,
          note: "Concepts (signals, context propagation, sampling) and the Collector",
        },
      ],
    },
    {
      id: "1.3",
      title: "Month 1 Capstone: Production API Platform",
      weeks: "Days 21–30",
      deliverable:
        "A public repo that deploys a multi-AZ, private-subnet API platform on AWS with one command: Terraform foundation, data, cache and queue layers, ECS services with canary deploys, telemetry and budget alerts, chaos and load-test reports, a teardown to $0.00/hr, and a README explaining the trade-offs.",
      summary:
        "The capstone joins everything from Days 1–20 into one system you could defend in an architecture review: a private API platform with an async worker tier, cache, database, queue, WAF and no NAT on the hot path. It is a CPU-only rehearsal for the GPU and LLM control-plane stacks in Months 2 and 3, which will sit on the same foundation.\n\nThe second half is about evidence. Inject failures, load-test, right-size and tear it all down, keeping numbers for every claim: recovery times, p95 and p99 latency, cost per 100,000 requests and the idle run rate.",
      topics: [
        {
          title: "Day 21 · Architecture & Well-Architected",
          summary:
            "Design before building: an architecture diagram, a threat model and a cost estimate catch the expensive mistakes while they are still lines on a page. The Well-Architected Framework gives a checklist so the review covers more than the happy path.\n\nStudy the framework's six pillars and apply them to your platform, then write down the decisions and their trade-offs.",
          items: [
            {
              t: "Target architecture",
              d: "WAF → ALB (public subnets) → API on ECS (private) → Redis, DynamoDB or RDS (isolated) and SQS → worker on ECS. VPC endpoints for S3, ECR, STS, Logs, Secrets Manager; NAT only if a dependency truly needs the internet.",
            },
            {
              t: "Well-Architected pillars",
              d: "Operational excellence, security, reliability, performance efficiency, cost optimization and sustainability. For each, write the main risk in your design and how you address it.",
            },
            {
              t: "Threat model",
              d: "Draw the data flows and trust boundaries and list threats with STRIDE: spoofed callers, tampered messages, leaked secrets, DoS on the ALB, over-privileged task roles. Map each to a control (WAF rule, IAM condition, KMS, rate limit).",
            },
            {
              t: "Cost estimate",
              d: "Use the AWS Pricing Calculator for a baseline load: ALB, Fargate tasks, ElastiCache, DynamoDB or RDS, endpoints, logs and data transfer. Record the assumptions so you can compare against the real bill later.",
            },
            {
              t: "Decision records",
              d: "Write short ADRs for the main choices: Fargate vs EC2, DynamoDB vs RDS, endpoints vs NAT, ALB idle timeout, one NAT vs per-AZ NAT.",
            },
            {
              t: "Lab: design pack",
              d: "Commit the architecture diagram, threat model table, cost estimate and ADRs to the capstone repo before writing any Terraform.",
            },
            {
              t: "Break-fix: single-AZ review",
              d: "Walk your design assuming one AZ fails entirely. List every component that loses capacity or state, and change the design where a single AZ failure would cause an outage.",
            },
          ],
          assignment: {
            title: "Capstone repo v0: design doc, threat model, cost",
            brief:
              "Start the Month 1 capstone repo with the design document that the next nine days will build. Everything after this commits into the same repo.",
            steps: [
              "Create the repo with folders for terraform/, services/, docs/ and runbooks/",
              "Write the design doc: requirements, architecture diagram, key decisions with alternatives",
              "Add a STRIDE threat model for the ingress, data and identity paths",
              "Add a cost estimate per component with assumptions written down",
              "Publish v0 with the README linking to the design doc",
            ],
            standout:
              "Starting with a written design and cost estimate shows the way senior engineers work, and gives reviewers context for everything that follows.",
          },
        },
        {
          title: "Day 22 · Network, security & identity layer",
          summary:
            "The foundation stack holds everything that rarely changes and is dangerous to get wrong: the VPC, endpoints, keys, WAF and roles. Build it first, separately from the application, so app deploys can never accidentally touch it.\n\nReuse your Day 12 modules and add the WAF and KMS pieces, then verify there is no public exposure.",
          items: [
            {
              t: "Foundation stack contents",
              d: "VPC with three subnet tiers, gateway and interface endpoints with endpoint policies, KMS keys per data class, WAF web ACL, security groups, and IAM roles for tasks, execution and CI.",
            },
            {
              t: "WAF rules",
              d: "Attach AWS managed rule groups (common rule set, known bad inputs), add a rate-based rule per IP, and log to CloudWatch or S3 so blocked requests can be reviewed.",
            },
            {
              t: "Security group design",
              d: "Reference security groups instead of CIDRs: ALB SG allows 443 from the internet, API SG allows only the ALB SG, data SGs allow only the API and worker SGs. No 0.0.0.0/0 ingress except on the ALB.",
            },
            {
              t: "Least-privilege roles",
              d: "One task role per service with only the actions and resources it uses, conditioned where possible (specific bucket ARNs, KMS ViaService).",
            },
            {
              t: "Lab: apply the foundation",
              d: "Apply the foundation stack from CI via OIDC. Verify zero public IPs on backend resources (`aws ec2 describe-network-interfaces` filtered by association.public-ip) and that checkov passes.",
            },
            {
              t: "Break-fix: open security group",
              d: "Add 0.0.0.0/0 on port 6379 to the data security group in a PR. Confirm checkov blocks it in CI, and write how you would detect it if someone did it in the console (AWS Config rule or Security Hub control).",
            },
          ],
          assignment: {
            title: "Capstone: foundation stack with an exposure check",
            brief:
              "Add the network, security and identity layer to the capstone repo, plus an automated check that nothing in the backend has a public IP.",
            steps: [
              "Compose your VPC, endpoints, KMS and IAM modules into the foundation stack",
              "Add WAF rules for rate limiting and common attacks on the ALB",
              "Write a script or test that fails if any ENI in backend subnets has a public IP or any security group allows 0.0.0.0/0 on non-ALB ports",
              "Run it in CI after apply",
              "Commit and note the result in the README's security section",
            ],
            standout:
              "An automated exposure check, not just a claim of 'private subnets', is the kind of guardrail reviewers trust.",
          },
        },
        {
          title: "Day 23 · Data, cache & queue layer",
          summary:
            "Stateful services hold what you can't recreate, so they need encryption, backups and private connectivity from the start. Wiring their endpoints and credentials into Secrets Manager or SSM keeps them out of code and task definitions.\n\nBuild the data layer as its own stack and verify every connection is private and encrypted.",
          items: [
            {
              t: "DynamoDB or RDS",
              d: "DynamoDB: on-demand capacity, KMS encryption, point-in-time recovery. RDS: Multi-AZ, encrypted storage, automated backups, IAM authentication or Secrets Manager rotation, in isolated subnets.",
            },
            {
              t: "ElastiCache for Redis or Valkey",
              d: "Encryption in transit and at rest, AUTH token or IAM authentication, Multi-AZ with automatic failover, in isolated subnets. Valkey is the open-source Redis fork that ElastiCache now offers at lower prices.",
            },
            {
              t: "SQS with DLQ",
              d: "SSE enabled (SQS managed or KMS), DLQ with a redrive policy, and an alarm on DLQ depth and on age of oldest message.",
            },
            {
              t: "Wiring outputs to config",
              d: "Write endpoints and ARNs to SSM Parameter Store and credentials to Secrets Manager from Terraform; ECS task definitions reference them as secrets, so nothing sensitive appears in plain environment variables or state outputs.",
            },
            {
              t: "Lab: TLS-verified connections",
              d: "Apply the data stack and, from a task in a private subnet, connect to each service over TLS (redis-cli --tls, psql with sslmode=verify-full, AWS SDK for DynamoDB and SQS via endpoints). Record the commands and outputs.",
            },
            {
              t: "Break-fix: plaintext connection",
              d: "Try connecting to Redis without TLS and to RDS with sslmode=disable (after setting rds.force_ssl). Confirm both are rejected and document the error messages.",
            },
          ],
          assignment: {
            title: "Capstone: data layer with a TLS verification script",
            brief:
              "Add DynamoDB or RDS, ElastiCache and SQS to the capstone, with secrets wired through Secrets Manager and TLS enforced on every connection.",
            steps: [
              "Provision the stateful services with encryption at rest and in-transit encryption required",
              "Write connection strings and credentials to Secrets Manager or SSM from Terraform outputs",
              "Write a verification script that connects from a private task and proves TLS on each service (and that plaintext fails)",
              "Add the script to the CI smoke test",
              "Commit and document the data layer in the README with the verification output",
            ],
            standout:
              "Proving that plaintext connections fail is stronger evidence than a config flag, and it maps to compliance questions directly.",
          },
        },
        {
          title: "Day 24 · App & worker tiers on ECS",
          summary:
            "With the foundation and data in place, the application tier is the part that changes daily. It should deploy quickly, scale on the right signal and report healthy only when it can actually serve.\n\nPackage the API and worker, deploy them behind the ALB with health checks and autoscaling, and run end-to-end tests including streaming.",
          items: [
            {
              t: "Health checks",
              d: "ALB target health checks a cheap /healthz; a deeper /readyz checks dependencies. Container health checks restart stuck tasks. Don't let a dependency outage fail every liveness check and restart the whole fleet.",
            },
            {
              t: "Autoscaling signals",
              d: "Scale the API on ALB requests per target or CPU; scale workers on SQS backlog per task (ApproximateNumberOfMessagesVisible divided by running tasks), which tracks work waiting rather than CPU.",
            },
            {
              t: "Streaming through the ALB",
              d: "Set the ALB idle timeout and deregistration delay from Day 6 lessons, and make the API send periodic SSE comments (`: ping`) during long pauses.",
            },
            {
              t: "Graceful shutdown on ECS",
              d: "ECS sends SIGTERM and waits stopTimeout (up to 120 s on Fargate) before SIGKILL. Your Day 1 drain logic must finish within it.",
            },
            {
              t: "Lab: end-to-end smoke tests",
              d: "Deploy API and worker images from ECR, then run a smoke-test script that checks health, a CRUD path, an async job through SQS, and an SSE stream with steady token timing. Commit the script for CI to reuse.",
            },
            {
              t: "Break-fix: failing health check",
              d: "Point the ALB health check at a path that returns 404. Watch targets go unhealthy, the circuit breaker roll back, and read the ECS service events that explain it.",
            },
          ],
          assignment: {
            title: "Capstone: app and worker tiers with streaming smoke tests",
            brief:
              "Deploy the API and async worker to ECS behind the ALB, and add smoke tests that check both a normal request and a long streaming response.",
            steps: [
              "Build and push both images with your hardened Dockerfile pattern",
              "Deploy with health checks, autoscaling on request count and queue depth, and deregistration delay tuned for streams",
              "Write smoke tests: a JSON request, a 2-minute SSE stream, and an enqueue-and-poll job",
              "Run them after every deploy",
              "Commit and add a 'How to verify' section to the README",
            ],
            standout:
              "A smoke test that checks a long stream catches the timeout bugs that ordinary health checks miss.",
          },
        },
        {
          title: "Day 25 · Full CI/CD & automated rollback",
          summary:
            "The capstone pipeline combines every gate: infrastructure plans, image scans, tests, canary and alarm-based rollback. The goal is that the only way to change production is a merged pull request, and a bad change reverts itself.\n\nExtend the Day 16 pipeline to cover all stacks and prove both a successful release and an automatic rollback.",
          items: [
            {
              t: "Stack ordering",
              d: "Foundation, data and app stacks are planned on every PR but applied separately, in order, with app deploys never touching foundation resources.",
            },
            {
              t: "Image vulnerability gate",
              d: "Fail the build on CRITICAL findings from Trivy or ECR enhanced scanning, with an expiring allowlist for accepted risks.",
            },
            {
              t: "Canary with alarms",
              d: "Production deploys use the Day 15 canary with alarms on 5xx rate and p95 latency for the new target group.",
            },
            {
              t: "Release evidence",
              d: "Each run's summary links the plan, scan results, smoke test output and canary result, so a reviewer can audit any release later.",
            },
            {
              t: "Lab: release and rollback in CI",
              d: "Ship one good release and one bad release through the pipeline. Save both run logs showing the automatic deployment and the automatic rollback.",
            },
            {
              t: "Break-fix: vulnerable base image",
              d: "Pin an old base image with known CVEs and open a PR. Confirm the scan gate fails it with a clear message.",
            },
          ],
          assignment: {
            title: "Capstone: deploy and rollback recorded in CI",
            brief:
              "Wire the full pipeline into the capstone and record one good deploy and one automatic rollback, both visible in CI logs.",
            steps: [
              "Connect PR plan comments, image scan gates and the canary deploy",
              "Make a good change and record the CI run from PR to production",
              "Make a bad change that raises 5xx and record the automatic rollback",
              "Link both CI runs from the README",
              "Commit and write a short note on time to deploy and time to roll back",
            ],
            standout:
              "Linked CI runs are verifiable evidence; a reviewer can click through instead of trusting a description.",
          },
        },
        {
          title: "Day 26 · Telemetry, SLOs & FinOps alerts",
          summary:
            "Alerts should fire on user pain and on money, not on every CPU spike. SLOs turn 'is it fast enough?' into a number with an error budget, and burn-rate alerts page only when that budget is being spent too quickly. Budget alerts catch the forgotten NAT Gateway before the invoice does.\n\nStudy SLIs, SLOs, error budgets and multi-window burn-rate alerts, then wire them up alongside AWS Budgets and Cost Anomaly Detection.",
          items: [
            {
              t: "SLIs and SLOs",
              d: "An SLI is a measured ratio of good events (requests under 500 ms and not 5xx); an SLO is the target for it over a window (99.5% over 30 days). The error budget is the allowed bad fraction.",
            },
            {
              t: "Burn-rate alerts",
              d: "Alert when the error budget is being consumed much faster than sustainable, using a long and a short window together to avoid both slow detection and flapping.",
              example:
                "SLO 99.5% over 30 days → budget 0.5%\nPage:   burn rate > 14.4 over 1h AND over 5m  (2% of budget in 1 hour)\nTicket: burn rate > 6 over 6h AND over 30m   (5% of budget in 6 hours)",
            },
            {
              t: "Dashboards",
              d: "One service dashboard: SLO status and budget remaining, RED metrics, queue depth and age, dependency latency, deploy markers.",
            },
            {
              t: "AWS Budgets and Cost Anomaly Detection",
              d: "Budgets alert on actual or forecast spend crossing thresholds; Cost Anomaly Detection uses machine learning to flag unusual spend by service or tag. Both can notify through SNS to email or chat.",
            },
            {
              t: "Cost allocation tags",
              d: "Tag every resource (project, env, owner) via Terraform default_tags and activate them in Billing, so cost can be broken down per stack.",
            },
            {
              t: "Lab: alert delivery",
              d: "Create a latency SLO with burn-rate alarms and an AWS Budget with a low threshold, both notifying Slack or email via SNS. Trigger each (inject latency; temporarily lower the budget) and save the received alerts.",
            },
            {
              t: "Break-fix: noisy alert",
              d: "Create a naive alarm on p95 > 500 ms over 1 minute and run spiky traffic. Count how often it fires compared with the burn-rate alarm, and note which you would want paging you at night.",
            },
          ],
          assignment: {
            title: "Capstone: SLOs, burn-rate alerts and a budget alarm",
            brief:
              "Define SLOs for the capstone API, add multi-window burn-rate alerts and an AWS Budgets alarm, and prove each alert fires.",
            steps: [
              "Write SLOs for availability and p95 latency, with the error budget per 30 days",
              "Add fast and slow burn-rate alerts and route them to Slack or email",
              "Add an AWS Budgets alert and Cost Anomaly Detection",
              "Trigger a latency breach and a low budget threshold, and screenshot the alert deliveries",
              "Commit the SLO doc and alert config, and add the screenshots to the README",
            ],
            standout:
              "Burn-rate alerting from the SRE workbook, actually wired and tested, is a clear step above 'I set up CloudWatch alarms'.",
          },
        },
        {
          title: "Day 27 · Chaos & failure injection",
          summary:
            "A system's real behaviour shows up only under failure. Deliberately killing tasks, throttling dependencies and flooding queues tells you whether retries, timeouts, DLQs and graceful degradation actually work, before an incident tests them for you.\n\nStudy AWS Fault Injection Service and simple manual techniques, then run four controlled experiments with a hypothesis for each.",
          items: [
            {
              t: "Chaos experiment structure",
              d: "Define steady state (SLIs), state a hypothesis ('killing one API task causes no failed requests'), inject the fault with a limited blast radius, observe, and stop early if the SLO breaks.",
            },
            {
              t: "AWS Fault Injection Service",
              d: "Managed experiments that stop ECS tasks, add CPU or network stress, disrupt AZ connectivity and more, with stop conditions tied to CloudWatch alarms.",
            },
            {
              t: "Graceful degradation",
              d: "Decide what happens when each dependency fails: serve without cache when Redis is down, queue writes when the database is slow, return a clear 503 with Retry-After rather than hanging.",
            },
            {
              t: "Timeouts and retries",
              d: "Every network call needs a timeout. Retries need exponential backoff with jitter and a cap, or they turn a slow dependency into a retry storm.",
            },
            {
              t: "Lab: four failure scenarios",
              d: "Run and document: (1) kill API tasks mid-stream, (2) throttle or block Redis connections, (3) slow the database, (4) flood SQS with malformed events. For each record the hypothesis, what happened, user impact and recovery time.",
            },
            {
              t: "Break-fix: retry storm",
              d: "Remove backoff from the API's database client and slow the database. Watch connection counts and latency explode, then restore jittered backoff and compare the graphs.",
            },
          ],
          assignment: {
            title: "Capstone: chaos report with recovery times",
            brief:
              "Run four failure experiments against the capstone and publish a report with what users saw and how long recovery took.",
            steps: [
              "Kill tasks mid-stream, limit Redis connections, slow the database and flood SQS with malformed messages",
              "For each, record user-visible errors, alerts fired, and time to recovery",
              "Fix at least one weakness you find and rerun that experiment",
              "Use AWS Fault Injection Service for at least one experiment, as an experiment template in Terraform",
              "Commit a chaos report to docs/ with a results table",
            ],
            standout:
              "A report that includes a weakness you found and fixed shows honesty and depth; reviewers trust it more than a clean sheet.",
          },
        },
        {
          title: "Day 28 · Load testing & right-sizing",
          summary:
            "Capacity and cost claims need load tests behind them. Different load shapes reveal different problems: steady load shows efficiency, spikes show autoscaling lag, and soak tests reveal leaks. The result should be a sizing decision backed by numbers.\n\nStudy load profiles, coordinated omission, k6 or Locust, and how to find the bottleneck resource and resize for it.",
          items: [
            {
              t: "Load profiles",
              d: "Steady (constant arrival rate for 15–30 min), spike (sudden 5–10× jump), soak (moderate load for hours), and breakpoint (ramp until failure).",
            },
            {
              t: "Open vs closed models",
              d: "Closed-model tests (fixed virtual users waiting for responses) hide latency problems because slow responses slow the load: coordinated omission. Prefer arrival-rate (open) executors to measure real tail latency.",
            },
            {
              t: "k6 and Locust",
              d: "k6 (JavaScript scripts, Go runtime, constant-arrival-rate executor, thresholds that fail the run) and Locust (Python) are both fine; keep the scripts in the repo.",
              example:
                "export const options = {\n  scenarios: { steady: { executor: 'constant-arrival-rate', rate: 200, timeUnit: '1s', duration: '15m', preAllocatedVUs: 400 } },\n  thresholds: { http_req_duration: ['p(95)<300', 'p(99)<800'], http_req_failed: ['rate<0.001'] },\n};",
            },
            {
              t: "Finding the bottleneck",
              d: "Correlate latency with CPU, memory, connection pools, database capacity, Redis CPU and ENI or IP limits. The first resource to saturate sets capacity.",
            },
            {
              t: "Right-sizing Fargate",
              d: "Try smaller and larger task sizes and worker concurrency settings; measure requests per task at the SLO and cost per 100,000 requests for each.",
            },
            {
              t: "Lab: before/after report",
              d: "Run steady, spike and soak profiles, change task size and concurrency based on the bottleneck, and rerun. Produce a table of p95, p99, error rate and cost per 100k requests before and after.",
            },
            {
              t: "Break-fix: autoscaling lag",
              d: "Run a spike test with the default scaling cooldowns and observe errors before new tasks are ready. Tune the target and cooldowns, or keep more minimum capacity, and quantify the trade-off.",
            },
          ],
          assignment: {
            title: "Capstone: load test report with cost per 100k requests",
            brief:
              "Load test the capstone with steady, spike and soak profiles, right-size the tasks, and publish before/after latency and cost.",
            steps: [
              "Write k6 scripts for steady, spike and soak profiles, including streaming requests",
              "Find the bottleneck (CPU, memory, connections, ENIs) and change one thing at a time",
              "Record p95/p99 latency and cost per 100k requests before and after",
              "Add the k6 scripts to CI as an optional job",
              "Commit a performance report with charts to docs/",
            ],
            standout:
              "A before/after table with p99 and cost per 100k requests is the format engineering managers and clients both understand.",
          },
        },
        {
          title: "Day 29 · Disaster recovery & clean teardown",
          summary:
            "Two habits matter for the rest of the plan. Recovery should be rehearsed, not assumed: restoring state and data from backups is a procedure with a measured time. And every lab must end with a teardown that leaves nothing billing, which matters far more once GPUs are involved.\n\nStudy RTO and RPO, backup and restore paths for your data stores, and how to find orphaned resources.",
          items: [
            {
              t: "RTO and RPO",
              d: "Recovery time objective: how long the system may be down. Recovery point objective: how much data you may lose. Each data store's backup method sets your achievable RPO.",
            },
            {
              t: "Restore drills",
              d: "Restore DynamoDB from point-in-time recovery or RDS from a snapshot into a new resource, restore a previous Terraform state version from S3 versioning, and time each.",
            },
            {
              t: "Orphaned resources",
              d: "Things terraform destroy may miss: resources created outside Terraform, EBS snapshots, CloudWatch log groups created by services, ECR images, ENIs from Lambda, Elastic IPs, and S3 buckets that still contain objects.",
            },
            {
              t: "Teardown automation",
              d: "A make target or script that runs destroy in reverse stack order, empties buckets that should go, and then checks with the Resource Groups Tagging API or AWS Resource Explorer for anything still tagged with the project.",
            },
            {
              t: "Lab: teardown to $0.00/hr",
              d: "Run the full teardown, list remaining project resources (should be only the state bucket and KMS key), and check Cost Explorer over the following days shows no ongoing charges beyond storage pennies.",
            },
            {
              t: "Break-fix: stuck destroy",
              d: "Leave objects in a bucket without force_destroy, or an ENI attached, and run destroy. Read the error, fix the dependency, and add the case to your teardown script.",
            },
          ],
          assignment: {
            title: "Capstone: teardown verifier and DR drill",
            brief:
              "Write a script that proves the account is clean after terraform destroy, and run one restore drill from backups.",
            steps: [
              "Run a DR drill: restore the database or table from a backup or point-in-time recovery and time it",
              "Run terraform destroy for all stacks",
              "Write a verifier that lists leftover ENIs, EBS volumes, snapshots, load balancers, NAT gateways and Elastic IPs, and fails if any remain",
              "Check Cost Explorer the next day and note the idle run rate",
              "Commit the verifier and DR results to the repo",
            ],
            standout:
              "Measured restore time and a verified clean teardown show you care about the bill and about recovery, two things clients ask about directly.",
          },
        },
        {
          title: "Day 30 · README & Month 1 retrospective",
          summary:
            "A repo without a clear README doesn't count as portfolio evidence. Reviewers want to see the decisions and the numbers: why Fargate, why endpoints instead of NAT, what timeouts you chose and what the load test showed.\n\nWrite the README as a short design doc, then review the month honestly: what you understand deeply, what you only copied, and what to revisit.",
          items: [
            {
              t: "README structure",
              d: "What it is, architecture diagram, quick start (deploy and destroy commands), design decisions with trade-offs, results (latency, recovery times, cost), and known limitations.",
            },
            {
              t: "Trade-offs to explain",
              d: "Fargate vs EC2, VPC endpoints vs NAT, ALB idle timeout and deregistration delay for streams, DynamoDB vs RDS, single vs per-AZ NAT, burn-rate alerts vs threshold alerts.",
            },
            {
              t: "Numbers to show",
              d: "p95 and p99 latency under steady load, recovery times from the chaos tests, cost per 100,000 requests, monthly cost estimate vs actual, idle run rate after teardown.",
            },
            {
              t: "Retrospective",
              d: "List the topics where you could explain the internals without notes and the ones where you couldn't. Schedule a 1-hour revisit for each weak topic in Month 2's break-fix slots.",
            },
            {
              t: "Lab: publish the repo",
              d: "Publish the Month 1 Cloud Foundation repo with the README, diagrams, reports and runbooks. Ask someone to follow the quick start from a clean account, or do it yourself in a fresh account.",
            },
            {
              t: "Break-fix: README dry run",
              d: "Follow your own README word for word from a fresh clone. Fix every step that assumed something from your machine.",
            },
          ],
          assignment: {
            title: "Capstone v1 release with a decision log",
            brief:
              "Tag v1.0 of the Month 1 capstone with a README a stranger can follow, and a decision log of the trade-offs you made.",
            steps: [
              "Rewrite the README: what it is, diagram, how to deploy and destroy, cost, and links to the reports",
              "Add a decision log: Fargate vs EC2, endpoints vs NAT, ALB idle timeout, and each with the numbers that decided it",
              "Ask someone (or a fresh clone on a clean machine) to follow the README and fix what breaks",
              "Tag v1.0 and pin the repo on GitHub",
              "Publish a short portfolio note or LinkedIn post summarising the platform with one key number",
            ],
            standout:
              "A reproducible platform repo with a decision log reads like real work experience, which is what a career-switch portfolio needs.",
          },
        },
      ],
      mentalModels: [
        "Design first, then build: a diagram, threat model and cost estimate are cheaper than a rebuild.",
        "Failure is a test case: if you haven't injected it, you don't know how the system behaves.",
        "Every claim needs a number: latency percentiles, recovery time, cost per request.",
        "Teardown is part of the lab: a resource you forgot is a bill you will get.",
      ],
      exercises: [
        {
          title: "Architecture defence",
          d: "Present the capstone to a peer or record yourself for 20 minutes.",
          steps: [
            "Walk the diagram from the user's request to the database and back",
            "Explain three trade-offs and what would make you choose differently",
            "Show the chaos and load-test results",
            "Answer: what breaks first at 10× traffic, and what does it cost?",
          ],
        },
        {
          title: "Month 1 cost audit",
          steps: [
            "Export the month's Cost Explorer data by service and tag",
            "Compare it with the Day 21 estimate and explain the differences",
            "Identify the most expensive mistake and the habit that prevents it",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "AWS Well-Architected Framework",
          url: "https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html",
          free: true,
        },
        {
          kind: "book",
          title: "The Site Reliability Workbook: Alerting on SLOs",
          url: "https://sre.google/workbook/alerting-on-slos/",
          free: true,
          note: "The source of multi-window, multi-burn-rate alerting",
        },
        {
          kind: "docs",
          title: "AWS Fault Injection Service",
          url: "https://docs.aws.amazon.com/fis/latest/userguide/what-is.html",
          free: true,
        },
        {
          kind: "docs",
          title: "Grafana k6 documentation",
          url: "https://grafana.com/docs/k6/latest/",
          free: true,
          note: "Read the scenarios and executors pages, especially constant-arrival-rate",
        },
        {
          kind: "docs",
          title: "Elastic Load Balancing: Application Load Balancers",
          url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html",
          free: true,
        },
        {
          kind: "docs",
          title: "AWS Pricing Calculator",
          url: "https://calculator.aws/",
          free: true,
        },
      ],
    },
  ],
};
