# Contextual information comes first

**Product decision** · Work out what people need to know to choose and enjoy this specific outing. Research those questions, communicate what can be trusted and then arrange the screen. Adaptive layout supports that goal. Changing the appearance alone does not meet it.

## How Sol should reason about an outing

1. **Understand the plan.** Read the shared idea, date, local time, location and allowed activity preferences. Distinguish a venue from the experience within it. A museum’s permanent collection, temporary exhibition and evening workshop may have different tickets, schedules and rules.
2. **Choose relevant questions.** What could rule this out? What changes the cost, arrival time or equipment needed? What differentiates it from the next option? What can wait until after agreement? Derive research questions from these answers. Ask participants only for a missing personal decision that materially affects feasibility. Reuse their answers.
3. **Research public facts.** Sol may propose a fact to investigate, such as a minimum party size or equipment deposit. Look it up using public venue identifiers and the outing date. Keep private needs, addresses, budgets and transcripts out of external search terms. Cross-check the branch, experience, applicable time and source before attaching an answer.
4. **Make uncertainty useful.** Separate verified facts, estimates, proposed times, unknowns and contradictions. Surface a consequential gap with a reason and a next action. Omit irrelevant fields. Never turn a guess into a policy, a sample price into a total, or an absence of evidence into a promise of accessibility.
5. **Follow the decision.** Before selection, explain the trade-off. During review, identify anything the group must check. Once confirmed, prioritise arrival, preparation, directions and RSVP. Keep the same underlying evidence and unresolved warnings throughout.

## Research prompts by experience

These are illustrative questions, not fields every place must have. Use only applicable, supported answers. Each row includes something a generic “Date / Time / Entry” ticket misses.

| Experience | What matters before choosing | What matters before leaving |
| --- | --- | --- |
| Beach or waterfront | Public access, gate fee, swimming restrictions, available activities, optional cabanas | Access point, parking, opening hours, day-specific advisories and forecast when available |
| Restaurant or street food | Cuisine, menu examples, per-person spend, service charges, minimum order, reservation policy | Correct branch, kitchen closing time, dietary confirmation and arrival instructions |
| Cinema | Film, screening time, language, format, rating, runtime and ticket class | Screen location, start and end, collection instructions and return window |
| Museum or gallery | Permanent collection versus exhibition, timed entry, admission and free days | Last admission, correct entrance, bag and photography rules |
| Horse riding or guided activity | Beginner suitability, session length, group size, equipment inclusion and published participation restrictions | Check-in lead time, clothing guidance and operator confirmation. Keep personal eligibility details private. |
| Bowling, escape room or arcade | Per-lane, per-team or per-game cost, capacity, session length and compulsory extras | Slot, meeting point, equipment and late-arrival rules |
| Concert or live performance | Event-specific date, doors versus showtime, ticket tier, age policy, cancellation and availability | Entrance, bag policy, end time and journey home |
| Park, picnic or hike | Access hours, route length, terrain, facilities, permits and shelter | Trailhead, daylight, weather and current closure notices |
| A new or mixed activity | Identify what is being sold, how long it takes, who can attend and what participation requires | Use supported instructions in their own terms. Do not force the experience into an unrelated category. |

A beach day with lunch can involve two separate places. A restaurant at a beach may cover both interests only if the evidence supports that. Show what each option covers. A single-place room must not silently promise a multi-stop itinerary.

## Same place, different questions

Imagine a waterfront hotel. Friends asking for lunch should see restaurant hours, menu prices and public dining access. A group asking to swim needs evidence about day passes, pool access and operating hours. For a concert there, the dated event listing takes priority. Room-night prices are irrelevant in all three cases. The address and photograph alone cannot establish which services are available to the public.

For a cinema, suppose a 6 PM screening runs 125 minutes and someone must be home by 8 PM. The screening ends at 8:05 PM even before travel. Exclude that slot, look for an earlier one and keep the person’s deadline private. Do not reject every screening at the venue. If an earlier showing lacks a confirmed end time, explain the gap before claiming it fits.

## Suggested implementation boundary

Sol identifies the activity and useful research questions. Provider adapters return evidence. Server code validates it, calculates costs and timing, applies consent and eligibility rules, and emits a public summary plus separate private checks. The UI selects from trusted components. Never render model-supplied HTML, executable code, arbitrary links or unsupported claims.

Represent a fact with a stable key, plain-language label, typed value, unit and scope, venue or event identity, applicable time, evidence state, source reference and checked time. Keep calculations tied to typed fields. A novel fact can appear as a sourced label and value without a custom component. It cannot affect a binding decision until the server understands its meaning. Unknown mandatory conditions remain unresolved.

**Acceptance check** · Give the same venue three different outing intents. The selected facts and their priority must change even in a text-only view. Then turn off the photo, price and map. The remaining information should still answer why someone might go, what the group is agreeing to and what needs checking.
