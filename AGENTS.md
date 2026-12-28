# Huddle contributor instructions

Applies across this repo. Huddle, formerly Common Ground, helps 2–12 friends plan a physical outing without social pressure. Keep the experience simple on modest phones. Follow ROADMAP.md for phase status and update its checkboxes as work is verified.

## Phase 4 scope

Phase 4 is the product experience. A request to start or continue a Phase 4 subphase includes its responsive screens, interactions, backend integration and tests. Start with an interactive prototype grounded in the existing app and iterate with the user until they approve it. Then integrate the approved screens and wire up real functionality. Reuse components where they fit and create new ones where they improve the experience. Follow the paired mobile and desktop design review in ROADMAP.md and docs/design.md. Keep the work scoped to the requested flow.

## Before editing

Read README.md, docs/architecture.md, docs/decisions.md, docs/design.md and docs/build-break.md. Inspect hackathon.md and git status for actual progress. The PRD and brand guide in docs/ are original references. Later decisions in the Markdown clarify the map and Next.js choice. Identify the affected D01–D16 checks. Preserve concurrent work. Document changes to settled decisions and distinguish proposals from commitments.

## Product invariants

- Support an anonymous proposal or open discovery. Join by link live or later. Ask one question at a time with voice, typed and quick options. Confirm an editable summary.
- Include the trip home. Unknown prices cannot satisfy firm limits. Recommend Best Match first, with Budget Hero or Wildcard only if useful. Keep firm limits intact. Try up to two private adjustments, then anonymous voting. Follow D11 for ties. Separate the outcome from private attendance. Silence never implies consent.
- Shared rooms show batched progress and shared outcomes. Even hosts cannot see private limits, origin, routes, costs, individual answers or votes. Never promise perfect anonymity in small groups.
- Prioritise Lagos and WhatsApp sharing. Keep the map practical with a list fallback. Use Sol gently. Avoid scope creep into bookings, payments, chat, feeds, streaks or multi-day trips.

## Engineering

- Use Next.js App Router and strict TypeScript under src/app. Default to Server Components with narrow client boundaries for interactive controls and Convex hooks. Keep the provider in providers.tsx. Never render private fields into shared HTML, metadata, caches or previews.
- Use Convex for reactive queries and atomic mutations. Validate inputs, membership, role and phase server-side. Reject stale rounds and duplicate votes. Bind guests to verified sessions. Names, shared links and client-supplied IDs cannot authenticate a returning participant.
- Keep private records separate from shared summaries. Allowlist response fields. Batch progress and recommendation changes before publishing. publicProgress only projects counts. It implements neither batching nor authorization. Test raw responses as another guest, host and outsider.
- Keep cost and decision rules deterministic. Isolate third-party calls on the server. Do not log real answers, routes, audio, recovery links or secrets. Use synthetic examples. NEXT_PUBLIC_ values are public. Never commit .env.local.
- Use npm and the lockfile. Never hand-edit convex/_generated. Missing services must never produce false success. Add dependencies only for a concrete need.

## Build Break Week 3

December 28, 2026 through January 3, 2027. Convex plus an additional official partner, live URL, public GitHub and root hackathon.md. AssemblyAI is the selected partner for D05 voice transcription. This is planned work. Keep the API key server-side, obtain consent before sending audio and let the speaker edit and confirm the transcript. Preserve typed and tap input. Keep the log factual using .agents/skills/buildbreak/SKILL.md and its references. Cite actual code paths. A dependency alone is insufficient. Log maintenance never authorizes deployment or event submission.

## Before handoff

Run npm run check. Add regression tests for changed behaviour. For UI work test touch, keyboard, reduced motion, low bandwidth and the map-free path. Report verification, remaining gaps and any untested services.

## Publishing commits

Push each commit to its GitHub feature branch immediately after committing, including work in progress. Set the upstream on the first push. Verify the remote tip matches the commit. If a push fails, resolve it or tell the owner promptly. Do not wait for a pull request to publish commits.

## Branch cleanup

After a merge, fetch and prune origin. Remove old local and remote feature branches whose tips are verified ancestors of origin/main. Protect the default branch, active worktrees and any branches with unmerged changes. Check the remote tip again before deletion.
