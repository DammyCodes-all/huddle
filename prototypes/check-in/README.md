# Phase 4.2 guest and host review

This is a browser-only design draft. The header changes the review perspective. The scenario menu at the bottom simulates invitation and deadline states. Reload to reset. The sample room uses Saturday 16 January 2027 in Lagos, with a simulated clock starting at noon on Thursday 14 January.

Run from the repository root after installing dependencies.

```sh
sh prototypes/check-in/build.sh ../guest-review
python3 -m http.server 3102 --bind 127.0.0.1 --directory ../guest-review
```

Open http://127.0.0.1:3102/check-in/ and try these paths.

- **Guest** · Keep the preselected avatar or choose one of twelve. Join with a display name, edit the profile and view the sample roster.
- **Recovery** · Simulate a private link from the signed-in device. Cancel, expire or confirm the move. No credentials are created.
- **Host** · Close entry, set a deadline, preview its passing and explicitly continue with confirmed replies. Compare new guest entry with an existing member returning through Guest.

Each perspective uses local sample data. Transfer, deadlines and attendance counts are simulated. The live room and its permissions are unchanged.

Run `python3 prototypes/check-in/review.py` in a second terminal with Python Playwright and Chromium installed. Set CHROMIUM to the executable path if needed.
