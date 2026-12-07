#!/bin/sh
# Builds one folder per site from public/ and deploys each to Cloudflare:
# brandraft.dev gets the home page, <project>.brandraft.dev gets that project's
# folder plus the shared film code and fonts.
set -eu
cd "$(dirname "$0")"
WRANGLER=${WRANGLER:-npx wrangler}
PROJECTS="loopsters baker ash"

rm -rf dist && mkdir -p dist/home
cp -r public/index.html public/404.html public/favicon.svg public/_redirects public/assets dist/home/
for p in $PROJECTS; do
  mkdir -p "dist/$p"
  cp -r "public/$p/." public/shared public/assets public/404.html public/favicon.svg "dist/$p/"
done
[ "${1:-}" = "--build-only" ] && exit 0

# Projects first, so the home's links and redirects never point at nothing.
for p in $PROJECTS; do $WRANGLER deploy -c "wrangler.$p.jsonc"; done
$WRANGLER deploy -c wrangler.jsonc
