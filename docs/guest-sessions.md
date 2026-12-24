# Guest sessions and private replies

Phase 2.2 covers D01, D06, D07 and D09. A guest has a separate session for each room. A duplicate display name creates a separate membership. An invite permits admission while entry is open. It cannot unlock an existing participant’s answers.

## Boundaries

- [Convex mutations and queries](../convex/guests.ts) independently verify room, active membership, expiry and session. Only a host can close entry. Reply edits and closing entry require the current collecting round. Joining is currently limited to collecting rooms with fewer than twelve memberships.
- The [schema](../convex/schema.ts) separates credentials, members, replies and publishable snapshots. Store SHA-256 digests of 32 random bytes with distinct prefixes for each credential purpose. The raw session is a bearer secret. Never send real data or recovery links to logs or analytics.
- The [Next.js route](../src/app/api/guest/route.ts) accepts same-origin JSON POSTs and returns private, non-cacheable responses. It uses an HTTP-only SameSite Strict cookie per room with Secure and the __Host- prefix in production. The browser cannot choose a member ID or role. Use HTTPS outside loopback.
- Working defaults are seven days per session and fifteen minutes per recovery link, capped at the session expiry. Issuing another link invalidates the previous one. A successful transfer atomically replaces the old credential. Sign-out revokes both the session and any outstanding link. Expiry blocks access but does not delete replies. Decide retention and add abuse controls before public rollout.

## Browser contract

Send an `op` to `POST /api/guest`. Supply `roomId` after creation. Session cookies are handled automatically. No request should contain a raw session.

| Operation | Additional fields | Result |
| --- | --- | --- |
| create | name | Room ID and invitation secret |
| join | name, invite | New membership and cookie |
| resume | — | Own name, role, phase, round and private answer |
| save | round, answer | Own availability and budget in whole naira or “flexible” |
| shared | — | Phase, round, entry status and the last published progress, initially null |
| closeEntry | round | Host closes entry |
| issueRecovery | — | Expiring private link |
| recover | token | New cookie and revocation of the old one |
| signOut | — | Credential revoked and cookie cleared |

The [recovery page](../src/app/recover/page.tsx) reads the fragment, clears it from browser history and waits for explicit confirmation. A link preview cannot consume the transfer. Anyone holding an unused link could claim the session, so keep it private. An existing valid session in the destination browser blocks replacement.

## Verification

Run `npm test` for [Convex access tests](../tests/guests.test.ts). For an end-to-end check use local Convex, synthetic answers and separate browser contexts. Create a room and join with a duplicate name. Save a private answer and refresh. Inspect the raw host and guest responses and check an outsider is denied. Move the session to a fresh context, retry the same link and check that both replay and the old cookie fail. Check that a browser already in the room refuses the transfer without consuming the link.

Phase 2.3 will wire up the room experience and timed publication. Until then, saving an answer never changes the shared snapshot. Verify the target with `npx convex dashboard --no-open --deployment huddle:dev` before syncing, then check the deployed interface with `npx convex function-spec --deployment huddle:dev`.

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
