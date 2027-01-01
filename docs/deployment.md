# Running Huddle in production

[Open Huddle](https://huddle-xi-khaki.vercel.app) · [Build log](../hackathon.md) · [Voice and consent](voice.md)

Huddle runs on Vercel and Convex. The first release used the Vercel CLI with a clean copy of the app from commit `25d3a49`. Vercel now builds the frontend from [DammyCodes-all/huddle](https://github.com/DammyCodes-all/huddle). Pushes and merges to `main` go to production. Convex functions and schema changes still need a separate release.

## Where the settings belong

| Where | Setting | Purpose |
| --- | --- | --- |
| Vercel, Production | `NEXT_PUBLIC_CONVEX_URL` | Public backend address, currently `https://effervescent-porpoise-789.convex.cloud`. Set it before building. |
| Vercel, Production | `HUDDLE_PUBLIC_URL` | Optional override for a custom HTTPS origin. The current release uses Vercel’s production domain for previews. |
| Convex, Production | `GEOAPIFY_API_KEY`, `OPENROUTESERVICE_API_KEY` | City, place and route lookups. |
| Convex, Production | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Sol’s conversation and venue descriptions. |
| Convex, Production | `FIRECRAWL_API_KEY`, `HUDDLE_RESEARCH_AGENT` | Public website checks and the optional research agent. |
| Convex, Production | `ASSEMBLYAI_API_KEY`, `HUDDLE_VOICE_ENABLED` | Voice drafts. With a key present, the default permits transcription. Set the flag to `false` to stop forwarding clips to AssemblyAI. |

The first release shares provider accounts with development. Check quotas before running repeated tests. Keep all provider credentials in Convex. Never include recordings, room links, recovery links or private replies in release notes.

## Publish a change

1. Start from a clean checkout. Use Node 24, run `npm ci` and `npm run check`, then review the changes since the last release.
2. If the backend changed, select the Huddle project in the Convex CLI. Run `npx convex deploy --dry-run` and check the production address above. Review schema and index changes before running `npx convex deploy`. Keep the previous frontend compatible during rollout.
3. Review the pull request and its checks before merging. Branch previews do not have the production Convex URL. After merging to `main`, check the latest production build in Vercel. Match its commit to GitHub and open the public address above. Next.js uses Node 24 from package.json.
4. If the frontend fails, promote the last working deployment from Vercel’s Deployments page. Check schema compatibility before reverting Convex code. Reverting code won’t restore changed data.

## Check the live release

- Open the public address signed out. Check the favicon and run `HUDDLE_TEST_URL=https://huddle-xi-khaki.vercel.app python scripts/check-social.py`. Check the actual WhatsApp preview separately because the app can cache a previous card.
- Use two browser profiles and synthetic details. Join by invitation, try typing and a synthetic recording, check the transcript, confirm both replies and wait for discovery.
- Request a change, vote and confirm the same plan in both sessions. Set different RSVPs and revisit the plan. Repeat on a slow connection and check that reconnecting restores the room.
