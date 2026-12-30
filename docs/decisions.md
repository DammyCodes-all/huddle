# Huddle decisions and acceptance checks

**Next implementation** · [Discovery decisions and agent handoff](handoff/README.md) · [Dynamic UI requirements](handoff/dynamic-ui.md)

From the [approved PRD](Huddle-PRD-v1.pdf). These checks describe planned behaviour.

## D01 · Join live or reply later

Share a WhatsApp link. Friends can reply live or later, see group progress, save places privately and suggest a venue. The host can proceed with respondents after an optional deadline.

Once the decision group is frozen, late replies leave that round intact. Reopening before confirmation starts a new round. Late respondents can RSVP privately once the plan is confirmed.

**Check** · Rejoin after the deadline. Verify silence never counted as agreement.

## D12 · Start with an idea or a blank page

Choose “Plan something for us” to discover an outing, or “I have something in mind” to submit a plan. Show the proposal without its author’s name. Everyone responds privately.

**Check** · Inspect the proposal payload for identifying metadata.

## D09 · Bring 2 to 12 people

The host manages participation and can close entry. Before confirmation, revisit the options when someone joins or leaves. A late arrival can join a confirmed outing without silently changing it for everyone else.

**Check** · Test a thirteenth participant and a late arrival after confirmation.

## D07 · Join without an account

Choose a display name and customise an assigned avatar. Resume on the same device or use a private recovery link on another. A display name alone never unlocks private answers. Optional accounts for outing history can come later.

**Check** · Try resuming a different session with the same display name.

## D05 · Speak, type or tap

Ask one short question at a time. Keep departure and the deadline for getting home separately until both are known, unless the person explicitly says all day. Preserve the other end when one changes. Clarify a budget only when its limit or coverage is unclear. Accept a voice message, a written answer or quick choices. Keep retries in the AI conversation. Show an editable summary automatically when the draft is complete so each friend can check what Huddle understood before confirming.

**Check** · Correct a transcript before saving and test the typed fallback.

## D06 · Share only what matters

Ask for a name, availability and a budget or “I’m flexible”. Each person can privately choose a public starting point and allow travel estimates. Save that choice separately from the conversation sent to Sol. Transport, interests, dietary needs, accessibility requirements and deal-breakers are optional. Let people mark what is firm and what can change.

**Check** · Keep a firm budget unchanged after edits to interests.

## D04 · Plan one day, with up to three activities

For both creation paths, the host selects one outing date in the destination’s local time zone during setup. Each friend privately shares their availability for that day.

New rooms plan for one place. Keep short itineraries available for existing rooms. Allow time and money for every leg, including the journey home. Separate required costs from extras. Show each person their own estimate, flag unknown prices and never assume an uncertain cost fits a firm limit.

**Check** · Verify both paths require a date and that joining from a different time zone preserves the outing day. ₦8,000 entry plus ₦3,000 transport exceeds a ₦10,000 limit. Test an unknown return fare too.

## D02 · Lead with one recommendation

**Next iteration** · Research a broader pool, reveal up to three useful options and let the group explore more without starting over. Compose the UI from the evidence and decision stage. See the [accepted discovery plan](handoff/discovery.md) and [design review gate](handoff/dynamic-ui.md#design-review-gate).

Prefer venues with verified hours. If no eligible venue has known hours, use the group’s shared availability for a proposed time and ask them to check opening hours. Keep known closures and conflicting or unsupported hours excluded. Retain the warning after group agreement.

When travel checks are unavailable, suggest individual places using the outing area, opening hours and shared time window. Label travel and total costs unchecked. Allow the group to decide after checking their own journeys only when there are no unverified firm requirements or caps. Otherwise show ideas for exploration only and reject votes on the server. Never label these suggestions Best Match.

For verified itineraries reveal Best Match first. Offer Budget Hero for affordability and Wildcard for a surprise. Show fewer if there are no suitable alternatives. Explain the trade-offs, including whether one friend would face a much longer journey, without naming anyone.

**Check** · Show only one viable result without filler or identifying explanations.

## D10 · Ask before making a compromise

Each friend chooses “I’m in” or “Let’s adjust”. If everyone agrees, confirm the plan. Otherwise, ask privately about flexible preferences for up to two rounds. Never relax a firm limit. If no viable options exist, invite a new date or activity.

**Check** · Exercise unanimous approval, two failed rounds and no viable plans.

## D03 · Let the group decide

If disagreement remains, vote anonymously. Each person gets one vote or can abstain. Hide totals until voting closes. The option with the most votes wins. The host can set a deadline or request another round, but cannot override the result. Silence never counts as consent.

**Check** · Test duplicate votes, abstentions, hidden totals and a host attempting an override.

## D11 · Resolve a tie fairly

Hold a short runoff between tied options. If the tie persists, spin a random wheel only with group consent. Without consent or votes, reopen suggestions. The chosen outing never obliges anyone to attend.

**Check** · Test a second tie with and without consent and a zero-vote round.

## D13 · Explore the map together

Use animated markers, smooth transitions and venue cards with photos. Reveal options in batches so one reply does not visibly remove a place. Keep individual routes private. Offer a simple list with the same choices for slower devices and connections.

**Check** · Disable maps and verify equivalent choices. Inspect payloads for personal routes.

## D14 · Reveal the plan and confirm attendance

Glide to the chosen destination and open a shareable invitation. Include a title, photos, date, time, meeting point, estimated activity costs, directions and a calendar action. Ask each friend privately if they will attend. Share the current plan through one WhatsApp link. If the group changes it, ask everyone to confirm again.

The approved invitation summarizes the meeting and time window. It omits a separate itinerary because the number and type of stops vary. Use a Google Calendar draft or download a calendar file.

Forwarded links show a generic preview. Only verified room members can see exact meeting details. New guests need admission before viewing them.

**Check** · Verify that the preview and unauthenticated response omit meeting details. Change a shared plan and verify the same link updates and requires new RSVPs.

## D15 · Give Huddle a personality

An original animated mascot greets friends, helps them answer questions, keeps the waiting room lively and celebrates a confirmed outing. Use warmth and humour without drawing attention to a private constraint or pressuring anyone to say yes.

**Check** · Declining an option must never trigger public mascot feedback.

## D08 · Discover outings worldwide

Design for different cities, currencies and time zones. Resolve the outing location dynamically. Use live results only and disclose missing price or travel coverage. Never maintain a venue catalogue. Clearly label estimates and gaps in coverage.

**Check** · Test Lagos, London, Accra, New York and Tokyo, including missing travel coverage.

## D16 · Keep the first release focused

Leave out payments, reservations, bill splitting, public profiles, social feeds, direct messages, multi-day trips, streaks and leaderboards. Friends can keep chatting on WhatsApp.

**Check** · Keep payment and messaging features out of the core flow.

