import type { Phase } from "../model";

export const phase2: Phase = {
  n: 2,
  title: "LLM Inference Internals & GPU Serving",
  weeks: "Days 31–60",
  summary:
    "This month goes under the API: how a transformer turns a prompt into tokens, why the first token and every later token are limited by different hardware resources, and how inference engines like vLLM and SGLang squeeze more requests onto the same GPU. You then compare that self-hosted path with the managed options on AWS: Amazon Bedrock, SageMaker AI endpoints and Inferentia2.\n\nThe point is to be able to do the math before you spend money: how much VRAM a model and its KV cache need, which instance fits, where latency breaks down under load, and at what traffic level running your own GPUs becomes cheaper than paying per token. The month ends with a reproducible benchmark and a cost-crossover model built on your own numbers.",
  modules: [
    {
      id: "2.1",
      title: "Transformer Inference, Memory Math & Hardware",
      weeks: "Days 31–40",
      deliverable:
        "A token-cost analyzer, an async TTFT/ITL benchmark harness, a VRAM and concurrency capacity planner, an instance selection matrix, and measured results for quantization, chunked prefill and prefix caching.",
      summary:
        "LLM inference has two phases with opposite bottlenecks. Prefill processes the whole prompt at once and is limited by compute; decode produces one token per step and is limited by how fast weights and KV cache can be read from GPU memory. Almost every serving technique, from batching to quantization to speculative decoding, is a way of working around one of these limits.\n\nThis block builds the arithmetic you need to reason about that: tokens and context cost, arithmetic intensity, KV cache bytes per token, GPU memory bandwidth, numeric precision, and how work is split across several GPUs. Every day ends with a measurement, so the formulas are checked against a real GPU.",
      topics: [
        {
          title: "Day 31 · Tokenization & context economics",
          summary:
            "Every cost and latency number in LLM serving is counted in tokens, not characters or words. The same request can cost two or three times more depending on the language, the format (JSON and code tokenize differently from prose) and the model's tokenizer, so capacity plans and budgets built on word counts are wrong from the start.\n\nIn the deep-internals hours, study how byte-pair encoding and SentencePiece build a vocabulary, how chat templates add special tokens around every message, and which parts of attention cost grows linearly or quadratically with context length.",
          items: [
            {
              t: "BPE and SentencePiece",
              d: "Subword tokenizers learn a vocabulary of frequent byte or character sequences. Common words become one token; rare words, numbers and non-Latin scripts split into many.",
              sub: [
                "Byte-level BPE (GPT, Llama 3): starts from raw bytes, so any input is encodable; merges the most frequent adjacent pairs",
                "SentencePiece (Llama 2, Mistral, T5): treats the input as a raw stream including spaces, and supports BPE or unigram models",
                "Vocabulary size: Llama 3 uses about 128K tokens, Llama 2 used 32K; a larger vocabulary means fewer tokens per text but a bigger embedding table",
              ],
            },
            {
              t: "Fertility",
              d: "Tokens per word (or per character) for a given language or format. It tells you how much a request really costs.",
              sub: [
                "English prose: often around 1.3 tokens per word on modern tokenizers",
                "Devanagari scripts such as Nepali: frequently several times higher, because the vocabulary has few merges for them",
                "JSON: braces, quotes and keys add tokens; whitespace in pretty-printed JSON is not free",
                "Code: indentation and symbols vary a lot between tokenizers",
              ],
            },
            {
              t: "Chat templates and special tokens",
              d: "Each message is wrapped in role markers and control tokens defined by the model's chat template. The system prompt, tool schemas and these markers are billed and use KV cache on every turn.",
              example:
                "<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\nYou are a support assistant.<|eot_id|><|start_header_id|>user<|end_header_id|>\n\nWhere is my order?<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n",
            },
            {
              t: "Context cost: linear and quadratic parts",
              d: "Attention compute in prefill grows with the square of prompt length, while KV cache memory and per-token decode reads grow linearly. MLP and projection compute grow linearly with tokens.",
              sub: [
                "Short prompts: MLP and projection FLOPs dominate, so cost looks linear",
                "Long prompts (tens of thousands of tokens): the quadratic attention term starts to dominate prefill time",
                "API pricing: usually linear per token, often with a higher rate for output tokens and a discount for cached input",
              ],
            },
            {
              t: "Lab: token cost analyzer CLI",
              d: "Write a CLI that takes five payload types (English prose, Nepali text, pretty JSON, minified JSON, Python code), tokenizes each with two or three tokenizers (for example Llama 3 via Hugging Face tokenizers and tiktoken), and prints token counts, tokens per word or character, and the cost at a configurable $/1M input and output price.",
            },
            {
              t: "Break-fix: wrong tokenizer budget",
              d: "Estimate a request's tokens with the wrong tokenizer (tiktoken for a Llama model) and set max_model_len just above that estimate. Send the request to vLLM, read the length error it returns, and compare the two counts.",
            },
          ],
          assignment: {
            title: "Open-source token-cost CLI",
            brief: "Turn the day's analyzer into a small published CLI that reports token counts, fertility and cost for any file across 3–4 tokenizers. CPU only.",
            steps: [
              "Support at least the Llama 3, Qwen 2.5 and Mistral tokenizers via Hugging Face tokenizers, plus one API tokenizer or its published count endpoint",
              "Add a pricing table in a YAML file the user can edit, so cost per 1M tokens is never hard-coded",
              "Run it on a fixed corpus: English prose, Nepali text, minified JSON, Python code and a chat transcript",
              "Output a table and a CSV; add tests for the fertility calculation",
              "Publish the repo with a README chart of fertility by payload type and tokenizer, and a short LinkedIn post on why Nepali and JSON cost more",
            ],
            standout: "It shows you reason about cost before traffic arrives. The chart puts a measured number on something most teams guess: how many more tokens the same content costs in another language or format.",
          },
        },
        {
          title: "Day 32 · Forward pass: prefill vs decode",
          summary:
            "A request goes through two phases. Prefill runs all prompt tokens through the model in parallel and writes their keys and values into the KV cache; decode then generates one token at a time, reading every weight and the whole KV cache for each new token. Prefill keeps the GPU's compute units busy; decode mostly waits on memory.\n\nStudy the path of one token through a decoder layer: embedding, QKV projection, attention (multi-head and grouped-query), output projection, MLP or mixture-of-experts, and the final logits. Then compute arithmetic intensity to see which hardware limit applies in each phase.",
          items: [
            {
              t: "Decoder layer walk-through",
              d: "Each layer applies normalization, attention and an MLP, with residual connections.",
              sub: [
                "Embedding: token id to a vector of size hidden_dim (4,096 for Llama-3.1-8B)",
                "QKV projection: three matrix multiplications produce queries, keys and values",
                "Attention: each query attends to all previous keys; new K and V are appended to the KV cache",
                "MLP: two or three large matrix multiplications (SwiGLU in Llama), most of the parameters",
                "LM head: projects the final hidden state to vocabulary logits, then sampling picks a token",
              ],
            },
            {
              t: "MHA, GQA and MQA",
              d: "Multi-head attention has one K/V head per query head. Grouped-query attention shares each K/V head across a group of query heads (Llama-3.1-8B: 32 query heads, 8 KV heads), and multi-query attention uses a single K/V head. Fewer KV heads means a smaller KV cache and less memory traffic in decode.",
            },
            {
              t: "MoE layers",
              d: "A mixture-of-experts model replaces the MLP with many expert MLPs and a router that sends each token to a few of them. Compute per token follows the active parameters, but all experts must sit in GPU memory, so memory follows the total parameters.",
            },
            {
              t: "Arithmetic intensity",
              d: "FLOPs performed per byte read from memory. If it is below the GPU's ratio of peak FLOPs to memory bandwidth (the ridge point), the work is memory-bound.",
              example:
                "Llama-3.1-8B in BF16: ~8.0e9 params × 2 bytes ≈ 16 GB of weights\nEach token needs ~2 FLOPs per parameter.\n\nDecode, batch 1:  2 FLOPs / 2 bytes  ≈ 1 FLOP per byte\nDecode, batch 32: ≈ 32 FLOPs per byte (weights read once, used 32 times)\nPrefill, 2,000-token prompt: ≈ 2,000 FLOPs per byte\n\nH100 SXM ridge point: ~989 TFLOPS BF16 / 3.35 TB/s ≈ 295 FLOPs per byte\n→ decode at small batch is memory-bound; prefill is compute-bound.\n\nUpper bound on batch-1 decode speed ≈ bandwidth / weight bytes\nH100: 3,350 / 16 ≈ 200 tokens/s    A10G: 600 / 16 ≈ 37 tokens/s",
            },
            {
              t: "Lab: arithmetic intensity worksheet",
              d: "In a notebook or script, compute FLOPs, bytes moved and arithmetic intensity for prefill (512, 2K and 8K tokens) and decode (batch 1, 8, 32, 128) on an 8B model, including KV cache reads. Compare each with the ridge point of an A10G, L4 and H100, and predict which are memory-bound.",
            },
            {
              t: "Break-fix: batch-1 decode ceiling",
              d: "Measure tokens/s for a single stream on your GPU and compare it with bandwidth ÷ weight bytes. If you are far below the ceiling, look for CPU overhead (CUDA graphs disabled with --enforce-eager, slow sampling, Python tokenization) with nvidia-smi and py-spy.",
            },
          ],
          assignment: {
            title: "Prefill vs decode explainer with a roofline",
            brief: "Write a public note that derives the arithmetic intensity of prefill and decode for an 8B model and places both on a roofline for an A10G, L4 and H100. Maths only, no GPU.",
            steps: [
              "Derive FLOPs and bytes moved per token for prefill (batch of prompt tokens) and decode (one token, batch size B)",
              "Plot a roofline per GPU from published peak FLOPs and memory bandwidth, and mark prefill and decode at batch 1, 8 and 64",
              "Compute the batch size where decode stops being bandwidth-bound on each GPU",
              "Put the calculation in a notebook so anyone can change the model shape",
              "Publish the note with the roofline chart on your portfolio and link the notebook",
            ],
            standout: "Few candidates can explain from first principles why batching helps decode and not prefill. The chart and the crossover batch size are proof you can.",
          },
        },
        {
          title: "Day 33 · TTFT, ITL, TPOT & goodput",
          summary:
            "Users feel latency in two places: how long until the first token appears, and how smoothly the rest streams. Raw tokens per second hides both, and a server can post high throughput while most users get a bad experience. Service-level objectives for LLMs are therefore written on TTFT and inter-token latency percentiles, and capacity is measured as goodput: the requests per second that meet those objectives.\n\nStudy how each metric is defined and measured client-side, why averages mislead, and how prefill load raises other users' ITL. Then build the harness you will use for the rest of the month.",
          items: [
            {
              t: "TTFT",
              d: "Time to first token: from sending the request to receiving the first generated token. It includes network, queueing, tokenization and prefill, so it grows with prompt length and with load.",
            },
            {
              t: "ITL and TPOT",
              d: "Inter-token latency is the gap between consecutive tokens in one stream, measured as a distribution. Time per output token is (total time − TTFT) ÷ (output tokens − 1), an average per request.",
              sub: [
                "Report ITL as p50, p95 and p99; a few long stalls ruin a stream that has a good average",
                "Stalls usually come from another request's prefill sharing the batch",
                "End-to-end latency ≈ TTFT + TPOT × (output tokens − 1)",
              ],
            },
            {
              t: "Throughput",
              d: "Output tokens per second across all requests (sometimes input plus output). It rises with batch size until the GPU saturates, while per-request latency gets worse.",
            },
            {
              t: "Goodput",
              d: "Requests per second (or tokens per second) that meet every SLO, for example TTFT p95 under 1 s and ITL p95 under 50 ms. It is the number to optimise; DistServe introduced the term for LLM serving.",
            },
            {
              t: "Lab: async benchmark harness",
              d: "Write an asyncio Python harness (httpx or aiohttp) that sends streaming requests to any OpenAI-compatible endpoint at a fixed request rate or concurrency, records per-token arrival times, and outputs TTFT and ITL p50/p95/p99, throughput, and goodput against SLOs read from a config file. Save raw results as JSON.",
            },
            {
              t: "Break-fix: buffered stream",
              d: "Put a proxy with response buffering on (nginx default proxy_buffering on) in front of the endpoint and rerun the harness. TTFT should jump and ITL collapse to near zero because tokens arrive in chunks. Confirm in the raw timings, then turn buffering off.",
            },
          ],
          assignment: {
            title: "Reusable LLM latency benchmark package",
            brief: "Package the TTFT/ITL harness as an installable tool that hits any OpenAI-compatible endpoint and reports p50/p95/p99 and SLA goodput.",
            steps: [
              "Accept endpoint, model, concurrency, prompt set and SLO thresholds (TTFT, ITL) as flags or a YAML file",
              "Record per-request timings to JSONL so results can be re-analysed later",
              "Report TTFT, ITL, TPOT percentiles, output tokens/s and goodput (share of requests meeting both SLOs)",
              "Validate it against a hosted API (or Bedrock) at concurrency 1, 8 and 32; no GPU needed today",
              "Publish the package with a sample report and a chart of goodput vs concurrency in the README",
            ],
            standout: "You will reuse it in every later benchmark, and it shows you measure goodput, not raw tokens/s, which is the metric serving teams actually optimise.",
          },
        },
        {
          title: "Day 34 · KV cache math & capacity planning",
          summary:
            "After the weights, the KV cache is what fills GPU memory, and its size decides how many requests can run at once. It grows with every token of every active sequence, so long contexts and high concurrency compete for the same gigabytes. Being able to compute it exactly is the basis of instance selection and cost planning.\n\nDerive the formula, see how grouped-query attention, sliding-window attention and an FP8 KV cache shrink it, and turn it into a planner that predicts maximum concurrency before you rent a GPU.",
          items: [
            {
              t: "KV cache bytes per token",
              d: "Each layer stores one key and one value vector per KV head for every token.",
              example:
                "bytes/token = 2 (K and V) × layers × kv_heads × head_dim × bytes_per_element\n\nLlama-3.1-8B, BF16:\n2 × 32 × 8 × 128 × 2 = 131,072 bytes = 128 KiB per token\n\nOne 8,192-token sequence = 8,192 × 128 KiB = 1 GiB\nSame model with full MHA (32 KV heads) would need 512 KiB/token: 4× more\nFP8 KV cache (--kv-cache-dtype fp8) halves it to 64 KiB/token",
            },
            {
              t: "VRAM budget",
              d: "What is left for KV cache after weights, activations and runtime overhead.",
              example:
                "A10G (24 GB), vLLM --gpu-memory-utilization 0.90\n  usable          ≈ 21.6 GB\n  weights (BF16)  ≈ 16.1 GB\n  activations, CUDA graphs, overhead ≈ 1.5–2 GB\n  KV cache        ≈ 3.5–4 GB → ~29K tokens\n  → about 3 concurrent 8K-token sequences, or ~14 at 2K\n\nL40S (48 GB), same settings\n  usable ≈ 43.2 GB → KV ≈ 25 GB → ~200K tokens → ~24 sequences at 8K",
            },
            {
              t: "GQA, sliding window and MLA",
              d: "Architecture choices that reduce KV size.",
              sub: [
                "GQA: KV size scales with KV heads, so 8 KV heads instead of 32 is a 4× saving",
                "Sliding-window attention (Mistral 7B, some Gemma layers): only the last W tokens are cached per layer, capping memory for long contexts",
                "Multi-head latent attention (DeepSeek V2/V3): caches a compressed latent instead of full K and V",
              ],
            },
            {
              t: "Concurrency limit",
              d: "Maximum concurrent sequences ≈ KV cache tokens ÷ average (prompt + output) tokens per sequence. Beyond it, the engine queues or preempts requests, and TTFT climbs.",
            },
            {
              t: "Lab: VRAM and concurrency planner",
              d: "Build a Python planner that reads a model's config.json from Hugging Face (num_hidden_layers, num_key_value_heads, head_dim or hidden_size ÷ num_attention_heads, torch_dtype) and, for a chosen GPU and memory utilisation, prints weight memory, KV bytes per token, total KV tokens and maximum concurrency at several context lengths. Check it against Llama-3.1-8B, Qwen2.5-7B and Mistral-7B, and against the KV cache size vLLM logs at startup.",
            },
            {
              t: "Break-fix: KV cache too small",
              d: "Start vLLM with --max-model-len larger than the KV cache can hold (for example 32768 on a 24 GB GPU with an 8B BF16 model). Read the startup error about KV cache capacity, then fix it by lowering max-model-len, raising gpu-memory-utilization or using an FP8 KV cache, and record what each costs.",
            },
          ],
          assignment: {
            title: "KV cache & VRAM planner as a web tool",
            brief: "Publish the capacity planner as a small static web page or CLI: pick a model and GPU, get KV bytes per token, max concurrent sequences and max context. CPU only.",
            steps: [
              "Load model shapes (layers, KV heads, head_dim) from Hugging Face config.json instead of hard-coding them",
              "Account for weights, KV cache, activation headroom and the gpu-memory-utilization setting",
              "Show the effect of GQA, FP8 KV cache and context length on max concurrency",
              "Check two predictions against vLLM's logged KV cache capacity from a public run or your Day 41 run, and note the gap",
              "Deploy it (GitHub Pages or your portfolio) and post a screenshot comparing Llama 3.1 8B and 70B on an L40S",
            ],
            standout: "A planner others can use is a strong artifact: it shows the VRAM maths is yours and saves real teams a guess. Quote the measured vs predicted error to show you validated it.",
          },
        },
        {
          title: "Day 35 · GPU architecture & AWS AI silicon",
          summary:
            "Instance choice is mostly a question of memory capacity (does the model plus KV cache fit) and memory bandwidth (how fast decode runs), with compute mattering for prefill-heavy work. Interconnect matters as soon as one model spans several GPUs. AWS also offers its own Inferentia2 chips, which trade CUDA compatibility for price.\n\nLearn the numbers for the GPUs you can rent on AWS and what each instance family contains, then build a matrix that maps model sizes to instances.",
          items: [
            {
              t: "GPU memory and bandwidth",
              d: "Approximate specs for common inference GPUs; check NVIDIA data sheets for exact numbers.",
              example:
                "GPU         VRAM        Bandwidth     FP8   Typical AWS instance\nA10G        24 GB       ~600 GB/s     no    g5\nL4          24 GB       ~300 GB/s     yes   g6\nL40S        48 GB       ~864 GB/s     yes   g6e\nA100 40GB   40 GB HBM2  ~1.6 TB/s     no    p4d (8 GPUs)\nA100 80GB   80 GB HBM2e ~2.0 TB/s     no    p4de (8 GPUs)\nH100 SXM    80 GB HBM3  ~3.35 TB/s    yes   p5 (8 GPUs)",
            },
            {
              t: "Tensor Cores and precision",
              d: "Peak FLOPs depend on the data type: FP8 doubles BF16 throughput on Hopper (H100) and Ada (L4, L40S), while Ampere (A10G, A100) has no native FP8. Vendors often quote sparsity figures; use the dense numbers.",
            },
            {
              t: "NVLink vs PCIe",
              d: "Multi-GPU inference exchanges activations every layer. NVLink and NVSwitch (p4d, p5) give hundreds of GB/s between GPUs; multi-GPU g5, g6 and g6e instances use PCIe, which is much slower, so tensor parallelism there costs more latency.",
            },
            {
              t: "Inferentia2 and Trainium",
              d: "AWS chips programmed through the Neuron SDK instead of CUDA. Each Inferentia2 chip has 32 GB of HBM and two NeuronCores; inf2 instances range from 1 chip (inf2.xlarge) to 12 (inf2.48xlarge). Models are compiled ahead of time for fixed shapes, and only supported architectures run well.",
            },
            {
              t: "Instance selection rule of thumb",
              d: "Pick the smallest instance where weights plus a useful KV cache fit with headroom, then check that decode bandwidth meets your ITL target.",
              sub: [
                "3B–8B BF16: one 24 GB GPU (g5, g6); g6e if you need many concurrent long contexts",
                "8B FP8 or AWQ: comfortable on 24 GB with more room for KV cache",
                "13B–34B: L40S (48 GB) or quantized on 24 GB",
                "70B: 4-bit on one 48 GB GPU is tight; BF16 needs ~140 GB, so p4de or p5 with tensor parallelism",
              ],
            },
            {
              t: "Lab: instance selection matrix",
              d: "Build a table (spreadsheet or Markdown generated by your Day 34 planner) for 3B, 8B, 14B, 32B and 70B models at BF16, FP8 and 4-bit: which AWS instances fit, maximum concurrency at 4K context, decode ceiling, and on-demand $/hour from the current EC2 pricing page.",
            },
            {
              t: "Break-fix: no capacity",
              d: "Request a GPU instance type in a region or AZ where you have no quota or there is no capacity. Read the InsufficientInstanceCapacity or quota error, find the Service Quotas entry for G and VT or P instances, and add a fallback instance type list to your Terraform.",
            },
          ],
          assignment: {
            title: "AWS GPU instance selection matrix",
            brief: "Publish a decision matrix mapping 3B–70B models and three workloads to the cheapest AWS instance that meets an SLO, with the reasoning shown. Research only, no GPU.",
            steps: [
              "List g5, g6, g6e, p4d, p5 and inf2 sizes with GPU memory, bandwidth and current on-demand price in one region (record the date)",
              "For each model size and precision, compute whether weights plus a target KV cache fit, and the single-GPU vs multi-GPU need",
              "Estimate decode tokens/s upper bound from bandwidth for each fit",
              "Pick a recommendation per cell and write one line on why",
              "Publish the matrix as a table in a repo and a portfolio note, dated, with sources for every spec",
            ],
            standout: "Clients ask exactly this question first. A sourced, dated matrix shows you can turn hardware specs into a cost decision.",
          },
        },
        {
          title: "Day 36 · Precision & quantization theory",
          summary:
            "Quantization stores weights (and sometimes activations or the KV cache) in fewer bits. Because decode is memory-bound, halving bytes per weight roughly halves the time to read them, and it frees memory for KV cache. The cost is accuracy, which depends on the format and on how outliers are handled.\n\nStudy how floating-point formats spend bits on range versus precision, how scaling maps a tensor onto a small integer range, and why activation outliers make some models hard to quantize.",
          items: [
            {
              t: "FP32, FP16 and BF16",
              d: "FP16 has 5 exponent bits and 10 mantissa bits, so it overflows easily; BF16 has 8 exponent bits (the same range as FP32) and 7 mantissa bits. BF16 is the default for modern LLM weights.",
            },
            {
              t: "FP8: E4M3 and E5M2",
              d: "Two 8-bit float formats supported on Hopper and Ada GPUs. E4M3 has more precision and is used for weights and activations in inference; E5M2 has more range and is used mainly for gradients. Per-tensor or per-channel scales map values into range.",
            },
            {
              t: "Integer quantization",
              d: "Map real values to INT8 or INT4 with a scale (and for asymmetric schemes a zero point).",
              sub: [
                "Symmetric: q = round(x / s), range centred on zero; simpler kernels",
                "Asymmetric: q = round(x / s) + z; uses the full range when values are skewed",
                "Granularity: per-tensor, per-channel or per-group (for example groups of 128 weights) trades accuracy for scale storage",
                "Weight-only (W4A16, W8A16): weights stored small, upcast to 16-bit for compute; helps memory-bound decode",
                "Weight and activation (W8A8): both quantized, so the matmul itself runs in INT8 or FP8; helps compute-bound prefill too",
              ],
            },
            {
              t: "Activation outliers",
              d: "A few hidden dimensions in large LLMs carry values far larger than the rest. With one scale per tensor they waste most of the range, so naive INT8 activation quantization hurts accuracy; LLM.int8() and SmoothQuant were designed around this.",
            },
            {
              t: "Measuring quality loss",
              d: "Compare perplexity on a held-out text set and, more importantly, task accuracy on your own evals. Small perplexity changes can still flip answers on reasoning or structured-output tasks.",
            },
            {
              t: "Lab: precision footprint and drift",
              d: "For one 7B–8B model, load BF16, FP8 and a 4-bit checkpoint. Record weight memory (from the engine log), perplexity on a fixed text sample, and the share of 50 fixed prompts whose greedy output differs from BF16.",
            },
            {
              t: "Break-fix: FP8 on Ampere",
              d: "Try to serve an FP8 checkpoint with FP8 compute on an A10G (g5). Read what the engine does: it may fall back to weight-only FP8 kernels or refuse. Note the throughput difference and why hardware support matters.",
            },
          ],
          assignment: {
            title: "Quantization drift report on one model",
            brief: "Measure what BF16, FP8 and 4-bit cost in quality for one 8B model on a small, fixed eval, and publish the results. One g6.xlarge for under 2 hours, then tear down.",
            steps: [
              "Pick three checkpoints of the same model: BF16, FP8 and AWQ or GPTQ 4-bit",
              "Measure weight memory, perplexity on a fixed text sample and exact-match on 50 task prompts (e.g. JSON extraction)",
              "Diff outputs token by token on 20 prompts and count divergences",
              "Tear the instance down and record the run cost",
              "Publish a short report with a table of memory saved vs quality lost and the raw outputs in the repo",
            ],
            standout: "It replaces 'quantization is basically free' with numbers on a real task, which is the call teams have to make before choosing a GPU.",
          },
        },
        {
          title: "Day 37 · Quantization formats in production",
          summary:
            "In practice you pick a published quantized checkpoint, not a theory. The common formats differ in how they choose scales, which GPUs have fast kernels for them, and which engines load them. A format with good accuracy but no fast kernel on your hardware can be slower than BF16.\n\nCompare AWQ, GPTQ, FP8 and GGUF on the same model and GPU, and learn how to read a checkpoint's quantization config so you know what the engine will do with it.",
          items: [
            {
              t: "AWQ",
              d: "Activation-aware weight quantization: protects the small share of weights that matter most (found from activation statistics) by scaling them before 4-bit quantization. Weight-only W4A16 with good accuracy and fast Marlin kernels in vLLM on Ampere and newer.",
            },
            {
              t: "GPTQ",
              d: "Quantizes weights layer by layer using second-order information to compensate for rounding error. Usually 4-bit, group size 128. Calibration data affects quality.",
            },
            {
              t: "FP8 (W8A8)",
              d: "Weights and activations in FP8 with per-tensor or per-channel scales. Close to BF16 accuracy for most models and faster matmuls on H100, L4 and L40S. vLLM can quantize dynamically at load with --quantization fp8 or load pre-quantized checkpoints (for example made with llm-compressor).",
            },
            {
              t: "GGUF",
              d: "The llama.cpp file format with many k-quant types (Q4_K_M, Q5_K_M, Q8_0). Ideal for CPU and laptop inference; GPU server engines support it less well, so it is rarely the right choice for vLLM in production.",
            },
            {
              t: "Read the quantization config",
              d: "A checkpoint's config.json has a quantization_config block naming the method, bits and group size. The engine picks kernels from it; check the startup log to confirm which kernel ran.",
              example:
                '"quantization_config": {\n  "quant_method": "awq",\n  "bits": 4,\n  "group_size": 128,\n  "zero_point": true,\n  "version": "gemm"\n}',
            },
            {
              t: "Lab: BF16 vs AWQ vs FP8 benchmark",
              d: "Serve the same 8B model three ways on one GPU (g6 or g6e so FP8 is native) and run your Day 33 harness at concurrency 1, 8 and 32. Record VRAM used, KV cache tokens available, single-stream tokens/s, peak throughput and TTFT p95, plus the drift check from Day 36.",
            },
            {
              t: "Break-fix: mismatched format",
              d: "Pass an explicit --quantization flag that does not match the checkpoint (for example gptq for an AWQ model). Read the error, then remove the flag and let the engine detect the format from config.json.",
            },
          ],
          assignment: {
            title: "BF16 vs AWQ vs FP8 throughput benchmark",
            brief: "Benchmark the same 8B model in three formats on one GPU with your Day 33 harness and publish throughput, latency and VRAM per format. Single g6.xlarge (L4 supports FP8), torn down after.",
            steps: [
              "Serve each format in vLLM with identical flags except quantization",
              "Run the same prompt set at concurrency 1, 16 and 64",
              "Record tokens/s, TTFT p95, ITL p95, and KV cache capacity reported at startup",
              "Combine with Day 36 quality numbers into one trade-off table",
              "Publish the benchmark folder, raw JSONL and a chart of tokens/s vs concurrency per format",
            ],
            standout: "It shows you can pick a quantization format from measured throughput and quality together, with the KV headroom each format buys.",
          },
        },
        {
          title: "Day 38 · Continuous batching & PagedAttention",
          summary:
            "Batching is how one GPU serves many users: weights are read once per step and used for every sequence in the batch. Static batching waits for the slowest request; continuous batching admits and retires requests at every decode step. PagedAttention made this practical by storing the KV cache in fixed-size blocks, so memory is not wasted on reserved space.\n\nStudy how the scheduler decides which requests run each step, how block tables map sequences to KV blocks, and how chunked prefill splits long prompts so they don't stall everyone else's decode.",
          items: [
            {
              t: "Static batching",
              d: "A batch starts together and finishes when its longest sequence finishes. Short requests wait (head-of-line blocking) and finished slots sit idle.",
            },
            {
              t: "Continuous batching",
              d: "Iteration-level scheduling, introduced by Orca: after every decode step, finished sequences leave and waiting ones join. GPU utilisation and throughput rise sharply, especially with mixed output lengths.",
            },
            {
              t: "PagedAttention",
              d: "The KV cache is split into fixed-size blocks (16 tokens by default in vLLM), allocated on demand and tracked in a per-sequence block table, like virtual memory pages. Fragmentation drops to the last partial block, and blocks can be shared between sequences.",
            },
            {
              t: "Preemption",
              d: "When KV blocks run out, the scheduler pauses some running sequences and either swaps their blocks or recomputes them later. Frequent preemption shows up as ITL spikes; vLLM logs a warning and exposes a preemption counter.",
            },
            {
              t: "Chunked prefill",
              d: "A long prompt is split into chunks processed across several steps, mixed with ongoing decodes. A token budget per step (--max-num-batched-tokens) controls the trade-off: small budgets protect ITL, large budgets improve TTFT and throughput.",
              example:
                "vllm serve meta-llama/Llama-3.1-8B-Instruct \\\n  --max-model-len 8192 \\\n  --max-num-seqs 128 \\\n  --max-num-batched-tokens 2048   # try 512, 2048, 8192\n# chunked prefill is on by default in recent vLLM releases",
            },
            {
              t: "Lab: chunked prefill experiment",
              d: "Run a mixed workload: 20 streams of short chat plus one 6K-token prompt arriving every few seconds. Sweep --max-num-batched-tokens (512, 2048, 8192) and record ITL p99 of the short streams and TTFT of the long prompts. Plot the trade-off.",
            },
            {
              t: "Break-fix: forced preemption",
              d: "Lower --gpu-memory-utilization until the KV cache holds only a few sequences, then send 32 concurrent long requests. Find the preemption warnings in the logs and the metric, and see the ITL spikes in your harness output.",
            },
          ],
          assignment: {
            title: "Chunked prefill tail-latency experiment",
            brief: "Show, with a chart, how a long prompt arriving mid-stream affects other users' ITL with and without chunked prefill. Single GPU, under 2 hours.",
            steps: [
              "Run steady decode traffic at moderate concurrency",
              "Inject 8K-token prompts every few seconds",
              "Compare ITL p99 for the steady users across chunked prefill off/on and two max-num-batched-tokens values",
              "Plot ITL over time with the long-prompt arrivals marked",
              "Publish the experiment, script and chart as a short write-up",
            ],
            standout: "Head-of-line blocking is a real production complaint. A before/after p99 ITL chart shows you can diagnose and fix it with a scheduler setting.",
          },
        },
        {
          title: "Day 39 · Prefix caching & speculative decode",
          summary:
            "Many requests share a prefix: the same system prompt, the same retrieved document, the earlier turns of a conversation. Prefix caching keeps those KV blocks and skips their prefill, cutting TTFT and compute. Speculative decoding attacks decode instead, by guessing several tokens cheaply and verifying them in one pass of the big model.\n\nStudy how vLLM's automatic prefix caching (block hashing) and SGLang's RadixAttention find shared prefixes, how speculative decoding keeps the output distribution unchanged, and why splitting prefill and decode onto separate GPUs is used at large scale.",
          items: [
            {
              t: "Automatic prefix caching (vLLM)",
              d: "Each full KV block is identified by a hash of its tokens and all tokens before it. A new request reuses any cached blocks that match its prefix. Enabled by default in recent vLLM; cached blocks are evicted LRU when memory is needed.",
            },
            {
              t: "RadixAttention (SGLang)",
              d: "Keeps cached prefixes in a radix tree keyed by token sequence, so partial matches at any length are reused and the scheduler can order requests to maximise hits.",
            },
            {
              t: "Prompt layout for cache hits",
              d: "Put stable content first (system prompt, tool schemas, shared documents) and variable content last. A timestamp or user id at the top of the prompt breaks every hit.",
            },
            {
              t: "Speculative decoding",
              d: "A cheap proposer drafts k tokens; the target model scores all of them in one forward pass and accepts the longest correct prefix. With proper rejection sampling the output distribution is identical to the target model's.",
              sub: [
                "Draft model: a small model of the same family",
                "EAGLE: a light head trained on the target's hidden states, usually higher acceptance",
                "N-gram / prompt lookup: copies spans from the prompt, good for RAG and editing",
                "Gain depends on acceptance rate; at high batch sizes the GPU is already busy and speed-ups shrink",
              ],
            },
            {
              t: "Disaggregated prefill and decode",
              d: "Run prefill and decode on separate GPU pools and transfer the KV cache between them (over NVLink, or RDMA such as EFA across nodes). Each pool is sized and tuned for its own bottleneck, so long prompts no longer disturb decode. Used by DistServe, Splitwise, and supported experimentally in vLLM and SGLang.",
            },
            {
              t: "Lab: prefix caching on multi-turn RAG",
              d: "Build a workload where every request shares a 4,000-token system-plus-document prefix followed by a short question. Run it with prefix caching on and off (vLLM --no-enable-prefix-caching, SGLang --disable-radix-cache) and record TTFT p50/p95 and the cache hit rate metric.",
            },
            {
              t: "Break-fix: cache-busting prompt",
              d: "Add the current timestamp as the first line of the system prompt and rerun the lab. Watch the hit rate drop to near zero and TTFT return to the uncached level, then move the timestamp to the end.",
            },
          ],
          assignment: {
            title: "Prefix caching savings on multi-turn RAG",
            brief: "Measure the TTFT and GPU time saved by prefix caching on a realistic RAG workload with a shared 4K-token prefix, and express it in dollars.",
            steps: [
              "Build a replayable workload: shared system prompt plus document, varied user questions, multi-turn follow-ups",
              "Run with prefix caching off and on; record TTFT p50/p95 and prefill tokens computed",
              "Report the prefix cache hit rate from vLLM metrics",
              "Convert saved GPU seconds into $ per 1M requests at your instance price",
              "Publish the workload generator and a chart of TTFT with and without caching",
            ],
            standout: "It ties an engine feature to money, which is what makes a client sign. TTFT reduction plus $ saved is the headline number.",
          },
        },
        {
          title: "Day 40 · Tensor, pipeline & expert parallel",
          summary:
            "When a model doesn't fit on one GPU, or one GPU is too slow, you split it. Each split strategy adds communication, and the interconnect decides whether that cost is small or dominant. The other option, independent replicas of a model that fits on one GPU, adds no communication at all and is often the better choice.\n\nStudy where each strategy communicates, how often, and how much data moves, then decide for concrete models and instances.",
          items: [
            {
              t: "Tensor parallelism (TP)",
              d: "Splits each layer's weight matrices across GPUs (Megatron-LM style). Every layer needs an all-reduce after attention and after the MLP, so TP is latency-sensitive and should stay inside one NVLink domain.",
            },
            {
              t: "Pipeline parallelism (PP)",
              d: "Places different layers on different GPUs or nodes. Communication is only between stages, so it tolerates slower links, but stages idle while waiting (pipeline bubbles) unless enough requests are in flight.",
            },
            {
              t: "Expert parallelism (EP)",
              d: "For mixture-of-experts models, places different experts on different GPUs and routes tokens to them with all-to-all communication. Load imbalance between experts becomes a tuning problem.",
            },
            {
              t: "Data-parallel replicas",
              d: "Independent copies of the whole model behind a load balancer. No inter-GPU traffic, linear throughput scaling and simple failure isolation.",
              example:
                "8B BF16 model on a 4× A10G g5.12xlarge (PCIe, no NVLink):\n  TP=4: one model, 4× bandwidth per token, but 64 all-reduces per token over PCIe\n  4 replicas (TP=1): 4 independent servers, ~4× throughput, same per-stream latency\n  → replicas usually win for throughput; TP helps only if you need lower ITL\n\n70B BF16 (~140 GB): doesn't fit on one GPU at all\n  → TP=4 or TP=8 on p4de / p5 (NVSwitch)",
            },
            {
              t: "Lab: parallelism decision diagram",
              d: "Draw the communication pattern (which GPUs talk, when, how many bytes per token) for TP=2, TP=4, PP=2 and DP replicas. Then write a one-page decision table: for 8B, 32B and 70B models on g5.12xlarge, g6e.12xlarge and p5, which layout and why.",
            },
            {
              t: "Break-fix: TP over PCIe",
              d: "If you can get a multi-GPU g5 or g6 instance, serve an 8B model with --tensor-parallel-size 2 and compare ITL and throughput against two TP=1 replicas. If NCCL fails to start, set NCCL_DEBUG=INFO and read which transport it chose.",
            },
          ],
          assignment: {
            title: "Multi-GPU parallelism decision guide",
            brief: "Write a one-page guide, with diagrams, on when to use TP=2/4, pipeline parallel or data-parallel replicas on AWS instances. Maths and diagrams; no GPU needed.",
            steps: [
              "Draw the communication pattern per strategy (all-reduce per layer for TP, activations between stages for PP)",
              "Estimate all-reduce cost per token for TP=2 over PCIe (g5.12xlarge) vs NVLink (p4d/p5)",
              "Compare a 70B model on TP=4 vs two replicas of a smaller quantized model for a throughput target",
              "Write a decision table: model size, interconnect, latency target → strategy",
              "Publish the guide with diagrams on your portfolio",
            ],
            standout: "It shows you can reason about interconnect cost before renting 8 GPUs, a question that comes up in every serious inference design interview.",
          },
        },
      ],
      mentalModels: [
        "Prefill is compute-bound, decode is memory-bound: name which one you are optimising before you tune anything.",
        "Weights are a fixed cost; the KV cache is the variable cost that sets concurrency.",
        "Bytes moved per token sets the decode speed limit: fewer bytes (quantization, GQA, batching) means faster tokens.",
        "Measure goodput against SLOs, not raw tokens per second.",
      ],
      exercises: [
        {
          title: "Capacity plan for a support assistant",
          d: "An 8B instruct model must serve 40 concurrent users, prompts averaging 3,000 tokens (system prompt plus retrieved context) and answers of 300 tokens, with TTFT p95 under 1.5 s and ITL p95 under 60 ms.",
          steps: [
            "Compute KV cache needed for 40 concurrent sequences in BF16 and in FP8",
            "Pick candidate instances from your matrix and check memory fit with headroom",
            "Estimate the decode ceiling per stream at that batch size from memory bandwidth",
            "Decide whether prefix caching, quantization or a second replica is needed, and justify it with numbers",
            "Validate the plan with your harness on the cheapest candidate and note where reality differed",
          ],
        },
      ],
      resources: [
        {
          kind: "paper",
          title: "Efficient Memory Management for LLM Serving with PagedAttention",
          url: "https://arxiv.org/abs/2309.06180",
          free: true,
          note: "The vLLM paper",
        },
        {
          kind: "article",
          title: "Transformer Inference Arithmetic (kipply)",
          url: "https://kipp.ly/transformer-inference-arithmetic/",
          free: true,
          note: "KV cache, FLOPs and memory-bound math worked through",
        },
        {
          kind: "book",
          title: "How to Scale Your Model (JAX scaling book)",
          url: "https://jax-ml.github.io/scaling-book/",
          free: true,
          note: "Rooflines, parallelism and inference chapters; TPU-oriented but the math transfers",
        },
        {
          kind: "paper",
          title: "GQA: Training Generalized Multi-Query Transformer Models",
          url: "https://arxiv.org/abs/2305.13245",
          free: true,
        },
        {
          kind: "paper",
          title: "AWQ: Activation-aware Weight Quantization",
          url: "https://arxiv.org/abs/2306.00978",
          free: true,
        },
        {
          kind: "paper",
          title: "Fast Inference from Transformers via Speculative Decoding",
          url: "https://arxiv.org/abs/2211.17192",
          free: true,
        },
        {
          kind: "paper",
          title: "DistServe: Disaggregating Prefill and Decoding for Goodput-optimized LLM Serving",
          url: "https://arxiv.org/abs/2401.09670",
          free: true,
          note: "Defines goodput for LLM serving",
        },
      ],
    },
    {
      id: "2.2",
      title: "Inference Engines, Bedrock & SageMaker AI",
      weeks: "Days 41–50",
      deliverable:
        "A vLLM vs SGLang comparison on one model, a Terraform-built GPU node with DCGM metrics in Prometheus, a sub-minute cold start, a Bedrock client with cross-region routing, a SageMaker endpoint with autoscaling, an inf2 vs g5 cost model, a saturation curve, and benchmarks for multi-LoRA and embedding serving.",
      summary:
        "With the theory in place, this block runs real serving stacks. You compare the main open-source engines, build a GPU node from scratch with drivers, container runtime and GPU metrics, and remove the slow parts of starting one. You then use the managed paths on AWS: Bedrock for hosted frontier and open models, SageMaker AI for endpoints you configure, and Inferentia2 for cheaper inference on supported models.\n\nThe second half pushes a single engine to its limits: where it saturates, how it sheds load, whether cancelled streams free memory, how many LoRA adapters it can switch between, and how fast it serves the embedding and reranking models a RAG system depends on.",
      topics: [
        {
          title: "Day 41 · vLLM vs SGLang vs TensorRT-LLM",
          summary:
            "The engine sits between your model weights and the HTTP API, and it decides batching, KV cache management, kernels and scheduling. The main open-source options overlap a lot, but each has strengths: model coverage, prefix reuse, structured output speed or peak NVIDIA throughput. You should be able to choose one with measurements, not reputation.\n\nRead each engine's architecture overview and serving options, then run the same model under two of them with identical workloads.",
          items: [
            {
              t: "vLLM",
              d: "The most widely used open-source engine: PagedAttention, continuous batching, chunked prefill and prefix caching on by default, broad model and hardware support (NVIDIA, AMD, Inferentia via Neuron, TPU), and an OpenAI-compatible server.",
              example:
                "vllm serve Qwen/Qwen2.5-7B-Instruct \\\n  --gpu-memory-utilization 0.90 \\\n  --max-model-len 8192 \\\n  --max-num-seqs 128 \\\n  --port 8000\n# metrics: GET /metrics   health: GET /health",
            },
            {
              t: "SGLang",
              d: "Engine built around RadixAttention for prefix reuse, an efficient scheduler and fast grammar-constrained decoding (xgrammar). Strong on multi-turn, agentic and structured-output workloads, with an OpenAI-compatible server.",
              example:
                "python -m sglang.launch_server \\\n  --model-path Qwen/Qwen2.5-7B-Instruct \\\n  --mem-fraction-static 0.85 \\\n  --port 30000",
            },
            {
              t: "TensorRT-LLM",
              d: "NVIDIA's library that builds optimised engines for a specific model, GPU and precision. Often the highest throughput on NVIDIA hardware, at the cost of a build step, narrower model coverage and NVIDIA lock-in. Usually served through Triton Inference Server or its own OpenAI-compatible server.",
            },
            {
              t: "Comparison criteria",
              d: "Measure what matters for your workload, not headline numbers.",
              sub: [
                "TTFT and ITL percentiles at your target concurrency",
                "Throughput with your real prompt and output length mix",
                "Structured output: throughput and validity rate with a JSON schema",
                "Model and quantization support, startup time, metrics and operational maturity",
              ],
            },
            {
              t: "Lab: vLLM vs SGLang head to head",
              d: "Serve the same 7B–8B model under vLLM and SGLang on one GPU with matched memory settings. Run your harness on three workloads (short chat, 4K-prefix RAG, JSON extraction with response_format json_schema) at concurrency 1, 16 and 64, and tabulate TTFT, ITL and valid-JSON throughput.",
            },
            {
              t: "Break-fix: port and memory clash",
              d: "Start the second engine while the first still holds the GPU. Read the CUDA out-of-memory error, find the holding process with nvidia-smi, and write a script that checks the GPU is free before starting an engine.",
            },
          ],
          assignment: {
            title: "vLLM vs SGLang head-to-head report",
            brief: "Publish a fair, reproducible comparison of vLLM and SGLang on chat, shared-prefix RAG and JSON output for one model on one GPU.",
            steps: [
              "Pin versions, model, GPU and flags in a config file; note every non-default flag",
              "Run your harness on all three workloads at three concurrency levels",
              "Measure JSON schema validity and throughput with each engine's structured output",
              "Write up where each wins and why, citing the engine feature responsible",
              "Publish the repo with raw results and a summary chart; open a GitHub discussion or issue upstream if you find a reproducible anomaly",
            ],
            standout: "Engine choice is a frequent client question, and a reproducible, versioned comparison carries more weight than blog opinions.",
          },
        },
        {
          title: "Day 42 · CUDA, container runtime & DCGM",
          summary:
            "A GPU node has more layers than a CPU node: kernel driver, CUDA user-space libraries, a container runtime that exposes the GPU, and a metrics exporter. Version mismatches between them are a common cause of failed deploys, and the default GPU utilisation metric tells you much less than it seems.\n\nLearn how the NVIDIA Container Toolkit injects the driver into containers, how CUDA versions relate to driver versions, and which DCGM metrics show real GPU saturation.",
          items: [
            {
              t: "Driver and CUDA compatibility",
              d: "The host driver must be new enough for the CUDA version inside the container; the CUDA toolkit itself ships in the image. nvidia-smi shows the highest CUDA version the driver supports.",
            },
            {
              t: "NVIDIA Container Toolkit",
              d: "Configures Docker or containerd so containers started with --gpus (or the nvidia runtime) get the GPU devices and driver libraries mounted in. AWS Deep Learning AMIs and the EKS-optimised accelerated AMIs ship with it.",
            },
            {
              t: "Persistence mode and clocks",
              d: "Persistence mode (nvidia-smi -pm 1, or the nvidia-persistenced service) keeps the driver loaded so the first CUDA call doesn't pay initialisation cost. Check clocks and power limits with nvidia-smi -q.",
            },
            {
              t: "DCGM metrics",
              d: "NVIDIA Data Center GPU Manager and dcgm-exporter expose GPU metrics to Prometheus.",
              sub: [
                "DCGM_FI_DEV_GPU_UTIL: share of time any kernel was running; 100% does not mean the GPU is saturated",
                "DCGM_FI_DEV_FB_USED: framebuffer memory used; vLLM pre-allocates, so it looks full at idle",
                "DCGM_FI_PROF_DRAM_ACTIVE: memory interface busy share; the best saturation signal for decode",
                "DCGM_FI_PROF_SM_ACTIVE and PIPE_TENSOR_ACTIVE: how busy the compute units and Tensor Cores really are",
                "Temperature, power and XID errors: hardware health and throttling",
              ],
            },
            {
              t: "Lab: GPU node with metrics",
              d: "With Terraform, launch a g5.xlarge or g6.xlarge from a Deep Learning AMI in a private subnet (SSM Session Manager, no SSH), run vLLM and dcgm-exporter as containers, and scrape both into Prometheus. Build a Grafana panel showing GPU_UTIL against DRAM_ACTIVE under load.",
            },
            {
              t: "Break-fix: CUDA mismatch",
              d: "Run a container built for a newer CUDA than the host driver supports. Read the 'CUDA driver version is insufficient' (or forward-compatibility) error, check nvidia-smi, and fix it by changing the AMI or the image tag rather than patching inside the container.",
            },
          ],
          assignment: {
            title: "GPU node observability starter",
            brief: "Ship a Terraform module plus Grafana dashboard JSON that brings up a GPU node with DCGM exporter and the vLLM metrics wired in.",
            steps: [
              "Terraform: GPU instance, NVIDIA drivers via the Deep Learning AMI or user data, DCGM exporter container",
              "Scrape DCGM and vLLM /metrics into Prometheus (local or AMP)",
              "Build a dashboard: GPU util, FB used, DRAM active, requests running/waiting, KV cache usage, TTFT",
              "Add two alerts: KV cache usage above 90% and waiting requests above a threshold",
              "Publish the module and dashboard JSON with a screenshot under load",
            ],
            standout: "A ready-made dashboard shows you know which GPU metrics matter. 'GPU util 100%' alone means little; DRAM active and KV usage tell the real story.",
          },
        },
        {
          title: "Day 43 · Weight loading & cold starts",
          summary:
            "A new GPU node is useless until the image is pulled, the weights are on disk, loaded into GPU memory and the engine has warmed up. Done naively this takes many minutes, which makes autoscaling too slow for traffic spikes and Spot recovery painful. Each phase can be shortened separately.\n\nMeasure every phase of a cold start, then attack the largest ones: weight transfer, image pull and engine warm-up.",
          items: [
            {
              t: "Cold start phases",
              d: "Time each one separately; the biggest is rarely the one you expect.",
              sub: [
                "Instance boot and agent start",
                "Container image pull: vLLM images are several GB",
                "Weight download: ~16 GB for an 8B BF16 model",
                "Weight load into GPU memory",
                "Engine warm-up: CUDA graph capture and torch.compile",
              ],
            },
            {
              t: "S3 weight mirror",
              d: "Copy weights from Hugging Face to an S3 bucket in the same region once, pinned to a commit hash, and pull them over a VPC gateway endpoint. Parallel tools such as s5cmd reach much higher throughput than a single-stream download.",
            },
            {
              t: "Local NVMe and EBS throughput",
              d: "g5, g6 and g6e instances include local NVMe instance store, much faster than default EBS. If you use EBS, gp3 baseline throughput is 125 MB/s unless you provision more, which turns a 16 GB read into minutes.",
            },
            {
              t: "Pre-baked images and streaming loaders",
              d: "Bake the container image (and optionally the weights) into the AMI or an EBS snapshot, and keep images in ECR in the same region. vLLM also supports streaming weights directly from S3 into GPU memory (for example the Run:ai model streamer load format).",
            },
            {
              t: "Lab: cold start under 45 seconds",
              d: "Script a node start that logs a timestamp at each phase. Baseline with Hugging Face download onto default EBS, then apply an S3 mirror with s5cmd to NVMe, a pre-pulled image and a warm-up request, and get from engine start to first served token under 45 s (excluding instance boot). Record the before and after phase table.",
            },
            {
              t: "Break-fix: throttled EBS",
              d: "Load weights from a gp3 volume at the default 125 MB/s and watch iostat during load. Then raise provisioned throughput and compare load time, noting the cost difference.",
            },
          ],
          assignment: {
            title: "Cold-start budget: minutes to under a minute",
            brief: "Cut model-server start time step by step and publish a waterfall of where each second went.",
            steps: [
              "Measure the baseline: instance boot, image pull, weight download from the Hugging Face Hub, load to GPU, first token",
              "Mirror weights to S3 in the same region and pull with s5cmd to local NVMe",
              "Pre-pull or slim the image; try the Run:ai model streamer or safetensors direct load if your vLLM version supports it",
              "Record each phase's time per change",
              "Publish a waterfall chart before/after with the scripts",
            ],
            standout: "Cold start decides how fast you can scale on a spike. A phase-by-phase waterfall shows you measured each step instead of guessing.",
          },
        },
        {
          title: "Day 44 · Amazon Bedrock in production",
          summary:
            "Bedrock gives you hosted models from several providers behind one AWS API, IAM permissions and VPC endpoints, with no GPUs to run. For many teams it is the default, and even teams that self-host keep it as a fallback. Using it in production means handling quotas and throttling, choosing between on-demand and provisioned capacity, and routing across regions.\n\nStudy the Converse APIs, inference profiles, quotas and pricing models, then wrap them in a client you can reuse in the gateway work of Month 3.",
          items: [
            {
              t: "Converse and ConverseStream",
              d: "One request and response format across Bedrock models, with system prompts, multi-turn messages, tool use and documents. ConverseStream returns events (contentBlockDelta, messageStop, metadata with token usage and latency). InvokeModel remains for model-specific payloads.",
              example:
                "import boto3\nbr = boto3.client(\"bedrock-runtime\", region_name=\"us-east-1\")\nresp = br.converse_stream(\n    modelId=\"us.<provider>.<model-id>\",   # an inference profile id\n    system=[{\"text\": \"You are concise.\"}],\n    messages=[{\"role\": \"user\", \"content\": [{\"text\": \"Hello\"}]}],\n    inferenceConfig={\"maxTokens\": 512, \"temperature\": 0.2},\n)\nfor event in resp[\"stream\"]:\n    if \"contentBlockDelta\" in event:\n        print(event[\"contentBlockDelta\"][\"delta\"][\"text\"], end=\"\")",
            },
            {
              t: "Cross-region inference profiles",
              d: "System-defined profiles (ids prefixed with a geography such as us., eu. or apac., plus global. for some models) let Bedrock route a request to any region in that set, raising throughput and absorbing regional load. Check where data may be processed against your residency rules. You can also create application inference profiles to tag and track usage.",
            },
            {
              t: "On-demand vs provisioned throughput",
              d: "On-demand bills per input and output token and is subject to per-account quotas (requests and tokens per minute). Provisioned Throughput buys model units for a commitment term with guaranteed capacity, and is required for some custom models. Batch inference is cheaper for offline jobs. Check current pricing.",
            },
            {
              t: "Access, quotas and throttling",
              d: "Permissions are IAM actions such as bedrock:InvokeModel and bedrock:InvokeModelWithResponseStream on model or inference-profile ARNs. Throttling returns ThrottlingException; handle it with backoff and fallback. Request quota increases through Service Quotas early.",
            },
            {
              t: "Knowledge Bases",
              d: "Managed RAG: Bedrock ingests documents from S3 and other sources, chunks and embeds them into a vector store (OpenSearch Serverless, Aurora pgvector, S3 Vectors and others) and offers Retrieve and RetrieveAndGenerate APIs. Fast to start; less control over chunking and retrieval than your own pipeline.",
            },
            {
              t: "Invocation telemetry",
              d: "Bedrock publishes CloudWatch metrics per model (Invocations, InvocationLatency, InputTokenCount, OutputTokenCount, InvocationThrottles) and can log full requests and responses to S3 or CloudWatch Logs when model invocation logging is enabled.",
            },
            {
              t: "Lab: Bedrock client wrapper",
              d: "Write a Python client that calls ConverseStream through a cross-region inference profile, measures TTFT and ITL client-side, emits token usage and latency as CloudWatch custom metrics or OpenTelemetry, and retries ThrottlingException with jittered backoff before falling back to a second model.",
            },
            {
              t: "Break-fix: throttle storm",
              d: "Fire concurrent requests until you hit ThrottlingException. Confirm the InvocationThrottles metric, check that your backoff doesn't retry in lockstep, and see which region served requests through the inference profile.",
            },
          ],
          assignment: {
            title: "Bedrock client with failover and cost logs",
            brief: "Publish a small Python library around Bedrock Converse/ConverseStream that adds cross-region inference profiles, retries, and per-call cost logging.",
            steps: [
              "Wrap Converse and ConverseStream with one interface",
              "Add retries with jitter on throttling and a fallback model list",
              "Log input/output tokens, latency and estimated cost per call as JSON",
              "Write tests with mocked responses for throttling and stream errors",
              "Publish the library with a README showing a throttle storm being absorbed",
            ],
            standout: "Most teams use Bedrock naively. A wrapper with throttle handling and cost logging shows you've thought about production failure and spend.",
          },
        },
        {
          title: "Day 45 · SageMaker AI inference patterns",
          summary:
            "SageMaker AI runs your choice of model on managed instances: AWS handles provisioning, health checks, autoscaling and deployment, while you choose the container and instance. It sits between Bedrock (no infrastructure) and EC2 (all infrastructure). Each endpoint type suits a different traffic shape, and picking the wrong one is costly.\n\nStudy the endpoint types and their limits, the Large Model Inference (LMI) containers, and how autoscaling works on SageMaker, then deploy one model with Terraform.",
          items: [
            {
              t: "Real-time endpoints",
              d: "Always-on instances behind an HTTPS endpoint, with InvokeEndpointWithResponseStream for token streaming. Inference components let several models share an endpoint's instances and scale independently, including to zero.",
            },
            {
              t: "LMI containers",
              d: "AWS Large Model Inference containers (based on DJL Serving) package vLLM, TensorRT-LLM or Neuron backends, configured through environment variables or serving.properties, for example the model id, tensor parallel degree and max model length.",
            },
            {
              t: "Asynchronous inference",
              d: "Requests are queued with payloads in S3 (up to 1 GB) and results written back to S3, with SNS notifications. Supports long processing times and scaling to zero, which suits batch-like or bursty jobs that don't need streaming.",
            },
            {
              t: "Serverless inference caveats",
              d: "Scales to zero and bills per use, but runs on CPU only with limited memory and has cold starts, so it does not fit LLM serving; use it for small models.",
            },
            {
              t: "Autoscaling",
              d: "Application Auto Scaling target tracking on metrics such as InvocationsPerInstance or concurrency-based metrics; LLM requests vary so much in length that request counts are a rough proxy. Set cooldowns longer than model load time.",
            },
            {
              t: "Lab: SageMaker endpoint via Terraform",
              d: "Deploy an open-weight 7B–8B model on a real-time endpoint (ml.g5 or ml.g6 instance) with an LMI vLLM container using Terraform (aws_sagemaker_model, endpoint_configuration, endpoint), add a target-tracking scaling policy, and call it with streaming from Python. Record time to InService.",
            },
            {
              t: "Break-fix: failed health check",
              d: "Set a model data URL or model id the container cannot reach (or too little container startup timeout) and watch the endpoint go to Failed. Find the cause in the endpoint's CloudWatch log group, then fix the config.",
            },
          ],
          assignment: {
            title: "SageMaker endpoint with scale-to-zero cost note",
            brief: "Deploy an open-weight model on a SageMaker real-time endpoint with Terraform, autoscaling and a measured cost per 1M tokens, then tear it down.",
            steps: [
              "Terraform: model, endpoint config with an LMI/vLLM container, endpoint, autoscaling policy",
              "Load test with your harness and record latency and tokens/s",
              "Test scale-out and, if available in your region, scale-to-zero with inference components; record time to recover",
              "Compute $/1M output tokens at the measured throughput",
              "Publish the Terraform and a one-page note comparing it with your Day 44 Bedrock numbers",
            ],
            standout: "It gives you a real managed vs self-managed data point with Terraform anyone can reuse, plus a cold-start number most posts leave out.",
          },
        },
        {
          title: "Day 46 · Inferentia2 & the Neuron SDK",
          summary:
            "Inferentia2 instances can cost less per token than comparable GPUs for supported models, which matters at steady high volume. The price is a different toolchain: models are compiled ahead of time for fixed shapes with the Neuron SDK, and new architectures arrive later than on CUDA.\n\nStudy how Neuron compilation works, which models and features are supported, and how to compare cost per token fairly against a GPU instance.",
          items: [
            {
              t: "Neuron SDK stack",
              d: "Compiler, runtime and libraries for Inferentia and Trainium. For LLM inference the current path is NxD Inference (neuronx-distributed-inference), used directly, through Hugging Face optimum-neuron, or through vLLM's Neuron backend.",
            },
            {
              t: "Ahead-of-time compilation",
              d: "The model is compiled for a fixed batch size, sequence lengths (often several buckets) and tensor parallel degree across NeuronCores. Compilation can take a long time, so cache compiled artefacts in S3 and reuse them.",
            },
            {
              t: "Constraints",
              d: "Check the Neuron model support matrix before planning: supported architectures, quantization options and features like speculative decoding lag CUDA engines. Changing max length or batch size means recompiling.",
            },
            {
              t: "Cost per token math",
              d: "Compare on measured throughput at your latency SLO, not peak specs.",
              example:
                "cost per 1M output tokens = ($/hour) / (tokens/s × 3600 × utilisation) × 1e6\n\nIllustrative only; use current prices and your benchmarks:\n  g5.xlarge  ~$1.0/h, 600 tok/s at SLO, 60% util → ~$0.77 per 1M\n  inf2.xlarge ~$0.76/h, 450 tok/s at SLO, 60% util → ~$0.78 per 1M\n→ break-even depends entirely on the measured tokens/s at your SLO",
            },
            {
              t: "Lab: inf2 vs g5 cost model",
              d: "Follow the Neuron documentation to compile a supported 7B–8B model (or use a pre-compiled artefact) and serve it on inf2. If you can't get capacity, use published Neuron benchmark numbers clearly marked as such. Build a spreadsheet or script comparing $/1M tokens against your g5 numbers at 30%, 60% and 85% utilisation.",
            },
            {
              t: "Break-fix: shape mismatch",
              d: "Send a request longer than the compiled sequence length bucket. Read how the server rejects or truncates it, and note how this differs from a CUDA engine that only checks max-model-len.",
            },
          ],
          assignment: {
            title: "Inferentia2 vs GPU break-even model",
            brief: "Build a forkable spreadsheet or notebook showing at what traffic inf2 beats g5/g6 on $/1M tokens, including compile time and engineering cost.",
            steps: [
              "Collect inf2 and g5/g6 on-demand prices and published or measured throughput for one supported model (record dates)",
              "Model cost at three traffic levels and three utilizations",
              "Add a one-off cost for Neuron compilation and model support work",
              "Find the break-even point and how sensitive it is to throughput",
              "Publish the notebook and a short note with the break-even chart",
            ],
            standout: "It shows you weigh accelerator choice on total cost, including engineering time, not just the hourly price.",
          },
        },
        {
          title: "Day 47 · Concurrency & KV cache saturation",
          summary:
            "Every serving setup has a knee: below it, adding users barely changes latency; above it, requests queue and TTFT climbs steeply. Finding that point on real hardware tells you how many users one replica can carry, when to scale out and what to alert on.\n\nLearn the engine metrics that show saturation directly, and run a systematic concurrency sweep.",
          items: [
            {
              t: "Engine saturation metrics",
              d: "vLLM's Prometheus endpoint exposes the scheduler's view. Names change between versions; check /metrics on yours.",
              sub: [
                "vllm:num_requests_running: sequences in the current batch",
                "vllm:num_requests_waiting: queued requests; sustained non-zero means saturated",
                "KV cache usage (vllm:gpu_cache_usage_perc, renamed vllm:kv_cache_usage_perc in newer releases): near 1.0 means preemption is coming",
                "TTFT and inter-token latency histograms",
                "Prefix cache hit counters and preemption counters",
              ],
            },
            {
              t: "Little's law",
              d: "Average requests in the system = arrival rate × average time in the system. It links request rate, latency and the concurrency you see in num_requests_running plus waiting.",
            },
            {
              t: "Closed vs open load",
              d: "A fixed-concurrency test (closed loop) slows down its own arrivals when the server slows, hiding queueing. A fixed request-rate test (open loop, Poisson arrivals) shows what real traffic does. Run both.",
            },
            {
              t: "Lab: concurrency sweep",
              d: "Sweep concurrency 1, 2, 4, 8, 16, 32, 64 and 128 against one vLLM or SGLang replica, holding each level for a few minutes. Record TTFT and ITL p95, throughput, requests running and waiting, and KV cache usage. Plot latency against concurrency, mark the knee where SLOs break, and state the safe concurrency per replica.",
            },
            {
              t: "Break-fix: hidden saturation",
              d: "Run the sweep with a closed-loop client only, then repeat at an open-loop arrival rate just above the knee. Watch num_requests_waiting grow without bound and TTFT climb, which the closed-loop test never showed.",
            },
          ],
          assignment: {
            title: "Saturation-knee report with plots",
            brief: "Run a concurrency sweep from 1 to 128 and publish where SLOs break, with queue and KV metrics alongside.",
            steps: [
              "Sweep concurrency in steps; hold each for a fixed time",
              "Record TTFT, ITL, requests running/waiting and KV cache usage per step",
              "Find the knee where goodput peaks",
              "Write the operating limit you would set (max concurrency per replica) and why",
              "Publish the plots and the recommended limit",
            ],
            standout: "A knee chart with a chosen limit is the basis of capacity planning and autoscaling. It shows you can turn benchmarks into an operating rule.",
          },
        },
        {
          title: "Day 48 · Backpressure & stream cancellation",
          summary:
            "An overloaded server that accepts every request makes everyone wait; it is better to reject some quickly so the rest stay within SLO. And when a user closes the tab mid-stream, the engine must stop generating and free that request's KV cache, or abandoned requests keep consuming the GPU.\n\nStudy where to apply admission control (gateway, engine, or both), what to return to clients, and how cancellation travels from the browser to the GPU.",
          items: [
            {
              t: "Admission control",
              d: "Cap queue depth and wait time, and reject with HTTP 429 (or 503) and a Retry-After header when exceeded. Base limits on queue depth or KV usage, not CPU.",
            },
            {
              t: "Timeouts",
              d: "Set separate timeouts for queueing, time to first token and total generation. A request that waited too long in the queue should fail fast, not start an expensive prefill.",
            },
            {
              t: "Cancellation path",
              d: "Client disconnect → proxy closes the upstream connection → engine's server notices the closed connection → engine aborts the request and frees its KV blocks. Each hop must propagate the close; buffering proxies and some load balancers delay it.",
            },
            {
              t: "max_tokens as a safety limit",
              d: "Always set a max_tokens ceiling. A runaway generation from a bad prompt otherwise holds KV cache and batch slots for minutes.",
            },
            {
              t: "Lab: 50 abrupt disconnects",
              d: "Write a client that opens 50 streaming requests with long outputs and kills each connection at a random point. Afterwards confirm in /metrics that requests running returns to zero and KV cache usage falls back to baseline, and find the abort lines in the engine log. Add a queue-depth limit in front and show 429s under overload.",
            },
            {
              t: "Break-fix: leaked generations",
              d: "Put a proxy between client and engine that doesn't propagate disconnects (or buffers the full response) and rerun the test. Watch generations continue after clients leave, then fix the proxy configuration.",
            },
          ],
          assignment: {
            title: "Admission control proxy with load shedding",
            brief: "Build a small proxy in front of vLLM that caps queue depth, returns 429 with Retry-After, and cancels upstream generation when the client disconnects.",
            steps: [
              "Implement a bounded queue with a configurable limit and timeout",
              "Propagate client disconnects to abort the upstream stream",
              "Expose metrics: shed requests, queue depth, aborted streams",
              "Run 50 abrupt disconnects and show KV cache usage returning to baseline",
              "Publish the proxy with a chart of latency with and without shedding under overload",
            ],
            standout: "Graceful overload behaviour is what separates a demo from a service. The chart shows p95 staying within SLO while excess load is shed.",
          },
        },
        {
          title: "Day 49 · Multi-LoRA serving",
          summary:
            "Fine-tuning many small LoRA adapters instead of many full models lets one GPU serve dozens of customers or tasks: the base model is loaded once and each request picks its adapter. This changes the economics of per-tenant customisation.\n\nStudy how LoRA works, how engines batch requests for different adapters together, and what adapter count and rank cost in memory and latency.",
          items: [
            {
              t: "LoRA recap",
              d: "LoRA freezes the base weights and learns a low-rank update (two small matrices of rank r) for selected layers. An adapter is typically tens to hundreds of MB, against ~16 GB for an 8B model.",
            },
            {
              t: "Batched multi-adapter inference",
              d: "Engines keep several adapters in GPU memory and use specialised kernels (from Punica and S-LoRA) so one batch can mix requests for different adapters. Adapters beyond the in-GPU slots are kept in CPU memory and swapped in.",
            },
            {
              t: "vLLM LoRA settings",
              d: "Enable LoRA, set how many adapters can be active per batch and the maximum rank, then request an adapter by its name as the model field.",
              example:
                "vllm serve meta-llama/Llama-3.1-8B-Instruct \\\n  --enable-lora \\\n  --max-loras 4 \\\n  --max-lora-rank 16 \\\n  --lora-modules support=/adapters/support legal=/adapters/legal\n\n# request: {\"model\": \"support\", \"messages\": [...]}",
            },
            {
              t: "Costs and limits",
              d: "LoRA adds some compute per token, higher max rank reserves more memory, and swapping an adapter in from CPU or disk adds latency to that request. Adapters must match the base model exactly.",
            },
            {
              t: "Lab: two adapters, one endpoint",
              d: "Serve two LoRA adapters (download public ones or train two tiny ones with PEFT) on one vLLM endpoint. Send alternating requests and measure TTFT and ITL per adapter against the base model, then raise the number of adapters above --max-loras and measure the swap latency.",
            },
            {
              t: "Break-fix: rank too high",
              d: "Load an adapter whose rank exceeds --max-lora-rank, or one trained on a different base model. Read the error, and add an adapter validation step that checks rank and base model before registering it.",
            },
          ],
          assignment: {
            title: "Multi-LoRA serving demo with two adapters",
            brief: "Train or download two small LoRA adapters and serve both on one base model, measuring the cost of switching.",
            steps: [
              "Use two public adapters, or train a tiny one on a small dataset if time allows",
              "Serve both via vLLM's LoRA support on one endpoint",
              "Measure TTFT and tokens/s with mixed adapter traffic vs single adapter",
              "Estimate the GPU cost saved vs one endpoint per adapter",
              "Publish the setup and results with a note on adapter limits and memory",
            ],
            standout: "Per-customer fine-tunes on one GPU is a common enterprise ask. Showing the switching cost and $ saved makes it concrete.",
          },
        },
        {
          title: "Day 50 · Embedding & reranker serving",
          summary:
            "RAG systems call embedding models for every query and every indexed chunk, and rerankers for every candidate set. These models are small but called very often, so their latency adds directly to TTFT and their throughput decides how fast you can reindex. They are served differently from generative models: one forward pass, no decode.\n\nStudy dedicated servers such as Hugging Face Text Embeddings Inference and vLLM's pooling models, and tune batch size and precision for throughput.",
          items: [
            {
              t: "Embedding vs generation workloads",
              d: "An embedding request is prefill only: one forward pass, then pooling into a vector. Throughput is compute-bound and scales with batching; there is no KV cache to manage.",
            },
            {
              t: "Text Embeddings Inference (TEI)",
              d: "Hugging Face server for embedding, reranking and sequence-classification models, with dynamic batching, FlashAttention and small images. Tune max batch tokens and max concurrent requests.",
            },
            {
              t: "Cross-encoder rerankers",
              d: "A reranker (for example bge-reranker) reads query and document together and outputs a relevance score. Much more accurate than vector similarity, but cost grows with candidates: 50 documents means 50 query-document pairs per query.",
            },
            {
              t: "Precision and sequence length",
              d: "FP16 or BF16 roughly doubles throughput over FP32 with negligible quality change. Truncating long chunks to the model's max length (often 512 tokens) caps cost, so make sure chunking respects it.",
            },
            {
              t: "Lab: embed and rerank benchmark",
              d: "Serve a BGE or E5 embedding model and a cross-encoder reranker with TEI (or vLLM pooling) on one GPU. Measure embeddings per second at batch sizes 1–256, and p50/p99 latency for reranking 50 candidates per query at 10 and 50 queries per second.",
            },
            {
              t: "Break-fix: oversized batch",
              d: "Send chunks far longer than the model's max length and a batch above the configured token limit. Check whether the server truncates, rejects or OOMs, and set the client-side limits that match.",
            },
          ],
          assignment: {
            title: "Retrieval-serving benchmark: embed + rerank",
            brief: "Benchmark an embedding model and a cross-encoder reranker on TEI or vLLM and publish throughput and p99 for a 50-document rerank.",
            steps: [
              "Serve one BGE/E5 embedding model and one reranker",
              "Measure embeddings/s by batch size and the p99 latency of reranking 50 documents",
              "Compare FP16 vs FP32 and CPU vs GPU for the reranker",
              "Write a sizing rule: QPS → instances",
              "Publish results with a chart and the sizing rule",
            ],
            standout: "Retrieval latency often dominates RAG response time. A measured p99 and a sizing rule show you optimise the whole pipeline, not just the LLM.",
          },
        },
      ],
      mentalModels: [
        "Managed vs self-hosted is a trade between control and operational load; price both, including your own time.",
        "GPU_UTIL at 100% is not saturation: queue depth, KV cache usage and memory bandwidth are.",
        "A cold start is a sum of phases; measure each before optimising any.",
        "Load shedding is a feature: a fast 429 is better than a slow timeout.",
      ],
      exercises: [
        {
          title: "Choose the serving path for three products",
          d: "Product A: internal assistant, 2K requests a day, frontier-model quality. Product B: document extraction, 80K requests a day, a fine-tuned 8B model. Product C: per-customer tone adapters for 40 tenants.",
          steps: [
            "For each product, list candidate paths: Bedrock, SageMaker real-time or async, self-hosted vLLM or SGLang on EC2, Inferentia2",
            "Estimate monthly cost of each candidate from your benchmarks and current pricing",
            "Note the operational work each path adds: patching, scaling, on-call, capacity",
            "Recommend one path per product and the trigger that would make you switch",
          ],
        },
        {
          title: "Saturation runbook",
          steps: [
            "From your Day 47 sweep, define alert thresholds on waiting requests and KV cache usage",
            "Write the response steps: confirm with dashboards, shed or route to fallback, scale out",
            "Define what a healthy recovery looks like on the same metrics",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "vLLM documentation",
          url: "https://docs.vllm.ai/en/latest/",
          free: true,
          note: "Serving options, metrics, LoRA, quantization and speculative decoding",
        },
        {
          kind: "docs",
          title: "SGLang (GitHub)",
          url: "https://github.com/sgl-project/sglang",
          free: true,
          note: "Links to the docs and benchmark scripts",
        },
        {
          kind: "paper",
          title: "SGLang: Efficient Execution of Structured Language Model Programs",
          url: "https://arxiv.org/abs/2312.07104",
          free: true,
          note: "Introduces RadixAttention",
        },
        {
          kind: "docs",
          title: "Amazon Bedrock: cross-region inference",
          url: "https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html",
          free: true,
        },
        {
          kind: "docs",
          title: "SageMaker AI asynchronous inference",
          url: "https://docs.aws.amazon.com/sagemaker/latest/dg/async-inference.html",
          free: true,
        },
        {
          kind: "docs",
          title: "AWS Neuron documentation",
          url: "https://awsdocs-neuron.readthedocs-hosted.com/",
          free: true,
          note: "Check the model support matrix and NxD Inference guides",
        },
        {
          kind: "docs",
          title: "NVIDIA DCGM Exporter",
          url: "https://github.com/NVIDIA/dcgm-exporter",
          free: true,
        },
      ],
    },
    {
      id: "2.3",
      title: "Capstone: GPU Inference Benchmark & Cost Engineering",
      weeks: "Days 51–60",
      deliverable:
        "A public repo with a one-command Terraform GPU serving stack, a reproducible benchmark harness and datasets, tuning results, a Bedrock vs SageMaker vs self-hosted cost calculator, a Spot fallback test, a security checklist, and a whitepaper with latency and cost charts. All GPU resources torn down.",
      summary:
        "The capstone turns the month into one flagship artefact: a rigorous comparison of Bedrock, a SageMaker endpoint and self-hosted vLLM or SGLang on EC2, across three workloads and three traffic levels. It answers the question every team running LLMs asks: at what volume does running our own GPUs pay off, and what does it cost us in latency and operations?\n\nThe emphasis is on reproducibility and honesty. Every number comes from a script someone else can run, every assumption is written down, and the whole stack can be created and destroyed with one command so the bill stays near zero between runs.",
      topics: [
        {
          title: "Day 51 · Benchmark & cost-crossover spec",
          summary:
            "A benchmark without a spec produces numbers nobody can compare or trust. Before provisioning anything, fix the workloads, traffic levels, SLOs, metrics and the rules that keep the comparison fair across very different backends.\n\nWrite the spec as a short design document and commit the workload generators with it.",
          items: [
            {
              t: "Workloads",
              d: "Three request shapes with fixed distributions and seeds.",
              sub: [
                "Short chat: ~200-token prompts, ~150-token answers",
                "Long-context RAG: ~4K-token shared-prefix prompts, ~300-token answers",
                "JSON extraction: ~1.5K-token documents, schema-constrained ~200-token output",
              ],
            },
            {
              t: "Traffic levels",
              d: "Low (5K requests a day), medium (50K) and high (250K+), each turned into a daily curve with a peak-to-average ratio, because capacity is sized for the peak while cost accrues all day.",
            },
            {
              t: "SLOs and metrics",
              d: "Fix SLOs per workload (for example TTFT p95 and ITL p95) and record TTFT, ITL, throughput, error rate, goodput and cost per 1M input and output tokens for every run.",
            },
            {
              t: "Fairness rules",
              d: "Same model family or a documented equivalent, same region, client in the same region, warm-up before measuring, fixed run length, at least three repeats, and published raw data.",
            },
            {
              t: "Lab: commit the spec",
              d: "Commit a SPEC.md with workloads, traffic levels, SLOs, metrics, fairness rules and known limitations, plus workload generator scripts that produce identical request sets from a seed.",
            },
            {
              t: "Break-fix: unfair comparison",
              d: "Run one backend from your laptop and another from an EC2 client in the region, then compare TTFT. Quantify how much the network path skews the result, and write the client-location rule into the spec.",
            },
          ],
          assignment: {
            title: "Flagship repo: spec and README skeleton",
            brief: "Start the month's flagship public repo, 'Bedrock vs SageMaker vs self-hosted', with the benchmark spec, workloads and SLOs written first.",
            steps: [
              "Create the repo layout: infra/, workloads/, harness/, results/, analysis/, docs/",
              "Write the spec: three workloads, three traffic levels, SLOs and what counts as a fair comparison",
              "Commit the workload generators with fixed seeds",
              "Draft the README with the question the repo answers and the result table left empty",
              "Publish the repo now, marked work in progress",
            ],
            standout: "Writing the method before the results is what makes a benchmark credible. Reviewers can see the comparison was fair by design.",
          },
        },
        {
          title: "Day 52 · Automated GPU serving stack",
          summary:
            "Manual GPU setups drift and are expensive to leave running. A Terraform stack that builds the whole serving node, with metrics and private ingress, lets you create it for a benchmark and destroy it straight after, and lets reviewers reproduce your results.\n\nCombine the pieces from Days 42–43 into one module with sensible variables.",
          items: [
            {
              t: "Stack contents",
              d: "Everything needed to serve and observe, nothing public.",
              sub: [
                "GPU instance (variable type) in a private subnet, launched from a Deep Learning AMI or your baked AMI",
                "NVMe weight cache populated from the S3 mirror at boot",
                "vLLM or SGLang container with pinned image digest and model revision",
                "dcgm-exporter and the engine's /metrics scraped by Prometheus or the CloudWatch agent",
                "Internal ALB or NLB with an idle timeout long enough for streaming",
                "IAM role limited to the weight bucket and ECR; access through SSM, no SSH keys",
              ],
            },
            {
              t: "Boot with user data or cloud-init",
              d: "Mount NVMe, pull weights, start containers through systemd units so they restart on failure, and log phase timings.",
            },
            {
              t: "Readiness",
              d: "The load balancer health check must hit the engine's health endpoint only once weights are loaded, so traffic never reaches a warming node.",
            },
            {
              t: "Lab: one-command GPU stack",
              d: "terraform apply -var instance_type=g6.xlarge -var model=... brings up the full stack and prints the internal endpoint; a smoke-test script confirms a streamed completion and that metrics are being scraped. terraform destroy removes everything.",
            },
            {
              t: "Break-fix: health check too eager",
              d: "Point the target group health check at a path that answers before weights load (for example a sidecar). Send traffic during startup and see the errors, then fix it to use the engine's health endpoint with a long enough grace period.",
            },
          ],
          assignment: {
            title: "Flagship repo: one-command GPU stack",
            brief: "Add the infra/ folder to the flagship repo: one Terraform apply brings up the GPU node, engine, exporters and private ingress.",
            steps: [
              "Parameterise instance type, model and engine",
              "Include the NVMe weight cache and exporters from Days 42–43",
              "Add make up / make down targets and a cost-per-hour printout",
              "Time apply-to-first-token",
              "Commit with a short infra/README noting time to ready and hourly cost",
            ],
            standout: "Reproducibility is the point of the repo. A one-command stack with a stated hourly cost lets anyone check your numbers.",
          },
        },
        {
          title: "Day 53 · Baseline benchmarks",
          summary:
            "The baseline is the default configuration of each backend, measured carefully. Tuning results later are only meaningful against it, and readers want to know what they get without tuning.\n\nRun the full matrix of backends, workloads and load levels with your harness, and store results in a structured form you can chart.",
          items: [
            {
              t: "Run matrix",
              d: "Backends (Bedrock, SageMaker endpoint, self-hosted vLLM or SGLang) × workloads (chat, RAG, JSON) × load levels (several concurrency or request-rate points up to saturation) × three repeats.",
            },
            {
              t: "What to capture",
              d: "Client-side TTFT, ITL and end-to-end latency distributions, throughput, errors and throttles, plus server-side GPU SM and DRAM activity, KV cache usage and queue depth for self-hosted runs.",
            },
            {
              t: "Result format",
              d: "One JSON or CSV row per run with backend, config hash, workload, load level, repeat, all metrics and timestamps, so charts and the cost model read from the same data.",
            },
            {
              t: "Lab: baseline dataset",
              d: "Run the matrix with an orchestration script, save results under results/baseline/ with the exact configs used, and generate first charts: TTFT p95 and throughput against load, per backend and workload.",
            },
            {
              t: "Break-fix: noisy repeats",
              d: "If repeats of the same run differ by more than ~10%, find out why: missing warm-up, Bedrock routing to other regions, a noisy client, or thermal throttling in DCGM. Fix the cause before trusting any comparison.",
            },
          ],
          assignment: {
            title: "Flagship repo: baseline results dataset",
            brief: "Run all three workloads on all three backends and commit the raw dataset and a first results table.",
            steps: [
              "Run the harness against self-hosted, SageMaker and Bedrock with the same workloads",
              "Save raw JSONL plus a summary CSV per run with versions and timestamps",
              "Generate the first charts: TTFT p95 and tokens/s per backend and workload",
              "Fill the README table with baseline numbers",
              "Commit results/ and tear down",
            ],
            standout: "Raw data in the repo lets others check every claim. That is rare in benchmark posts and gets noticed.",
          },
        },
        {
          title: "Day 54 · Engine tuning iterations",
          summary:
            "Defaults are rarely right for a given workload. A few knobs move results a lot, but they interact, so change one thing at a time and measure against the baseline.\n\nRun three controlled experiments on the self-hosted engine and document each gain or loss with numbers.",
          items: [
            {
              t: "Key knobs",
              d: "The settings with the most effect in vLLM; SGLang has close equivalents.",
              example:
                "--gpu-memory-utilization 0.92     # more KV cache, less headroom\n--max-num-seqs 64|128|256          # batch size ceiling\n--max-num-batched-tokens 2048|8192 # chunked prefill budget\n--enable-prefix-caching            # on by default in recent versions\n--quantization fp8                 # or an AWQ checkpoint\n--kv-cache-dtype fp8               # halves KV size",
            },
            {
              t: "One variable per experiment",
              d: "Keep everything else fixed, rerun the same workload and load levels, and report the change in TTFT p95, ITL p95, goodput and memory against the baseline.",
            },
            {
              t: "Workload-specific tuning",
              d: "Prefix caching matters for RAG, chunked prefill budget for mixed long and short prompts, structured-output backend for JSON. Tuning that helps one workload can hurt another.",
            },
            {
              t: "Lab: three tuning experiments",
              d: "Run (1) memory utilisation and max-num-seqs, (2) chunked prefill budget with prefix caching on and off, (3) BF16 vs FP8 or AWQ. Write a results table per experiment with the delta against baseline and a one-line conclusion.",
            },
            {
              t: "Break-fix: over-tuned memory",
              d: "Set --gpu-memory-utilization to 0.98 and run the long-context workload at high concurrency. Look for CUDA OOM during peaks or startup failures, and record the safe ceiling for this GPU and model.",
            },
          ],
          assignment: {
            title: "Flagship repo: tuning log",
            brief: "Add a tuning log to the repo: three controlled experiments, each changing one knob, with measured effect.",
            steps: [
              "Pick three knobs: gpu-memory-utilization, max-num-seqs, and chunked prefill or quantization",
              "Change one knob per run; keep everything else fixed",
              "Record the delta in TTFT p95, ITL p95 and tokens/s",
              "Write a short entry per experiment: hypothesis, result, explanation",
              "Commit docs/tuning.md with a chart per knob",
            ],
            standout: "Showing why a knob moved the number, not just that it did, is what makes you credible as the person to tune a client's stack.",
          },
        },
        {
          title: "Day 55 · Unit-cost calculator",
          summary:
            "The question behind the whole capstone is cost: what does a million tokens cost on each path, and at what traffic does self-hosting win? Per-token APIs scale linearly with use; GPUs cost the same per hour whether busy or idle, so their unit cost depends on utilisation.\n\nBuild a calculator driven by your measured throughput and current prices, and find the crossover points.",
          items: [
            {
              t: "Self-hosted unit cost",
              d: "Divide the hourly cost by the tokens actually produced in that hour.",
              example:
                "cost per 1M tokens = hourly_cost / (tokens_per_s_at_SLO × 3600 × utilisation) × 1e6\n\nhourly_cost = instance $/h (+ storage, load balancer, monitoring share)\n\nExample with illustrative numbers ($1.80/h, 1,500 tok/s at SLO):\n  30% util → 1,500 × 3600 × 0.30 = 1.62M tok/h → $1.11 per 1M\n  60% util → 3.24M tok/h → $0.56 per 1M\n  85% util → 4.59M tok/h → $0.39 per 1M",
            },
            {
              t: "Managed unit cost",
              d: "Bedrock on-demand: published input and output prices per token, with discounts for cached input and batch. SageMaker: instance-hours like EC2 plus a managed-service premium, again utilisation-dependent.",
            },
            {
              t: "Crossover threshold",
              d: "The daily token volume where a fixed fleet's monthly cost equals the per-token bill. Remember that a fleet is sized for peak traffic and at least two replicas for availability, which pushes the crossover higher.",
            },
            {
              t: "Hidden costs",
              d: "Engineering and on-call time, idle capacity at night, failed or retried requests, data transfer, monitoring, and the Bedrock fallback you keep for outages. Include them or state that you excluded them.",
            },
            {
              t: "Lab: cost calculator",
              d: "Write a script or small web page that reads your benchmark results and a prices file (with the date checked), computes $/1M input and output tokens per backend at 30%, 60% and 85% utilisation, and plots monthly cost against daily requests for the three traffic levels, marking crossover points.",
            },
            {
              t: "Break-fix: wrong utilisation",
              d: "Recompute using peak throughput instead of throughput at SLO, and 100% utilisation. See how much cheaper self-hosting looks, and add a note to the README explaining why those inputs are misleading.",
            },
          ],
          assignment: {
            title: "Flagship repo: unit-cost calculator",
            brief: "Add a calculator to the repo that turns your benchmark numbers into $/1M input and output tokens at 30/60/85% utilization and finds crossover traffic.",
            steps: [
              "Load measured throughput from results/",
              "Compute cost per 1M tokens per backend at each utilization",
              "Find the requests/day where self-hosted beats Bedrock and SageMaker",
              "Expose it as a notebook or small web page others can edit",
              "Publish the crossover chart in the README and a LinkedIn post with the headline number",
            ],
            standout: "'Self-hosting pays off above X requests a day, on these measurements' is the single most useful sentence for a client. You'll have it with data behind it.",
          },
        },
        {
          title: "Day 56 · Spot GPU resilience & fallback",
          summary:
            "Spot GPUs can cost much less than on-demand, but AWS can reclaim them with two minutes' warning. They are usable for serving only if interruptions are handled gracefully: stop taking new work, finish or hand off streams, and send traffic elsewhere until capacity returns.\n\nStudy interruption signals and design a fallback path that keeps user requests succeeding.",
          items: [
            {
              t: "Interruption signals",
              d: "Two-minute interruption notice in instance metadata (spot/instance-action) and as an EventBridge event (EC2 Spot Instance Interruption Warning). A rebalance recommendation can arrive earlier when risk rises.",
            },
            {
              t: "Drain on notice",
              d: "On the notice, fail the health check so the load balancer stops sending new requests, let in-flight streams finish within the window, then stop the engine.",
            },
            {
              t: "Fallback routing",
              d: "A gateway or client that retries on connection failure or 503 against another replica, an on-demand pool, or Bedrock. Retrying a half-streamed response needs care: restart cleanly or tell the client.",
            },
            {
              t: "Capacity diversification",
              d: "Allow several instance types (g5, g6, g6e) and AZs in the Auto Scaling group or fleet, with a capacity-optimised allocation strategy, and keep weights in S3 so any new node can start fast.",
            },
            {
              t: "Lab: simulated Spot termination",
              d: "Run two serving nodes behind a gateway with Bedrock as fallback. Trigger an interruption with AWS Fault Injection Service (or simulate the metadata notice) during load, and show from client logs that no request failed and from metrics where traffic went.",
            },
            {
              t: "Break-fix: no drain",
              d: "Repeat the termination with the drain handler disabled. Count failed and truncated streams in the client logs, which is the cost the handler prevents.",
            },
          ],
          assignment: {
            title: "Flagship repo: Spot interruption drill",
            brief: "Add a resilience chapter: simulate a Spot interruption and show the gateway falling back with zero failed requests.",
            steps: [
              "Handle the 2-minute interruption notice via IMDS polling or EventBridge",
              "Drain the node and route to on-demand or Bedrock fallback",
              "Run steady traffic during the drill and count failed requests",
              "Measure recovery time and cost saved by Spot",
              "Commit docs/spot-drill.md with a timeline chart",
            ],
            standout: "Spot GPUs cut cost a lot, but only if interruptions don't hit users. A drill with zero failed requests is strong proof.",
          },
        },
        {
          title: "Day 57 · Inference security & supply chain",
          summary:
            "A model is code and data from the internet running on expensive hardware with access to your network. Unsafe weight formats can execute code when loaded, unauthenticated endpoints get abused, and logged prompts may contain personal data.\n\nReview the inference node layer by layer and fix what fails.",
          items: [
            {
              t: "Safe weight formats",
              d: "Pickle-based checkpoints (.bin, .pt) can run arbitrary code when loaded; safetensors cannot. Prefer safetensors, avoid trust_remote_code unless you have reviewed the code, and pin model revisions to a commit hash.",
            },
            {
              t: "Network egress",
              d: "The serving node needs S3 and ECR through VPC endpoints and nothing else. Block general internet egress with security groups and no NAT route, so a compromised model or dependency cannot phone home.",
            },
            {
              t: "Authentication",
              d: "Engines' built-in API key options are minimal. Require IAM (SigV4) or JWT authentication at the gateway or load balancer, and keep the engine itself reachable only from the gateway.",
            },
            {
              t: "Data capture and logging",
              d: "Decide what prompts and outputs are logged, redact personal data before storage, encrypt logs with KMS, and set retention. SageMaker data capture and Bedrock invocation logging need the same rules.",
            },
            {
              t: "Image and dependency hygiene",
              d: "Pin images by digest, scan them in ECR, run as non-root where the image allows, and track the engine version for security fixes.",
            },
            {
              t: "Lab: security checklist",
              d: "Write a checklist covering weight format and provenance, egress, authentication, IMDSv2, IAM scope, encryption, logging and image scanning. Audit your Day 52 stack against it, fix each failure in Terraform, and commit the checklist with results.",
            },
            {
              t: "Break-fix: open egress",
              d: "From the serving node, try curl to a public URL and to the Hugging Face Hub. If either works, remove the route or security group rule, and confirm weight pulls still work through the S3 endpoint.",
            },
          ],
          assignment: {
            title: "Flagship repo: security checklist and audit",
            brief: "Add a security checklist to the repo and pass it on your inference node, with evidence for each item.",
            steps: [
              "Check models load from safetensors only and pin revisions",
              "Restrict egress with security groups; no public IP on the node",
              "Require auth at the proxy; check request/response logging redacts content",
              "Run a container scan and fix findings",
              "Commit docs/security.md with each item marked and evidenced",
            ],
            standout: "Clients in regulated industries ask about this first. A checked list with evidence shows you ship inference safely, not just fast.",
          },
        },
        {
          title: "Day 58 · Performance & FinOps whitepaper",
          summary:
            "Numbers in a repo are useful to you; a clear write-up makes them useful to a hiring manager or client. A good technical whitepaper states the question, the method, the results with charts, the limitations and the recommendation.\n\nWrite it from your data, not from memory, and keep every chart reproducible from the repo.",
          items: [
            {
              t: "Structure",
              d: "Question, setup (models, instances, versions, region), method (workloads, SLOs, fairness rules), results, cost model, recommendations, limitations, how to reproduce.",
            },
            {
              t: "Charts that matter",
              d: "TTFT and ITL p95 against concurrency per backend; throughput and goodput at SLO; monthly cost against daily requests with crossover points; tuning deltas.",
            },
            {
              t: "Show the math",
              d: "Include the KV cache and VRAM calculation for the chosen model and GPU, and the unit-cost formula with the inputs used, so readers can redo it with their own prices.",
            },
            {
              t: "State limitations",
              d: "Single model, single region, prices as of a given date, synthetic workloads. Saying this openly makes the rest credible.",
            },
            {
              t: "Lab: publish the whitepaper",
              d: "Write the whitepaper as WHITEPAPER.md (or a page on your site), generate all charts from results/ with one script, and commit it alongside the harness.",
            },
            {
              t: "Break-fix: unreproducible chart",
              d: "Delete the generated charts and rebuild them from raw data with the script. Any chart that differs or fails reveals a manual step to remove.",
            },
          ],
          assignment: {
            title: "Flagship whitepaper",
            brief: "Write the repo's main write-up: method, results, KV cache maths, tuning lessons and cost crossover, with charts.",
            steps: [
              "Outline: question, method, results, why, cost, limitations",
              "Pull charts from results/ and the cost calculator",
              "Include the KV cache and capacity maths",
              "List limitations honestly: one region, one model, specific versions",
              "Publish on your portfolio and link it from the README",
            ],
            standout: "A long-form write-up with honest limitations reads as senior work and is something you can send to a hiring manager in one link.",
          },
        },
        {
          title: "Day 59 · Clean-room reproduction review",
          summary:
            "If only you can run it, it is not reproducible. Reviewing the repo as a stranger would, and running it from a clean environment, catches hard-coded values, missing steps and forgotten permissions.\n\nClean up, parameterise and then follow your own README from scratch.",
          items: [
            {
              t: "Parameterise",
              d: "Region, instance type, model id and revision, engine image, and account-specific names become variables with defaults; nothing points at your account or bucket.",
            },
            {
              t: "README as the test",
              d: "Prerequisites, quotas to request, cost per run estimate, one command to deploy, one to benchmark, one to destroy, and where results appear.",
            },
            {
              t: "Code quality pass",
              d: "Lint and type-check scripts, add a tiny dry-run mode that runs the harness against a mock server, and pin Python and Terraform provider versions.",
            },
            {
              t: "Lab: clean-room run",
              d: "In a fresh environment (new clone, a different AWS profile or account, a clean container), follow only the README to deploy, benchmark one workload and destroy. Fix every place you had to improvise.",
            },
            {
              t: "Break-fix: missing quota",
              d: "In a fresh account, the GPU launch will likely fail on quota. Make sure the README says which quota to request and that the error message your scripts print points to it.",
            },
          ],
          assignment: {
            title: "Clean-room reproduction by someone else",
            brief: "Have the repo reproduced from scratch in a fresh AWS account or by a peer, and fix everything that breaks.",
            steps: [
              "Start from a clean machine and empty account (or ask a peer)",
              "Follow only the README; log every snag",
              "Fix docs and scripts until a full run and teardown work",
              "Add a CI job that at least lints Terraform and runs the harness against a mock endpoint",
              "Publish a 'Reproduce in 30 minutes' section with expected cost",
            ],
            standout: "Reproducible by others is the strongest signal a benchmark repo can carry. Most are not.",
          },
        },
        {
          title: "Day 60 · GPU teardown & readiness audit",
          summary:
            "GPU resources left running are the fastest way to an alarming bill. End the month by removing everything and proving it, then check your understanding against what you set out to learn.\n\nAudit billing, resources and skills, and record the gaps for the months ahead.",
          items: [
            {
              t: "Teardown checklist",
              d: "terraform destroy for every stack, then check the console and CLI for leftovers.",
              sub: [
                "EC2 GPU instances and Spot requests",
                "SageMaker endpoints, endpoint configs and inference components",
                "Bedrock Provisioned Throughput (billed until deleted)",
                "Unattached EBS volumes and snapshots, AMIs you no longer need",
                "Load balancers, NAT gateways and Elastic IPs",
              ],
            },
            {
              t: "Cost guardrails",
              d: "Keep an AWS Budget with alerts, a cost anomaly monitor, and a scheduled job or Lambda that stops GPU instances tagged as lab resources after hours.",
            },
            {
              t: "Skills audit",
              d: "Without notes, explain: prefill vs decode bottlenecks, KV bytes per token for a given model, how continuous batching and PagedAttention work, when TP beats replicas, and how you would pick between Bedrock, SageMaker and self-hosting.",
            },
            {
              t: "Lab: zero GPU billing",
              d: "Destroy all stacks, verify no GPU or SageMaker resources remain in any region you used (Resource Explorer or CLI queries), check Cost Explorer shows no running GPU cost the next day, and tag the Month 2 repo release.",
            },
            {
              t: "Break-fix: orphan hunt",
              d: "Search all regions for resources tagged with your lab tag and for untagged EBS volumes and snapshots. Delete what Terraform missed, and fix the module so it won't leave them again.",
            },
          ],
          assignment: {
            title: "Month 2 retrospective and teardown proof",
            brief: "Publish a short retrospective: what you measured, what surprised you, what it cost, and proof that everything is torn down.",
            steps: [
              "Check Cost Explorer and the console for GPUs, endpoints, EBS volumes and snapshots; screenshot zero active",
              "Total the month's AWS spend and break it down by lab",
              "List three findings that surprised you, with the numbers",
              "Tag a v1.0 release of the flagship repo",
              "Publish the retrospective and a LinkedIn post linking the repo",
            ],
            standout: "Stating what the whole month of experiments cost shows cost discipline, which is the trait clients worry about most.",
          },
        },
      ],
      mentalModels: [
        "If someone else can't reproduce a number, it isn't a result yet.",
        "Self-hosted cost per token is set by utilisation at SLO, not by peak throughput.",
        "Design for interruption: Spot, throttles and outages are normal operating conditions, not exceptions.",
        "Every lab ends with teardown; idle GPUs are the most expensive mistake in this field.",
      ],
      exercises: [
        {
          title: "Defend the recommendation",
          d: "Present your results to a skeptical reviewer (a peer, or a recording of yourself) in 15 minutes.",
          steps: [
            "State the recommendation for each traffic level in one sentence",
            "Show the two charts that support it",
            "Answer: what changes if prices drop 30%, if traffic doubles, or if the model gets twice as large?",
            "List the three biggest assumptions and how you would test them",
          ],
        },
      ],
      resources: [
        {
          kind: "docs",
          title: "Amazon Bedrock pricing",
          url: "https://aws.amazon.com/bedrock/pricing/",
          free: true,
          note: "Check the date; prices change",
        },
        {
          kind: "docs",
          title: "Amazon EC2 On-Demand pricing",
          url: "https://aws.amazon.com/ec2/pricing/on-demand/",
          free: true,
        },
        {
          kind: "docs",
          title: "EC2 Spot Instance interruption notices",
          url: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html",
          free: true,
        },
        {
          kind: "practice",
          title: "GuideLLM (vLLM project)",
          url: "https://github.com/vllm-project/guidellm",
          free: true,
          note: "A benchmarking tool to compare against your own harness",
        },
        {
          kind: "article",
          title: "LLM Inference Performance Engineering: Best Practices (Databricks)",
          url: "https://www.databricks.com/blog/llm-inference-performance-engineering-best-practices",
          free: true,
        },
        {
          kind: "docs",
          title: "Hugging Face safetensors",
          url: "https://huggingface.co/docs/safetensors/index",
          free: true,
          note: "Why the format is safe to load",
        },
      ],
    },
  ],
};
