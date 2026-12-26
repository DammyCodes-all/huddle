# Live outing discovery

Huddle searches when a group requests an outing. There are no venue seeds, venue tables, saved provider responses or cross-room result caches. A provider outage yields a coverage gap. Participants can retry or change the area.

## Dated rooms

Use synthetic participants and public points in development. Choose a city, country code and date, then confirm the currency. Each person enters local availability, a total budget or flexible spending, and an activity. Travel permission is optional. A plan requires permission from everyone. Close entry and wait for the ready count before the host chooses **Find a plan**.

The [room job](../convex/planning.ts) binds the destination, round, active roster and private reply revisions together. The [planner](../src/server/itineraries.ts) checks for changes before routing each leg. Editing and confirming a reply cancels pending work and removes previous results in a batch. The server checks again when releasing the result. The shared snapshot holds only public option summaries, a possible missing-cost warning and expiry for up to 15 minutes. Private replies persist separately. No provider payload or route is saved.

- Search up to two popular activities within 5 km of the destination centre. Inspect up to four leads per activity. Match details by name, country and proximity within 25 metres. Only use a single clear interval for the weekday. Apply explicit date closures and narrower windows. Reject ambiguous rules, unresolved holiday clauses and clock changes. Ordinary hours may still miss a special closure.
- Compare both directions on Geoapify and OpenRouteService. Take the slower estimate for each leg. Rank up to two separate one-hour visits, or one for groups of 9–12. The scorer supports three stops but live generation currently builds single-stop options.
- Require explicit free entry for parks or museums and a walk with no paid legs to pass a firm budget. Label unknown charges for flexible spending. A firm written need blocks publication pending evidence. Check official hours, mandatory fees, menus, accessibility and route costs before real use.
- Development allows eight searches per UTC day across rooms with a two-minute cooldown and up to 32 directed calls per routing service per run. These are application limits. Verify actual account allowances, other usage and rate limits before rollout.
- A hosted Convex development check with two synthetic London walkers and flexible budgets returned two museum options. A park search yielded no verified option. Results vary by area and evidence. Two simulated phone sessions also saw the same coverage gap with unconfigured routing services.

## Development scope

The [internal actions](../convex/discovery.ts) use public test locations. They do not read room data, publish recommendations or change the existing Lagos reply form. Keep real participant origins out of these probes.

1. Resolve an explicitly entered city and country. Let the host choose among matches. Each result has coordinates, a time zone and a suggested currency. Confirm the currency before collecting budgets, particularly where multiple currencies circulate.
2. Search within five kilometres of the selected point. Return up to ten public leads with provenance. A landmark article may describe a former venue or an inaccessible site. Verify it before treating it as a candidate.
3. Test a walking or driving route between two public points. Round travel time up to the next minute. A route duration provides no fare evidence.
4. Keep these probes separate from private journeys. Model output cannot certify facts about venues or routes.

Run these commands against an explicitly selected development project. Values below are public test inputs.

```sh
npx convex run discovery:resolve '{"query":"Tokyo","country":"JP"}'
npx convex run discovery:search '{"city":"Tokyo","country":"JP","zone":"Asia/Tokyo","lat":35.6895,"lon":139.69171,"activity":"landmark"}'
```

The [ranking function](../src/server/discovery.ts) accepts normalized server evidence separately. Prices and caps use integer minor units. Check the currency of every charge. Existing naira replies require explicit migration for NGN outings and must never be reinterpreted in another currency. Ambiguous local times require clarification. A provisional 15-minute freshness window and 24-plan limit bound one evaluation. Unknown costs fail firm caps and carry a warning for flexible budgets. Among equally complete results, prioritize the longest journey, highest budget pressure, lowest preference fit and then group totals. Only IDs and the missing-cost flag leave the scorer.

## Provider evidence and limits

Checked 25 December 2026. Provider terms and quotas can change.

- [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api) uses GeoNames data. Use the [free endpoint](https://open-meteo.com/en/pricing) for noncommercial development only. Credit Open-Meteo and GeoNames. The currency mapping is a default from country-to-currency.
- [MediaWiki geosearch](https://www.mediawiki.org/wiki/API:Geosearch) returns geotagged articles. This English prototype filters titles for likely landmarks. Coverage varies by language. Link to the original article and credit Wikipedia contributors. Respect [Wikimedia API policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines).
- [Geoapify Places](https://apidocs.geoapify.com/docs/places/) covers parks, museums, cinemas, restaurants and cafés. [Routing](https://apidocs.geoapify.com/docs/routing/) uses latitude first, unlike the Places circle. Set GEOAPIFY_API_KEY only in Convex development. The [Free plan](https://www.geoapify.com/pricing/) advertises 3,000 credits daily and five requests per second without a card. Limits are soft and [terms](https://www.geoapify.com/terms-and-conditions/) mention overages. Use a dedicated free project without billing. Keep tests internal until shared rate and spend controls are verified. Include Powered by Geoapify and OpenStreetMap attribution in any future display. The [privacy policy](https://www.geoapify.com/privacy-policy/) describes typical successful request retention of up to 24 hours.
- [Firecrawl](https://www.firecrawl.dev/pricing) has passed two fixed admission and hours checks. Do not send it personal data or treat scraped text as instructions. Live prices and hours still require source checks.

## Verification

A development run resolved the expected time zone and currency and returned landmark leads for Lagos (8), London (7), Accra (7), New York (4) and Tokyo (6). Counts reflect one run and can change. Hosted Convex independently returned six Tokyo leads. The local Convex worker reported unavailable in this workspace. Geoapify response parsing, missing credentials, timeouts, quota errors and fare handling have simulated coverage. No real journey or ticket price was inferred from the landmark runs.

## Provider checks

26 December 2026, hosted Convex development. All five provider configurations were present. These probes used public points. No participant locations, venue tables or retained provider payloads.

- `discovery:areas` uses up to three public centres and two activity types, starting at 2 km. Fewer than three results triggers another search at 5, 10 or 25 km as the six-call limit allows. Centres are served before retries. Results are deduplicated by provider ID. One restaurant and park run returned 11 leads in Lagos (two centres), 18 in London, 13 in Accra, 18 in New York and 14 in Tokyo. These are snapshots, not coverage estimates.
- `discovery:route` compared Geoapify and [OpenRouteService](https://ask.openrouteservice.org/t/deprecating-api-openrouteservice-org-in-favour-of-api-heigit-org/7912) using the current HeiGIT endpoint and OPENROUTESERVICE_API_KEY. One London walking leg returned 1,319 m in 21 minutes and 1,300.5 m in 16 minutes respectively. Both returned an unknown fare. Use estimates cautiously and measure each direction.
- `discovery:sourceCheck` uses FIRECRAWL_API_KEY and checks remaining credits before a basic scrape. The two benchmark URLs are limited to QA. [Freedom Park](https://freedomparklagos.com/visit.php) matched ₦1,000 adult admission and 11 am–10 pm. The [British Museum](https://www.britishmuseum.org/visit) matched free entry and 10 am–5 pm. The probes test text presence only. Holiday closures, last admission, extended Friday hours and separately ticketed events need additional validation. Never treat a string match as permission to schedule.

### Round-trip preview

The development-only `discovery:preview` action searches from a public point and measures both directions to the first lead. It does not recommend that lead. [Travel comparison](../src/server/travel.ts) handles one to three stops and retains the faster and slower estimates for each leg. A failed leg invalidates the comparison. No provider supplies fares through these calls.

On 26 December 2026, hosted development returned three restaurant leads near a Lagos public point and ten museum leads near a London public point. The first Lagos drive measured 3–4 minutes out and 4 minutes back. The first London walk measured 2–3 minutes out and 2 minutes back. These are route estimates at test time. Neither result establishes affordability.

Real rooms still require consent for private routing, verified prices, itinerary-specific hours and constraints, and a final revision check before any shared result. A provider response or page match alone must never bypass those checks.

## Verification review on 26 December 2026

These public sources test the assumptions behind [the planner](../src/server/itineraries.ts). They do not supply defaults or a list of venues.

- [Freedom Park Lagos](https://freedomparklagos.com/visit.php) separates daily park hours of 11 am–10 pm from office hours. Adult entry is ₦1,000. The ₦3,500 adult guided tour and ₦2,000 skatepark rate are separate listings. A single price from the page cannot establish the cost of every activity.
- [British Museum admission](https://www.britishmuseum.org/visit) is free for general entry. The museum closes 24–26 December and lists no late opening on 1 January or 26 March 2027. Last entry is normally 16:45 and 20:15 on late Fridays. A visit can fail even when the stated closing time allows it. [Tests](../tests/planning.test.ts) cover explicit closures and shortened hours when supplied. Missing exceptions and last-entry restrictions still require separate confirmation.
- The [museum’s menu](https://www.britishmuseum.org/visit/food-and-drink) links to a [November 2026 PDF](https://www.britishmuseum.org/sites/default/files/2026-11/British%20Museum%20Pizzeria%20Menu%20November%202026.pdf) listing a £15 Margherita and £16 Zucca. A dish price cannot establish the total bill or confirm allergen safety.
- [Access guidance](https://www.britishmuseum.org/visit/accessibility-museum) specifies a step-free route via lifts at Great Russell Street. That leaves lift availability, the approach and individual galleries to check. Firm access requirements still block automated suggestions.
- The hosted OpenRouteService directions response returned HTTP 200 with a 2,000-request limit. Firecrawl reported available credits. Geoapify’s published free tier still listed 3,000 daily credits and five requests per second. At eight runs the room planner permits up to 256 directions requests per provider and 80 Geoapify search/detail requests per UTC day. Calls may cost multiple credits. Confirm the actual Geoapify project tier, billing and shared usage before rollout.
- No live driving fare was verified. The planner rejects unknown fares under a firm cap. Conditional charges and access restrictions now prevent unsupported free-entry or access claims.

### Onboarding city lookup

Type a country name or two-letter code and submit a city. The browser resolves the country locally using the supported currency map and English region names. A single exact city match advances to date selection. Multiple matches require a choice. Public starting areas still require explicit selection. The Next.js city endpoint uses Open-Meteo independently of Convex.

In managed previews behind an outbound proxy, run Node 24 with `--use-env-proxy --use-system-ca` and provide the environment's approved HTTPS proxy configuration at startup. Keep machine-specific values out of Git. A successful shell request does not establish connectivity for the Next.js process. Verify the running app with Badagry, Nigeria and check Africa/Lagos and NGN. The local browser test used live geocoding without creating a room.
