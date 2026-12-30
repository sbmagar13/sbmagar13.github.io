// The probe behind /status. Runs on a GitHub-hosted runner every fifteen
// minutes (.github/workflows/probe.yml), asks the live site for three pages,
// and appends one row to probes.json on the `status` branch, which the site
// reads back in the visitor's browser. Up means every page answered 200
// within twenty seconds, after one retry. A failed probe is recorded as the
// whole interval down, because the probe cannot know when inside it the
// page came back.
//
// Usage: node scripts/probe.mjs <out-file>
// Env:   GITHUB_TOKEN (to read the previous log without the raw cache),
//        REPO (owner/name, default sbmagar13/sbmagar13.github.io)

import fs from 'node:fs';

const SITE = 'https://sagarbudhathoki.com';
const PATHS = ['/', '/play/', '/search.json'];
const INTERVAL = 15 * 60;
// Thirty-one days of rows, so a rolling thirty-day window is always full.
const KEEP = Math.ceil((31 * 24 * 3600) / INTERVAL);
const TIMEOUT_MS = 20_000;
const RETRY_AFTER_MS = 10_000;
const REPO = process.env.REPO || 'sbmagar13/sbmagar13.github.io';
const OUT = process.argv[2];

if (!OUT) {
  console.error('usage: node scripts/probe.mjs <out-file>');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function hit(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const t0 = performance.now();
  try {
    const res = await fetch(`${SITE}${path}`, {
      signal: ctl.signal,
      redirect: 'manual',
      headers: { 'User-Agent': 'sagarbudhathoki-probe (+https://sagarbudhathoki.com/status/)' },
    });
    const ttfb = performance.now() - t0;
    await res.arrayBuffer();
    const total = performance.now() - t0;
    return { code: res.status, ttfb: Math.round(ttfb), total: Math.round(total) };
  } catch {
    return { code: 0, ttfb: 0, total: 0 };
  } finally {
    clearTimeout(timer);
  }
}

async function probePath(path) {
  const first = await hit(path);
  if (first.code === 200) return first;
  await sleep(RETRY_AFTER_MS);
  const second = await hit(path);
  return second.code === 200 ? second : second.code ? second : first;
}

async function previous() {
  const headers = { 'User-Agent': 'sagarbudhathoki-probe' };
  // Through the API when a token is there (no cache between runs), else
  // the raw file, which can lag by a few minutes.
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    headers.Accept = 'application/vnd.github.raw+json';
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/probes.json?ref=status`, { headers });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
      console.warn(`[probe] previous log via api: HTTP ${res.status}`);
    } catch (e) {
      console.warn(`[probe] previous log via api: ${e.message}`);
    }
  }
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/status/probes.json`, { headers });
    if (res.status === 404) return null;
    if (res.ok) return await res.json();
    console.warn(`[probe] previous log via raw: HTTP ${res.status}`);
  } catch (e) {
    console.warn(`[probe] previous log via raw: ${e.message}`);
  }
  return null;
}

const prev = await previous();
const log = {
  v: 1,
  interval: INTERVAL,
  from: 'a GitHub-hosted runner',
  paths: PATHS,
  points: Array.isArray(prev?.points) ? prev.points : [],
  fails: Array.isArray(prev?.fails) ? prev.fails : [],
};

const t = Math.floor(Date.now() / 1000);
const results = [];
for (const path of PATHS) results.push([path, await probePath(path)]);
const home = results[0][1];
const bad = results.filter(([, r]) => r.code !== 200);
const worst = bad.length ? bad[0][1].code : 200;
log.points.push([t, worst, home.ttfb, home.total]);
for (const [path, r] of bad) log.fails.push([t, path, r.code]);

// Keep the window, and the failures inside it.
log.points = log.points.slice(-KEEP);
const oldest = log.points.length ? log.points[0][0] : t;
log.fails = log.fails.filter((f) => f[0] >= oldest).slice(-500);

fs.writeFileSync(OUT, `${JSON.stringify(log)}\n`);
console.log(
  `[probe] ${new Date(t * 1000).toISOString()} ${worst === 200 ? 'up' : `down (${bad.map(([p, r]) => `${p} ${r.code}`).join(', ')})`}; home first byte ${home.ttfb} ms, full ${home.total} ms; ${log.points.length} rows kept`,
);
// A bad probe is still a successful run: the log is the point.
process.exit(0);
