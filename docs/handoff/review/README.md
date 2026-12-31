# Discovery review · 31 December 2026

Tested [e193b7a](https://github.com/DammyCodes-all/huddle/commit/e193b7ac18348fb0f55cf543f16fbed84958a574) with Node 24, npm and headless Chromium. All examples below use synthetic rooms and scripted actions. No deployment, live user room or search quota was used.

## What changed

The single-place room worker inspects up to ten details across six place queries. It samples requested interests before widening, drops repeated IDs and nearby name aliases, then checks availability, evidence and authorised travel. Distinct listings can still share a building. The 25 m name heuristic can miss differently named aliases or merge adjacent identically named branches. A ten-detail budget is provisional. There is no live latency or cost benchmark yet.

The first three results and any remaining choices share the original 15-minute expiry. Expanding the list uses no further calls. The host starts review with the selected venue, followed by the highest ranked remaining choices up to three in total. The server verifies membership, revision, expiry, eligibility and costs, then updates the public slate and private quotes atomically. It uses the existing evidence within its validity window. It does not contact providers again when review begins. Guest and host screens reject stale quote ordering.

Venue facts inherit the listing identity, outing day and currency. OpenStreetMap identifies the venue, the site host identifies supplementary evidence, and the timestamp is the listing check time. These are visit-level references. Exact source pages and separate timestamps per field remain open. Firm caps still require complete, reliable coverage including travel home. Sample dishes, listed rates, optional hire and uncorroborated admission do not establish a personal total.

A dated screening requires a matched cinema and matching event location, start and end. The planner checks arrival, last entry, closing and return time. The host can change the first venue’s screening before review. Other slate entries retain their first feasible showing. Generic listings still use a suggested one-hour visit. A building listing cannot establish a film programme or a booking.

## Verification

| Scenario | Observed outcome | Evidence |
| --- | --- | --- |
| Full repository checks | Formatting, strict types, 184 tests and production build passed | `npm run check` |
| Ten eligible museums | The baseline fixture returned two. The revised search returned ten unique options in the same order after reversing provider input. A separate Convex test published three plus seven, chose number eight, rejected stale quote order and kept both private totals through unanimous confirmation. | [Planning fixtures](../../../tests/planning.test.ts) |
| Admission and meals | Free admission survives confirmation. Dish ranges, inclusive meals and optional equipment have distinct units. Unverified or conflicting amounts cannot establish a firm fit. | [Context](../../../tests/venue-context.test.ts) and [website fixtures](../../../tests/site.test.ts) |
| Cinema | A 125-minute film at 6 PM misses an 8 PM deadline. A 5:45 PM show also fails with a 20-minute trip home. The earlier show survives. Invalid slot indices fail on the server. | [Planning fixtures](../../../tests/planning.test.ts) |
| Phone and desktop | Touch, keyboard, reduced motion, sparse options, blocked photos, blocked maps and screening selection passed at 320, 390 and 1280 px where applicable. | `python scripts/check-discovery.py` and `python scripts/check-reveal.py` |
| Slow refresh and retry | Both Explore widths, partial replies, interrupted draft recovery, voting retries, private costs and RSVP passed using a local production build and synthetic HTTP and subscription responses. | `python scripts/check-loading.py` |
| Map | The live style run produced zero pins. A synthetic GeoJSON layer let Chromium exercise MapLibre pins, switching views, a throttled connection, private costs, multiple stops and failure recovery. | `HUDDLE_MAP_FIXTURE=1 python scripts/check-map.py` |

The system Chromium launcher lacked its binary. The checks used temporary Chromium 158 and the Next development server with webpack, a loopback address and a local workaround for restricted network-interface enumeration. No workaround ships in the app.

## Screens

[Desktop comparison](compare-1280.png) places an inclusive meal beside sample dishes and a beach with proposed hours. [Mobile menu](menu-390.png) distinguishes per-dish examples from a full bill. [Sparse beach](sparse-390.png) prioritises proposed hours and access checks. [Screening](screening-320.png) offers only supported times. [Missing image and map](fallback.png) keeps the selection and list available. [Confirmation](plan390.png) preserves free admission and a reminder to check exhibition charges.

## Remaining live checks

Run the [two-browser matrix](../verification.md) against a configured development deployment. Native subscriptions, actual map tiles, provider freshness, multi-city coverage, physical devices and live quotas remain unverified. No new photo vendor was chosen. The bundled attributed Lekki image is the only approved photo. Other venues use text or artwork until branch identity, licence, attribution and storage rights can be verified. Research uses deterministic rules and the current adapters. Open-ended Sol research, broad event coverage and automated photography sourcing remain open.
