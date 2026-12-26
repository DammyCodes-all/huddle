# Private voice development

Phase 3.3 covers D05, D06 and D15. Use synthetic examples only. The development key was confirmed present by a boolean check. This does not establish provider access or available credit.

## Before a live test

Check the AssemblyAI account for [remaining free credits](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free), paid usage settings, [retention and training preferences](https://www.assemblyai.com/docs/data-retention-and-model-training). Confirm the owner approves those settings and the synthetic test. Do not enable paid usage. Coordinate with the active discovery verification before deploying this branch to shared development.

The Convex action needs `ASSEMBLYAI_API_KEY` and the flag `HUDDLE_VOICE_ENABLED=true`. Keep both on Convex. Leave the flag unset until the checks pass. Remove the flag after the test. The switch blocks forwarding to AssemblyAI. Pressing Send still sends the clip to the Huddle server.

## Walkthrough

1. On HTTPS or localhost, open a new undated room and choose Reply privately. In a dated room use an optional detail from review. Date, route and money controls stay structured.
2. Deny microphone access first. Confirm typing and form controls still work. Then allow it and record “Ikeja on Saturday, fifteen thousand naira including my ride home.” Stop within 20 seconds. Try Discard before making a new clip.
3. Choose Send audio to AssemblyAI. Check the place and amount, make a correction and replace the answer. In the Sol flow, Send to Sol separately shares that text with Cloudflare. Review the structured result before confirming the private reply.
4. Verify a second guest and host cannot see the audio, draft or private answer. Test on a phone with headphones. Playback starts only on request and reads the question using an available local English voice. Check Stop playback and leaving the tab.

## Boundaries and evidence

The browser holds the recording in memory. The guest endpoint uses the room cookie. Convex checks the session and round before and after transcription, with a separate 30-second cooldown. No audio or transcript is written to a Huddle table by transcription. Applying text to a detail and confirming it saves that private detail. Provider deletion is best effort once a job ID exists. Failed uploads, timeouts and processing jobs may leave data subject to provider retention. Dismissing a pending result cannot recall a sent clip.

[Provider tests](../tests/voice.test.ts) simulate completion, timeout, malformed clips and failure. [Guest tests](../tests/guests.test.ts) cover stale results and shared visibility. An isolated Chromium check with a simulated microphone covered denial, explicit sending, editing and leaving the control. Live accuracy, deletion, spoken playback quality and physical devices remain unverified.

## Regression check for stale answers

Type a draft, start recording and verify that the previous answer cannot be submitted by button or Enter while recording, uploading or reviewing. Discard should restore the original draft. Applying a corrected transcript should restore submission with the new text. Switching to the form should release the microphone and allow the next step. Switching tabs with voice idle should show no recording notice.
