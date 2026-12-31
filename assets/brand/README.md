# Huddle identity · first proof

[Review at 400 and 116 px](review.png) alongside [guide page 2](../../docs/Huddle-Brand-Guide.pdf). The lettering and face are hand-drawn SVG paths based on that reference. Use Wordmark by default in navigation and wherever Sol already appears. Reserve Peekaboo for screens without a separate Sol illustration. Use the light variant on cobalt. Allow at least one lowercase h of clear space around the mark in layouts. For very narrow or short spaces use Wordmark or Sol.

Edit sol.svg and wordmark.svg here. Run `node assets/brand/build.mjs` after npm ci at the project root to regenerate [delivery assets](../../public/brand) with Sharp from the current Next.js installation. Review the mask when changing proportions. Use SVG via img for static presentation so internal IDs stay isolated. PNGs provide transparent 1× and 2× versions. Solid app icons have reserved edge padding. Icons are exported only, pending app integration.

The [Lagos illustration](../../public/illustrations/lagos-1440.webp) was generated with OpenAI image generation using page 5 of the Huddle guide as a reference. Use the 768 px version on smaller screens. The imagined park, skyline and bridge are decorative scenery for onboarding. Do not present them as a real destination, venue photograph or route.

## Phase 1 review

Run `npm run dev` and open `/playground` locally. Test keyboard navigation, a blank amount, a changed selection, confirmation and reduced motion. No answers leave the preview. The route returns 404 in production.

The [full-body illustrations](poses.mjs) follow page 3 of the brand guide. They share eyes, smiles, gloves and trainers with pose-specific silhouettes. The compact logo and pins retain the round face in sol.svg. [art.mjs](art.mjs) generates the set alongside the four activity stickers and four pins. SVG is the primary format. Each full-body SVG animates into its pose once. Welcome also blinks. Use [SolPose](../../src/app/sol-pose.tsx) to select the static PNGs for reduced motion. After regeneration run `npm test` to verify the exports.

Local Latin fonts come from Fontsource Fredoka and Nunito Sans 5.3.1. Noto Sans from Google Fonts supplies only U+20A6 via a fontTools subset. See [fonts and licenses](../../public/fonts).
