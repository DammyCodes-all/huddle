# Huddle 4.9 invitation review

Run `node prototypes/reveal/build.mjs` from the repository with dependencies installed. Serve the resulting `Huddle-invitation.html` over HTTP. The preview reuses the map and offline extract from [4.8](../decision-map/README.md), Sol artwork, date formatting, venue credit and WhatsApp icon. The gallery photo attribution is under the information icon on the venue card.

Start after the group decision. Save an RSVP, open My costs and try Add to calendar. Google Calendar opens a prefilled draft. The .ics download works with Apple Calendar and Outlook. Use Demo to change the agreed time, test a fresh RSVP, replay the reveal or try admission as a new guest. Share invite opens a WhatsApp draft directly when you select Share on WhatsApp. The preview URL is owner-only. Appending #invite starts at the generic entry screen.

This is a client-side prototype. The gate illustrates admission and provides no security. Use fictional details only. The sample time change follows the same link in this browser through local storage. The RSVP stays in component state until refresh. Huddle sends no messages or membership changes. Opening the calendar or WhatsApp draft passes the sample details to that service. The approved flow is integrated separately in [ConfirmedPlan](../../src/app/confirmed-plan.tsx).
