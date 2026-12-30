# Outside, together.

**Next implementation** · [Discovery decisions and agent handoff](handoff/README.md) · [Dynamic UI requirements](handoff/dynamic-ui.md)

[Brand guide](Huddle-Brand-Guide.pdf) · [CSS tokens](../src/tokens.css)

Huddle feels like the friend who gets everyone outside. Give the room colour, keep private answers quiet and make the reveal feel like a day out. One question and one clear next step.

- Original palette. Cobalt #092BD5, sun #FFD514, cherry #F23824, ivory #FFF6E5 and navy #101344. Use yellow for the main action and cherry for map pins and accents.
- Type choice B. Fredoka 700 headings and Nunito Sans 400 body, 700 controls. Check the naira glyph. Local font files and licenses are in public/fonts, including a naira fallback.
- B Peekaboo is the primary identity, with the original smiling Sol behind the d’s. This supersedes the logo hierarchy on page 2 of the brand guide. A Wordmark fits compact headers. C Sidekick is secondary. Leave one lowercase h of space. Discard the later puckered versions.
- Sol is a cheeky smiling sun. Default to the face alone. Reserve gloves and red trainers for large onboarding, celebration and promotional illustrations. Welcome, listen, read, explore, suggest and celebrate. Never react publicly to a private constraint.
- Rounded navy sticker outlines and Lagos details. Pair icons with labels. Use 48 px minimum targets, visible focus and a check plus stronger edge for selection. One yellow primary action with tactile press feedback.
- Show membership with avatars. Keep response status off faces. “4 of 6 ready” appears in batches. Use “Only you”, “Include your ride home” and “Save my limit”. Keep “Let’s adjust” within reach.
- The illustrated waterfront is mood art. Use a practical map with accurate venues, red Sol pins, numbered stops and photo cards. Preserve choices in a fast list. No custom 3D requirement or provider commitment.
- Gentle pin drop, brief press and one celebration on confirmation. Reduced motion shows the result immediately. Start silent. Optional soft pop and two-note chime.

Future flow — landing, create or join, private input, review, waiting room, reveal, adjustments or voting if needed, private RSVP and shareable invitation. Layouts remain open.

## Art direction · Hello, Sol

Direction B is approved for phone and desktop. Use warm ivory, playful activity illustrations, expressive Sol artwork and rounded yellow primary actions.

- Keep the welcome focused on the two planning choices. Omit the group-size label. The 2–12 participant rule still applies.
- Keep “Only you” on private questions. Omit the numbered reply label and step count.
- Use Hugeicons alongside action text. Use a calendar with a plus for planning, a lightbulb for ideas and an entering arrow for joining. “How it works” scrolls to three illustrated steps below the first viewport. Move focus with the scroll and honour reduced motion. Never use AI sparkle icons anywhere in Huddle. Hide decorative icons from screen readers. Avoid text arrows.
- Defer the Best Match map to Phase 4.7. Preserve the equivalent list experience.

Welcome subtitle · “Bring your favourite people together and let Sol find something everyone can enjoy, whatever the budget or schedule.”

### Sol’s conversation

Keep availability, budget and follow-ups in one private thread. Give Sol a fixed space above scrolling messages without a navbar or Peekaboo logo. Keep Sol visible as a character throughout. Animate the eyes, gaze, smile and posture for listening, considering a reply and acknowledging confirmation. Keep idle motion gentle. While thinking, Sol glances up toward three small dots above the head. Clear them and nod as the reply appears. Skip the motion when reduced motion is enabled. Keep the larger full-body poses for welcome and reveal. Respect reduced motion. Avoid reactions that judge an amount or a refusal. Keep “Only you” visible. Ask about the ride home in the budget prompt and clarify firm versus approximate in context. Sol supplies the quick replies, while typed and optional voice input stay available. Keep confirmation in the thread without sending people to a separate budget page.

## Host room preview

**Approved for Phase 4.2** · [Phone](../prototypes/room-preview/Host-390.png) · [Desktop](../prototypes/room-preview/Host-1280.png) · [Interactive reference](../prototypes/room-preview/index.html)

After setup, show “Ready to invite your friends?” and “Here’s what everyone will see in the room.” Place Sol and the heading above the card on phones and to its left on desktop.

- Put **Edit** beside **Room preview**. Show the full title on the pale blue ticket, then the local date and city below the dashed line. Keep **Create room** as the single yellow primary action.
- Use the custom tilted calendar sticker for every outing. Keep the navy outline and shadow, red binding, yellow page and folded corner. The number follows the selected local day of the month. The date below provides the accessible text.
- Wrap titles up to 48 characters, including unbroken words. Grow the card vertically. Keep the sticker visible and show the character count while editing.
- Omit author labels and the authorship disclaimer from this card. Keep the guest message “Friends see your name and avatar. Your answers stay private.”

Approval covers the host preview. The Host and Guest switch and sample data are review aids. The other screens in the reference remain drafts.

## Invitation and sharing

**Approved for Phase 4.2** · [Phone](../prototypes/invitation/phone.png) · [Desktop](../prototypes/invitation/desktop.png) · [Implementation](../src/app/invitation.tsx)

Show the confirmation and postcard after the host creates a room. Keep the WhatsApp message generic. Display the host portion of the link on the postcard and use the same generic message and full admission link for both **Share on WhatsApp** and **Copy invite**. Offer manual selection if copying fails. Let the host go straight to the room without sharing. Reopening the room skips this screen.

### Sol’s entrances

Animate each full-body pose into its resting illustration. Welcome waves and swings the basket. Listening leans in and cups a hand. Waiting lifts the book. Exploring raises the binoculars. Thinking points as the bulb appears. Celebrating jumps twice, kicking out both trainers and raising both hands.

Only the newly created room gets the screen-wide confetti. The bursts follow the jump and leave the controls usable. Keep the experience silent. Use static PNGs and skip the confetti for reduced motion. The original pose illustrations and their motion live in [the brand generator](../assets/brand/poses.mjs).

Run `CHROMIUM=/usr/bin/chromium python3 scripts/check-invitation.py` against a production build on port 3101 connected to a local Convex development deployment. This creates two synthetic rooms and checks the handoff URL without sending a message.

## Guest check-in and room controls

[Approved reference](../prototypes/check-in/) · [Implementation](../src/app/check-in.tsx)

Keep the name visible while choosing a face. **See all** opens the twelve custom avatars. Confirm the choice before applying it. Friends see names and avatars in the room. Show only faces in host controls with the actual joined count and a separate batched ready count. Never put readiness on an avatar or use room capacity as the expected turnout.

Show deadlines in the outing city’s time zone. Ask before closing entry or locking replies. Explain that the private transfer link signs out the previous device. Keep this link separate from the group’s invitation.

## Waiting room

[Phase 4.3 screen](../src/app/waiting-room.tsx) · [Interactive sample](../prototypes/waiting-room/)

The approved gathering card shows the ready count and progress bar alone. Omit timing and privacy subtitles beneath the bar. Keep the personal save receipt separate from group progress. The roster shows names and avatars without marks for individual replies. Use the thinking pose when the server reports a search.

While the host is alone, show **Share on WhatsApp** first and **Copy invite** below it. Keep the private reply action available. Once a friend joins, put the two sharing actions behind the dashed **+** beside the avatars. Give it a 44px tap target and an “Invite friends” accessible label. Hide sharing when the room is full, entry is closed or no admission link is available. Keep recovery links separate.

## Pop-ups and feedback

Use [short, one-time entrances](../src/app/motion.css) for dialogs and the avatar gallery. Stagger the faces by row and keep the existing selection bounce. Use a smaller movement for form steps, confirmations and group count changes. Preserve button presses and Sol’s entrances. Respect reduced motion throughout.

## Landing motion

Give Sol one short entrance, a wave and a blink. Stagger the activity illustrations and keep the actions interactive throughout. Pair keyboard focus and hover feedback with a quick press response. Skip decorative motion under reduced motion. Test the built app with Python Playwright and Chromium via `HUDDLE_TEST_URL=http://127.0.0.1:3000/ python3 scripts/check-welcome.py`. Guest API responses are simulated.

## Responsive design

**Decision** — Design mobile first. Review desktop alongside mobile before accepting each flow. Both must feel intentional and support the same tasks, privacy boundaries and recovery paths. Use one responsive experience. Let content determine when the layout changes.

**Proposed review process**

1. Walk through a six-person Saturday outing in Lagos. Trace the host creating an open room, a friend joining later from WhatsApp and a returning guest editing a private limit. Repeat with an anonymous proposal. Record who can see what, the primary action and how to resume at each step.
2. Compare three visual directions using the same content on the welcome screen, a private question and the recommendation. Pair phone and desktop views. Compare clarity, privacy, character, accessibility and performance on a modest phone. Choose a direction with the owner before building screens.
3. Sketch the chosen flow through review, waiting, matching and the reveal. Include empty, loading, offline, closed room, unavailable provider and no-match states. Show how to adjust, vote or decline privately. Identify any missing backend behaviour before implementation.
4. Build in [roadmap order](../ROADMAP.md#phase-4), reusing the existing tokens and room behaviour. Review each working flow at both sizes. Revisit voice during 4.4 when the conversation UI is ready.

**Layout ideas to evaluate**

| Moment | Phone | Desktop |
| --- | --- | --- |
| Welcome | Show the main action early, even while artwork loads | Balance a concise introduction with the Lagos waterfront |
| Reply privately | Keep the question and controls visible above the keyboard | Keep a comfortable reading width. Show only safe room context alongside it |
| Compare outings | Start with the list and preserve selection when opening the map | Pair the list and map where space allows. Keep the list usable on its own |

**Proposed acceptance checks**

- Review at 320, 390, 768, 1024 and 1440 CSS pixels and resize between them. These are test widths. Check for clipping, horizontal scrolling, excessive line lengths and lost input or selection.
- Complete the task by touch and keyboard. Check 48 px targets, visible focus, 200% zoom, reduced motion and a phone keyboard covering part of the viewport. Keep actions available without hover.
- Try long names, naira amounts, a full room and a slow connection. Keep typing and taps available without a microphone. Keep venue choices available without map tiles.
- Compare private and shared views as guest, host and outsider. Check wide layouts, link previews and loading states for accidental disclosure. Record actual device checks separately from browser simulations.

## Lagos and maps · D13

[First identity proof and waterfront artwork](../assets/brand/README.md). Use the illustrated lagoon to welcome the group. Transition to real venue coordinates for planning. Keep the list available before loading any tiles.

Explore, Saved, Room and matched plans use the [same map and list](../src/app/venue-browser.tsx). Mobile uses a draggable sheet. Desktop keeps the card beside the pins. A guest can save privately or suggest anonymously while friends reply. After matching, show the best plan first with Sol’s angled wink. Review plan reveals ordered stops and a separate private cost check.

[MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) renders [OpenFreeMap Liberty](https://openfreemap.org/quick_start/) with visible attribution. Tile requests expose the public viewport and network information. Never centre requests on a personal origin. Directions links supply only the venue destination. Use the list if coordinates, WebGL or tiles are unavailable. See [browser checks](../scripts/check-map.py).

The [Nike Art Gallery thumbnail](../public/brand/nike-gallery.jpg) comes from [FrankvEck on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Lagos_Lekki_Nike_Art_Gallery_Aug_2026_IMG_6951b.jpg) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The square display crop uses the same licence. The name and location must both match. Use Sol exploring when a verified photo is missing or fails to load.

## Phase 4.4 private replies

The owner approved the [phone and desktop prototype](../prototypes/private-reply/). The [dated room conversation](../src/app/conversation.tsx) uses a compact Sol, spring motion on the messages themselves and a reduced-motion alternative. Dictation returns text to the composer for editing. The thread scrolls behind Sol and the floating composer. The summary and confirmation appear together in the conversation once availability, budget, activity and needs are answered or explicitly skipped where permitted. Travel sharing stays optional. During inference, Sol’s thinking motion loops and the composer stays editable. Add a need asks a follow-up in the thread. Confirm reply saves the reviewed answers and returns to the waiting room.
