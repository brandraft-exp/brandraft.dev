# brandraft.dev

The site at https://brandraft.dev: a home page, and one page per project on its
own subdomain (loopsters, baker, Ash). Static files, served from Cloudflare's edge as a Worker
with static assets.

## Deploy

Four Workers with static assets and no code: `brandraft` serves the home at
brandraft.dev, and `brandraft-<project>` serves each project at
`<project>.brandraft.dev`. `deploy.sh` builds one folder per site from
`public/` into `dist/`, then deploys them all. It needs a scoped API token (keep
the token and account id in an env file with mode 600, outside the repo):

```sh
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... ./deploy.sh
```

`./deploy.sh --build-only` only builds. The old paths (`brandraft.dev/loopsters/`
and so on) redirect to the subdomains; see `public/_redirects`.

## Layout

- `public/index.html` is the home page. Each project tile embeds that project's
  page and plays it while it's on screen.
- `public/<project>/index.html` is a project page: a short film that loops over
  a web rebuild of the app's screen (`screen.html`), with the project's name,
  source and download on a pane of glass. `public/shared/film.js` runs the
  camera and the clock; `public/shared/page.css` is the page around the film.
- Add `?t=<seconds>` to a project page to hold one frame of its film.
