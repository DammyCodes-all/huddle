# Huddle build tracker

**Live · Submission pending** · [Open Huddle](https://huddle-xi-khaki.vercel.app) · [Track the remaining submission work](docs/build-break.md#submission-checklist)

Follow the [architecture](docs/architecture.md), [design decisions](docs/design.md) and [acceptance checks](docs/decisions.md). This is a solo build with a $0 service budget. · [Proof and sources](assets/brand/README.md)

Tick a task in the same change that delivers and verifies it. Add a source path, test or review link beside the task. Tick a subphase when all its tasks pass, then the phase when its subphases pass. For blocked work, leave the box open and note what is missing. Keep actual partner evidence in [hackathon.md](hackathon.md).

## Phase checklist

- [x] [1 · Brand and design system](#phase-1)
- [ ] [2 · Technical foundation](#phase-2)
- [ ] [3 · Sol’s intelligence](#phase-3)
- [ ] [4 · Product experience](#phase-4)
- [ ] [5 · Polish and launch](#phase-5)

## Phase 1

**Brand and design system · D13, D15**
Use the [brand guide](docs/Huddle-Brand-Guide.pdf) for proportions and the updated design notes for logo priority.

- [x] **1.1 · Peekaboo** · [Proof and sources](assets/brand/README.md)
  - [x] Redraw the lowercase lettering and smiling Sol peeking behind the two d’s as editable vector paths. · [Proof and sources](assets/brand/README.md)
  - [x] Review on ivory and cobalt at phone-header and invitation sizes. Check clear space, contrast and the smile against page 2. · [Proof and sources](assets/brand/README.md)
  - [x] Export optimized transparent SVGs and transparent PNGs at 1× and 2× for sharing. · [Proof and sources](assets/brand/README.md)
- [x] **1.2 · Logo family** · [Proof and sources](assets/brand/README.md)
  - [x] Derive the compact Wordmark and secondary Sidekick from the same lettering and Sol master. · [Proof and sources](assets/brand/README.md)
  - [x] Test a simplified Sol favicon at 16 and 32 px. Prepare 192 and 512 px app icons with safe padding and solid backgrounds. · [Proof and sources](assets/brand/README.md)
- [x] **1.3 · Sol character sheet**
  - [x] Establish one layered face with fixed rays, proportions, outlines and colours. · [Proof and sources](assets/brand/README.md)
  - [x] Draw Welcome, Listening and Waiting.
  - [x] Draw Exploring, Thinking and Celebrating.
  - [x] Review all six together at actual display sizes. Reserve gloves and trainers for large scenes.
- [x] **1.4 · Visual foundations**
  - [x] Define initial colour and font tokens in [src/tokens.css](src/tokens.css).
  - [x] Load licensed Fredoka 700 and Nunito Sans 400/700 locally. Verify ₦, contrast and wrapping.
  - [x] Define spacing, borders, shadows and focus states. Draw labelled activity icons and map pins.
- [x] **1.5 · Component playground**
  - [x] Preview buttons, inputs, cards, selection controls and avatars in a development-only playground.
  - [x] Check loading, disabled, selected and error states, keyboard navigation and 48 px targets.
  - [x] Demonstrate gentle press, blink, pin drop and confirmation motion with static reduced-motion equivalents.

[Review the generated artwork, fonts and playground](assets/brand/README.md#phase-1-review).

### Asset production

Keep editable SVG masters separate from optimized delivery files. Use named groups for rays, face, eyes, brows, mouth and props. Reuse the master across poses. Animate individual groups with CSS and use a static SVG where interaction is unnecessary. Outline logo lettering so it renders consistently without a font download.

Use image generation for detailed Lagos scenery and optional decorative illustrations. Use a transparent PNG master for isolated artwork and optimized WebP with alpha for delivery. Use opaque WebP or AVIF for full backgrounds. Check edges on both brand surfaces and verify download sizes on mobile. Use real, licensed photos for actual venue cards. Keep source and usage rights with each asset.

## Phase 2

**Technical foundation · D01, D07, D09**
Start after the core identity is settled. Synthetic data can support local tests while accounts are pending.

- [x] **2.1 · Development environment**
  - [x] Establish Node 24, the npm lockfile and [CI checks](.github/workflows/checks.yml).
  - [x] Verify the isolated [local Convex backend](README.md#run-locally) with the CLI and an empty schema.
  - [x] Verify hosted development access. The signed-in CLI returned an empty database for `npx convex data --deployment huddle:dev` and the browser client connected over WebSocket.
  - [x] Check that only public endpoints use NEXT_PUBLIC_, that .env.local is ignored and that [Convex Free hard caps apply](docs/guest-sessions.md#development-budget).
- [x] **2.2 · Identity and storage** · [Design and verification](docs/guest-sessions.md)
  - [x] Separate private records from shared snapshots. Validate session, role, membership, phase and version server-side.
  - [x] Test guest resume, one-use recovery, duplicate names, expiry and access denial.
- [ ] **2.3 · First working room**
  - [x] Create and join a [room](src/app/room.tsx), confirm typed replies and receive [scheduled counts](convex/batches.ts). Verified in separate Chromium and Firefox sessions against local and hosted development Convex.
  - [ ] Repeat the [two-device check](docs/guest-sessions.md#verification) on two physical phones. Browser checks used mobile viewports.
  - [x] Inspect raw responses as host, guest and outsider. Test concurrent joins and a thirteenth participant. See [access and concurrency tests](tests/guests.test.ts) and [verification notes](hackathon.md).
- [x] **2.4 · AI runtime** · [Mastra architecture](docs/architecture.md#mastra-from-the-first-workflow)
  - [x] **2.4.1 · Run Mastra on the server.** The [internal Convex Node action](convex/solProbe.ts) bundled and ran a [typed Mastra workflow](src/server/solProbe.ts) with synthetic fixtures. [Reproduction steps](docs/ai-runtime.md#reproduce-the-runtime-check).
  - [x] **2.4.2 · Test failures and retries.**
    - [x] Verify successful recovery, malformed output rejection, timeouts and bounded retries in [the mock lookup tests](tests/solProbe.test.ts).
    - [x] Reject stale and duplicate [draft releases](convex/guests.ts). Verify the [single retry budget](tests/solTurn.test.ts).
  - [x] **2.4.3 · Shortlist free models.**
    - [x] Check partners, recurring free allowances, billing controls, privacy and model capabilities. See [dated comparison](docs/ai-runtime.md#candidates).
    - [x] Measure latency and token use on identical prompts. See the [Cloudflare comparison](docs/model-benchmark.md).
    - [x] Owner confirmed [Workers Free and no paid billing](docs/ai-runtime.md#development-verification--25-december-2026). Baseten remains disabled.
  - [x] **2.4.4 · Test Nigerian English and Pidgin.**
    - [x] Prepare a [development benchmark](docs/ai-runtime.md#set-up-the-three-model-benchmark) with identical synthetic cases, strict draft and tool scoring, and [mocked tests](tests/benchmark.test.ts).
    - [x] [Compare synthetic drafts and tool arguments](docs/model-benchmark.md). Llama and GPT-OSS each passed 14/15 revised cases. Start with Cloudflare Llama for development. Baseten returned HTTP 401 twice and remains unscored.
  - [x] **2.4.5 · Verify privacy and cost in development.** [Four live synthetic checks](docs/ai-runtime.md#development-verification--25-december-2026) and [regression tests](tests/solTurn.test.ts) verified fallback, private typed confirmation and stale turn rejection. No participant traffic.

### Phase 2.4 setup and acceptance

Start 2.4.1–2.4.2 with the existing Convex development setup and mock tools. Research providers in parallel. No new credentials are needed for these steps. For live tests in 2.4.4, create an account only with a shortlisted provider that requires one. Store its key in the Convex development environment, never in chat, Git or a `NEXT_PUBLIC_` variable.

| Synthetic input | Expected draft or follow-up |
| --- | --- |
| “Saturday evening, abeg I no wan spend pass 15k including transport.” | Saturday evening, firm ₦15,000 total including transport. Do not add the fare again. |
| “Around 15k, but I fit stretch small.” | Approximate ₦15,000 target. Ask whether there is a firm maximum. |
| “Sunday works.” | Record Sunday. Ask for a missing detail without assuming a budget. |

Finish when a server-side run demonstrates a validated tool result, bounded recovery and safe failure, and the model choice has documented privacy and free-tier evidence. Use synthetic data throughout. The user-facing conversation belongs to 3.1 and AssemblyAI voice work belongs to 3.3.

## Phase 3

**Sol’s intelligence · D02, D04–D06, D08, D10**
Requires verified private sessions and the Mastra runtime. Prototype with synthetic rooms before real participants.

- [x] **3.1 · Private conversation**
  - [x] Connect [AI-driven private conversation turns](docs/ai-runtime.md#private-replies) for text, voice transcripts and model-supplied quick replies. Local verification used simulated inference.
  - [x] Handle natural conversation, distinguish firm, rough and flexible budgets and ask only for missing information while preserving patches to the participant’s draft.
  - [x] Test corrections, editable confirmation, context isolation, bounded model fallback and a structured form fallback with optional retry.
- [ ] **3.2 · Discovery and fairness**
  - [x] Resolve destinations, use local dates and currency precision, and test [live landmark discovery](docs/discovery.md) in five cities without storing venues.
  - [x] Verify [live category searches, routes and two public source checks](docs/discovery.md#provider-checks) in development.
  - [x] Enforce [room provider limits](docs/discovery.md#costs-and-limits) and check available Firecrawl credits. Owner confirmed Geoapify Free with paid billing disabled.
  - [x] Build and rank up to three stops with shorter alternatives, fixed ride charges and [private travel estimates](tests/planning.test.ts). See [hosted results](docs/discovery.md#development-results).
  - [x] Check structured venue hours, date exceptions, admission, menu examples and accessibility. See [source tests](tests/site.test.ts) and [public source review](docs/discovery.md#verification-review-on-26-december-2026).
  - [x] Add bounded web search for missing venue pages and a [five-city coverage benchmark](docs/discovery.md#web-research-benchmark). [Linked menu checks](tests/site.test.ts) have simulated coverage.
  - [x] Compare [Mastra discovery tools](docs/discovery.md#mastra-discovery-tools) with nearby-first rules on four synthetic scenarios in development.
  - [x] Compare [live agent and rule-based searches](docs/discovery.md#live-agent-comparison) in five cities and check pagination against wider searches in three.
  - [x] Expand Sol to seven bounded discovery tools with group budget guidance and [repeat the live comparison](docs/discovery.md#expanded-tool-comparison).
  - [x] Read [website text and related HTML pages](docs/discovery.md#website-evidence) for menus, charges, last entry, closures and access. Verify park hours and adult admission in hosted development.
  - [x] Check [all-in set meals, return fare ceilings and private time-based estimates](docs/discovery.md#phase-32-verification-on-27-december-2026). Test a six-person Lagos dinner and a hosted two-person London room.
  - [x] Check real HTML for last entry and dated closures. Add [wheelchair route checks](tests/travel.test.ts) and reject unverified access, including a warning on the return leg.
  - [ ] Before real use, obtain positive live evidence for a complete per-person meal, an accessible round trip and a binding variable fare maximum. [Development evidence and limitations](docs/discovery.md#phase-32-verification-on-27-december-2026).
  - [x] Connect room location selection, automatic local currencies, private travel consent and current reply revisions to the [development workflow](docs/discovery.md#dated-rooms).
  - [x] Connect live discovery and round-trip estimates for public test points in [Lagos and London](docs/discovery.md#round-trip-preview).
  - [x] Bind itinerary evidence and consented private journeys to the current room revision before ranking and publication. See [planning tests](tests/planning.test.ts).
  - [x] Test three stops, missing fares and the ₦11,000 trip against a ₦10,000 cap. Compare longest journey and average fit.
- [ ] **3.3 · Voice**
  - [ ] AssemblyAI key presence confirmed in development. Verify remaining free credits, retention and consent before live audio. See [voice walkthrough and local checks](docs/voice.md).
  - [ ] Correct a real transcription of synthetic place names and amounts. Test denial, timeout and switching to taps.
  - [ ] Test optional warm spoken replies with silent default and private playback controls.

## Phase 4

**Product experience · D01–D16**
Creation, check-in and the waiting room are integrated. Later steps still use temporary screens. Design mobile first and review desktop alongside it for every flow. Review [paired design directions and responsive checks](docs/design.md#responsive-design) with the project owner before implementation. Reuse the verified room behaviour and revisit the visual layout, navigation and interactions before building the full experience.

- [ ] **4.0.1 · Journey and navigation review**
  - [x] Agree on [date selection, late replies and plan link visibility](docs/phase-4-journeys.md#agreed-first-release-decisions).
  - [ ] Review the [six-friend walkthrough](docs/phase-4-journeys.md) before comparing design directions.
- [x] **4.0.2 · Art direction** — [B · Hello, Sol](docs/design.md#art-direction--hello-sol) selected for mobile and desktop. Use Hugeicons. Map work stays in 4.7.
- [x] **4.1 · Landing and onboarding**
  - [x] [Introduce Sol and explain privacy](src/app/welcome.tsx). Offer open discovery or an idea using the shared room title without an author label. [Browser checks](scripts/check-welcome.py) used simulated room responses.
  - [x] Verify the shared idea across [live local guest sessions](scripts/check-shared-idea.mjs) without author labels or join order (D12).
  - [x] Match [supported activities and exact venue names](docs/discovery.md#specific-proposals--d12) against private limits. [Planner tests](tests/planning.test.ts) use simulated provider responses (D12).
- [x] **4.2 · Create and join**
  - [x] Approve the [host room preview](docs/design.md#host-room-preview) on phone and desktop.
  - [x] Connect the [approved preview](src/app/room-preview.tsx) and edit action to both room creation paths (D04, D12).
  - [x] Require a destination-local date on both welcome paths and the guest API. Collect availability privately for that day (D04).
  - [x] Show the [invitation postcard](docs/design.md#invitation-and-sharing) with a WhatsApp link, copy fallback and one-time room celebration (D01, D15).
  - [x] Verify [check-in, avatar editing, return visits, device transfer and host controls](scripts/check-entry.py) in separate Chromium sessions against local Convex (D01, D07, D09).
  - [x] Set and remove an optional deadline. Verify [explicit continuation with confirmed replies](tests/planning.test.ts), locked replies and private costs (D07, D09).
- [x] **4.3 · Waiting room**
  - [x] Prototype [five waiting room states](prototypes/waiting-room/) with sample data. Check host and guest layouts at 320, 390 and 1280 pixels.
  - [x] Connect the [approved waiting room](src/app/waiting-room.tsx) to live sessions, replies and room controls.
  - [x] Share the same [message and room link](src/app/share-actions.tsx) via WhatsApp or Copy invite. Move sharing beside the avatars when a friend joins.
  - [x] Show batched progress and server-confirmed search activity without per-person response indicators. [Planning tests](tests/planning.test.ts) cover release and cancellation.
- [x] **4.4 · Private conversation**
  - [x] Prototype [private replies on phone and desktop](prototypes/private-reply/) with editable dictation in the personal preview. Check interest edits preserve a firm budget in the prototype (D04, D05, D06, D15).
  - [x] Review the paired conversation layouts with the owner.
  - [x] Connect [AI conversation, AI chips, voice, typing, adaptive controls, structured fallback and review](src/app/conversation.tsx). [Browser checks](scripts/check-conversation.py) use simulated transcription and model replies. Live verification remains in 3.3.
- [x] **4.5 · Venue discovery**
  - [x] Connect [Explore places](src/app/explore.tsx) from the waiting room with [private saves and batched anonymous suggestions](convex/explore.ts), [source checks and coverage gaps](src/server/browse.ts). [Automated checks](tests/explore.test.ts) and a [local browser walkthrough](scripts/check-explore.py) use synthetic data. Live provider verification remains in 3.2.
- [x] **4.6 · Group matching**
  - [x] [Rank feasible plans](src/server/itineraries.ts), publish [safe comparisons](src/server/discovery.ts) in the [existing batch](convex/planWorker.ts) and handle [no verified result](src/app/group-match.tsx). [Ranking tests](tests/discovery.test.ts) and [browser checks](prototypes/matching/) use synthetic data.
  - [x] [Expand a single-place search and choose a later result](docs/handoff/review/README.md) without losing private costs. Exercise pricing, cinema times and sparse data with fixtures.
  - [x] Verify [local room subscriptions, transfer and map rendering](docs/handoff/review/README.md) separately from hosted provider checks.
  - [ ] Repeat the [live discovery matrix](docs/handoff/verification.md) with native subscriptions, real tiles and provider diagnostics. Confirm rights and coverage before expanding venue photography.
- [x] **4.7 · Map and recommendations**
  - [x] Connect [Explore and matched plans](src/app/venue-browser.tsx) to [public venue pins](src/app/venue-map.tsx) and a list. Preserve the planner’s ranked options and show Best Match first. [Browser checks](scripts/check-map.py) cover map failure, private costs and multiple stops using sample data. [Planning tests](tests/planning.test.ts) verify public stop coordinates without personal routes. Live provider coverage remains in 3.2.
- [x] **4.8 · Adjustments and voting**
  - [x] Integrate the reviewed map, [plan and private costs](src/app/plan.tsx), [Sol adjustment thread and room updates](src/app/room-updates.tsx).
  - [x] Keep late replies out of a [frozen decision](convex/decisions.ts). Start a new round if reopened before confirmation.
  - [x] Test explicit unanimity, two [private adjustment rounds](src/app/decision.tsx), membership changes and anonymous ballots.
  - [x] Test abstention, hidden totals, duplicate votes, runoff, unanimous wheel consent and zero votes. See [regression tests](tests/planning.test.ts) and [timing rules](docs/phase-4-journeys.md#phase-48-implementation).
- [x] **4.9 · Reveal and invitation**
  - [x] Keep [link previews](scripts/check-social.py) generic and verify room access before showing exact meeting details.
  - [x] Share the [current plan](src/app/confirmed-plan.tsx), directions and [calendar action](src/calendar.ts) through one stable link.
  - [x] Verify [separate private RSVP](tests/planning.test.ts), reconfirmation after changes and late arrival without rewriting the plan.

## Phase 5

**Polish and launch · All decisions**
Follow the [Build Break checklist](docs/build-break.md). Keep deployment and submission as separate owner decisions.

- [ ] **5.1 · Quality and privacy**
  - [x] Check [loading and retry states](scripts/check-loading.py) for room restoration, Explore, votes and private plan details in Chromium with delayed synthetic responses (D01, D03, D07, D13, D14, D15).
  - [x] Run a clean install and `npm run check`. See the [January 2 checks](hackathon.md#2027-01-02---9ffaef6).
  - [ ] Test phones, keyboard, reduced motion, slow networks and provider failures.
  - [ ] Audit shared payloads, HTML, previews, traces, recovery links and Git history for sensitive information.
- [ ] **5.2 · Release**
  - [x] Deploy [Huddle](https://huddle-xi-khaki.vercel.app) and Convex production. See the [release record](hackathon.md#2027-01-01---25d3a49).
  - [ ] Recheck free hosting eligibility and usage limits before submission.
  - [ ] Verify signed-out access and rehearse the six-friend dinner, ride home, private adjustment and voting fallback.
- [ ] **5.3 · Submission**
  - [x] Finish the [90-second London demo](docs/build-break.md#recorded-demo) and verify the captioned 1080p and 720p exports (D01, D04–D06, D10, D13–D15).
  - [x] Record [deployment URLs, partner evidence and source paths](hackathon.md#partner-evidence).
  - [ ] Finish [submission materials](docs/build-break.md#phase-6), check signed-out access to any media and confirm the live rules, deadline and entry details.
  - [ ] Obtain submission authorization, submit and retain confirmation.
