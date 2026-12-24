# brandraft.dev

The site at https://brandraft.dev: a home page, and one page per project on its
own subdomain. Each page is one object you can touch, made from that project's icon.

| Page | What it is |
| --- | --- |
| [home](https://brandraft.dev) | A raft carrying the projects. It floats on solved buoyancy, lit by the sun where you are; scrolling runs the next 24 hours. The wind that raises its swell also moves the cloth on Vanquished's standard, and its rocking swings the basket on Reach the Princess's tower. |
| [baker](https://baker.brandraft.dev) | Every food is a loaf. The end is its macros, its size is kcal per gram, the length you cut is the weight, so the volume is the calories. |
| [loopsters](https://loopsters.brandraft.dev) | A claw holds out today's Lobsters front page. Read it, tap a story, or pull the sheet off for the next. |
| [Ash](https://ash.brandraft.dev) | Every app on a stock Mac is an ash key. Type, and Ash's own search decides which ones fall. |

## Build

```sh
pnpm install --ignore-scripts
pnpm build      # dist/<site>, for the real domains
pnpm preview    # preview/, one tree with relative links; serve it with any static server
```

`build.mjs` bundles each page's script, inlines the CSS, and puts everything else
under `a/` with a hash in its name, cached for good. The home page fetches the
projects' files ahead of time, so opening one is quick; Vanquished and Reach the
Princess are games on their own sites, so home only links to them and opens the connection early. `src/`
has one script and one HTML file per page, plus `shapes.js` (the icons as solids),
`standard.js` (Vanquished's pole and cloth), `tower.js` (the Princess's tower) and `kit.js` (the renderer, springs,
and a pixel budget that backs off on slow devices).

In the preview, loopsters expects `hottest.json` in the shape `src/feed.js` returns.

## Deploy

Four Cloudflare Workers with static assets. Only loopsters has code: `src/feed.js`
serves the Lobsters front page from the edge cache and asks lobste.rs at most every
ten minutes per location. `deploy.sh` needs a scoped API token (keep the token and
account id in an env file with mode 600, outside the repo):

```sh
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... ./deploy.sh
```

`./deploy.sh --build-only` only builds. The old paths (`brandraft.dev/loopsters/`
and so on) redirect to the subdomains; see `static/_redirects`.

Fonts are under the SIL Open Font License; the licences are in `static/fonts/`.
