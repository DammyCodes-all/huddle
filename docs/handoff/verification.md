# Evidence and release checks

## What actually happened

Baseline from the development tests behind [PR #32](https://github.com/DammyCodes-all/huddle/pull/32). These are historical observations, not seed data or guaranteed future results.

| Outing | Observed result |
| --- | --- |
| Badagry, 2 January 2027 | Two leads inspected. Both lacked verifiable opening hours. The old path returned zero. |
| Badagry, 9 January 2027 | Four searches, two leads and two options. Mie-Mie and Suntan Beach had proposed times. The group chose Mie-Mie at 10–11 AM. Sol retained both beach and restaurant. |
| London, 9 January 2027 | Ten leads, four details inspected and two displayed. Benjamin Franklin House and London Transport Museum had listed hours. The group chose Benjamin Franklin House at noon. |

These were separate rooms and different dates. All four displayed venues had no saved admission, set-meal or menu price. The Badagry fallback initially counted returned proposals as rejected in diagnostics. A later commit corrected that accounting.

The test used separate desktop host and mobile guest Chromium sessions, an invitation copied through the UI, live Sol, development Convex, real venue searches and automated button presses. Both participants chose the first option. Both rooms reached confirmed state in Convex. Neither participant shared travel settings. Badagry used rough budgets and London flexible budgets. No firm needs, disagreements, paid travel or verified all-in totals were demonstrated. Group confirmation is not a booking or independent verification of a place.

The environment blocked native Convex WebSockets. The harness answered the browser subscription with repeated real `guests:watch` HTTPS reads. The map was unavailable, so participants used the list. Native live updates and map interaction still need an unmodified browser run. Never present those checks as passed from this evidence.

## Acceptance matrix for the next agent

- Repeat the two-browser flow on a future Saturday in Badagry and London. Add Lagos, Accra, New York and Tokyo as coverage allows. Test different currencies, time zones, missing data, one result and an empty pool. Use synthetic people, never edit an existing user room.
- Confirm a partial departure survives reload, a return-time correction preserves departure and tentative interests survive later turns. Confirm a multi-answer message goes directly to an editable preview when complete.
- Test 10 distinct **eligible** candidates separately from 10 raw leads. Show three useful options, open more, choose a later result, refresh, then verify each person’s private costs, vote and final venue still refer to the same place.
- Test a known zero, a priced ticket, a sample menu item, a fixed meal, ranges, different currencies, mandatory charges, stale or conflicting sources and missing travel. Verify unknown totals never become free. A firm cap or access requirement that cannot be verified must block binding decisions server-side.
- Test closed venues, conflicting hours, no overlap, missing hours, optional travel, mixed consent, withdrawal and a return journey beyond the deadline. Ensure no unauthorised routing and no exposure of another member’s origin or constraint.
- Exercise disagreement, adjustment, ties, a late join, stale results after editing, provider timeout, quota exhaustion and retry. Preserve the current room and saved answers.
- Run [the dynamic design review](dynamic-ui.md#design-review-gate) with touch, keyboard, reduced motion, slow connections, blocked images and no map. Also test working maps and native subscriptions without a bridge.
- Run `npm run check` and affected browser scripts in [scripts](../../scripts). The merged baseline passed 173 tests. Record which checks used fixtures, live services or workarounds. Include screenshots, diagnostics without private data and remaining gaps in the next PR.

Check the deployment before testing. Development search quotas are shared across rooms. Inspect [planning](../../convex/planning.ts) for current limits. Do not reset counters or bypass checks to force a result.
