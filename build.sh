#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SRC="$ROOT/src"
DIST="$ROOT/dist"

rm -rf "$DIST"
mkdir -p "$DIST/assets"

# TypeScript -> minified browser JS
bun build "$SRC/script.ts" --outfile="$DIST/script.js" --target browser --format iife --minify

# CSS -> minified CSS
bun build "$SRC/styles.css" --outfile="$DIST/styles.css" --minify

# Static assets
cp -R "$SRC/assets/." "$DIST/assets/"
if [ -f "$SRC/CNAME" ]; then
  cp "$SRC/CNAME" "$DIST/CNAME"
fi

# HTML -> minified HTML
for page in "$SRC"/*.html; do
  name="$(basename "$page")"
  bunx html-minifier-terser \
    --collapse-whitespace \
    --remove-comments \
    --remove-redundant-attributes \
    --remove-script-type-attributes \
    --remove-style-link-type-attributes \
    --use-short-doctype \
    --minify-css true \
    --minify-js true \
    -o "$DIST/$name" \
    "$page"
done

echo "Built minified site in $DIST"
