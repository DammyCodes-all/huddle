# Phase 4.8 map prototype · approved for integration

Start with Huddle’s existing Explore and Sol’s Matches screens at /playground/map. Compare phone and desktop before changing the design. Reuse existing components where they fit, and design new ones when they improve the experience. Keep each revision here until the owner explicitly approves the interactive prototype. Choosing a direction is only the start of review. After approval use the approved screen for integration.

Run `node prototypes/decision-map/build.mjs` from this checkout with dependencies installed. The standalone HTML in the workspace shared directory runs without Convex. The build uses the current workspace GroupMatch, VenueBrowser and VenueMap with preview-only substitutions in memory. Demo lets the reviewer jump between states. The back button returns to the current room. Prices, replies and outcomes are simulations. Choose Demo → Room · voting opens to see the waiting room change automatically after 4.5 seconds. The bell opens the shared pattern for room updates. The inbox and countdown are local to the current run. No push, email or WhatsApp requests are made.

Let’s adjust reuses the private conversation artwork and composer. Earlier messages are sample data. New exchanges remain in session storage in this tab. The compact voice recorder supports local playback with an editable example transcript. No audio is uploaded or saved. Sol’s responses are scripted. No model calls or live replanning occur. The original four map actions are restored. Review plan expands the itinerary and private cost controls.

The live basemap uses OpenFreeMap. The fallback uses an extract of OpenStreetMap data © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright), via [OpenMapTiles](https://openmaptiles.org/) and [OpenFreeMap](https://openfreemap.org/). To refresh geo.json, put decoded z12 tiles for x 2086–2088 and y 1973–1975 in /tmp/lagos12 as x-y.pbf and run data.mjs. Use #offline to check the fallback.

Use Demo → Notification artwork to see all eight room update illustrations together. This preview does not add sample events to the participant’s inbox.

Use ?review=plan to open the expanded ticket. The standalone review reuses the original four actions and venue-specific private cost dialog. The photo comes from the existing credited gallery asset. Other galleries use original graphic placeholders.
