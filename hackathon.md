# Hackathon log

- **Project:** Huddle
- **Event:** Build Break
- **What it does:** Helps friends plan a day out while keeping personal constraints private.
- **Live app:** not deployed
- **Repo:** https://github.com/DammyCodes-all/huddle
- **Frontend:** not deployed
- **Convex deployment:** https://glorious-rabbit-223.convex.cloud
- **Components:** none
- **Partner stack:** convex
- **Convex features:** schema, indexed queries, atomic mutations and optional client provider
- **Auth:** room-scoped guest sessions and one-use recovery
- **AI models:** none
- **Started:** 2026-12-24T10:22:09Z
- **Last updated:** 2026-12-24T15:24:51Z

## Partner evidence

- **Convex:** hosted development queries and mutations verify membership, store private replies separately and rotate sessions on recovery (`convex/schema.ts`, `convex/guests.ts`). The development backend has nine functions and five indexes. The frontend remains local.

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
