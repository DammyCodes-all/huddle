# Private voice development

Phase 3.3 covers D05, D06 and D15. Use synthetic examples only. The project owner [verified live AssemblyAI transcription](../hackathon.md#2026-12-31---ca3b7fd) and tested Huddle on physical devices.

## Before a live test

Check the AssemblyAI account for [remaining free credits](https://support.assemblyai.com/articles/5370767329-can-i-sign-up-for-free), paid usage settings, [retention and training preferences](https://www.assemblyai.com/docs/data-retention-and-model-training). Confirm the owner approves those settings and the synthetic test. Do not enable paid usage. Coordinate with the active discovery verification before deploying this branch to shared development.

Configure `ASSEMBLYAI_API_KEY` on Convex only. With the Phase 4.4 backend, a configured key enables transcription by default. Set `HUDDLE_VOICE_ENABLED=true` explicitly to enable it across versions. Set it to `false` to block forwarding. Removing the flag restores the default. Pressing Send still uploads the clip to Huddle.

## Walkthrough

1. On HTTPS or localhost, open a dated room and choose Reply privately. Tap the microphone in the composer.
2. Deny microphone access first. Confirm typing and form controls still work. Then allow it and record “Ikeja on Saturday, fifteen thousand naira including my ride home.” Stop within 20 seconds. Try Discard before making a new clip.
3. Use the send arrow to request transcription. Check and correct the resulting text, then press Send to answer. Draft with Sol separately shares text with Cloudflare when offered. Check the summary before choosing Confirm reply.
4. Verify a second guest and host cannot see the audio, draft or private answer. Test on a phone with headphones. Playback starts only on request and reads the question using an available local English voice. Check Stop playback and leaving the tab.

## Boundaries and evidence

The browser holds the recording in memory. The guest endpoint uses the room cookie. Convex checks the session and round before and after transcription, with a separate 30-second cooldown. No audio or transcript is written to a Huddle table by transcription. Applying text to a detail and confirming it saves that private detail. Provider deletion is best effort once a job ID exists. Failed uploads, timeouts and processing jobs may leave data subject to provider retention. Dismissing a pending result cannot recall a sent clip.

[Provider tests](../tests/voice.test.ts) simulate completion, timeout, malformed clips and failure. [Guest tests](../tests/guests.test.ts) cover stale results and shared visibility. An isolated Chromium check with a simulated microphone covered denial, explicit sending, editing and leaving the control. The live check confirmed that transcripts came back. Accuracy across accents and place names, provider deletion and spoken playback quality still need separate checks.

## Regression check for stale answers

Type a draft, start recording and verify that the previous answer cannot be submitted by button or Enter while recording, uploading or reviewing. Discard should restore the original draft. Applying a corrected transcript should restore submission with the new text. Switching to the form should release the microphone and allow the next step. Switching tabs with voice idle should show no recording notice.
