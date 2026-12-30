# Dynamic UI is a core product decision

A longer list of fixed venue templates will still fail this brief. Compose each screen from the outing, available evidence, the decision the person is making and the space on their device. Two restaurants may need very different presentations. A venue type introduced next month must work without a bespoke page.

## What changes and what stays familiar

Keep Huddle’s typography, colours, sticker outlines, Sol, navigation and primary action predictable. Vary the **information hierarchy, layout, media, comparison, microcopy and actions**. A different icon, background colour, stock picture or price label alone is insufficient. Sol guides the conversation and explains gaps. Reserve the mascot for those roles instead of using it as every venue’s photograph.

Build a reusable set of sections. Each declares what evidence it requires, where it helps, how it behaves in compact space and what replaces it when data disappears. Choose and order sections deterministically. Use a new section when the information itself is new. Avoid a growing switch over venue names, cities or a closed list of categories.

| Signal | How the experience should adapt |
| --- | --- |
| Group intent | A specific venue opens on feasibility for the agreed day. Open discovery starts with the strongest fit and meaningful alternatives. A mixed beach and food request keeps both interests visible. |
| Most consequential constraint | Lead with the usable time window for a short outing, comparable spend for a cost-sensitive comparison, or a supported access detail when relevant. Keep individual reasons private. |
| Evidence quality | Rich evidence can support a photo, cost breakdown and schedule. Sparse evidence should lead with what is known, a proposed time if possible, one useful verification action and alternatives. |
| Number of options | With one result, explain why it is useful and offer to widen the search. With several, make differences scannable. With none, preserve replies and suggest an actionable change. |
| Stage | Discovery answers “What could we do?” Comparison answers “Why this one?” Review explains what needs agreement. Confirmation prioritises meeting time, place, unresolved checks, directions and RSVP. |
| Device and network | Use a compact sheet or list on mobile and side-by-side comparison where space permits. If the map fails, reclaim its space for the list. If media is slow, keep facts and actions usable immediately. |

## Examples to test, not a template catalogue

- A restaurant with a verified group menu can lead with the package, inclusions and per-person cost. A second restaurant with only individual dish prices should show sample items and a menu link. A third with no pricing can lead with location, timing and a way to check. None needs an empty admission field.
- A free museum with timed entry should emphasise the slot and last admission. A ticketed exhibition inside that same museum needs a separate charge and validity date. Do not collapse both into “Free”.
- For a beach and food outing, show what each candidate covers. Distinguish access fees, optional rentals and food only when supported. Never turn two alternatives into a promised two-stop itinerary.
- An unfamiliar activity with a start time, gear hire and per-group price should render those facts from their meaning and units even if no category-specific design exists. Do not divide group prices without known capacity and attendance.
- When photos, prices and hours are all missing, present a compact place identity, area, what the group could do there, what to check and a useful next action. Avoid a wall of unknowns, blank map space and repeated mascot tiles.

## Composition rules

1. Resolve eligibility and evidence on the server. Keep the shared presentation independent of private answers. Private personal costs and journeys belong behind the individual’s own controls.
2. Choose the most helpful supported fact for the headline. Follow with the most important unresolved risk, then the comparison or action. Surface safety, access, time and firm-limit blockers before optional extras. Give users a short reason for the ranking without identifying a participant.
3. Build from reusable media, area, timing, price, requirements, journey, evidence, comparison and decision sections. Allow multiple cost items and units. Promote, combine, reorder or omit sections. Preserve essential uncertainty even when a section is collapsed.
4. Sol may summarise supplied facts. Keep eligibility, ordering, prices, links and actions in validated application code. Never let model-generated markup, guesses or random rotation decide the UI.
5. Keep the same venue, evidence labels and selection across list, map, details, group review, wallet, confirmation and refresh. Preserve focus, scroll and selected option on retry or image failure. Avoid late layout jumps and reshuffling during a vote.
6. Keep one clear primary action, accessible labels, 48 px touch targets, keyboard navigation and reduced motion. Use local currency and time. Test long names, mixed units and warnings at 320 px.

## Design review gate

Show two places of the **same type** with different evidence, the **same place** at discovery and confirmation, one previously unseen activity and one completely sparse result. Include photo failure, map failure and a slow refresh. Explain why the ordering, layout and actions change in each screenshot. If replacing the name and image makes every screen interchangeable, the design is unfinished.

Start with [venue browser](../../src/app/venue-browser.tsx), [group match](../../src/app/group-match.tsx), [plan details](../../src/app/plan.tsx), [confirmed plan](../../src/app/confirmed-plan.tsx) and [venue copy](../../src/venue-copy.ts). Share presentation rules across these surfaces.
