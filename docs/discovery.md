# Live outing discovery

Huddle searches when a group requests an outing. There are no venue seeds, venue tables, saved provider responses or cross-room result caches. A provider outage yields a coverage gap. Participants can retry or change the area.

## Dated rooms

Use synthetic participants and public points in development. Choose a city, country and date. The country sets the currency for everyone’s budget. Each person enters local availability, a total budget or flexible spending, and an activity. Travel permission is optional. Checking everyone’s journey requires permission from everyone. Public venue suggestions can proceed without it under [D02](decisions.md#d02--lead-with-one-recommendation). Close entry and wait for the ready count before the host chooses **Find a plan**.

The [room job](../convex/planning.ts) binds the destination, round, active roster and private reply revisions together. The [planner](../src/server/itineraries.ts) checks for changes before routing each leg. Editing and confirming a reply cancels pending work and removes previous results in a batch. The server checks again when releasing the result. The shared snapshot holds only public option summaries, a possible missing-cost warning and expiry for up to 15 minutes. Private replies persist separately. No provider payload or route is saved.

### Explore places

In a dated waiting room, hosts and guests can open **Explore places** below the reply controls before or after replying. Back to room leaves the confirmed reply unchanged. Browse uses only the outing destination, date and explicit shared idea. It never asks for private interests, origins or travel permission. The group planner runs separately. Saves and suggestions do not change ranking or count as votes.

- Open rooms look for a mix of restaurants, parks, cinemas, museums and cafés within 5 km. A recognised idea selects its category within 10 km. Try “Beach day”, “Bowling”, “Arcade”, “Gallery”, “Water park”, “Theme park”, “Zoo”, “Aquarium”, “Mini golf”, “Escape room” or “Mall”. Use “Beach at” followed by the exact listing name for a specific beach. These are explicit phrases, with aliases in [the parser](../src/server/proposal.ts). A title on the open path stays a title.
- [Browse](../src/server/browse.ts) checks at most nine details and returns at most six public cards. It uses Geoapify and optional Firecrawl checks in Convex. Hours are local to the outing and clipped to the proposed activity window. Missing hours can leave an unverified lead for browsing only. Missing prices cannot pass a firm limit. Transport and feasibility checks happen during matching.
- Cards lead with [what friends can do at the venue](../src/venue-copy.ts). A few Lagos galleries have descriptions keyed to both name and location. Other listings use recognised public tags or an activity suggestion. Never infer amenities from a name. Price and hours stay in the details, with a short notice on the card for a known charge or unknown cost. Review plan explains why a match works.
- [Sol](../src/server/solVenue.ts) writes short descriptions in one Cloudflare call per fresh batch when credentials and time permit. The model sees only prewritten activity suggestions or public venue briefs. It receives no raw provider text, coordinates, personal answers, room messages, prices or ranking decisions. Each line must stay within the brief’s vocabulary plus conversational words. Rejected or unavailable wording falls back to the source suggestion. The app supplies times, costs and reasons separately.
- Each round has a short-lived list. Checks expire after 15 minutes. Private saves and anonymous suggestions keep only the public name, activity, venue point and OpenStreetMap link. A save belongs to a verified member in one round. The Room tab publishes suggestions on 15-second boundaries, without author or submission time. Small groups may still infer who suggested a place.
- Development allows eight fresh browse runs per UTC day across rooms with a 15-second cooldown and one minute between attempts per room. Empty results, provider outages and missing keys never substitute sample venues. Reopen Saved or Room for previously kept links. The board closes during matching, on a frozen roster or while results are displayed.

Run `python scripts/check-explore.py` with a fresh anonymous local Convex on port 3210 and a production Next build on port 3101. The script creates a synthetic room and appends sample cards to its local round. Never run it against hosted data.

### Group matching

After entry closes and confirmed replies are ready, the host can choose **Find a plan**. The existing shortlist checks all legs including the trip home, rejects missing evidence for firm limits, then ranks the remaining options. Only a verified first result can be Best Match. Proposals carry explicit coverage warnings. The host may choose a later result from the same search. Review freezes up to three places and their matching private costs together. See the [design rationale](https://github.com/DammyCodes-all/huddle/tree/a8a9fbb89666420b9ce24f87d5ce1f43a8735062/docs/handoff), [verification report and screenshots](https://github.com/DammyCodes-all/huddle/tree/a8a9fbb89666420b9ce24f87d5ce1f43a8735062/docs/handoff/review) and [venue comparison rules](design.md#comparing-venues).

When exactly two distinct choices have equivalent cost coverage and at least four replies, a shorter maximum round trip can support an explanation. The server also checks whether the average increases. Only a fixed comparison label travels with the first choice in the ordinary 15-second batch. Other cases use a factual schedule or cost explanation. Personal times, limits, scores and rejection reasons stay out of the shared result.

An empty result can mean a coverage gap or no feasible plan. The room gives the same explanation for both. Only the host can retry after the cooldown, and members can review their own replies while edits remain open. Changing a confirmed reply invalidates the earlier result.

### Server-side search diagnostics

The latest search stores a compact diagnostic on its server-only [search record](../convex/schema.ts): a coarse reason (`configuration`, `invalid_input`, `consent`, `firm_need`, `provider`, `no_candidates`, `no_feasible_plan`, `cancelled`, `timeout`, `error` or `found`), optional detail, stage, provider and research outcome, and aggregate counts for searches, details, leads, rejections, candidates, route comparisons and options. Worker exceptions and the two-minute deadline fallback record `error` / `worker_exception` and `timeout` / `deadline`. The [worker](../convex/planWorker.ts) logs only the search ID and coarse reason/detail.

Diagnostics never contain answers, origins, routes, prices, venue names, revision values, provider payloads or secrets. They are not part of shared snapshots, progress, room queries or the user interface; the generic “No match yet” message remains unchanged. Inspect a room’s latest search on the development deployment:

```sh
npx convex run planning:diagnose '{"roomId":"<room id>"}'
npx convex data searches
```

Use synthetic rooms and treat search records as server-only. The shared snapshot still exposes only approved public options or the generic gap.

### Specific proposals · D12

**Plan something for us** uses the title only for display. Existing rooms use this behaviour too. **I have something in mind** also uses the title to narrow the search. Changing that proposal invalidates any search in progress.

The [proposal parser](../src/server/proposal.ts) recognises a short list of activities. A picnic looks for parks, a movie for cinemas, coffee for cafés and a meal for restaurants. Museum visits search museums. An activity followed by “at” and a venue name requires both to match. For example, “Dinner at Terra Kulture” requires a restaurant listed as “Terra Kulture”. Other text is treated as one complete venue name. Comparison ignores case, repeated spaces and equivalent Unicode composition. Qualifiers stay in the name, so “Picnic by the lagoon” does not match an arbitrary park.

Meal and movie-night labels use provisional local time windows. Breakfast runs 06:00–11:00, brunch 10:00–14:00, lunch 12:00–16:00, dinner 17:00–midnight and movie night 18:00–midnight. The whole visit must fit inside that window, venue hours and everyone’s private availability, including time for the journey home. Usual price, route and accessibility checks still apply.

Venue names are matched locally against nearby public listings. A name alone can search the five original categories within the existing six-search limit. The planner never sends the typed title as a provider query. It may use a matching public listing’s name for its usual website checks. A missing listing, unsupported phrase or infeasible proposal gives the same generic coverage gap. This search cannot establish whether a specific film is showing or a venue allows picnics. [Planner tests](../tests/planning.test.ts) simulate listings and travel.

### Search and itinerary checks

- New outings use one place. The planner still supports older rooms with up to three stops. Single-place room searches distribute lookups across up to six category queries starting within 5 km. For eight or more valid first-page leads, sample the next page across the remaining detail budget. Sparse searches can widen to 10 km. In open discovery, additional categories must come from participant requests. Compare up to ten details for single-place room searches and nine for legacy itineraries against the lead’s name, country and location within 25 metres. Only a single clear opening interval qualifies. An explicit closure or shorter special window takes priority. Unsupported holiday rules and clock changes block the option.
- The [planner](../src/server/itineraries.ts) checks outbound, intermediate and return legs with Geoapify and OpenRouteService. It uses the slower time and longer distance for each directed leg. It reuses identical legs within a search. It tries shorter itineraries when necessary and shows only the highest ranked order for a set of venues. Large groups can reach the request limit before every order is compared.
- The [website checker](../src/server/venueSite.ts) checks available Firecrawl credits, then requests public HTTPS pages attached to leads. If a listing lacks a usable page, a bounded web search can look for hours or a menu. Only the venue name, locality and country from the public listing enter a search. Scrapes send public URLs and settings. It accepts structured JSON-LD from a matching page and venue name within 50 metres. Website hours can narrow a mapped window. Only matching currency and charge on both a general-admission offer and the map can establish paid entry. An explicit unconditional free park or museum listing qualifies unless site evidence conflicts.
- A menu example does not establish a meal total. Report wheelchair access only when both sources agree it exists. Unverified written firm needs still prevent publication. A listing can omit restrictions, ticket availability or last entry. Check individual needs and mandatory charges before real use.

### Website evidence

The [HTML reader](../src/server/venueText.ts) extracts labelled facts from visible English text, headings and table rows alongside structured offers. It skips images, PDF links, scripts, hidden text and struck-out prices. The [site checker](../src/server/venueSite.ts) can follow up to two relevant same-origin links for menus, tickets, hours or access within the three-scrape allowance. It never sends website prose to Sol. Missing or unsupported details stay unknown.

For plain pages, match the venue name and geographic metadata within 50 metres. Search results also need a canonical URL on the same origin. A direct map link can instead match the name and one address with the same house number, street and locality. A name or search snippet alone is insufficient. Supported weekday schedules and dated exceptions narrow visit windows. Supported dated sessions use their actual duration. Flexible visits can start on arrival and share any positive number of available minutes up to venue closing hours and everyone’s return deadline. Last entry limits the start time of a visit, including after travel, but does not shorten the venue’s closing time. Office hours are separate from visitor hours.

An individual dish or ordinary set menu price is an example. A clearly stated per-person package including tax and service or fees can support a plan for that specific meal. Additional charges and conflicting prices block firm-cap approval. Step-free entrances and accessible toilets are separate observations. They cannot establish a complete accessible route. The planner exposes typed facts and missing evidence to discovery tools and shows relevant findings with a visit. The server checks routes, prices and firm restrictions before release.

On 27 December 2026 a temporary internal development check used one live Firecrawl scrape of [Freedom Park Lagos](https://freedomparklagos.com/visit.php) for Tuesday 5 January 2027. With the public venue name and address supplied, the reader returned 11:00–22:00 and ₦1,000 adult admission. This checked extraction only. The probe was removed. [Simulated tests](../tests/site.test.ts) cover HTML menus, accessibility, closure dates, mismatches, last entry after travel and extra fees. Live coverage of those other facts remains unverified.

### Mastra discovery tools

Set `HUDDLE_RESEARCH_AGENT=on` in Convex to let Sol choose a follow-up when the initial pool cannot fill the requested schedule within known limits. Enabled in hosted development only. Leave it unset or set it to `off` for the rule-based search.

The [discovery agent](../src/server/researchAgent.ts) can inspect nearby leads (`inspectNearby`), expand a radius (`searchWider`), sample page two (`nextPage`), try another requested group (`searchByCategory`) or check the lead closest to a candidate (`verifyVenue`). The [server](../src/server/itineraries.ts) compares opening windows, combined cost and proximity (`compareCandidates`). A terminal `checkFeasibility` runs the same private routing and ranking checks as the rule-based planner. A submitted pool can still return a shorter plan or no plan.

Cloudflare receives anonymous group numbers, page yields, coarse distance bands, local opening windows, evidence flags, remaining limits and prior tool choices. Each candidate carries a group cost signal for a single visit including travel home. A known charge exceeding any cap gives `overBudget`. Unverified admission or travel under a firm cap gives `unverified`. Verified costs within all caps give `fits`. With no firm cap the signal is `flexible`. A single visit fitting does not establish that a whole outing fits. The server recomputes the combined charges including intermediate rides. Metered estimates cannot satisfy a firm cap.

Private conversation can extract a person's own budget for confirmation. Discovery receives no individual amount, reply, identity, venue text, exact coordinates or private route. The server checks the revision before acting, rejects repeated moves on a group and shares provider limits with fallback. The group sees only approved summaries.

Allow up to three model requests with 96 output tokens each, a 5.5-second request timeout and an 18-second window to start new actions. An in-flight provider call may run longer. On failure or incomplete coverage, continue with the remaining rule-based work.

Run `npx convex run benchmark:research '{}'` against development to compare live Cloudflare decisions with a nearby-first rule using simulated provider results. Both solved all four cases in three consecutive runs after filtering unavailable moves. The covered case skipped inference. The other cases took 0.59–2.51 seconds with the agent, including one two-step search. This tests tool selection only. Compare real outing coverage, latency and credit usage before enabling it more widely.

### Live agent comparison

On 26 December 2026, a temporary internal Convex development action called `discover` twice per city at commit `4b5c6e1`. Both synthetic participants walked from the same public centre, had flexible budgets and requested two restaurant stops between 08:00 and 22:00 local time on Tuesday 5 January 2027. The agent ran first in Lagos and New York. Each run used fresh live requests. Firecrawl was disabled to isolate listing discovery. This exercised the planner and return routing outside the room scheduler and UI.

Options count distinct itineraries. Stops gives the longest itinerary. Seconds include provider calls and pacing. Request counts show category searches, detail lookups, directions across both providers and Cloudflare calls, in that order. These are HTTP requests, not billed credits.

| City | Mode | Options | Stops | Seconds | Search / detail / route / model |
| --- | --- | ---: | ---: | ---: | ---: |
| Tokyo | Rules | 0 | 0 | 7.36 | 2 / 8 / 0 / 0 |
| Tokyo | Agent enabled | 0 | 0 | 10.44 | 2 / 9 / 0 / 2 |
| Lagos | Rules | 1 | 1 | 6.97 | 2 / 7 / 4 / 0 |
| Lagos | Agent enabled | 2 | 1 | 13.00 | 2 / 9 / 12 / 2 |
| London | Rules | 2 | 2 | 15.04 | 2 / 8 / 24 / 0 |
| London | Agent enabled | 1 | 2 | 10.21 | 1 / 6 / 12 / 1 |
| New York | Rules | 0 | 0 | 7.78 | 2 / 8 / 0 / 0 |
| New York | Agent enabled | 0 | 0 | 10.62 | 2 / 9 / 0 / 2 |
| Bath | Rules | 1 | 1 | 9.74 | 2 / 8 / 4 / 0 |
| Bath | Agent enabled | 1 | 1 | 11.29 | 2 / 9 / 4 / 2 |

Both modes returned options in three cities, four options total and a full two-stop itinerary only in London. No option had complete pricing. With the agent, the five runs took 55.55 seconds and 88 requests, including nine model calls. Rules took 46.89 seconds and 81 requests. London saved a search and twelve direction calls but returned one fewer option. Lagos gained one shorter option. No HTTP errors were observed. This single paired sample cannot establish typical latency or a general model advantage.

The initial planner stopped asking the model once enough public listings had hours. In Lagos the agent reached that threshold but the planner could only recommend one stop at a time. Tokyo, New York and Bath exhausted all nine detail checks. Each trial had only one activity group, so the agent could choose the order of two actions but could not change the query or request another page. This motivated testing pagination and richer candidate evidence.

A separate diagnostic compared the first ten results at 5 km and 10 km with the next page at 5 km. It checked public listing identity and a one-hour window between 08:00 and 22:00, without pricing or routing. Positions count accepted leads after filtering and deduplication. The extra detail requests were confined to the development probe. Room limits stayed unchanged.

| City | First page | New leads at 10 km | New leads on page two at 5 km | Usable positions across the two 5 km pages |
| --- | ---: | ---: | ---: | --- |
| New York | 10 | 0 | 10 | 12 and 18 |
| Tokyo | 9 | 0 | 10 | None |
| Lagos | 3 | 7 | 0 | None |

The two New York leads warrant route checks before recommending a plan. For the next experiment, compare pagination in dense results with widening in sparse results under the same detail budget. Test this rule directly against an agent with access to the same moves and public evidence.

### Expanded tool comparison

The 26 December development rerun used the same two-person restaurant scenario and fresh live listing and routing requests. The temporary internal probe counted provider calls and tool names. Firecrawl stayed off. Both modes gained pagination and combined cost and schedule screening. The first attempt spent all remaining detail checks on page two and London lost a stop. The revised search checks up to two more first-page leads when it can reserve three checks for the next page. It samples the middle of each remaining segment. Lagos used the sparse branch throughout, so its original expanded-tool measurement is retained.

| City | Longest plan, rules / agent | Seconds, rules / agent | Model calls | Selected tools |
| --- | ---: | ---: | ---: | --- |
| New York | 2 / 2 | 11.08 / 13.90 | 3 | nextPage, compareCandidates, checkFeasibility |
| Lagos | 1 / 1 | 10.82 / 13.63 | 3 | searchWider, inspectNearby, compareCandidates |
| Tokyo | 0 / 0 | 7.78 / 9.70 | 1 | nextPage |
| London | 2 / 2 | 8.95 / 10.62 | 3 | nextPage, compareCandidates, checkFeasibility |
| Bath | 1 / 1 | 8.83 / 11.58 | 1 | nextPage |

Selecting `nextPage` first checks the nearby reserve. London needed only six details and no additional search. New York required page two. Both modes returned five options across four cities, with nine searches, 42 details and 40 direction calls each. The agent added 11 model calls. Combined elapsed time was 59.43 seconds with the agent and 47.47 seconds for rules. Keep the agent opt-in. These single runs used flexible budgets and do not establish meal prices. [Simulated cases](../tests/agent.test.ts) cover firm caps and information sent to the model.

### Costs and limits

A participant can choose unpaid walking or wheelchair travel. For driving, confirm a flat fare or a guaranteed all-inclusive maximum per ride. Otherwise enter a starting charge and a distance or time rate for a private estimate. The [metered estimate](../src/server/travel.ts) rounds each leg up in local minor units. Only guaranteed charges count toward a firm cap. A participant-supplied maximum must cover every ride, including home. Estimates use the longer distance and slower time per leg. No live taxi prices are available from the routing APIs. The private cost view marks any missing activity or travel total unknown.

[Convex](../convex/planning.ts) stores only derived cost summaries with the current search for up to 15 minutes. The private endpoint requires the session, current revision, round and matching expiry. It returns only the caller’s figures. The shared subscription cannot request costs. A reply edit invalidates the figures immediately.

The owner confirmed Geoapify Free with paid billing disabled. Eight runs per UTC day share a two-minute cooldown, including at midnight. Each run permits six category requests, nine detail requests, 32 directed requests per routing service and up to one web search plus three basic scrapes with one credit held in reserve. A linked menu uses the same scrape budget. These limits cover dated rooms. Separate development probes and other consumers can also use the accounts.

### Phase 3.2 verification on 27 December 2026

- **Dinner and travel.** The [six-person Lagos test](../tests/site.test.ts) used simulated menu, map and routing responses. The most constrained diner had ₦10,000 and a guaranteed maximum of ₦1,500 per ride. A ₦7,000 all-in set meal passed and ₦8,000 failed. A sample dish, an extra fee, an expired offer or an unconfirmed metered fare cannot clear a firm cap.
- **Hosted room.** Two synthetic participants used public London points and flexible budgets. The room returned two museum options. The participant with a £17 maximum per ride saw £34 for travel including home. The other received a time-and-distance estimate. The shared response contained neither private breakdown. These inputs were test amounts, not live taxi quotes. [TfL](https://tfl.gov.uk/modes/taxis-and-minicabs/taxi-fares) publishes variable fares. A range or minimum cannot guarantee the fare for an individual trip.
- **Public HTML.** On the [British Museum visit page](https://www.britishmuseum.org/visit), the text reader recovered 10:00–17:00, 16:45 last admission and free entry for 5 January 2027. It rejected 25 December under the 24–26 December closure. It detected accessible toilets on the [access page](https://www.britishmuseum.org/visit/accessibility-museum). These are extraction checks on actual pages, separate from automatic venue matching. [Ikoyi](https://ikoyilondon.com/) lists different menus and a possible supplementary charge. [Dishoom Covent Garden](https://www.dishoom.com/menu/covent-garden-all-day/) mentions an optional service charge. Neither yielded a verified all-in per-person package in the text check. No PDFs or images were parsed.
- **Access.** Wheelchair travel requires corroborated wheelchair access and an explicitly listed step-free entrance. Each [leg](../src/server/live.ts) requires an OpenRouteService wheelchair route avoiding steps, with 25 m snapping, a maximum 6% incline, 3 cm kerb and 1 m minimum width. Geoapify walking time is a time comparison only. A provider warning or missing direction prevents selection. A wheelchair profile cannot establish live lift availability. Firm free-text requirements still block approval until independently verified.
- **Remaining evidence.** London, New York and Paris public-point trials did not yield acceptable wheelchair round trips. OpenRouteService reported missing road access restrictions in London, including with stricter routing. Positive route coverage and a real complete restaurant bill still need verification. Live pricing coverage varies by venue and no routing service supplies a binding taxi quote. Retain the unknown outcome when any required evidence is missing.

### Development results

- In hosted Convex development, a synthetic London room produced a three-stop museum plan. A Lagos restaurant search for Sunday found no verified option. Two of six sampled leads supplied hours and both excluded Sunday. A weekday run produced two stops. Different participants received the expected metered estimate and flat fare total, including their ride home. Neither figure appeared in the shared response.
- The Tokyo restaurant search returned a coverage gap. Six sampled listings lacked both hours and website links. This is a local sample and says nothing about the rest of Tokyo.
- [Automated tests](../tests/site.test.ts) exercise simulated provider responses for Lagos, London, Accra, New York and Tokyo. They cover currency precision, conflicting evidence, closures, menus, access and the credit ceiling. [Room tests](../tests/planning.test.ts) cover private cost isolation, cancellation and shorter itineraries. Real structured website coverage remains unproven across these cities.

### Web research benchmark

Use the internal [research action](../convex/discovery.ts) on a development backend with public city centres only. It inspects up to four live restaurant or activity leads and returns aggregate counts. It does not load a room or plan a private journey.

```sh
npx convex run discovery:research '{"city":"Tokyo","country":"JP","lat":35.6895,"lon":139.69171,"zone":"Asia/Tokyo","activity":"restaurant","day":"2027-01-05"}'
```

The initial hosted run on 26 December 2026 tested restaurants for Tuesday 5 January 2027. Each city returned a successful Firecrawl Search response. The scrape column counts HTTP successes and the hours column counts usable windows from either source. These are samples from the first search implementation, before following linked menus.

| City | Leads | Checked | Pages fetched | Usable hours |
| --- | ---: | ---: | ---: | ---: |
| Tokyo | 9 | 4 | 0 | 0 |
| Lagos | 10 | 4 | 1 | 2 |
| London | 10 | 4 | 3 | 1 |
| Accra | 8 | 4 | 1 | 1 |
| New York | 9 | 4 | 1 | 1 |

All five hours came from listing data. No website supplied qualifying hours, menu prices or accessibility facts in this run. Search snippets cannot verify a claim. A newly found page must match a single venue’s name and coordinates and declare its own site origin. The current checker follows relevant same-origin HTML links within the shared scrape allowance. It treats a named menu item as an example only. [Tests](../tests/site.test.ts) cover mismatches, pricing and the credit ceiling. PDF and image parsing remain disabled.

[Firecrawl search pricing](https://docs.firecrawl.dev/features/search) lists two credits for up to ten standard web results. Huddle requests five without automatic scraping. A search requires enough reported credits for the search, a basic scrape and one spare credit. Quota and authorization failures stop further Firecrawl requests. These are call limits, not a billing guarantee. Check dashboard usage for different provider rates and simultaneous activity.

## Development scope

The [internal actions](../convex/discovery.ts) use public test locations. They do not read room data, publish recommendations or change the existing Lagos reply form. Keep real participant origins out of these probes.

1. Resolve an explicitly entered city and country. Use the best match and allow edits. Each result has coordinates, a time zone and a currency determined by the country. Show it before collecting budgets.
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

Dated rooms check travel consent and the final revision separately from these public probes. A provider response or page match alone must never bypass those checks.

## Verification review on 26 December 2026

These public sources test the assumptions behind [the planner](../src/server/itineraries.ts). They do not supply defaults or a list of venues.

- [Freedom Park Lagos](https://freedomparklagos.com/visit.php) separates daily park hours of 11 am–10 pm from office hours. Adult entry is ₦1,000. The ₦3,500 adult guided tour and ₦2,000 skatepark rate are separate listings. A single price from the page cannot establish the cost of every activity.
- [British Museum admission](https://www.britishmuseum.org/visit) is free for general entry. The museum closes 24–26 December and lists no late opening on 1 January or 26 March 2027. Last entry is normally 16:45 and 20:15 on late Fridays. A visit can fail even when the stated closing time allows it. [Tests](../tests/planning.test.ts) cover explicit closures and shortened hours when supplied. Missing exceptions and last-entry restrictions still require separate confirmation.
- The [museum’s menu](https://www.britishmuseum.org/visit/food-and-drink) links to a [November 2026 PDF](https://www.britishmuseum.org/sites/default/files/2026-11/British%20Museum%20Pizzeria%20Menu%20November%202026.pdf) listing a £15 Margherita and £16 Zucca. A dish price cannot establish the total bill or confirm allergen safety.
- [Access guidance](https://www.britishmuseum.org/visit/accessibility-museum) specifies a step-free route via lifts at Great Russell Street. That leaves lift availability, the approach and individual galleries to check. Firm access requirements still block automated suggestions.
- The hosted OpenRouteService directions response returned HTTP 200 with a 2,000-request limit. Firecrawl reported available credits. Geoapify’s published free tier still listed 3,000 daily credits and five requests per second. At eight runs the room planner permits up to 256 directions requests per provider and 120 Geoapify search/detail requests per UTC day. Calls may cost multiple credits. Monitor shared usage before rollout.
- No live driving fare was verified. The planner rejects unknown fares under a firm cap. Conditional charges and access restrictions now prevent unsupported free-entry or access claims.

### Onboarding city lookup

Type a country name or two-letter code and submit a city. The browser resolves the country locally using the supported currency map and English region names. Outing cities and public starting areas use the best match automatically after submission. Enter a region after a comma to narrow the search. Travel consent remains separate. The Next.js city endpoint uses Open-Meteo independently of Convex.

In managed previews behind an outbound proxy, run Node 24 with `--use-env-proxy --use-system-ca` and provide the environment's approved HTTPS proxy configuration at startup. Keep machine-specific values out of Git. A successful shell request does not establish connectivity for the Next.js process. Verify the running app with Badagry, Nigeria and check Africa/Lagos and NGN. The local browser test used live geocoding without creating a room.
