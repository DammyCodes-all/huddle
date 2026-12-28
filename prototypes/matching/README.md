# Phase 4.6 group matching review

Review harness for the integrated results view after **Find a plan** in a closed, dated room. This is a standalone design review. The map, voting, adjustments and confirmation come later.

From the repository root after npm ci, run

```sh
sh prototypes/matching/build.sh /tmp/huddle46
python prototypes/matching/review.py /tmp/huddle46 /tmp
```

Serve the build directory as static files to switch scenarios in the review footer. The browser test uses Playwright with local Chromium and intercepts asset requests, so no provider keys are needed.

## What to check

- **Two viable plans** uses the real shortlist order on fictional venues and six synthetic replies. Palm Sands reduces the longest round trip from 75 to 40 minutes while the average grows from 25 to 30. The room gets an explanation without individual figures. Open the alternative, return, then check the personal estimate (D02, D04, D06).
- **One viable plan** leaves the other option above a firm cap once travel home is included. Avoid revealing the reason and omit the alternative control.
- **No verified plan** adds an unknown return fare for the remaining option. Preserve the original replies. The harness reports retry and review actions without sending requests. Select guest to check that retry is hidden (D08, D10, D15).

The ranking runs at build time. The harness renders the production GroupMatch component with synthetic data and simulated cost responses. The app obtains the comparison from the ranked pair in the same batched snapshot and fetches each member’s own costs on demand. Host retries respect the search cooldown. No real participant data belongs in this build.
