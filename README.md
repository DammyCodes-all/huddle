# Huddle · Outside, together.

Plan a real day out without asking anyone to justify what they can afford. A group shares a link, answers privately and finds an outing that works, including the ride home.

**Build Break Week 3 · Foundation only.** The Next.js App Router starter includes a Convex scaffold and a tested group-progress helper. The home page is a development marker. Product screens, live rooms and external services are deferred.

## Local setup

The [Phase 1 design playground](assets/brand/README.md#phase-1-review) is available at `/playground` in development only.

Use Node 24 and npm. Run these commands in the project root.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. No credentials are needed for the starter. For backend work, run npm run backend in another terminal and choose a development deployment. Set NEXT_PUBLIC_CONVEX_URL in .env.local to the public deployment URL if the CLI hasn't already done so. Restart Next.js. Keep provider secrets in Convex's server environment.

Run npm run check for formatting, route types, strict TypeScript, tests and a production build. Use npm run format to reformat and npm start to smoke-test a built app.

## Read before building

- [Build tracker · phases and completion checklist](ROADMAP.md)
- [Accepted architecture · How Sol plans an outing](docs/architecture.md)
- [Agent instructions](AGENTS.md) and [team workflow](CONTRIBUTING.md)
- [Decisions and checks](docs/decisions.md) and [approved PRD](docs/Huddle-PRD-v1.pdf)
- [Design choices](docs/design.md) and [brand guide](docs/Huddle-Brand-Guide.pdf)
- [Submission checklist](docs/build-break.md) and [evidence log](hackathon.md)

Suggested first slice when implementation starts — two friends join a room, reply privately and see batched progress on separate devices.
