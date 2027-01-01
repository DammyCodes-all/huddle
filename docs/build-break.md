# Huddle submission tracker · Build Break Week 3

[Event](https://buildbreak.sh/) · [Organizer schedule and rules](https://github.com/waynesutton/buildbreak#how-the-event-works) · [Partner list](../.agents/skills/buildbreak/references/partners.md)

December 28, 2026 to January 3, 2027. Sunday January 3 at 11:59 PM Pacific is Monday January 4 at 8:59 AM Lagos time. Aim to finish Sunday in Lagos. Verify current terms on the form. Enter solo or as a team of two. One app per team per week. Later weeks allow resubmission.

## Submission checklist

**Live · Entry pending.** Huddle is [online](https://huddle-xi-khaki.vercel.app). Start with the short pitch, use it to plan the demo, then check the live links and submit.

These seven phases cover the submission work within [Phase 5 of the build tracker](../ROADMAP.md#phase-5). Tick each task once verified. Link public evidence here and keep receipts, room links and personal details private.

- [ ] [1 · Final audit](#phase-1) · Deferred
- [ ] [2 · Fixes and optimisation](#phase-2) · Deferred
- [x] [3 · Deployment preparation](#phase-3)
- [x] [4 · Deployment and verification](#phase-4)
- [ ] [5 · Demo and presentation](#phase-5) · Optional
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

- [ ] Choose a [realistic scenario](#suggested-demo) and rehearse it with synthetic inputs. Confirm the venue details are available before recording.
- [ ] Write a 60–90 second script and read the narration aloud.
- [ ] Plan each shot, including what the group sees while one friend makes a private adjustment.
- [ ] Capture clean screenshots. Choose one PNG or JPG under 5 MB for the form.
- [ ] Record and edit the demo. Check that no real replies, invitation codes or recovery links appear.
- [ ] Make a thumbnail and test the video’s HTTPS link while signed out.

## Phase 6

**Submission materials**

- [ ] Finalise the tagline and one-sentence pitch. Explain why someone might hesitate to mention the cost of getting home.
- [ ] Write a summary of up to 280 characters. Show how Huddle helps the group decide while each friend keeps their budget private.
- [ ] Describe what makes Huddle different and one technical challenge the team solved.
- [ ] Match each partner claim to the [implementation evidence](../hackathon.md#partner-evidence) for Convex, AssemblyAI, Firecrawl and Mastra.
- [ ] Prepare short answers about missing prices, private votes, transcription consent and provider outages.
- [ ] Review the final copy against the live app and the current form. Remove any claim the demo can’t support.

## Phase 7

**Final checks and submission**

- [ ] Open the [live app](https://huddle-xi-khaki.vercel.app), [public repo](https://github.com/DammyCodes-all/huddle) and any media links while signed out.
- [ ] Repeat the production invitation, voting and RSVP flow on two physical phones. Check the updated square card inside WhatsApp and the wide card in Telegram.
- [ ] Try synthetic Lagos place names and naira amounts. Check [transcript correction and typed fallback](voice.md), then confirm what the second guest sees.
- [ ] Run `npm ci` and `npm run check` in a clean checkout. Review any unresolved release risks with the owner.
- [ ] Confirm the week, deadline and solo or team details on the [entry form](https://buildbreak.sh/).
- [ ] Enter Huddle’s name, summary, live HTTPS URL and public GitHub URL. Confirm Convex and select the other partners used. Attach optional media if ready.
- [ ] Review the completed form and obtain explicit approval to submit.
- [ ] Submit once, verify that the entry was received and save the confirmation privately.

## Suggested demo

Six Lagos friends want dinner. One discovers the ride home takes the plan over budget. Show their private adjustment on one phone and a revised affordable option on the other. Nobody has to explain. Reveal the venue, switch to the list and share the current invitation. Keep a voting fallback ready.

Team review questions cover usefulness, simplicity, visible partner value, privacy and reliable realtime behaviour. These are internal priorities. No official scoring weights assumed.
