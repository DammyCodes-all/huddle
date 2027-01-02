# Huddle submission tracker · Build Break Week 3

[Event](https://buildbreak.sh/) · [Organizer schedule and rules](https://github.com/waynesutton/buildbreak#how-the-event-works) · [Partner list](../.agents/skills/buildbreak/references/partners.md)

December 28, 2026 to January 3, 2027. Sunday January 3 at 11:59 PM Pacific is Monday January 4 at 8:59 AM Lagos time. Aim to finish Sunday in Lagos. Verify current terms on the form. Enter solo or as a team of two. One app per team per week. Later weeks allow resubmission.

## Submission checklist

**Live · Demo edited · Entry pending.** Huddle is [online](https://huddle-xi-khaki.vercel.app). The [90-second film](#recorded-demo) is ready in two resolutions. Finish the form copy and check what judges can open while signed out.

These seven phases cover the submission work within [Phase 5 of the build tracker](../ROADMAP.md#phase-5). Tick each task once verified. Link public evidence here and keep receipts, room links and personal details private.

- [ ] [1 · Final audit](#phase-1) · Deferred
- [ ] [2 · Fixes and optimisation](#phase-2) · Deferred
- [x] [3 · Deployment preparation](#phase-3)
- [x] [4 · Deployment and verification](#phase-4)
- [ ] [5 · Demo and presentation](#phase-5) · Film complete, optional media and access checks pending
- [ ] [6 · Submission materials](#phase-6) · Start here
- [ ] [7 · Final checks and submission](#phase-7)

## Phase 1

**Final audit · Deferred**

- [ ] Check guest and host permissions, private replies, recovery links, shared previews and logs. Review Git history for secrets.
- [ ] Review provider quotas, spending limits, AssemblyAI retention settings and failure handling.
- [ ] Check phone layouts, keyboard access and reduced motion. Record findings in order of severity.

## Phase 2

**Fixes and optimisation · Deferred until the audit**

- [ ] Prioritise privacy issues and anything that blocks a guest from finishing a plan.
- [ ] Fix confirmed issues, add regression tests and repeat the affected journeys.
- [ ] Review the changes, run `npm run check` and verify any fixes after release.

## Phase 3

**Deployment preparation**

- [x] Publish the [repository](https://github.com/DammyCodes-all/huddle), [README](../README.md) and [build log](../hackathon.md).
- [x] Test Huddle on physical devices and confirm live AssemblyAI transcription. See the [owner’s December 31 checks](../hackathon.md#2026-12-31---ca3b7fd).
- [x] Document [production settings and release steps](deployment.md). Verify the production build and [social preview assets](../tests/social.test.ts).

## Phase 4

**Deployment and verification**

- [x] Deploy [Huddle](https://huddle-xi-khaki.vercel.app) on Vercel with Convex production. See [PR #41](https://github.com/DammyCodes-all/huddle/pull/41).
- [x] Verify [production](../hackathon.md#2027-01-01---25d3a49) with two scripted guests, a signed-out browser, a throttled connection and desktop and mobile browser sizes.
- [x] Confirm GitHub deploys the frontend from `main` and verify all eight branded square previews in [PR #42](https://github.com/DammyCodes-all/huddle/pull/42). Convex releases remain separate.

## Phase 5

**Demo and presentation · Optional**

- [x] Stage a [six-friend London outing](#recorded-demo) with synthetic replies, sample costs and an illustrated route.
- [x] Script and record the 90-second narration. Compare three readings against the same opening and use the selected take.
- [x] Plan and edit the shots showing the private voice draft, the group reply count, the cost comparison and the private adjustment option.
- [x] Capture the app screens with synthetic data and check the film for real replies, invitation codes and recovery links.
- [x] Verify playback, timing, audio and English captions for the 1080p master and 720p copy.
- [ ] Confirm current venue details before any live walkthrough and rehearse the voting fallback.
- [ ] Choose a PNG or JPG under 5 MB for the form and prepare a thumbnail.
- [ ] If including the film, confirm the sharing settings and test the HTTPS link while signed out. Both exports are private.

## Phase 6

**Submission materials**

- [x] Use the tagline “Outside, together.” in the [demo](#recorded-demo) and [brand materials](design.md).
- [ ] Finalise the one-sentence pitch for the form. Explain why someone might hesitate to mention the cost of getting home.
- [ ] Write a summary of up to 280 characters. Show how Huddle helps the group decide while each friend keeps their budget private.
- [ ] Describe what makes Huddle different and one technical challenge the team solved.
- [x] Match each partner claim to the [implementation evidence](../hackathon.md#partner-evidence) for Convex, AssemblyAI, Firecrawl and Mastra.
- [ ] Prepare short answers about missing prices, private votes, transcription consent and provider outages.
- [ ] Review the final copy against the live app and the current form. Remove any claim the demo can’t support.

## Phase 7

**Final checks and submission**

- [ ] Open the [live app](https://huddle-xi-khaki.vercel.app), [public repo](https://github.com/DammyCodes-all/huddle) and any media links while signed out.
- [ ] Repeat the production invitation, voting and RSVP flow on two physical phones. Check the updated square card inside WhatsApp and the wide card in Telegram.
- [ ] Try synthetic Lagos place names and naira amounts. Check [transcript correction and typed fallback](voice.md), then confirm what the second guest sees.
- [x] Run `npm ci` and `npm run check` in a [clean checkout](../hackathon.md#2027-01-02---9ffaef6). All 198 tests and the production build passed.
- [ ] Review unresolved release risks with the owner.
- [ ] Confirm the week, deadline and solo or team details on the [entry form](https://buildbreak.sh/).
- [ ] Enter Huddle’s name, summary, live HTTPS URL and public GitHub URL. Confirm Convex and select the other partners used. Attach optional media if ready.
- [ ] Review the completed form and obtain explicit approval to submit.
- [ ] Submit once, verify that the entry was received and save the confirmation privately.

## Recorded demo

**Huddle - Outside Together** runs for 90 seconds at 60 fps. Both narrated MP4s have the same audio and selectable English captions. The 1080p master is 79.7 MB and the 720p copy is 35.5 MB.

| Time | What the viewer sees |
| --- | --- |
| 0:00–0:33 | A friend deletes a message about money. One invite brings six friends into the Saturday plan. |
| 0:33–0:54 | A friend tells Sol that £15 must cover the ride home. The group sees six replies. Only the friend sees the limit. |
| 0:54–1:12 | A £12 ticket plus £6 return travel costs £18. Free entry at the National Gallery brings the example total down to £6. |
| 1:12–1:30 | The friend can ask for a change privately. The plan is confirmed and the friend sends “I’m in!” with a yellow heart. |

The chat frames the story outside Huddle. The app screens use staged inputs and simulated provider responses. The route and amounts are illustrative.

Team review questions cover usefulness, simplicity, visible partner value, privacy and reliable realtime behaviour. These are internal priorities. No official scoring weights assumed.
