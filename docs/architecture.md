# How Sol plans an outing

**Architecture decision 001 · Accepted · 24 December 2026**
Scope: Huddle’s first release, built solo on a free tier. This records the agreed design. See [hackathon.md](../hackathon.md) for implementation evidence.

Six friends can tell Sol six different things in confidence and still arrive at one plan. Sol should discover an outing, explain the trade-offs and help the group reach agreement without asking anyone to justify a limit.

## Decision

Use one AI personality with three isolated capabilities. Adopt Mastra from the first AI workflow. A language model interprets conversation, chooses discovery tools, proposes itineraries and helps people negotiate privately. Convex controls what each capability can see and do. Deterministic functions check feasibility, compare fairness and enforce decision rules. People confirm what they meant and decide whether to attend.

This replaces the earlier assumption that the first release could dispense with an LLM. It preserves the [D01–D16 product rules](decisions.md) and [visual identity](design.md). Changes to these boundaries should be recorded here with their rationale.

| Pillar | What a friend experiences | What the system guarantees |
| --- | --- | --- |
| Conversation | Tell Sol several things in one sentence, then answer only what is missing. | An inference stays a draft until the speaker confirms it. |
| Discovery | Sol explores venues and combines activities into a day out. | Real sources back venue facts. Missing data stays unknown. |
| Fairness | Sol considers the friend facing the hardest journey as well as the group average. | No score or majority can waive a firm limit. |
| Consensus | Ask for a change privately, vote if needed and decide separately whether to go. | Silence never signals agreement. The host cannot override a result. |

## The experience on a phone

1. **Gather** (D01, D07, D09, D12). Start with an anonymous idea or “Plan something for us”. Join through WhatsApp, live or later, with a name and editable avatar. Support 2–12 people. Show who joined, never who has answered. Let the host close entry or proceed with respondents after an optional deadline.
2. **Talk privately** (D05, D06, D15). Show “Only you” and one short question. Switch freely among voice, text and taps. Sol offers an amount field, calendar or illustrated choices as appropriate. Show a warm text response with optional spoken playback. Start silent and keep sensitive information off shared speakers by default.
3. **Explore** (D01, D08, D13). Show batched counts and truthful activity such as checking opening hours. Sol can read or explore while people wait. Allow private saves and anonymous venue suggestions. Avoid per-person status, reasons for delays and fake progress.
4. **Reveal options** (D02, D04, D13). Lead with Best Match. Add Budget Hero and Wildcard only when distinct and viable. Give the same choices on a practical map and a fast list. Show photos, times, estimated activity costs and numbered stops. Each person can open their own travel and cost breakdown privately.
5. **Reach agreement** (D03, D10, D11). Keep “I’m in” and “Let’s adjust” within reach. Sol privately explores alternatives without pressing anyone to concede. Follow the decision rules below.
6. **Confirm and share** (D14, D15). Celebrate once. Offer the current plan at one stable link, with photos, date, time, meeting point, activity costs, directions and calendar export. Collect a separate private RSVP. A revised plan requires new RSVPs. A late arrival cannot silently rewrite a confirmed plan.

Use Peekaboo as the primary mark. Keep Sol warm, culturally aware and concise. Avoid forced slang. Never react publicly to a budget, request for change, vote or decline. Respect reduced motion, visible focus, 48 px targets and slow connections. Keep payments, bookings, chat, social feeds and multi-day planning outside this release (D16).

### Example of understanding a friend

> **Friend** — “Abeg, anywhere on the mainland is fine. I have like 12k, but I don’t want to get home too late. And please, no club.”
>
> **Sol** — “Mainland sounds good. Should I keep the whole outing within ₦12,000, including your ride home?”

Capture ₦12,000 as approximate until clarified. Mainland is a destination preference, never an inferred home address. Preserve the exclusion of clubs. Ask what “too late” means before enforcing a return time. Skip questions already answered. Review availability, budget or flexibility, optional starting neighbourhood, transport, interests, dietary and accessibility needs, deal-breakers and firm versus flexible choices. Confirm an editable summary. Editing an interest must leave a firm budget intact.

## Runtime and trust boundaries

```mermaid
flowchart TD
  UI["Next.js App Router · voice, text, taps"] --> Gate["Convex session and phase checks"]
  Gate -->|consented audio| STT["AssemblyAI"]
  STT --> Review["Private transcript review"]
  Review --> Private["Sol · private conversation"]
  Gate -->|text| Private
  Private --> Draft["Editable private summary"]
  Gate -->|structured taps| Draft
  Draft -->|user confirms| Store["Convex private records"]
  Store --> Engine["Feasibility and fairness engine"]
  Store --> Brief["Server builds a minimal group brief"]
  Brief --> Planner["Sol · Mastra planning workflow"]
  Planner --> Tools["Allowlisted venue and travel tools"]
  Tools --> Engine
  Engine -->|coarse results| Planner
  Engine --> Safe["Approved options and safe facts"]
  Safe --> Explain["Sol · explanation"]
  Explain --> Publish["Validated batched snapshots"]
  Publish --> UI
  Gate -->|private adjustment| Private
  Gate -->|approval, ballot, RSVP| Rules["Atomic decision rules"]
  Rules --> Publish
```

Use Next.js Server Components by default and narrow client boundaries for Convex subscriptions, recording, playback, maps and interactive controls. Keep the provider in src/app/providers.tsx. Strict TypeScript and runtime validation apply across every boundary. Server actions in Convex call external services. Mutations alone commit authorized state changes.

### Mastra from the first workflow

Use [Mastra Workflows](https://mastra.ai/docs/workflows/overview) with the built-in execution engine. Even the first dinner plan needs typed steps, branches for missing evidence and bounded retries. Defining that flow once avoids writing a custom coordinator and migrating it later. Mastra orchestrates a single AI turn or planning attempt. Convex owns durable application state and all user decisions.

- **Private turn** — Parse a typed or transcribed message, validate the proposed fields, then return a clarification or draft for review. End the run before waiting for the user. A new turn starts from authorized Convex state. Simple selections bypass model calls.
- **Planning run** — Build a safe brief, discover venues, check independent public facts in parallel, propose itineraries and request private evaluation. Branch to a bounded alternative search, an approved shortlist or a coverage gap. Generate explanations only from approved facts. Convex checks the round again before publication.
- **Execution boundary** — Start with a server-only compatibility test in a Convex Node action using synthetic data. Verify bundling, runtime limits, redacted errors and a failed-tool retry. If incompatible, run the same workflow in a server-only Next.js Node handler with authenticated Convex calls. Never run provider tools in the browser.
- **Persistence and cost** — Keep waits, deadlines and approvals in Convex. Avoid a second workflow database, hosted runner or cross-turn memory. Disable payload tracing and private workflow snapshots. Use one retry budget across layers and a room/round/attempt identifier to prevent duplicate publication. Verify model and tool allowances separately.

### One Sol, three separate contexts

| Capability | May receive | May do |
| --- | --- | --- |
| Private conversation | One verified participant’s current question, minimal recent context and their own draft | Extract structured fields, clarify ambiguity, propose edits and request confirmation. No access to other conversations. |
| Discovery and planning | City, shared idea, broad group preferences, candidate IDs and coarse tool results | Search, assemble and revise options. No raw chats, names, household locations, individual scores or ability to publish. |
| Explanation and negotiation | Shared mode gets only vetted facts. A fresh private invocation gets the current participant’s own flexible choices and verified alternatives. | Explain options or ask one private question. Never copy private explanations into shared context. |

Use separate context identifiers, tool permissions and response schemas even when using a single model. No shared transcript or persistent cross-room model memory. Keep canonical state in Convex. Avoid independent agents talking in loops. Use structured taps directly and send only the context needed for each model turn.

### Tool contracts

The model requests capabilities. The server supplies room, identity and round from verified state, validates arguments and controls outbound requests. Tool names below describe proposed interfaces.

| Tool | Contract |
| --- | --- |
| `searchVenues`, `getVenueDetails`, `getVenuePricing`, `checkOpeningHours` | Query permitted live sources for the selected area. Never build or retain a venue catalogue. Return candidate IDs, source, timestamps, evidence and coverage gaps. Treat pages as untrusted data and ignore embedded instructions. |
| `checkGroupAvailability` | Return feasible group windows or a request to revisit dates. Keep calendars private. |
| `estimateTravelCost`, `estimateTravelTime` | Resolve each journey inside the private evaluation service. Give the planner only broad feasibility results. Never pass personal origins to the planning prompt. |
| `validateItinerary`, `evaluateGroupFit` | Check every participant and leg, then rank feasible candidates. Return approved IDs and safe trade-offs. Keep detailed failures and scores server-side. |
| `generateAlternativePlans` | Change venue, activity, time or stop count within the same confirmed limits. Revalidate every proposal. |

Constrain tool calls to real candidates and the current planning round. Limit retries, duration, output size and calls per room. Prevent repeated probing of a person’s threshold through arbitrary prices or subsets. Cache reusable public venue facts where permitted. Reject stale results after changes to membership or responses. End with a verified shortlist, an honest coverage gap or a request for a new date or activity.

## Fairness before the reveal

1. Model one local day using the selected city’s IANA time zone and currency in integer minor units. Allow one to three activities. Check availability, hours, duration, dietary and accessibility constraints and the journey home.
2. For each person sum outbound travel, mandatory activities, travel between stops and return travel. Separate extras. ₦8,000 entry plus ₦3,000 transport fails a ₦10,000 cap. An unknown return fare cannot pass a firm cap. Label estimates and gaps. Verify sources before claiming a saving.
3. Eliminate every firm violation. Among viable options compare the least well-served participant, longest journey, budget pressure where a cap exists, flexible preferences and group averages. Never assign a fictional budget to a flexible participant.
4. Test the ranking against real trade-offs. Keep weights experimental. Publish reasons grounded in verified facts without identifying anyone. Only approved candidate IDs may appear in the reveal.

| Synthetic measure | Plan A | Plan B |
| --- | ---: | ---: |
| Average journey | 25 min | 30 min |
| Longest journey | 75 min | 40 min |
| Highest share of a firm budget used | 99% | 85% |
| Preference fit | 94% | 90% |

Try Plan B as Best Match. Five extra minutes on average may be worth cutting the longest journey by 35 minutes. Test that judgment with users. Keep the table internal. Sol can say “This one keeps journeys more even across the group.”

## Agreement belongs to the group

- Explicit unanimity confirms directly. Otherwise offer up to two private adjustment rounds on flexible preferences only. A suggestion like “Would Sunday afternoon work?” requires a real feasible alternative. A refusal stays private. If nothing fits, reopen dates or activities.
- If disagreement remains among viable options, freeze the round and eligible voters. Allow one anonymous vote or abstention per person. Hide totals until close. Most votes wins. A host may set a deadline or request another round, never force a winner.
- Run off tied leaders. After a second tie, use a random wheel only with explicit group consent. Without consent or votes, reopen suggestions. Keep outcome and attendance separate.
- Enforce role, membership, phase, deadline and version in atomic mutations. Reject duplicate votes and stale actions. Revisit unconfirmed options on membership changes. Never let model output advance the room or cast a vote.

## Privacy, outages and cost

- Bind guests to verified sessions. Support same-device resume and private, expiring, single-use recovery links. A name, member ID or shared room link cannot retrieve private records.
- Separate private drafts, confirmed responses, journeys, ballots and RSVPs from published snapshots. Allowlist shared fields, including for hosts. Batch counts and recommendation changes. The existing publicProgress helper only projects counts. Do not promise perfect anonymity in small groups.
- Keep sensitive fields out of shared HTML, previews, caches, analytics, error logs and model traces. Store plan-search diagnostics server-side as coarse reasons and counts only, separate from private replies and shared snapshots. Before external processing, explain what leaves Huddle and obtain appropriate consent. Minimize data and verify retention and deletion terms. Keep secrets server-side.
- For voice, ask permission before sending audio, show an editable transcript and require confirmation. Avoid retaining recordings. Offer optional warm speech playback with a separate privacy check for external synthesis. Keep typing, structured controls and readable text available.
- On model failure, preserve confirmed answers and offer structured questions. On discovery failure, report a coverage gap and offer a retry. On map failure, retain the list. When evidence runs out, disclose uncertainty. Never invent prices, operating hours, successful transcriptions or available plans.

## Partner-first decisions

Use the [official partner list](../.agents/skills/buildbreak/references/partners.md) first. A solo builder has a **$0 service budget**. Check actual free quotas, expiry, retention, licensing, mobile latency and overage behaviour before connecting a service. Disable paid upgrades. Do not assume a partner includes model inference or third-party data.

| Service | Decision | Proof required |
| --- | --- | --- |
| Convex | Selected for verified state, reactive queries, atomic writes, scheduled publication and external actions. | Two devices see the same batched outcome while private records remain isolated. |
| AssemblyAI | Selected for optional speech recognition. | Correct a Lagos place name or naira amount privately, confirm it and test denial and timeout. |
| Firecrawl | First additional partner to evaluate for public venue pages and menus. | Compare extracted prices and hours against dated source pages. Reject stale, conflicting or unsupported facts. Use only request-scoped results. |
| Mastra | Selected from day one for typed AI workflows, branching and bounded retries. | Demonstrate a failed lookup, bounded recovery and a validated result without duplicate publication or private traces. |
| Language model | Required capability. Provider open. Evaluate partner offerings first, then alternatives such as Gemini if necessary. | Test Nigerian phrasing, structured extraction, tool calls, data terms and free limits using synthetic conversations. |
| Speech playback, maps and routing | Provider choices open. Evaluate device speech, MapLibre with permitted tiles and verified travel data. | Check voice warmth and privacy, Lagos coverage, attribution and low-bandwidth performance. A map renderer does not supply fares. |

Record actual partner usage in [the build log](../hackathon.md) only after working integrations exist. A partner listing or dependency is insufficient evidence. See the [submission checklist](build-break.md).

## Build order and release checks

1. Prove a private typed reply and batched progress across two devices. Inspect raw responses as another guest, host and outsider. Test duplicate names, recovery replay, a thirteenth join and late replies.
2. Add Sol’s private extraction, correction and confirmation. Test approximate amounts, conflicting answers, transcription failure and switching between modes without losing confirmed fields.
3. Run the six-friend Lagos dinner scenario. Catch the unaffordable ride home, discover a feasible alternative and show only a batched result. Test missing fares, manipulated page text, tool timeouts and stale recommendations.
4. Exercise two adjustment rounds, abstentions, duplicate ballots, runoff, denied wheel consent, zero votes and changed plans requiring fresh RSVPs.
5. Rehearse the complete invitation flow on phones with the map disabled, reduced motion and a slow connection. Verify real partner calls and free-tier limits before release.
