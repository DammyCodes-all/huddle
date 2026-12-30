# Discovery implementation examples

Use these cases with [the implementation order](discovery.md). All numbers below are synthetic examples. The [live observations](verification.md) are recorded separately.

## 1. Search beyond the first acceptable places

A host asks for a beach outing and food. A first page returns eight restaurants and two beaches. Inspecting the first two restaurants and stopping loses part of the request. Reserve some detail lookups for each relevant interest, then spend the remaining budget on missing evidence or promising alternatives. In a sparse area, widen within the destination constraints before giving up. Keep an exact venue request intact unless the group agrees to alternatives.

- **Before detailed research** · Resolve public place identities and deduplicate aliases. Group by branch and experience. Two ticket providers for one museum are evidence about one option. Two distinct screenings may be choices within it.
- **During research** · Check that the room revision is current before expensive calls. Prefer evidence that changes eligibility or meaningfully differentiates options. Track why work stopped. A provider timeout, exhausted request allowance and a known closure need different explanations.
- **On reveal** · Show up to three useful options, with one clear lead. Offer more when distinct choices remain. Reuse valid work within the current revision. Preserve the list position, active option and previous answers.
- **Before review** · If the host chooses a later result, validate its identity, current hours, price evidence and private costs again. Atomically bind the final slate to the revision. Never let option four inherit option one’s cost by array position. Late results must not reorder votes.

**Check** · With ten eligible places, ensure a fourth choice is reachable without replaying Sol. Change a reply while more results load. The stale results must not overwrite the new round. With a single credible place, display one useful option without filler. With none, explain what could change the outcome without naming a participant.

## 2. Explain what the money buys

| Evidence collected | Display decision | What the planner may infer |
| --- | --- | --- |
| A museum explicitly offers free general admission, but an exhibition costs £12 | “General admission free” and a separate exhibition price | Apply the charge only when the exhibition is part of the selected experience. A free visit can still incur transport. |
| A menu lists dishes at ₦4,000 and ₦7,500 | “Sample dishes ₦4,000–₦7,500” with the menu source | These two dishes establish neither typical spend nor an upper bound per person. |
| A lane costs ₦24,000 for up to six people | “₦24,000 per lane · up to 6” | Four equal shares would be ₦6,000 each only if that party size and sharing assumption are established. Seven people need a different calculation. |
| A ticket is ₦8,000 and a guaranteed return trip costs ₦3,000 in total | Show the public ticket price and the participant’s private ₦11,000 total separately | A ₦10,000 firm limit rules this out. Never reveal which person is over budget. |
| Two applicable sources disagree on the same ticket | Explain the conflict and offer the authoritative ticket link when validated | Keep the cost unresolved until the difference is explained. Do not silently choose the lower price. |

For estimates, record the date, sample scope, currency, unit and evidence supporting the range. Separate mandatory fees from optional extras. Recheck special dates, age bands, resident restrictions, per-person versus per-group terms and taxes before using an amount. A confirmed venue choice must not upgrade an estimate into a verified total.

**Check** · For every case, inspect the discovery card, expanded detail, review, private costs and final ticket. All surfaces must agree about the unit and level of certainty. A restaurant with a set meal must not revert to “Entry unknown” on confirmation.

## 3. Resolve images for the right place

Start with the public venue identity. Evaluate the provider’s linked photo, matching official pages and correctly attributed licensed public media. Use the strongest usable match. A search result with the same name in another city is insufficient. A chain’s headquarters photo cannot represent every branch. A poster for last year’s event cannot represent this year’s edition.

For each usable asset retain a source identifier, venue association, attribution and usage requirements, expiry where applicable, image dimensions and appropriate alt text. Store or proxy the asset only when allowed. Limit image sizes for list cards, defer secondary photos and avoid refetching on every map movement. Do not send participant coordinates or answers to image providers.

If a URL expires, refresh the permitted reference once or move to a fallback. Prefer a meaningful illustration, map or text composition over a misleading photo. A failed image must not hide a result, move the active selection or prevent voting.

**Check** · Test two similarly named venues, a mismatched branch, no licence evidence, an expired asset, failed attribution loading, portrait and landscape crops and a slow connection. Check that list, map and confirmation resolve the same identity. A rich photo must never boost a poor match above a suitable place.

## 4. Rank for a real choice

First remove known conflicts. Keep ideas with unresolved firm checks outside the binding slate. Separate partially checked proposals from verified matches. Then compare time fit, actual activity coverage, comparable costs, authorised travel fairness and evidence quality. Select additional options for what they add to the set. Keep ranking consistent for the same revision, including a stable tie-breaker.

Imagine five leads. A and B are duplicate listings for one beach. C is a different beach with a lower verified gate fee. D is a restaurant near the waterfront. E is closed that day. Merge A and B, remove E and consider the remaining three. For an open beach-or-food request, D adds variety. For an explicit beach-only proposal, proximity to the water alone does not qualify D.

Use “Lower listed admission” when that is all the evidence supports. Reserve an affordability claim for comparable coverage. Use “Shorter longest trip” only with authorised comparable route evidence. Avoid identifying someone by their budget, travel time, access need or dietary restriction. If no alternative earns a special label, use a plain description.

**Check** · Swap provider order and verify stable results. Compare two similar options and one distinct option. Remove travel permission and verify that journey comparisons disappear. Select a later option, refresh both browsers and ensure the group sees the same place and each person sees only their own costs.

## 5. Evaluate improvements against the baseline

Measure how many distinct leads were inspected, how many qualified, how many were returned as tentative proposals and how many were displayed. Track why providers were skipped or stopped and how long the first useful result took. Separate failures of coverage from failures of the interface. A blank card for a known zero price is a display bug. A missing price at every source is a coverage gap.

Compare like-for-like scenarios before and after changes, including the same date, location, constraints and provider budget where possible. Record when a different date or live result limits the comparison. A broader search is useful if it adds materially different, credible choices at an acceptable time and cost. Do not count more API calls or more cards as success by themselves.
