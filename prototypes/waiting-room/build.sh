#!/bin/sh
# From the repo root, pass a dedicated static preview directory.
set -eu
out=${1:?Pass the preview directory}
mkdir -p "$out/brand" "$out/fonts"
cp public/brand/sol-* public/brand/peekaboo.svg "$out/brand/"
cp public/fonts/* "$out/fonts/"
cat src/tokens.css src/app/motion.css src/app/waiting-room.css > "$out/waiting.css"
cp prototypes/waiting-room/index.html "$out/waiting.html"
node_modules/.bin/esbuild prototypes/waiting-room/room.jsx --bundle --jsx=automatic --minify --outfile="$out/waiting.js"
