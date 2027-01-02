# Hackathon log

- **Project:** Huddle
- **Event:** Build Break
- **What it does:** Huddle turns everyone’s private budgets, availability and preferences into a plan the whole group can say yes to.
- **Live app:** https://huddle-xi-khaki.vercel.app
- **Repo:** https://github.com/DammyCodes-all/huddle
- **Frontend:** Next.js on Vercel
- **Convex deployment:** https://effervescent-porpoise-789.convex.cloud
- **Components:** none
- **Partner stack:** convex, firecrawl, mastra, assemblyai
- **Convex features:** schema, indexed queries, atomic mutations, subscriptions, scheduled updates and Node actions in local development, hosted development and production
- **Auth:** room-scoped guest sessions and one-use recovery
- **AI models:** `@cf/meta/llama-3.3-70b-instruct-fp8-fast` and `@cf/openai/gpt-oss-20b` (synthetic development tests only); AssemblyAI `universal-2` for voice drafts (live transcription verified by the project owner)
- **Started:** 2026-12-24T10:22:09Z
- **Last updated:** 2027-01-02T14:35:24Z

## Partner evidence

- **Convex:** production and development queries, atomic mutations and scheduled group progress isolate private replies, rotate guest sessions and bind private journey estimates to the current room revision (`convex/schema.ts`, `convex/guests.ts`, `convex/batches.ts`, `convex/planning.ts`, `src/app/room.tsx`).
- **Firecrawl:** hosted development verified two public venue text checks and five-city Search responses; the planner uses bounded search and scraping for matching public venue pages and linked HTML menus. Verified hours from the five-city sample came from listings, not scraped pages (`convex/discovery.ts`, `src/server/sourceCheck.ts`, `src/server/venueSite.ts`, `tests/site.test.ts`, `docs/discovery.md`).
- **Mastra:** server-side workflows validate synthetic Cloudflare drafts and bound retries; the optional discovery agent selects seven bounded tools using anonymous cost and schedule signals. Hosted development probes compare it with deterministic rules; the agent is opt-in and cannot override firm caps or publish plans (`src/server/solTurn.ts`, `src/server/solProbe.ts`, `src/server/researchAgent.ts`, `src/server/itineraries.ts`, `convex/solCheck.ts`, `tests/agent.test.ts`, `docs/discovery.md`).
- **AssemblyAI:** The project owner verified live transcription. A synthetic recording also passed through the production voice flow. When a guest chooses Send, Huddle uploads the clip to a Convex action that checks consent before forwarding it to AssemblyAI when enabled. Guests can edit the draft or type instead. Provider retention settings remain unverified (`src/app/voice.tsx`, `convex/solCheck.ts`, `src/server/voice.ts`, `docs/voice.md`).

## Log

### 2026-12-24 - 8c4fe90

Set up the Next.js shell and a tested helper that returns only group counts
(`src/app/layout.tsx`, `convex/progress.ts`, `tests/progress.test.ts`).
No live queries or deployed backend yet.

### 2026-12-24 - 1e46c7b

Added Peekaboo, six Sol poses, activity icons and map pins with local fonts.
The development playground previews these assets and sample controls without storing answers
(`assets/brand/build.mjs`, `assets/brand/art.mjs`, `src/app/playground/gallery.tsx`, `tests/brand.test.ts`).
No new partner integration or deployment.

### 2026-12-24 - 35ca175

Guests can resume private answers or transfer access once through a short-lived link.
Verified session rotation and access denial with synthetic browser sessions on local Convex
(`src/app/api/guest/route.ts`, `src/app/recover/page.tsx`, `tests/guests.test.ts`).
Scheduled publication and two-device room testing remain open.

### 2026-12-24 - 0d661ea

Deployed the Phase 2.2 backend to Convex development. Separate browser sessions using the local frontend verified private replies, session transfer, rejection of reused links and sign-out against the hosted functions
(`convex/guests.ts`, `src/app/api/guest/route.ts`, `src/app/recover/page.tsx`).
The synthetic test room was closed to new entries. Production was untouched.

### 2026-12-24 - aa31bdf

Built invitation, private confirmation and waiting screens with 15-second progress windows
(`src/app/room.tsx`, `convex/guests.ts`, `convex/batches.ts`, `tests/guests.test.ts`).
Chromium and Firefox saw the same update on local and hosted development Convex. Checked private responses and outsider denial, then closed entry on the hosted test room.
Two concurrent joins competed for the last spot on local Convex. Only one succeeded. Physical phones remain untested.

### 2026-12-24 - 732ad5e

Ran the Mastra workflow on local Convex with five synthetic cases. Confirmed recovery after a failed lookup, rejected malformed output and stopped repeated failures and timeouts
(`convex/solProbe.ts`, `src/server/solProbe.ts`, `tests/solProbe.test.ts`).
Compared inference providers in `docs/ai-runtime.md`. No live model calls or hosted runtime deployment.

### 2026-12-24 - d9b2442

Deployed the internal Mastra check and three-model benchmark to Convex development. All five synthetic runtime checks passed on the hosted deployment.
Verified that missing credentials prevent inference. No live model scores yet (`convex/benchmark.ts`, `src/server/benchmark.ts`, `tests/benchmark.test.ts`).

### 2026-12-25 - a6f320f

Compared two Cloudflare models on synthetic cases from a Convex development action on December 24. Each passed 14 of 15 revised checks. Llama had the lower median latency. Baseten authentication failed, leaving Muse unscored.
Recorded the original and revised scores in `docs/model-benchmark.md` and `docs/model-benchmark.csv` with grading in `src/server/benchmark.ts`. No participant traffic.

### 2026-12-25 - 81c76f4

Ran four new synthetic conversation examples on hosted Convex development. Tightened the tone and rejected changes to explicit time and spending constraints after a backup model weakened a cap. Llama passed the four final checks on its first attempt.
Tested stale and duplicate draft release, quota exhaustion and typed recovery (`convex/guests.ts`, `src/server/solTurn.ts`, `tests/solTurn.test.ts`). No participant traffic.

### 2026-12-25 - 806c99f

Connected Sol to private replies with consent, six optional preferences and editable confirmation (`src/app/room.tsx`, `convex/solCheck.ts`). Four synthetic messages passed on hosted development after fixing missing time and exclusion wording (`docs/ai-runtime.md`). Review added local tests for reversed corrections, flexible transport and older forms retaining requirements (`tests/solTurn.test.ts`, `tests/guests.test.ts`). All 38 tests and the production build passed locally. Physical phone testing remains open.

### 2026-12-26 - d7a1191

Merged dated rooms, live venue discovery, round-trip comparison and private budget ranking ([#9](https://github.com/DammyCodes-all/huddle/pull/9)). Local checks reported 61 tests; hosted synthetic probes used public points and room replies, and missing firm costs still block approval (`convex/discovery.ts`, `convex/planning.ts`, `src/server/travel.ts`, `docs/discovery.md`).

Added optional voice drafts and on-demand local question playback ([#10](https://github.com/DammyCodes-all/huddle/pull/10)). The simulated microphone and provider tests covered denial, explicit upload, editable review, stale drafts and failure. AssemblyAI forwarding remains off; live transcription and physical phone checks remain open (`src/app/voice.tsx`, `src/server/voice.ts`, `docs/voice.md`).

Extended the planner to up to three stops, private return-trip estimates, bounded Firecrawl source checks, pagination and seven optional Mastra discovery tools ([#11](https://github.com/DammyCodes-all/huddle/pull/11), [#12](https://github.com/DammyCodes-all/huddle/pull/12)). In a hosted synthetic five-city paired comparison with Firecrawl disabled, both rule and agent modes produced five options across four cities; the agent added 11 model calls (59.43 s versus 47.47 s combined elapsed time). The #12 checks reported 85 tests. Keep the agent opt-in; meal totals, last admission, closures, accessibility and variable fares still require live per-outing verification (`src/server/researchAgent.ts`, `src/server/itineraries.ts`, `src/server/venueSite.ts`, `tests/agent.test.ts`, `docs/discovery.md`).

Replaced the temporary welcome with mobile-first onboarding, city and currency selection, a destination-local calendar, and accessible touch/keyboard interaction with reduced motion ([#13](https://github.com/DammyCodes-all/huddle/pull/13)). Local Chromium checks intercepted room creation; live Badagry and Ojo lookups returned Africa/Lagos and NGN. No hosted room writes from the onboarding checks, physical-phone end-to-end check, production deployment or event submission (`src/app/welcome.tsx`, `src/app/country-picker.tsx`, `src/app/destination.tsx`, `scripts/check-welcome.py`).

### 2026-12-27 - 89e0322

Merged venue text checks for meal packages and last entry, plus private fare ceilings and wheelchair journey checks ([#15](https://github.com/DammyCodes-all/huddle/pull/15), `src/server/venueText.ts`, `src/server/travel.ts`).

Verified a shared idea with separate synthetic host and guest cookies against local Convex. The room sorts names to avoid revealing join order. The guest API checks the outing date in the destination time zone. The guest’s availability and budget stayed private and a signed-out request was denied (`convex/guests.ts`, `src/app/api/guest/route.ts`, `scripts/check-shared-idea.mjs`). Local checks and the production build passed.

Connected proposal titles to the search revision and limited suggestions to matching activities or venue names (`convex/planning.ts`, `src/server/proposal.ts`, `src/server/itineraries.ts`). Chromium verified the two creation paths with simulated guest responses. Planner tests used simulated listings and routes to check exact names, meal times and private limits (`scripts/check-welcome.py`, `tests/planning.test.ts`). Live venue coverage for proposals remains unverified.

Added an editable host preview before room creation on both paths (`src/app/room-preview.tsx`, `src/app/room.tsx`). Chromium checked long titles, date display, keyboard and touch interactions and failed requests (`scripts/check-welcome.py`). A separate local Convex run with simulated city lookup created one synthetic room per path after confirmation. Physical devices and hosted room creation remain untested for this screen.

Added the invitation postcard, six animated Sol entrances and a reduced-motion fallback (`src/app/invitation.tsx`, `assets/brand/poses.mjs`, `src/app/sol-pose.tsx`). Chromium checked both creation paths with local Convex, simulated city and clipboard responses, and a return to the room without replaying the celebration (`scripts/check-invitation.py`). The test inspected the WhatsApp URL without sending a message.

Connected guest check-in, twelve custom avatars, profile edits, one-use device transfer and host controls to local Convex (`src/app/check-in.tsx`, `convex/guests.ts`). Chromium verified separate sessions, a throttled 320px guest viewport, deadline edits, entry closure and rejected recovery replay (`scripts/check-entry.py`). A simulated clock verified explicit deadline continuation with a nonresponding host and separate private costs (`tests/planning.test.ts`). Physical phones and hosted verification remain open.

Connected the approved waiting room to live membership, batched counts and personal reply confirmation (`src/app/waiting-room.tsx`, `src/app/room.tsx`). Chromium checked the roster, entry controls and reply form with synthetic members against local Convex. The sample checks covered three viewport widths ([review script](https://github.com/DammyCodes-all/huddle/blob/a8a9fbb89666420b9ce24f87d5ce1f43a8735062/prototypes/waiting-room/review.py)). Planner tests verified that the search indicator clears on release or the next batch after cancellation (`tests/planning.test.ts`).

Unified WhatsApp sharing and Copy invite across the creation postcard, solo waiting room and group invitation dialog (`src/app/share-actions.tsx`). Chromium checked matching message text, the full admission link and manual selection when clipboard access fails (`scripts/check-invitation.py`, `scripts/check-entry.py`). The checks used synthetic rooms and inspected the WhatsApp URL without sending a message.

Integrated the approved private conversation for dated rooms (`src/app/conversation.tsx`). Guests can dictate, edit text, add a need conversationally and confirm a separate summary card. Chromium checked synthetic rooms on local Convex with simulated transcription and Sol responses (`scripts/check-conversation.py`, `scripts/check-entry.py`). Live AssemblyAI access and provider settings remain unverified.

### 2026-12-28 - working tree

Connected waiting-room discovery to a Convex job, private bookmarks and anonymous room suggestions (`src/app/explore.tsx`, `convex/explore.ts`, `src/server/browse.ts`). Tested membership, expiry, proposal categories and missing evidence with synthetic data (`tests/explore.test.ts`). Chromium exercised the built app with local Convex and sample beach listings at five viewport widths (`scripts/check-explore.py`). Live provider coverage and physical phones remain unverified.

Connected the group result and recovery views to the existing batched Convex snapshot (`src/app/group-match.tsx`, `src/app/room.tsx`). Added bounded travel comparisons to the ranked pair (`src/server/discovery.ts`, `src/server/itineraries.ts`). A local two-session Chromium check reached the empty result, checked host-only retry and opened a private reply. The [matching harness](https://github.com/DammyCodes-all/huddle/tree/a8a9fbb89666420b9ce24f87d5ce1f43a8735062/prototypes/matching/) exercised ranked synthetic results, alternatives and separate cost dialogs with simulated cost responses. Live matching and physical devices remain unverified.

Integrated the venue map in Explore and group matches (`src/app/venue-browser.tsx`, `src/app/venue-map.tsx`). Convex retains public venue points on saves, batched suggestions and itinerary stops. Local Chromium checks used synthetic listings and a sample match to verify private saves, list fallback and separate cost lookups (`scripts/check-explore.py`, `scripts/check-map.py`). Live discovery and routing were not exercised in this pass.

Added private adjustments and anonymous voting to the match view (`src/app/decision.tsx`, `convex/decisions.ts`). Two local Chromium sessions used synthetic matches on the list fallback, reviewed two alternatives and confirmed the same result after a vote and an abstention. A throttled 320 px viewport exercised the initial decision. Convex tests covered frozen eligibility, rejected duplicates, runoff, wheel consent and reopening (`tests/planning.test.ts`). No physical devices or live matching providers were used.

Integrated the reviewed map actions, private cost ticket, Sol adjustment thread and illustrated room updates (`src/app/group-match.tsx`, `src/app/plan.tsx`, `src/app/room-updates.tsx`). In two local Chromium sessions using synthetic London matches, the host used the map and the guest used the fallback. Each saw their own estimate. A named suggestion reordered the alternatives. Both saw voting open and the same outcome after a vote and an abstention. Checked keyboard, touch, reduced motion, map failure and throttled loading with `scripts/check-map.py`. Entry and conversation checks passed with simulated transcription and suggestions. Live audio providers and physical phones remain unverified.

### 2026-12-29 - working tree

Room links show Sol while Huddle restores the session and waits for the first Convex update (`src/app/room.tsx`, `src/app/progress.tsx`). Explore keeps places visible during refresh. Voting, private costs and RSVP show pending requests and failures (`src/app/explore.tsx`, `src/app/group-match.tsx`, `src/app/confirmed-plan.tsx`). Chromium checked reloads, delayed responses and retries with synthetic data (`scripts/check-loading.py`). Local Convex checks covered entry and recovery. Live providers and physical devices were outside this pass.

### 2026-12-31 - ca3b7fd

The project owner reported testing Huddle on physical devices and confirmed that AssemblyAI returned live transcriptions for voice drafts (`src/app/voice.tsx`, `convex/solCheck.ts`, `src/server/voice.ts`).
Separately, a scripted test on hosted Convex development used two guest sessions. Huddle found three tentative London venues without a supplied list, and both guests confirmed the same plan (`convex/planWorker.ts`, `src/server/itineraries.ts`, `convex/decisions.ts`).

### 2027-01-01 - 25d3a49

Deployed Huddle to Vercel and Convex production. Two synthetic guests joined a London outing, spoke to Sol through typed messages and confirmed their private replies. AssemblyAI returned the expected keyword from a synthetic recording (`src/app/api/guest/route.ts`, `convex/solCheck.ts`, `src/server/voice.ts`).
The planner found three options. After three reviews, both guests voted, saw the same winning venue and saved different private RSVPs (`convex/planWorker.ts`, `convex/decisions.ts`).
Desktop and mobile-width Chromium received Convex updates and opened the ticket. The plan survived a throttled reconnect and reload. A signed-out visitor saw the access request. All eight preview routes passed crawler checks (`src/app/confirmed-plan.tsx`, `scripts/check-social.py`).

### 2027-01-02 - 9ffaef6

Action buttons now show progress while a guest saves a reply, shares an invite or confirms a plan (`src/app/conversation.tsx`, `src/app/share-actions.tsx`, `src/app/confirmed-plan.tsx`, `tests/layout.test.ts`).
A clean checkout passed `npm ci` and `npm run check` on Node 24, including all 198 tests and the production build.
Finished the 90-second London demo with synthetic replies, simulated provider responses and illustrative costs. It shows how a £12 ticket plus £6 for travel exceeds one friend’s private £15 limit and how free entry at the National Gallery changes the total. Verified both narrated exports at 60 fps with matching audio and English captions.
