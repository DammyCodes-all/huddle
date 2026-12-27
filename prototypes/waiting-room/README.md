# Waiting room · Phase 4.3

Run from the repository root after installing dependencies. Use a dedicated output directory.

```sh
sh prototypes/waiting-room/build.sh ../waiting-review
python3 -m http.server 3112 --bind 127.0.0.1 -d ../waiting-review
```

Open `http://127.0.0.1:3112/waiting.html`. With Playwright installed, run `python3 prototypes/waiting-room/review.py`. Set CHROMIUM to a system browser if needed.

Use the sample controls below the room to review five stages as a host or guest. The first arrival is the host. Try the full room, inspect the roster, confirm a sample reply and check the unchanged shared count. In Ready, close entry and request a plan. WhatsApp opens a simulated preview. Copy invite copies the sample message and a nonfunctional example link. These actions never create a room, contact friends or start a real search.

The sample and the app share [WaitingRoom](../../src/app/waiting-room.tsx). The app reads real membership and published progress through the authenticated room subscription.
