# Hackathon log

- **Project:** Huddle
- **Event:** Build Break
- **What it does:** Helps friends plan a day out while keeping personal constraints private.
- **Live app:** not deployed
- **Repo:** https://github.com/DammyCodes-all/huddle
- **Frontend:** not deployed
- **Convex deployment:** https://glorious-rabbit-223.convex.cloud
- **Components:** none
- **Partner stack:** convex, mastra
- **Convex features:** schema, indexed queries, atomic mutations, subscriptions, scheduled updates and Node actions on local and hosted development deployments
- **Auth:** room-scoped guest sessions and one-use recovery
- **AI models:** `@cf/meta/llama-3.3-70b-instruct-fp8-fast` and `@cf/openai/gpt-oss-20b` (synthetic development tests only)
- **Started:** 2026-12-24T10:22:09Z
- **Last updated:** 2026-12-25T15:13:29Z

## Partner evidence

- **Convex:** hosted development queries and mutations verify membership, store private replies separately and rotate sessions on recovery (`convex/schema.ts`, `convex/guests.ts`). Convex scheduled mutations publish group progress to a read-only subscription (`convex/batches.ts`, `src/app/room.tsx`). The frontend runs in a private workspace preview.
- **Mastra:** the private-turn workflow validates synthetic Cloudflare drafts and limits fallback to one additional call (`src/server/solTurn.ts`, `convex/solCheck.ts`). A typed workflow validates a synthetic outing quote and handles failed lookups with bounded retries inside a Convex Node action on local and hosted development deployments (`src/server/solProbe.ts`, `convex/solProbe.ts`, `tests/solProbe.test.ts`).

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
