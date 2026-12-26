#!/bin/sh
set -eu
cd "$(dirname "$0")"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cp -R index.html *.css *.js icons ../../public/brand ../../public/fonts ../../public/illustrations "$dir/"
python3 -m http.server "${PORT:-3100}" --bind 127.0.0.1 --directory "$dir"
