# Phase 4.0.1 · How friends plan an outing

**Planning draft for review.** Design mobile first and review desktop alongside it. The [decisions](decisions.md) define product behaviour. The navigation, labels and proposed defaults below are open for review. [Implementation gaps](#implementation-gaps) distinguish the target experience from what runs today.

## What should I do next?

Use the room as the place everyone returns to. Give each member one next action based on the current group decision and their own saved progress. Two friends can see different next actions without learning anything about each other’s replies.

| Where I arrive | What I see | What I can do |
| --- | --- | --- |
| Home | Sol explains that friends plan one day together and answer privately | Start a Huddle. If joining, open the host’s link |
| WhatsApp invitation | A short welcome, safe outing context and what others will see | Join with a name and editable avatar, or resume a verified session |
| Room | Shared context, members and batched progress, then options or the chosen plan | Take my next step, return to my reply or share an allowed link |
| My reply · Only you | One question, then an editable summary of my own answers | Type, tap or speak, check what Sol understood and confirm |
| Explore | Public venue facts and my own private saves | Save privately or explicitly suggest a place anonymously |
| Compare | Best Match, useful alternatives and an equivalent list or map | Inspect my own estimate privately, agree or request a change |
| Decide | Current adjustment question or eligible ballot | Reply privately, vote once or abstain |
| Current plan | After admission, one shared itinerary with directions and calendar action | Share the current invitation or RSVP privately |
| Recovery | A separate private device transfer | Confirm transfer and return to the latest room state |

These are destinations within a flow, not a permanent navigation bar. Keep host controls in the room. Back from a venue returns to the same selection. Back from private input returns to the room without publishing a draft. Warn before discarding unsaved changes. Reopening private input restores the latest synced first reply for the verified member and active collecting round, including after device transfer. Confirmed answers take precedence. Recheck membership, stage and version on return.

## Walk through one Saturday in Lagos

Use six fictional friends for design review. Walk the same story on a phone and a laptop. Keep the invitation, guest transfer and final plan links distinct.

### 1. Tola starts the room · 4.1–4.2 · D01, D07, D09, D12

Tola chooses **Plan something for us**. She chooses Lagos, sees the local currency and picks Saturday. For both open discovery and an anonymous proposal, the host selects one day during creation. Leave the activity open. Explain that the group can change the date if nothing fits. The host can create the room alone, then needs at least one other participant to match.

For **I have something in mind**, collect the proposed activity privately. Preview exactly what everyone will see before sharing. Strip author details from shared data and previews. Friends may still infer who suggested it in a small room. Keep the [approved host preview](design.md#host-room-preview) free of authorship disclaimers. Apply the same private checks and decision rules to a proposal.

Tola shares the admission link through WhatsApp or copies it. Cancelling the share sheet returns to the same room. Tola also answers privately. Hosting gives control over entry and timing, never access to anyone else’s answers or the power to pick the winner.

### 2. Ada joins later · 4.2–4.4 · D05, D06, D07, D15

Ada opens the link from WhatsApp that evening. Skip the create flow. Explain that other members will see her display name and avatar. She can join now and answer later. A valid returning session goes straight to the current room, even if entry has closed.

Sol shows the date and asks when Ada is free that Saturday in Lagos time, then how much she wants to spend including the ride home. Show the destination’s time zone and currency. Let her choose flexible or distinguish a target from a firm maximum. Ask separately before using a starting neighbourhood for travel estimates. Keep optional interests, transport, dietary needs, accessibility and deal-breakers skippable.

Ada sets a firm ₦10,000 maximum. A transcript, if used, is editable before application. The summary lets her change interests without changing her cap. Only **Confirm reply** marks a reply ready. Show a personal receipt immediately after the server confirms. Shared progress changes in batches.

### 3. Ada returns on a laptop · 4.2–4.5 · D01, D06, D07

Opening the group link on another device cannot recover Ada’s answers. Offer private transfer from her signed-in device. Explain that successful transfer ends the earlier session. If the transfer expires, request a fresh one from that device. Never restore access by matching names.

Ada edits her availability. Until she confirms, the last saved answer stands. If the group has moved on, reload the current state before another action. A confirmed edit before agreement invalidates stale recommendations. Withdrawing routing consent stops future route checks and clears the stored starting point.

### 4. The group waits and explores · 4.3–4.6 · D01, D04, D08, D09, D13

With four replies from six members, show **4 of 6 ready** after the next batch. Do not mark individual faces. Anyone can explore, save a venue privately or suggest one without attribution. Show actual search activity only when it happens.

Tola can close entry to new guests. Existing members can still reply. With all six ready and entry closed, Tola requests options. If an optional deadline passes with four responses, offer an explicit **Continue with 4 replies** step that freezes those respondents for this decision. Do not reveal names, infer approval from silence or offer an arbitrary subset picker. With fewer than two responses, keep gathering.

### 5. Sol offers a feasible outing · 4.6–4.7 · D02, D04, D08, D13

An ₦8,000 activity plus ₦3,000 travel exceeds Ada’s cap. An unknown return fare also fails that firm check. Neither case should produce a public explanation identifying Ada. Check every leg of a one-day itinerary with up to three activities.

Lead with Best Match. Include Budget Hero or Wildcard only when useful and viable. Show times, public activity estimates, extras and evidence gaps. Explain group trade-offs in ordinary language. Keep each person’s route and full estimate behind **Only you**. Map and list share the same options and selection.

### 6. Friends decide, then RSVP · 4.8–4.9 · D03, D09–D11, D14–D15

| Event | Next state |
| --- | --- |
| All eligible members explicitly choose “I’m in” | Confirm the plan and request a separate private RSVP |
| Someone chooses “Let’s adjust” | Ask privately about flexible preferences for up to two rounds. Recheck feasibility and seek agreement again |
| Someone has yet to respond | Keep the decision pending. Silence gives no approval |
| Disagreement persists among viable options | Freeze eligibility and options. One anonymous ballot or abstention per voter. Hide totals until close |
| One option leads at close | Confirm the winner. The host cannot override it |
| Leaders tie | Run off tied leaders. After another tie, require unanimous explicit consent for a random wheel. Otherwise reopen suggestions |
| No votes or no viable options | Reopen suggestions or change date or activity. Never weaken firm limits |
| Membership changes before confirmation | Recheck the group and retire obsolete choices and ballots |
| A friend joins after confirmation | Show the existing plan and offer a private RSVP without replanning |
| The agreed plan changes | Update the same plan link, invalidate prior RSVPs and ask again |

Celebrate the group decision once. Show title, photos, local date and time, meeting point, itinerary, activity estimates, directions and calendar action. Anyone may decline privately, including someone who voted for the winner. Keep chat on WhatsApp and leave transactions and bookings outside Huddle (D16).

## Interruptions and recovery

| Situation | What the person needs |
| --- | --- |
| Invalid, full or closed admission | Explain that joining is unavailable. Offer return or recovery where applicable. Never expose the roster to an outsider |
| Save interrupted or connection lost | Keep in-memory edits while the page remains open. Check the latest saved version before retrying. Never show a false receipt |
| Microphone denied, transcript unavailable or Sol times out | Keep typed and structured controls available. Never overwrite a confirmed answer |
| Missing route or price evidence | Explain what cannot be verified. Offer a different search or retry without presenting uncertainty as affordability |
| Map unavailable or expensive to load | Show the equivalent list first and preserve selection |
| Old tab, expired option or duplicate ballot | Fetch current state and show the next valid action. Do not replay a vote |
| Returning after a decision deadline | Show the current stage. Do not add a late reply to a frozen ballot or rewrite a confirmed plan |

## Phone and desktop review

| Task | Phone | Desktop |
| --- | --- | --- |
| Join from a link | Show room context and join action before artwork loads | Pair the same action with a concise outing summary and copy-link fallback where allowed |
| Answer privately | Keep one prompt and its controls reachable above the keyboard | Keep the question at reading width. Keep sensitive summaries inside the private step |
| Wait and explore | Make the next action easy to return to from the list | Keep safe room context visible alongside exploration |
| Compare and decide | Switch list and map without losing selection. Keep both decision actions reachable | Synchronize list and map when space permits. Make every option keyboard accessible |
| Share the result | Prioritize meeting details and WhatsApp sharing | Pair itinerary and directions. Offer copy link and calendar export |

Use the [responsive checks](design.md#responsive-design) across widths. Inspect the same scenario as host, member and outsider. Include a two-person room, a full room and a thirteenth visitor. Repeat with another currency and time zone. Keep physical phone and live provider evidence separate from mock reviews.

## Phase 4.8 implementation

The [decision sheet](../src/app/decision.tsx) opens over the match from the bottom on phones and alongside it on desktop. Review the plan or private costs before choosing. A host starts with the current Best Match. [Convex](../convex/decisions.ts) locks the eligible group and accepts one private answer per stage. Let’s adjust opens the guest’s Sol thread. Saved check-ins and subsequent adjustments stay in session storage for that room and guest in this tab. The adjustment text stays on the device. Optional dictation requires consent to send audio for transcription. The client can identify a named alternative, an earlier or later start, or a lower known private total. Only an optional option index goes with the change request. Aggregate preferences rank unreviewed, verified alternatives, with the original order breaking ties. Other requests advance the review without specifying a preference. No stage changes a limit or invents a new plan. A single rejected option reopens suggestions.

[Room updates](../src/app/room-updates.tsx) reflect the current decision while the room is open. The waiting room, countdown and map use the same shared phase. The inbox lists transitions seen during this visit and starts with the current phase on reload. There are no background notifications.

The host chooses a one-, two- or five-minute vote. Runoff and wheel consent each have one minute. The original 15-minute match expiry bounds the entire decision. Expired unconfirmed matches require fresh suggestions. A full round advances on the next 15-second boundary. A confirmed outcome survives expiry. Individual attendance belongs to 4.9.

## Implementation gaps

| Existing foundation | Work to plan before promising the flow |
| --- | --- |
| [Guest sessions](guest-sessions.md) and [room controls](../convex/guests.ts) | Roster changes and late admission after confirmation |
| [Room UI](../src/app/room.tsx) and [voice](voice.md) | Bring Sol’s original draft flow and dated trip fields together without assuming Lagos time or naira. Live voice checks remain deferred |
| [Discovery](discovery.md) | Separate personal saves from published suggestions, verify provider coverage and keep map and list equivalent |
| [Room schema](../convex/schema.ts) and [decision rules](decisions.md) | Add the versioned invitation and private RSVP to the confirmed result |

## Agreed first-release decisions

1. **Outing day.** The host selects one local day at creation. Friends give private availability for that day.
2. **Late replies.** Keep the frozen decision intact. Late respondents can RSVP once the plan is confirmed. Reopening before confirmation explicitly starts a new round.
3. **Forwarded plan links.** Show a generic preview. Reveal exact meeting details only after verifying room access. New guests must be admitted first.

Next, compare three directions using the same welcome, private budget question and Best Match example on both phone and desktop. Keep the content fixed so the review can focus on clarity, privacy and character.

[Run the Hello, Sol design study](../prototypes/hello-sol/README.md)
