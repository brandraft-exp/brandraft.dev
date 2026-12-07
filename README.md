# brandraft.dev

The site at https://brandraft.dev: a home page and one page per project
(loopsters, baker, Ash). Static files, served from Cloudflare's edge as a Worker
with static assets.

## Deploy

The Worker is named `brandraft`. Deploy from a terminal with a scoped API token
(keep the token and account id in an env file with mode 600, outside the repo):

```sh
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npx wrangler deploy
```

or connect this repository once in the Cloudflare dashboard: Workers & Pages,
Create, Import a repository, pick `Brandraft/brandraft.dev`. Cloudflare reads
`wrangler.jsonc`, binds the custom domain `brandraft.dev`, and redeploys on every
push to `main`. No build step: the site is the `public/` directory.


## Layout

- `public/index.html` is the home page. Each project tile embeds that project's
  page and plays it while it's on screen.
- `public/<project>/index.html` is a project page: a short film that loops over
  a web rebuild of the app's screen (`screen.html`), with the project's name,
  source and download on a pane of glass. `public/shared/film.js` runs the
  camera and the clock; `public/shared/page.css` is the page around the film.
- Add `?t=<seconds>` to a project page to hold one frame of its film.
