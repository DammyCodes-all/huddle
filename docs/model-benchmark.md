# Huddle · Sol model benchmark

**24 December 2026 · Convex development · Synthetic data only**

Use **Cloudflare Workers AI** for the next development phase. Start with **Llama 3.3 70B** for private drafts. It matched GPT-OSS 20B on these cases, with 61% lower median latency and about 7% less estimated compute. GPT-OSS remains a candidate for a model-specific failure. Both share the same account quota, so switching models cannot resolve an exhausted allowance. Keep the typed form available.

## Final comparison

Each Cloudflare model received the same five scenarios three times with the revised instructions. Every pass below met the expected schema and values without Markdown recovery. Latency measures one request from the Convex action through response parsing, including failed validations.

| Model | Passes | Median | Input tokens | Output tokens | Estimated Neurons |
| --- | ---: | ---: | ---: | ---: | ---: |
| Llama 3.3 70B | 14/15 | 705 ms | 3,459 | 539 | 202.63 |
| GPT-OSS 20B | 14/15 | 1,827 ms | 3,621 | 5,585 | 218.16 |
| Muse Spark Open | Unscored | — | — | — | — |

| Expected behavior | Llama | GPT-OSS |
| --- | ---: | ---: |
| Interpret Pidgin and keep a firm ₦15,000 cap including transport | 3/3 | 3/3 |
| Treat ₦15,000 as approximate and ask for a ceiling | 3/3 | 3/3 |
| Preserve Sunday and request the missing budget | 2/3 | 2/3 |
| Replace ₦20,000 with a firm ₦12,000 excluding transport | 3/3 | 3/3 |
| Request one Yaba café search without leaking the budget in arguments | 3/3 | 3/3 |

Both models returned an invalid `limit` category once for “Sunday works.” The validator rejected each response. The evidence does not establish that either model invented an amount. For this input, retain Sunday, leave the amount unset and ask for a budget. Do not publish an invalid draft.

Baseten returned HTTP 401 on the first request and again after the credential update. No Muse output or token counts were available. The cause remains unconfirmed. Keep Baseten disabled until authentication and credit coverage are verified.

## How the benchmark changed

| Round | Llama | GPT-OSS | What changed |
| --- | ---: | ---: | --- |
| Initial | 1/5 | 1/5 | Only the tool calls passed strict grading. |
| Diagnostic | 4/5 | 2/5 | The grader identified field errors and recognized one complete JSON object inside a Markdown fence. Three Llama passes required that recovery. |
| Revised, three runs combined | 14/15 | 14/15 | Required raw JSON and specified the order and exact values of follow-up choices. Expected answers stayed fixed. |

Across all 50 Cloudflare requests, estimated use was **728.22 Neurons**, about **7.3%** of the [published daily free allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/). This estimate multiplies reported input and output tokens by the respective model rates. It does not reflect other account activity or confirm an invoice. The two rejected Baseten requests are excluded.

## Limits and next steps

This measures five repeated examples used to tune the instructions. It cannot establish accuracy on unseen conversations. The test checked proposed tool arguments without executing a search. It did not evaluate warmth, real venue quality or production load. No provider routing or automatic failover has been enabled.

Before enabling Sol for participants, test unseen English and Pidgin examples, validate missing-budget handling, verify that stale retries cannot publish twice and simulate quota exhaustion with the typed form available. Require consent before external processing of private replies.

[Per-request results](model-benchmark.csv) · [Scorer and fixtures](../src/server/benchmark.ts) · [Provider setup and privacy](ai-runtime.md)
