# Waiting room · Phase 4.3 draft

Run from the repository root after installing dependencies. Use a dedicated output directory.

```sh
sh prototypes/waiting-room/build.sh ../waiting-review
python3 -m http.server 3112 --bind 127.0.0.1 -d ../waiting-review
```

Open `http://127.0.0.1:3112/waiting.html`. With Playwright installed, run `python3 prototypes/waiting-room/review.py`. Set CHROMIUM to a system browser if needed.

Use the sample controls below the room to review five stages as a host or guest. The first arrival is the host. Try the full room, inspect the roster, confirm a sample reply and check the unchanged shared count. In Ready, close entry and request a plan. All state stays in memory. These actions never create a room, contact friends or start a real search.

For integration, use the authenticated room roster and the published progress snapshot. Keep reply confirmation personal. Show search activity only while the server reports an active search. Include reconnection, failure, frozen rounds and actual deadlines before replacing the current room.
