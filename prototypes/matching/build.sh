#!/bin/sh
set -eu
out=${1:?Pass an empty preview directory}
mkdir -p "$out/brand" "$out/fonts"
cp public/brand/sol-* public/brand/peekaboo.svg public/brand/activity-beach.svg "$out/brand/"
cp public/fonts/* "$out/fonts/"
cp src/app/Hugeicons-LICENSE.md "$out/"
cp prototypes/matching/index.html "$out/"
node_modules/.bin/esbuild prototypes/matching/match.jsx --external:/fonts/* --external:/brand/* --external:/illustrations/* --bundle --jsx=automatic --minify --define:OUTCOMES="$(node prototypes/matching/scenarios.mjs)" --outfile="$out/match.js"
