# Sol’s AI runtime and model shortlist

Research checked 24 December 2026. The [live synthetic benchmark](model-benchmark.md) supports Cloudflare Workers AI for development, starting with Llama 3.3 70B. The [architecture](architecture.md#mastra-from-the-first-workflow) keeps room state and publication in Convex. The current typed form works independently.

## Reproduce the runtime check

Use Node 24 and `npm ci`. Run `npm test` for the [regressions](../tests/solProbe.test.ts). In a fresh checkout with no hosted deployment configured, start `CONVEX_AGENT_MODE=anonymous npm run backend`. Verify the CLI reports a local deployment. In a second terminal run:

```sh
CONVEX_AGENT_MODE=anonymous npx convex run solProbe:check '{}'
```

The [internal Node action](../convex/solProbe.ts) accepts no arguments. On local and hosted development Convex it returned true for all five checks. The [Mastra workflow](../src/server/solProbe.ts) validates a synthetic naira quote including the return trip. One failure recovers on the second attempt. A malformed payload fails immediately. A repeated exception or timeout stops after two attempts. The 100 ms timeout is a test fixture. No traces, external provider, storage adapter or room writes are configured. Snapshot persistence is disabled.

## Development verification · 25 December 2026

The owner confirmed Workers Free, 10,000 Neurons per day and no paid billing. Baseten remains disabled for Sol. Validate credit coverage again before any future trial. The [Mastra turn](../src/server/solTurn.ts) calls Llama first and permits one GPT-OSS attempt after a timeout, network failure, selected 5xx responses or an invalid draft. Each request has a 12-second deadline. HTTP 401, 403 and 429 stop immediately because both models use the same account. The action returns a typed-input signal after failure. No automatic Mastra retries, snapshot storage or tracing are configured.

Run the [internal check](../convex/solCheck.ts) on development with `npx convex run --deployment huddle:dev solCheck:check '{"sample":"missing"}'`. Each run consumes quota. The only accepted inputs are the four fixed examples below. At the time of the Phase 2.4 check, no app screen sent user messages to a provider.

| Sample | Expected behavior | Final hosted run |
| --- | --- | --- |
| missing | Friday after work, no amount | Evening, unknown limit, asks for a comfortable budget including the ride home |
| firm | Saturday morning, “no pass 8k”, ride home included | Firm ₦8,000, asks for confirmation |
| flexible | Sunday afternoon, “around 10k” | Approximate ₦10,000, asks for a comfortable maximum |
| correction | Friday night, replace 18k with 11k max including transport | Firm ₦11,000, night, transport included |

All four final runs used Llama once and returned model wording. An earlier tone test produced pressure to stretch a budget. A later backup result weakened a cap and changed the time. The checks now reject conflicting drafts and substitute neutral wording for flagged questions. Example final reply: “Friday works! What budget feels comfortable, including your ride home?” These checks cover the limited fixture vocabulary only. See the Phase 3.1 work below for the separate user message path.

The guarded action reserves a turn using a private credential version and random ID. Only the current attempt can release its draft. A typed save, superseding turn, expired session, recovery or round change prevents late release. Neither action publishes to the room. [Regression tests](../tests/solTurn.test.ts) cover races, privacy, aborts and a simulated 429 followed by a successful private save. The final local check passed 29 tests and a production build.

## Candidates

### Cloudflare Workers AI · recurring free allowance

[Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) gives Workers Free accounts 10,000 Neurons of compute per day, resetting at 00:00 UTC. Further requests fail at the cap. Stay on Free without paid upgrades or prepaid gateway credits. The [default text generation limit](https://developers.cloudflare.com/workers-ai/platform/limits/) is 300 requests per minute for these models. The daily compute pool is shared across the account.

| Cloudflare model | Neurons per million input / output tokens | Approximate calls per day |
| --- | ---: | ---: |
| [Llama 3.3 70B](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/) | 26,668 / 204,805 | 128 |
| [GPT-OSS 20B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/) | 18,182 / 27,273 | 400 |

Estimates use 1,000 input and 250 total billed output tokens per call, with no other usage. For Llama that costs about 77.87 Neurons per call. At three calls per friend, one 12-person room uses about 2,803 Neurons before shared planning. Actual usage varies with prompt length, reasoning, tool rounds and retries.

Both models list function calling. Start the Cloudflare comparison with Llama because it also appears on the [JSON mode list](https://developers.cloudflare.com/workers-ai/features/json-mode/). Validate every result with Zod. Cloudflare explicitly warns that schema generation can fail. Verify GPT-OSS structured output before relying on it.

[Data policy](https://developers.cloudflare.com/workers-ai/platform/data-usage/) describes no training on customer content and no retention of standard stateless inference inputs or outputs after processing, subject to legal exceptions. Operational metadata can remain. Avoid stateful features and payload logging. The [REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) works from Convex with a Cloudflare account ID and scoped Workers AI token. No website migration or Worker deployment is needed.

### Baseten · credit-backed comparison

[Muse Spark Open](https://www.baseten.co/library/muse-spark-open/) supports tool calls and structured outputs. Baseten describes it as a coding model. Evaluate Nigerian phrasing independently. Its [Model API](https://docs.baseten.co/inference/model-apis/overview) uses `meta-models/muse-spark-open`, with reasoning always enabled. [Pricing](https://www.baseten.co/pricing/) per million tokens is $1.25 uncached input, $0.15 cached input and $4.25 output. The same uncached example costs about $0.00231 per call including 250 total billed output tokens. [Limits](https://docs.baseten.co/inference/model-apis/pricing-and-limits) depend on account and model.

[Billing](https://docs.baseten.co/organization/billing) describes starter credits with no perpetual free tier. Check available balance and expiry before use. Without a payment method the service stops at exhaustion. Budget alerts alone do not stop requests. Keep paid billing disabled. [Security](https://www.baseten.co/security/) states no training on customer content and zero retention of Model API payloads by default. Request metadata and temporary in-memory cache may remain.

For a later live trial, put `BASETEN_API_KEY` only in Convex development settings. Use the direct synchronous API with fixed synthetic prompts. Do not log keys, messages or raw errors.

## Other options screened

- [Partner list](../.agents/skills/buildbreak/references/partners.md). Mastra runs the workflow. [Convex AI Gateway](https://docs.convex.dev/ai-gateway/overview) requires a paid plan. [AssemblyAI’s LLM Gateway](https://www.assemblyai.com/docs/llm-gateway/overview) supports standalone text requests, but its [pricing page](https://www.assemblyai.com/pricing/) did not establish recurring free text inference. Revisit during voice evaluation.
- [Groq Free](https://console.groq.com/docs/rate-limits) lists GPT-OSS 20B at 10 requests/minute, 100/day, 8,000 tokens/minute and 200,000/day. [Strict structured output](https://console.groq.com/docs/structured-outputs) requires separate tool calls. [Data controls](https://console.groq.com/docs/your-data) allow opting into zero retention. Verify training terms before considering private data.
- [Gemini unpaid terms](https://ai.google.dev/gemini-api/terms#unpaid-services) allow product improvement and human review for ordinary unpaid use in Nigeria. Exclude private replies.

## Decision test

Run the [same synthetic cases](../ROADMAP.md#phase-24-setup-and-acceptance) with each candidate. Record model version, valid drafts, correct tool arguments, firm-limit errors, missing details, billed tokens, retries and median latency. Reject any draft that relaxes a firm cap or invents a missing fare. Verify a simulated quota failure leaves typed replies available. Keep live participant data out of the evaluation. Confirm the $0 constraint before enabling participant traffic.

## Set up the three-model benchmark

1. Sign in to [Cloudflare Workers AI](https://dash.cloudflare.com/?to=/:account/ai/workers-ai) on Workers Free. Choose **Use REST API** and **Create a Workers AI API Token**. Review the account scope and create the token. The [template](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) grants Workers AI Read and Edit. Save the token securely and copy the Account ID from the same account. No domain or Worker deployment is required.
2. In Baseten, confirm the [credit balance](https://app.baseten.co/settings/billing) and that paid billing is disabled. Use a key with inference access for Muse Spark Open.
3. Open the Convex dashboard for Huddle, select the **Development** deployment and open **Settings → Environment Variables**. Add each value as a separate variable. Use the raw value without quotes, a Bearer prefix or spaces.

| Convex variable | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID, 32 hexadecimal characters |
| `CLOUDFLARE_API_TOKEN` | Workers AI token for that account, shared by both Cloudflare models |
| `BASETEN_API_KEY` | Baseten inference key |

Keep these values out of chat, Git, frontend environment files and screenshots. Confirm the deployment using `npx convex dashboard --no-open --deployment huddle:dev`. Check only names with `npx convex env list --names-only --deployment huddle:dev`.

### Run and interpret

The [internal action](../convex/benchmark.ts) runs the [same five synthetic cases](../src/server/benchmark.ts) against one model at a time. It calls the providers directly to isolate model performance from the separate Mastra compatibility check. Run only on development with remaining free allowance. Each command consumes up to five requests capped at 1,024 output tokens each, with a 25-second deadline per request. It stops on network or HTTP errors without retrying or switching providers.

```sh
npx convex run --deployment huddle:dev benchmark:run '{"model":"muse"}'
npx convex run --deployment huddle:dev benchmark:run '{"model":"llama"}'
npx convex run --deployment huddle:dev benchmark:run '{"model":"oss"}'
```

An empty array means credentials are missing or the Cloudflare account ID is malformed. Results contain scenario, score or failure category, elapsed milliseconds and reported tokens. Missing usage stays unknown. Drafts use a shared plain JSON instruction and strict local validation, without vendor-specific schema enforcement. The tool case expects a single venue lookup with only area and activity. It never executes the lookup. The [tests](../tests/benchmark.test.ts) use simulated responses.

Report passes out of five, any unattempted cases, median completed request latency and total reported tokens. A single run is a smoke test. Evaluate conversational tone separately. Do not enable automatic failover from these scores alone. Before any later switch, enforce the same privacy and consent boundaries, remaining budget, one shared retry limit and duplicate-publication protection.

## Private replies

Phase 3.1 covers D05, D06, D07 and D15. In a collecting room, choose **Reply privately**. Creating a dated room schedules one opening question when Workers AI is configured. The model sees only public outing context. The room stores the validated greeting and quick replies for its members. Opening chat renders immediately. If generation is pending or unavailable, guests see a local availability question with the city, date and time choices. A late result never replaces a question already on screen. Editing a saved answer starts with a local invitation to change it. The question and chips actually shown become the first exchange in Sol’s context. Typed messages, reviewed transcripts and chip taps use the private AI workflow. A failed turn offers a structured form and retry.

The guest route takes the session from the room cookie. The [Convex action](../convex/solCheck.ts) verifies membership and round before the call and checks the attempt again before releasing the draft. Each credential can use a burst of 30 turns, replenished at one every three seconds. A pending request blocks duplicates for up to 35 seconds. A retry replaces the expired request ID. The [workflow](../src/server/solTurn.ts) calls Llama first and one GPT-OSS model on transient failure, timeout or invalid output, then stops after two attempts. An opening includes public outing details and focus, with draft values withheld. Later turns include the participant’s draft, their message and up to eight prior exchanges with quick replies and an optional rolling summary. The workflow does not load the saved chat history. Membership names, session credentials, IDs, travel settings and other guests’ answers are excluded. Free text may contain personal details. The automatic conversation flag does not record a separate opt-in. Audio forwarding has its own explicit control.

Messages and edited transcripts can be up to 1,000 characters. Sol usually answers briefly and can use up to 800 characters for explanations. The client keeps the latest eight accepted exchanges in memory. When the window fills, the same model call can merge the oldest exchange into a 600-character summary. An invalid or omitted summary leaves the prior summary in place, so a detail can be lost. An empty summary clears it. Rejected edits never enter this context. Opening a new conversation clears it. The prompt gives the current draft and latest message priority over past context.

The [conversation contract](../src/server/solConversation.ts) validates a strict `{reply, changes, chips}` object with an optional summary. `changes` is a patch: omitted fields stay intact. The model writes times as `HH:MM` and budgets in major units; the server converts them to minute ranges and destination minor units. It cannot write origin, transport permission or travel settings. Sol asks about availability first, then budget including the trip home, skipping information volunteered earlier. Validation flags common combinations of unrelated questions. Replies allow at most one question mark and one to four bounded unique chips. Phrase checks flag common pressure and false confirmation claims. They cannot guarantee tone or factual accuracy. Open turns cannot change the draft. Any invalid output triggers the single fallback model; missing credentials, quota or auth errors stop immediately. Unavailable or invalid turns return null and the UI keeps the draft in a structured form with an optional retry. A proposed increase or removal of a firm cap, or a change to a firm requirement, needs separate review before it enters the draft. Only explicit confirmation saves the reviewed answer.

The inline confirmation card appears once the draft includes availability, a budget, an activity or no preference, and a need or explicit skip. Punctuation cannot hide a complete draft. Review my reply opens the structured form at the first missing field. An explicit “none” after a needs question can fill a missed skip. A chat acknowledgement never saves an answer. The `needsSkipped` flag belongs to the current draft and is excluded from the saved reply. Travel permission remains separate. The composer stays editable during inference, and the next message waits for the current response before it can be sent.

Convex keeps an unfinished first reply in solDrafts for the verified member and round. It includes the visible thread, accepted fields, up to eight exchanges for model context and the rolling summary. The private resume query restores it after refresh or device recovery during collection. Confirmation removes it atomically. Edits of confirmed answers start from the saved version. Audio, travel settings and unsent text are excluded. An interrupted sent message can be retried. The current limits are 1,000 messages and 200,000 serialized characters.

When AI is unavailable, the structured form edits time, budget kind and amount, activity and needs directly without natural-language parsing.

Try “Saturday evening, around 15k”. The maximum should stay empty until entered. Edit a summary row, then tell Sol what to change; confirm, reload and check the reply as its owner. Another guest should see only shared room information. Local browser checks use simulated model and voice responses against a real local Convex instance. Live voice belongs to Phase 3.3.

The simple form and AI draft cover interests, dietary needs, accessibility and deal-breakers. Each detail has a firm flag, and deal-breakers are always firm. A location mentioned only as a destination must never become a starting neighbourhood; starting area and travel mode stay in the explicit travel settings form.

### Development verification for Phase 3.1

A mobile Chromium run on local Convex exercised all six fields, typed fallback, keyboard input, reduced motion, touch and a throttled connection. After reload, an interest edit preserved the ₦16,000 maximum. The suggestion in that browser test was simulated.

Earlier hosted development Convex runs checked deterministic parsing and four fixed synthetic cases through `solCheck:suggest`. That path has been removed. The current normal conversation path is AI-driven through `solCheck:converse`; local tests cover response validation, patch preservation, currency conversion, bounded fallback, concurrency and provider isolation with simulated responses. The [browser check](../scripts/check-conversation.py) covers AI chips, voice transcript editing, structured fallback and saves at 320, 390 and 1280 pixels.
