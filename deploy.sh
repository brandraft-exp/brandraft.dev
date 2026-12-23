#!/bin/sh
# Builds one folder per site into dist/ and deploys each to Cloudflare:
# brandraft.dev gets the home page, <project>.brandraft.dev its project.
set -eu
cd "$(dirname "$0")"
WRANGLER=${WRANGLER:-npx wrangler}

node build.mjs
[ "${1:-}" = "--build-only" ] && exit 0

# Projects first, so the home's links and prefetches never point at nothing.
for p in loopsters baker ash; do $WRANGLER deploy -c "wrangler.$p.jsonc"; done
$WRANGLER deploy -c wrangler.jsonc
