# Discovery decisions and engineering plan

Read [the worked examples and acceptance checks](discovery-details.md) alongside each numbered section. The examples cover everyday cases, missing evidence and failure recovery.

## Implementation order

### 1. Separate discovery depth from display count

The [planner](../../src/server/itineraries.ts) currently uses a limit of two for typical single-stop searches, one above eight participants and three for multi-stop requests. It can stop inspecting leads as soon as that target is covered. [Explore](../../src/server/browse.ts) is a separate path with up to six cards. A lead is neither an inspected venue nor a qualified option.

Research a broader, bounded pool before ranking. Deduplicate the same physical venue across sources using identity, name, branch and coordinates. Search requested interests fairly, including secondary preferences. Preserve explicit proposals. Widen within sensible distance and provider budgets when sparse. Stop on cancellation, stale revision, timeout or exhausted quota. Do not simply increase the first numeric limit.

**Initial reveal target** is up to three strong, distinct recommendations when supported. Lead with the best verified fit, then alternatives with genuine advantages such as affordability, a different activity or a shorter trip. A surprise must still fit the request. Show fewer when justified. Offer more results from the same search without repeating Sol, resetting replies or silently spending another full search quota.

[Convex publication](../../convex/planning.ts) currently rejects more than three options. Keep the broader pool separate from the active decision slate. Use stable option identifiers and bind any shortlist change to the current room revision. Recheck expiry, costs and eligibility before voting. Freeze the slate once review starts. Audit [decisions](../../convex/decisions.ts), [schema](../../convex/schema.ts), private cost indexing, ties, adjustments and the confirmed winner before changing result counts. Preserve expiry and avoid a permanent venue catalogue.

### 2. Make prices useful and honest

Current paid admission normally needs an explicit mapped fee and amount that matches website evidence. [Venue research](../../src/server/venueSite.ts) already checks public pages using Firecrawl. Inspect [text extraction](../../src/server/venueText.ts) before adding another provider. The confirmation ticket currently reads only admission. This loses set-meal information and can hide a free status represented separately in the planner.

Represent each cost with its meaning, amount or range, currency, unit, inclusions, required or optional status, applicable date, source reference, checked time and confidence. Keep the distinction between public venue facts and private trip totals.

| Evidence | What to show | Planning rule |
| --- | --- | --- |
| Verified, current and applicable | Exact price and unit, or Free for explicit zero | Only reliable covered amounts or guaranteed upper bounds may satisfy a firm cap. Check all required costs including the journey home. |
| Credible but incomplete | Labelled estimate or dated range with source and scope | Useful for rough comparison. Never turn a sample dish into an entire meal or an estimate into a guarantee. |
| Missing, stale or conflicting | A relevant next step such as checking the menu or ticket page | Keep unknown amounts distinct from zero. Never imply a complete total or a verified fit. |

Evaluate date-specific official venue, menu and ticket sources before relying on a second identical map price. Validate venue identity, branch, currency, fees and date. Separate evidence suitable for display from evidence strong enough for a hard budget. Document and test any change to the verification threshold. Show verified admission, meal, hire, session, package or group costs according to their units. Do not print “Entry unknown” as a universal fallback.

### 3. Obtain trustworthy venue photography

The current thumbnail and ticket paths recognise one local Nike Art Gallery photo. Most venues get a repeated illustration. Build a shared media resolver for list, map, details and confirmation. Evaluate place-provider photos, official venue media and appropriately licensed Wikimedia Commons assets. No vendor has been selected.

Match the actual branch using public IDs, location, name and source. Respect display rights, attribution, expiry and caching restrictions. Keep credentials server-side and validate any externally fetched URL. Never imply a generic or generated image depicts the actual property. Where confidence or rights are insufficient, use intentional activity artwork, a useful map detail or a compact text-led layout. Reserve media space, handle broken URLs and avoid blocking results on image downloads.

### 4. Rank for useful differences

Enforce hard constraints before ranking. Consider shared time, requested activities, reliable cost coverage, travel fairness where authorised, evidence quality and meaningful variety. Avoid near duplicates and penalising a sparse city purely for lacking photographs. Give a short factual reason for each recommendation. Never identify who supplied a constraint.

Maintain three distinct outcomes. A verified match meets the checks. A proposal can be reviewed with clearly stated gaps where no firm requirement is unresolved. An exploratory idea with an unresolved firm limit cannot enter a binding vote. Preserve the server-side guard. Known closures stay excluded. Missing hours alone can yield a proposed time from shared availability when no eligible listed-hours venue exists. Keep that warning through confirmation.

### 5. Verify and measure

Use [the test plan](verification.md). Record aggregate lead, detail, eligible, tentative, rejected and displayed counts, search time, provider calls and failure stage. Keep names, origins, personal budgets, raw answers and provider payloads out of diagnostics. Compare useful coverage against latency and quota before setting new limits.
