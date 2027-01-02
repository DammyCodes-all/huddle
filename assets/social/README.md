# Huddle link artwork

Run `python3 assets/social/export.py` with Playwright and Chromium installed. Set CHROMIUM if the executable is outside /usr/bin. Outputs are written to the workspace shared directory. The script renders eight 1200 × 630 images, 630 × 630 companion assets and a labeled sheet for design review. The export script leaves app routes and metadata alone. See [the published assets](../../public/og/) and [metadata](../../src/app/social-metadata.ts) for the versions in use.

The landing page represents the app. A room invite asks friends to help plan. An outing invite is for a guest receiving an agreed plan. The confirmed plan is the itinerary link for members. Each image maps to a public path in `src/social.ts`. All artwork uses public illustrations and generic text.

Room identifiers stay in URL fragments. The public path selects generic metadata before JavaScript loads. Keep tokens and private details out of preview HTML, images and descriptions. Clients choose how they crop and cache images.
