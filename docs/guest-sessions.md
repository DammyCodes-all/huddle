# Guest sessions and private replies

Phases 2.2 and 2.3 cover D01, D06, D07 and D09. A guest has a separate session for each room. A duplicate display name creates a separate membership. An invite permits admission while entry is open. It cannot unlock an existing participant’s answers.

[Dated rooms](discovery.md#dated-rooms) store starting area, travel mode and permission with the private reply. Withdrawing permission by editing and saving clears the stored starting point and stops future routing checks. It cannot retract requests already sent to the routing services. Shared results omit personal journeys, rates, costs, scores and rejection reasons. The private cost endpoint verifies the session and current search before returning only the caller’s totals. Editing any reply invalidates all estimates. The search totals expire after 15 minutes. On confirmation, only the winning estimate is copied to each respondent’s private plan record. The session-only myPlan query checks the current confirmed round. A replacement plan starts with no RSVPs. Rates entered in a private reply follow reply retention.

## Boundaries

- [Convex mutations and queries](../convex/guests.ts) independently verify room, active membership, expiry and session. Only a host can close entry. Reply edits and closing entry require the current collecting round. Invites admit guests during collection. After confirmation a new guest needs a host-approved request and its single-use browser secret. Both flows enforce the twelve-member limit. Only the host sees pending requests. A guest admitted after confirmation can RSVP without altering the frozen vote.
- The [schema](../convex/schema.ts) separates credentials, members, replies and publishable snapshots. Store SHA-256 digests of 32 random bytes with distinct prefixes for each credential purpose. The raw session is a bearer secret. Never send real data or recovery links to logs or analytics.
- The [Next.js route](../src/app/api/guest/route.ts) accepts same-origin JSON POSTs and returns private, non-cacheable responses. It uses an HTTP-only SameSite Strict cookie per room with Secure and the __Host- prefix in production. The browser cannot choose a member ID or role. Use HTTPS outside loopback.
- Working defaults are seven days per session and fifteen minutes per recovery link, capped at the session expiry. Issuing another link invalidates the previous one. A successful transfer atomically replaces the old credential. Sign-out revokes both the session and any outstanding link. Expiry blocks access but does not delete replies. Decide retention and add abuse controls before public rollout.

## Deadline continuation

The deadline alone changes nothing. Before the host confirms, joined members may still reply. The [freeze mutation](../convex/guests.ts) checks the current deadline, published count and actual replies together, closes entry and locks at least two respondents. Only the count is shared. [Planning](../convex/planning.ts) filters both inputs and individual estimates to that same membership. Everyone else keeps room access. Reopening, voting and RSVP are future work.

## Browser contract

Send an `op` to `POST /api/guest`. Supply `roomId` after creation. Session cookies are handled automatically. No request should contain a raw session.

| Operation | Additional fields | Result |
| --- | --- | --- |
| create | name, destination with local day, currency and digits, optional `isIdea` boolean and title (required for ideas) | Room ID and invitation secret |
| join | name, invite, optional avatar index (0–11) | New membership and cookie |
| connect | — | Read-only room viewer key and expiry |
| resume | — | Own name, optional avatar, role, phase, round and private answer |
| converse | round, message or null for an opening turn, optional focus, up to eight exchanges and a short summary, own draft, consent set to true | `{reply, draft, chips, summary?}` from AI or null to use the form. Nothing is confirmed. |
| save | round, answer | Own availability, budget in whole naira or “flexible” and optional details |
| shared | — | Phase, round, entry status and the last published progress, initially null |
| profile | round, name, avatar | Change the caller’s display identity |
| deadline | round, time | Host sets an unambiguous local minute before the outing day or clears it with null |
| freeze | round, deadline, count | Host confirms a published reply count after the deadline |
| closeEntry | round | Host closes entry |
| issueRecovery | — | Expiring private link |
| recover | token | New cookie and revocation of the old one |
| signOut | — | Credential revoked and cookie cleared |

The [recovery page](../src/app/recover/page.tsx) reads the fragment, clears it from browser history and waits for explicit confirmation. A link preview cannot consume the transfer. Anyone holding an unused link could claim the session, so keep it private. An existing valid session in the destination browser blocks replacement.

## Verification

Run `npm test` for [Convex access tests](../tests/guests.test.ts). For an end-to-end check use local Convex, synthetic answers and separate browser contexts. Create a room and join with a duplicate name. Save a private answer and refresh. Inspect the raw host and guest responses and check an outsider is denied. Move the session to a fresh context, retry the same link and check that both replay and the old cookie fail. Check that a browser already in the room refuses the transfer without consuming the link.

The [room](../src/app/room.tsx) puts the invitation in the URL fragment. Anyone with that invitation can join while entry is open and capacity remains. The public title and names must not contain sensitive information. The read-only viewer key stays in memory. It authorizes the Convex `watch` subscription for one room and cannot fetch private answers or submit edits. Recovery and sign-out invalidate the key.

The roster updates on join. The [publisher](../convex/batches.ts) coalesces joins and first replies into one scheduled job per room and round at the next 15-second boundary. It skips stale rounds. Edits do not trigger publication. Observers see counts without individual completion flags. In a small group someone may still infer who replied.

On two phones, create a room on the first and open the copied invitation on the second. Give each a different name. Confirm different synthetic budgets and times within the same window. Check that both show two ready without reloading, then reload and edit each reply. Only that phone’s own answer should appear. Close entry and check that both invitation controls disappear.

Verify the target with `npx convex dashboard --no-open --deployment huddle:dev` before syncing, then check the deployed interface with `npx convex function-spec --deployment huddle:dev`.

## Development budget

On 24 December 2026 the Huddle team's subscription and entitlement records matched [Convex Free](https://www.convex.dev/pricing). Free has hard caps. Starter allows paid overages. Keep the team on Free. Allowances are shared across projects and regions, so usage for one development deployment only shows part of the total.

| Team resource | Included |
| --- | ---: |
| Function calls per month | 1,000,000 |
| Action compute per month | 20 GB-hours |
| Database storage | 512 MiB |
| Database I/O per month | 1 GiB |
| File storage | 1 GiB |
| Data egress per month | 1 GiB |
| Search storage | 512 MiB |
| Search queries per month | 3,000 query-GB |
| Deployments | 40 |

Check the team dashboard for remaining allowance. Use `npx convex deployment usage --deployment huddle:dev` for the development breakdown. No additional per-deployment limits were configured at review time. The Free cap protects the budget, but exhausting a quota can interrupt service. Add abuse controls for public room creation and admission before public rollout.

## Shared idea check (D04, D07, D12)

Start the anonymous local backend on port 3210 using the [local setup](../README.md#isolated-backend-development). Build with `npm run build`, run `npm start` on port 3000 and run `node scripts/check-shared-idea.mjs` in another terminal. Each run creates a synthetic room. The script uses separate HTTP cookies and reads the Convex room view directly.

Set `isIdea: true` only for [specific proposals](discovery.md#specific-proposals--d12). Other room titles are display labels. The guest API requires a valid date from today onwards in the destination time zone. The underlying Convex mutation still supports undated rooms for the legacy flow. Members see the title and a sorted roster without author labels. Friends may still infer who suggested an idea from the invitation, timing or wording.
