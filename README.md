# Huddle · Outside, together.

Plan a real day out without asking anyone to justify what they can afford. A group shares a link, answers privately and finds an outing that works, including the ride home.

**Build Break Week 3 · Phase 4.9 integrated locally.** Start with an idea or open discovery, choose a city and local date, then preview and share the room. In the waiting room, choose [Explore places](docs/discovery.md#explore-places) to browse, save privately or suggest a place anonymously. Guests can type or dictate an editable reply and confirm it from a summary. [Live discovery](docs/discovery.md#dated-rooms) uses the outing city’s time zone and currency. [Voice verification](docs/voice.md) and provider coverage checks are still in progress.

On the match map, the host sets the voting window and chooses **Start review**. The waiting room and its bell show when voting opens. Friends can accept or privately request an adjustment, then vote or abstain if agreement fails. See [decision rules](docs/decisions.md#d03--let-the-group-decide). Attendance remains separate.

After confirmation, the map opens the [current plan](src/app/confirmed-plan.tsx). Each member can change their private RSVP, review their own estimate including the ride home, get directions or save the event. Google Calendar opens a prefilled event for the user to save. Download calendar exports an .ics file. The host can reopen suggestions from the room summary to start a new round. Everyone must RSVP again.

Share invite opens a WhatsApp draft or copies a stable plan link. The link carries only the room ID. A new guest requests entry, tells the host the displayed code privately and chooses Check access after approval. The request expires in ten minutes. The host should verify the code with their friend through a trusted channel before admitting them.

The [Mastra runtime check](docs/ai-runtime.md) uses synthetic data on local and development Convex. See the [three-model benchmark setup](docs/ai-runtime.md#set-up-the-three-model-benchmark).

Create a room at `/`, copy an invitation and open it in a second browser. Each friend can confirm and edit a [private typed reply](docs/guest-sessions.md). The room shows names and avatars and publishes group counts in 15-second windows. Use synthetic data during development.

## Local setup

The [Phase 1 design playground](assets/brand/README.md#phase-1-review) is available at `/playground` in development only.

Use Node 24 and npm. Run these commands in the project root.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. No credentials are needed for the starter.

### Isolated backend development

On a fresh checkout without a configured deployment, run `CONVEX_AGENT_MODE=anonymous npm run backend` for local development without an account. Keep the process running. In another terminal use `npx convex data` to check connectivity. Confirm that the CLI targets the local backend before running experiments. Restart Next.js after the CLI writes .env.local. Only use synthetic data.

For hosted development, sign in with `npx convex login`, then use `npx convex dev --configure` to select or create Huddle on the Free plan. Confirm the team and development deployment before proceeding. Check [current quotas](https://www.convex.dev/pricing) and keep pay-as-you-go disabled. Cloud setup is separate from the local smoke test.

Keep .env.local and .convex out of Git. NEXT_PUBLIC_CONVEX_URL and NEXT_PUBLIC_CONVEX_SITE_URL are public endpoints. Put provider keys in the Convex deployment environment. Never use NEXT_PUBLIC_ for secrets. Regenerate convex/_generated via the CLI after backend changes.

Run npm run check for formatting, route types, strict TypeScript, tests and a production build. Use npm run format to reformat and npm start to smoke-test a built app.

## Read before building

- [Build tracker · phases and completion checklist](ROADMAP.md)
- [Accepted architecture · How Sol plans an outing](docs/architecture.md)
- [Agent instructions](AGENTS.md) and [team workflow](CONTRIBUTING.md)
- [Decisions and checks](docs/decisions.md) and [approved PRD](docs/Huddle-PRD-v1.pdf)
- [Design choices](docs/design.md) and [brand guide](docs/Huddle-Brand-Guide.pdf)
- [Submission checklist](docs/build-break.md) and [evidence log](hackathon.md)

For a two-device check, use the same HTTPS origin on both devices. Share the room invitation and keep the private recovery link to yourself.

## Social previews

Set `HUDDLE_PUBLIC_URL` to the public HTTPS origin before building for release. Without it, metadata uses the Vercel production domain, then the Vercel deployment domain, then the request host. Configure the reverse proxy to preserve and validate the public Host header. The host must serve both the HTML and `/og/v1/*.png` without sign-in or bot challenges.

The landing page uses the app image. New room invitations use `/share/room#room=…`. Existing links beginning with `/#room=` still work and preview as the landing page. Copying the browser URL during exploration, voting or confirmation selects `/share/explore`, `/share/vote` or `/share/plan`. The fragment carries room access and never enters metadata. Treat the full invitation as sensitive because anyone you send it to can receive that fragment.

The public paths `/share/invite`, `/share/rsvp` and `/share/album` have generic preview cards ready for future flows. The confirmed plan uses /share/plan for both sharing and RSVP. The public path by itself opens Huddle. Use a new asset version when replacing published images to avoid stale cached files.

Run `HUDDLE_TEST_URL=https://your-public-domain.example python scripts/check-social.py` against an accessible deployment with the matching public origin. This checks HTML and image responses with six crawler user agents. Social apps decide which size to display and may cache previews independently. For platform inspection use only the public paths, without room fragments.
