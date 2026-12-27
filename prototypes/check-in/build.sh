#!/bin/sh
# Run from the project root with a dedicated output directory.
set -eu
out=${1:?Pass the preview directory}
mkdir -p "$out/check-in" "$out/brand" "$out/fonts"
cp prototypes/check-in/index.html prototypes/check-in/check-in.css "$out/check-in/"
cp public/brand/sol-* public/brand/peekaboo.svg "$out/brand/"
cp public/fonts/* "$out/fonts/"
cp src/tokens.css "$out/"
node_modules/.bin/esbuild prototypes/check-in/check-in.jsx --bundle --jsx=automatic --minify --outfile="$out/check-in/check-in.js"
