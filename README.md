# sagarbudhathoki.com

[![site: up or down, availability over thirty days](https://raw.githubusercontent.com/sbmagar13/sbmagar13.github.io/status/badge.svg)](https://sagarbudhathoki.com/status/)

Source for my personal site at https://sagarbudhathoki.com.

The home page is a working model of the platform I run for a living: a production region, a standby region, and a watcher region that holds the pager. Visitors get controls that break it (kill a task, run `KEYS *` on Redis, lose a region) and watch it fail over, with an incident log in plain sentences. Round trips to the three AWS regions are measured from the visitor's browser; the page theme follows the sun at the visitor's location. If you take both regions down, the rest of the page goes 503 until service is restored.

`/play` is a small arcade for anyone, not just people hiring: Ping (a daily latency geography game), Untangle (planarity puzzle drawn as rack cabling), On call (a pager reaction game), Cron (a drum machine where every row is a cron line), Rack lights (Lights Out on a rack), Runbook (a typing test made of real shell), Bisect (a daily git bisect puzzle), Bytes (2048 with storage sizes), Status (a daily HTTP status code quiz) and Queue (a daily queueing game: sixty seconds of traffic, workers that cost credits and warm up, an SLO on the p95 wait). Every game teaches as it goes (commands explain themselves once typed, each status code and alert symptom gets its line, the bisect log reads as a real git session, the drum machine decodes each row's cron expression in words, the ladder on Rack lights runs on a GF(2) solver, and Ping places every answer on a physical scale); each game folder keeps its logic pure in `logic.ts` and its content in data files beside it. Eight of the ten have a daily (`play:<slug>:<dayIndex>` in local storage, read by the hub's dailies strip and the "Your numbers" section); daily games keep streaks and make challenge links (`?c=<day>.<score>`) that open the same puzzle for a friend with no backend. The smoke suite runs on Chromium by default; `npm run test:e2e:all` adds Desktop Safari, Firefox and an iPhone 13 profile after a one-time `npx playwright install webkit firefox`. Share images under `public/og/` come from `node scripts/og-play.mjs` with the dev server up; the WebP copies of the blog covers come from `node scripts/covers.mjs`. `/tools` holds twelve client-side utilities: a cron explainer, chmod, CIDR, timestamps, base64, a JWT decoder, exit codes, ports, a bytes converter, dig over DNS over HTTPS (the one tool that sends a name off the page), hashes and ids, and a backoff calculator. There is also a Vim trainer (`/vim`), a fake shell (`/terminal`) with `help`, `about`, `projects`, `skills`, `blog` and `ask`, and the previous Three.js front door (`/3d`). `/learn` is a field guide (`src/app/learn/`, registry in `pages.ts`, frame in `src/components/Learn/`): the visitor's own page load timed from Navigation Timing, the latency ladder with their measured round trips, the nines with error budget and composition arithmetic, the handshake before the first byte drawn with the visitor's round trip, and an on-call glossary; a daily checked fact comes from `src/data/facts.ts`. `/cheatsheet` is one printable page built from the same data modules as the tools and the field guide, `/map` is a floor plan of every page with the visited rooms inked from local storage (and a forget-me button), and Cmd K on any page opens a palette (`src/components/Palette/`) over `/search.json`, a build-time index of every page, game, tool, term, port, status code, fact and post. `/me` is Sagar as a container image (`src/lib/image.ts`): twelve true layers from the career data, each pulled from a different page of the site (a room visit, a won game, the outage, a terminal command) and announced by the toast; the halftone portrait at `/me` (`src/components/Me/Portrait.tsx`, a canvas of dots divided among the layers by a seeded shuffle) fills in as layers land, each layer develops one tile of the photograph (`TILE_OF` in `image.ts`), and `docker run` shows the whole picture. `/drill` is an on-call scavenger hunt (`src/lib/drill.ts`, watcher in `src/components/Drill/DrillWatch.tsx`): five real steps across the site (restore the model, dig, win Bisect, read the postmortem, open the write-up) complete on their own as they happen, against a clock whose final time is the visitor's MTTR. Thirty stamps (`src/lib/discoveries.ts`) are scattered across all of it, for playing well and for doing things you were not supposed to; they are listed at the bottom of `/play` and live only in the visitor's browser.

The site works without a network. `src/app/sw.js/route.ts` writes a small service worker to `/sw.js` at export time, stamped with the build time so every deploy is a new file. On install it caches the app shell (the home page, `/play` and the nine games, `/tools`, `/learn` and its four pages, the cheat sheet, the map, `/offline`, the manifest and `/search.json`) plus the scripts, styles and fonts those pages load; after that, hashed build output is served cache first and pages network first with the cached copy as the fallback, so anything you opened while online opens again on a plane. A navigation with nothing cached gets `/offline/`, and the footer line says when you are offline. Nothing cross origin is ever cached, and the worker is not registered against the dev server.

## Stack

- Next.js 15 (App Router, static export)
- React 19, TypeScript
- Tailwind 4 plus CSS modules; design tokens on `html[data-theme]` in `src/app/globals.css`
- Archivo (variable width axis) and IBM Plex Mono via `next/font`
- framer-motion for transitions on the older routes
- @react-three/fiber + drei for the `/3d` route (dynamic-loaded)
- xterm for the terminal feel
- Playwright smoke tests against the static export (`npm run test:e2e`)
- gray-matter + remark for the blog posts in `content/blog/`

## Local dev

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Build

```bash
npm run build
```

Outputs static files to `out/`. The build also touches `out/.nojekyll` so GitHub Pages serves the underscore-prefixed Next.js assets.

## Deploy

Deploys run on every push to `main` via `.github/workflows/deploy.yml`. The workflow builds, writes the `CNAME` for `sagarbudhathoki.com`, and pushes to the `gh-pages` branch.

To deploy manually: `npm run deploy` (uses the `gh-pages` package).

A second workflow, `.github/workflows/probe.yml`, runs `scripts/probe.mjs` every fifteen minutes (at seven, twenty-two, thirty-seven and fifty-two past, off the top of the hour where GitHub drops scheduled runs) and after every deploy: it asks the live site for three pages from a GitHub-hosted runner and rewrites `probes.json` on the orphan `status` branch (one commit, force-pushed each time, so the branch never grows). `/status` reads that file, the deploy log and the incident list from the GitHub API in the browser; `scripts/fetch-github.mjs` (the prebuild step) takes a snapshot of all three into `src/data/github.json` for the server render. GitHub switches scheduled workflows off after sixty days without a push; re-enable it from the Actions tab if that happens.

When a probe fails after the site was up, the probe opens a GitHub issue labelled `incident` (the time, the codes, the deploy that was live, the budget it costs, and empty "What happened" and "Follow-ups" sections for a human); the next passing probe comments with the duration and closes it. The workflow needs `issues: write` for that. `DRY_RUN=1 FORCE_CODE=503 node scripts/probe.mjs /tmp/p.json` prints what it would file without filing it.

A third workflow, `.github/workflows/quality.yml`, runs after every successful deploy (and never inside it, so it cannot slow a release): `scripts/quality.mjs` waits until `/version.json` on the live site reports the deployed commit, runs Lighthouse on six pages and axe on every page in the sitemap against the live site, and rewrites `quality.json` on the orphan `quality` branch. The Quality section of `/status` reads it back, with the trend across deploys. `SITE=http://localhost:4173 LH_PAGES=/ AXE_LIMIT=5 node scripts/quality.mjs /tmp/q.json` runs it by hand against a local export (needs Playwright's Chromium).

The probe also writes `badge.svg` next to its log, which is the badge at the top of this file. `/runbook` is the runbook for all of it, with the checks runnable from a browser, and `/machines` lists every machine-readable surface with a `curl` for each (also as `/openapi.json`).

A bad grade files itself: accessibility under 100 on a measured page, a critical or serious axe finding anywhere in the sitemap, or performance under 70 opens an issue labelled `quality`, and the first clean run closes it (`issues: write` on the workflow; `DRY_RUN=1` prints the calls).

## Policies with teeth

`scripts/budget-gate.mjs` runs at the start of every deploy from main: it reads the probe log, works out the thirty-day error budget, and fails the run when the budget is spent, unless the commit message contains `[budget]`. Rollbacks (dispatched from the `rollback` branch) skip the gate. `BUDGET_FAKE_FAILED=5 node scripts/budget-gate.mjs` shows the refusal.

When two probes in a row fail within an hour of a deploy from main, `scripts/probe.mjs` rolls the site back: it points the `rollback` branch at the previous good commit, dispatches `deploy.yml` there (`actions: write`), records it in `probes.json` under `rollbacks`, and comments on the open incident. `DRY_RUN=1 FORCE_CODE=503 FORCE_PREV_CODE=503 ROLLBACK_WINDOW_MIN=100000 node scripts/probe.mjs /tmp/p.json` prints the calls.

`.github/workflows/journeys.yml` walks the live site with a real browser every hour and after every deploy: `scripts/journeys.mjs` runs the six journeys in `e2e/journeys.spec.ts` against production (`playwright.live.config.ts`), keeps the results on the orphan `journeys` branch, and opens an incident labelled `journey` when one fails. `/status` shows the last walk and the pass rate.

## The monthly review

`.github/workflows/report.yml` runs on the first of each month (and on demand with a `month` input): `scripts/report.mjs` drafts the review of the month before from the probe log, the deploy log, the incident issues, the rollbacks, the quality runs and the journeys, as Markdown, and keeps it on the `reports` branch with an `index.json`; the workflow then dispatches a deploy. The prebuild fetches the branch into `src/data/reports.json` and `/reports/<month>/` renders it. The human's decisions go in `content/reports/<month>.md` on main and show under the draft. `node scripts/report.mjs /tmp/reports 2026-12` drafts a month by hand.

`.github/dependabot.yml` keeps npm and the Actions up to date weekly, grouped. `/accessibility` is the accessibility statement, with the grader's live numbers rather than claims.

## Integrity

Right before the deploy, `scripts/integrity.mjs out` writes `out/integrity.json`, a SHA-256 and a size for every file the export serves (dotfiles, `CNAME` and the manifest itself left out). The workflow attests that file with `actions/attest-build-provenance` and copies the Sigstore bundle next to it as `out/integrity.sigstore.json`. `/verify` fetches both in the browser, hashes the page you are on and what it loaded, compares them with the manifest, checks the manifest's digest against the attested subject, and looks the entry up in the public Rekor log; the full signature check is one command:

```
curl -sO https://sagarbudhathoki.com/integrity.json && gh attestation verify integrity.json --owner sbmagar13
```

`/system` draws the whole of the above as one diagram with every node's live state. `/.well-known/security.txt` says where to report a security issue.

## The image

Every deploy also builds the export into a container image, `ghcr.io/sbmagar13/sagarbudhathoki.com`, from the `Dockerfile` at the root (unprivileged nginx on Alpine, `nginx.conf` as the server block, `out/` as the document root, port 8080), for `linux/amd64` and `linux/arm64`, tagged with the short commit sha and `latest`, with build provenance attested through `actions/attest-build-provenance` so `gh attestation verify oci://ghcr.io/sbmagar13/sagarbudhathoki.com:latest --owner sbmagar13` ties an image to the run that built it. `public/k8s.yaml` is a Deployment and a Service for it, served by the site itself. `/run` has the commands. To build it by hand: `npm run build && docker build -t site .` then `docker run --rm -p 8080:8080 site`.

## Project layout

```
src/
  app/                # Next.js routes
    page.tsx          # home: hero, the system model, field notes, atlas, lab, writing
    3d/               # the Three.js scene (previous home)
    play/             # the arcade: games.ts is the registry, one folder per game
    tools/            # client-side utilities (cron, chmod, cidr, time, base64, jwt)
    terminal/ vim/    # the shell and the Vim trainer
    work/ blog/ resume/ colophon/ writing/
    sitemap.ts        # SEO
    robots.ts         # SEO
  components/
    System/           # the platform model: sim.ts (state + tick), System.tsx (board, controls, log)
    Atlas/            # the map: geo, time-zone lookup, browser-side region pings
    Site/             # shared chrome: nav, footer, theme, page shell, visitor store
    Play/             # shared game pieces: seeded random, storage, share, the game page frame
    Terminal/         # the fake shell + commands
    Experience3D/     # 3D-route pieces
  data/career.ts      # single source of truth for every career fact
  lib/ hooks/ utils/
content/blog/         # markdown posts
public/               # static assets
examples/             # portfolio sample infra (Docker, k8s, Terraform). Not used to deploy this site.
```

## Adding a blog post

Drop a markdown file with frontmatter into `content/blog/`. Restart dev or rebuild.

## License

Personal portfolio. Code is mine. Feel free to read it for ideas, don't clone it wholesale.
