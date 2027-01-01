![Huddle — Outside, together. Sol heads out with popcorn and a drink.](public/og/v1/home.png)

# Huddle

Dinner sounds good. Then you add the ride home and realise it’s more than you can spend. How do you suggest somewhere cheaper without telling the whole group why?

Huddle gives each friend a private place to answer that question. Tell Sol, the little sun in the room, when you’re free, what sounds fun and what you can spend. Your friends see the plan and never see the budget you entered.

**[Open Huddle](https://huddle-xi-khaki.vercel.app)** · Build Break Week 3 · [Build log](hackathon.md) · [Run locally](#run-locally) · [How Sol plans an outing](docs/architecture.md)

I’ve tested Huddle on my own devices and verified that AssemblyAI transcribes voice replies. In a separate [hosted development test](hackathon.md#2026-12-31---ca3b7fd), Huddle found three possible venues for a London museum trip without a shortlist. Two scripted guests agreed on a plan. Admission prices were still unconfirmed.

## Try a day out with a friend

Open Huddle in two separate browser profiles or on two phones using the same HTTPS site. Use made-up details for testing. For live venue results, [configure discovery](#connect-live-services) first.

1. **Start a room.** Try “Museums in London” for next Saturday, or leave the idea open. Choose the city and date, preview the invitation and send it to your friend. Keep your recovery link to yourself.
2. **Talk to Sol separately.** One of you might have the whole afternoon free. The other needs to leave by four. Type, tap or dictate a reply, then check the summary before confirming. The room shows progress in batches so friends can see how many people have replied.
3. **Explore while you wait.** Save a place privately or suggest it anonymously. A suggestion doesn’t count as a vote. When the group’s options arrive, compare them on the map or in the list.
4. **Decide together.** The host chooses a voting window and selects **Start review**. Friends can accept or privately ask for a change. If the group still disagrees, each person can vote anonymously or abstain.
5. **Check your own plan.** Once the group decides, open the plan to RSVP privately, get directions or save the date to your calendar. You can agree on a venue and still decide to sit this one out.

### What if the cheapest option is too expensive?

A place across town can look cheap until you factor in the journey back. With everyone’s permission, Huddle checks each person’s travel costs. Only you see your own estimate. A missing price can’t pass a firm spending limit. If Huddle can’t verify a cost, it flags the gap so you can decide what to do next.

Even the host can’t open someone else’s answers, starting point or votes. In a small group, friends may still guess who asked for a change. [How private replies work](docs/guest-sessions.md) · [How the group decides](docs/decisions.md#d03--let-the-group-decide)

## Inside Huddle

The interface uses Next.js and TypeScript. Sol helps turn a conversation into details you can check and edit. Once you confirm, [the planner](src/server/itineraries.ts) checks the group’s shared time, opening hours and spending limits. Those rules also apply when an AI model suggests a place.

| Tool | Where it helps |
| --- | --- |
| [Convex](convex/planning.ts) | Keeps [guest sessions](convex/guests.ts) separate, schedules [group updates](convex/batches.ts) and keeps [decisions](convex/decisions.ts) in sync across phones. |
| [AssemblyAI](src/server/voice.ts) | Turns a recording into an editable draft after you choose to send it. You can switch to typing at any time. [Voice and consent](docs/voice.md) |
| [Firecrawl](src/server/sourceCheck.ts) | Helps check public venue pages and [linked menus](src/server/venueSite.ts) for details that listings may leave out. |
| [Mastra](src/server/solTurn.ts) | Runs Sol’s reply workflow and checks the model’s output. An optional [research agent](src/server/researchAgent.ts) can look up venues within a limited number of calls. |

[Discovery and routing](docs/discovery.md) · [Model benchmarks](docs/ai-runtime.md#set-up-the-three-model-benchmark) · [Design and brand](docs/design.md)

## Run locally

Use Node.js 24 and npm. From a fresh checkout with no existing Convex configuration, open two terminals in the project root.

**Terminal 1** — install dependencies and keep the local Convex backend running.

```sh
npm ci
CONVEX_AGENT_MODE=anonymous npm run backend
```

Wait for Convex to write `.env.local` and report that the local functions are ready. Check that the CLI points to your local deployment before experimenting.

**Terminal 2** — start Next.js.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Try creating a room and joining from a separate browser profile. For a quick look at the components, open the [design playground](http://localhost:3000/playground) in development.

### Connect live services

Keep provider keys in the **Convex deployment environment**. Never put secrets in a `NEXT_PUBLIC_` variable or commit `.env.local` or `.convex`. The browser uses `NEXT_PUBLIC_CONVEX_URL` to reach Convex.

- [Places and travel](docs/discovery.md) use Geoapify (`GEOAPIFY_API_KEY`). Add `FIRECRAWL_API_KEY` for website checks. Live results depend on provider coverage.
- [Sol’s conversation](docs/ai-runtime.md#private-replies) sends messages to Cloudflare Workers AI for processing. You can fill in the form without using AI.
- [Voice drafts](docs/voice.md) use AssemblyAI (`ASSEMBLYAI_API_KEY`). Review retention settings and use synthetic examples before sending audio.

For hosted development, run `npx convex login` and `npx convex dev --configure`. Confirm the team and development deployment, review [free plan quotas](https://www.convex.dev/pricing) and keep pay-as-you-go disabled. Restart Next.js whenever you change deployments.

### Check your changes

Run `npm run check` for formatting, route types, strict TypeScript checks, tests and a production build. Use `npm run format` to reformat and `npm start` to try the built app. Regenerate `convex/_generated` through the Convex CLI after backend changes.

## Contributor guide

- [Production settings and release checklist](docs/deployment.md)

- [Build tracker · phases and completion checklist](ROADMAP.md)
- [Accepted architecture · How Sol plans an outing](docs/architecture.md)
- [Agent instructions](AGENTS.md) and [team workflow](CONTRIBUTING.md)
- [Decisions and checks](docs/decisions.md) and [approved PRD](docs/Huddle-PRD-v1.pdf)
- [Design choices](docs/design.md) and [brand guide](docs/Huddle-Brand-Guide.pdf)
- [Submission checklist](docs/build-break.md) and [evidence log](hackathon.md)

## Sharing a confirmed plan

Share the plan through WhatsApp or copy its link. A new guest requests entry and sends the displayed code to the host privately. The host should verify the code with their friend through a trusted channel before approving. The guest then selects **Check access**. Requests expire after ten minutes.

Google Calendar opens a prefilled event for you to save. You can also download an `.ics` file. If the host reopens suggestions, everyone needs to RSVP again.

## Social previews

Set `HUDDLE_PUBLIC_URL` to the public HTTPS origin before building for release. Without it, metadata uses the Vercel production domain, then the Vercel deployment domain, then the request host. Configure the reverse proxy to preserve and validate the public Host header. The host must serve both the HTML and `/og/v1/*.png` without sign-in or bot challenges.

The landing page uses the app image. New room invitations use `/share/room#room=…`. Existing links beginning with `/#room=` still work and preview as the landing page. Copying the browser URL during exploration, voting or confirmation selects `/share/explore`, `/share/vote` or `/share/plan`. The fragment carries room access and never enters metadata. Treat the full invitation as sensitive because anyone you send it to can receive that fragment.

The public paths `/share/invite`, `/share/rsvp` and `/share/album` have generic preview cards ready for future flows. The confirmed plan uses /share/plan for both sharing and RSVP. The public path by itself opens Huddle. Use a new asset version when replacing published images to avoid stale cached files.

Run `HUDDLE_TEST_URL=https://your-public-domain.example python scripts/check-social.py` against an accessible deployment with the matching public origin. This checks HTML and image responses with six crawler user agents. Social apps decide which size to display and may cache previews independently. For platform inspection use only the public paths, without room fragments.
