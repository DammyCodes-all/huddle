# Hello, Sol · design study

From the repository root run `sh prototypes/hello-sol/serve.sh`. Open http://127.0.0.1:3100/ or http://127.0.0.1:3100/#chat. Restart after edits to refresh the temporary copy. Requires Python 3.

This standalone review uses the existing public brand assets, sample Lagos plans and a scripted conversation. No backend, audio, secrets or real guest data are needed. Navigation skips setup and matching. Check the [journey plan](../../docs/phase-4-journeys.md) for intended product behaviour. Hugeicons assets are covered by [their license](icons/LICENSE.md).

## Check the chat animation

Open the chat and type 10k. Sol looks down, then glances up at three dots after submission. The dots appear one at a time. The nod should coincide with the next message. Choose a firm maximum, edit it, select flexible and confirm. Check that Sol stays visible, that the dots clear and that buttons cannot send duplicate answers during the brief simulated pause. Repeat with reduced motion enabled and a short viewport. The reduced motion version skips the pause, blink and nod.
