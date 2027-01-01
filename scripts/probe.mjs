// The probe behind /status. Runs on a GitHub-hosted runner every fifteen
// minutes (.github/workflows/probe.yml), asks the live site for three pages,
// and appends one row to probes.json on the `status` branch, which the site
// reads back in the visitor's browser. Up means every page answered 200
// within twenty seconds, after one retry. A failed probe is recorded as the
// whole interval down, because the probe cannot know when inside it the
// page came back.
//
// When the site goes from up to down, the probe opens an issue labelled
// `incident` with what it saw: the time, the codes, the deploy that
// preceded it, the budget it costs. When it goes from down to up, the probe
// comments with the duration and closes the issue. What happened and why
// is for a human to add afterwards; the mechanical parts are here.
//
// When the site goes down twice in a row within an hour of a deploy, the
// probe treats the deploy as the cause and rolls it back: it points the
// rollback branch at the previous good commit and dispatches the deploy
// workflow there. GitHub Pages then serves that version until main is fixed
// and pushed. The incident issue gets a comment saying so.
//
// Usage: node scripts/probe.mjs <out-file>
// Env:   GITHUB_TOKEN (to read the previous log without the raw cache, and
//          to open and close incidents; without it the probe only writes
//          the log),
//        REPO (owner/name, default sbmagar13/sbmagar13.github.io),
//        DRY_RUN=1 (print the issue calls instead of making them),
//        FORCE_CODE=503 (pretend the home page answered that; for testing
//          the incident path against a scratch repository),
//        FORCE_PREV_CODE=503 (pretend the previous probe saw that too),
//        ROLLBACK_WINDOW_MIN (default 60).

import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://sagarbudhathoki.com';
const PATHS = ['/', '/play/', '/search.json'];
const INTERVAL = 15 * 60;
// Thirty-one days of rows, so a rolling thirty-day window is always full.
const KEEP = Math.ceil((31 * 24 * 3600) / INTERVAL);
const TIMEOUT_MS = 20_000;
const RETRY_AFTER_MS = 10_000;
const SLO = 0.999;
const BUDGET_MIN = 30 * 24 * 60 * (1 - SLO);
const REPO = process.env.REPO || 'sbmagar13/sbmagar13.github.io';
const API = `https://api.github.com/repos/${REPO}`;
const TOKEN = process.env.GITHUB_TOKEN || '';
const DRY = process.env.DRY_RUN === '1';
const LABEL = 'incident';
const ROLLBACK_WINDOW_MIN = Number(process.env.ROLLBACK_WINDOW_MIN || 60);
const OUT = process.argv[2];

if (!OUT) {
  console.error('usage: node scripts/probe.mjs <out-file>');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'sagarbudhathoki-probe (+https://sagarbudhathoki.com/status/)';

const whenUTC = (t) => {
  const d = new Date(t * 1000);
  const day = d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const hm = d.toISOString().slice(11, 16);
  return `${hm} UTC, ${day}`;
};

function minutes(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

// ---- the checks --------------------------------------------------------------

async function hit(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const t0 = performance.now();
  try {
    const res = await fetch(`${SITE}${path}`, { signal: ctl.signal, redirect: 'manual', headers: { 'User-Agent': UA } });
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

// ---- the API -------------------------------------------------------------------

function headers(extra = {}) {
  const h = { 'User-Agent': UA, Accept: 'application/vnd.github+json', ...extra };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function api(method, path, body) {
  if (DRY && method !== 'GET') {
    console.log(`[probe] dry run: ${method} ${path} ${body ? JSON.stringify(body).slice(0, 400) : ''}`);
    return { status: 200, json: { number: 0, html_url: `${API}/issues/0` } };
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers: headers(body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

async function previous() {
  // Through the API when a token is there (no cache between runs), else
  // the raw file, which can lag by a few minutes.
  if (TOKEN) {
    try {
      const res = await fetch(`${API}/contents/probes.json?ref=status`, {
        headers: headers({ Accept: 'application/vnd.github.raw+json' }),
      });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
      console.warn(`[probe] previous log via api: HTTP ${res.status}`);
    } catch (e) {
      console.warn(`[probe] previous log via api: ${e.message}`);
    }
  }
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/status/probes.json`, { headers: { 'User-Agent': UA } });
    if (res.status === 404) return null;
    if (res.ok) return await res.json();
    console.warn(`[probe] previous log via raw: HTTP ${res.status}`);
  } catch (e) {
    console.warn(`[probe] previous log via raw: ${e.message}`);
  }
  return null;
}

// The deploy that was live when the probe failed: the newest completed,
// successful run of the deploy workflow.
async function lastDeploy() {
  try {
    const { status, json } = await api('GET', '/actions/workflows/deploy.yml/runs?per_page=15');
    if (status !== 200 || !Array.isArray(json?.workflow_runs)) return null;
    const r = json.workflow_runs
      .filter((x) => x.status === 'completed' && x.conclusion === 'success')
      .sort((a, b) => Date.parse(b.run_started_at || b.created_at) - Date.parse(a.run_started_at || a.created_at))[0];
    if (!r) return null;
    return {
      sha: r.head_sha,
      msg: ((r.head_commit && r.head_commit.message) || '').split('\n')[0].trim(),
      done: r.updated_at,
      url: r.html_url,
    };
  } catch (e) {
    console.warn(`[probe] deploy log: ${e.message}`);
    return null;
  }
}

async function openIncidents() {
  try {
    const { status, json } = await api('GET', `/issues?labels=${LABEL}&state=open&per_page=5`);
    if (status !== 200 || !Array.isArray(json)) return [];
    return json.filter((i) => !i.pull_request);
  } catch (e) {
    console.warn(`[probe] open incidents: ${e.message}`);
    return [];
  }
}

async function ensureLabel() {
  const { status } = await api('POST', '/labels', {
    name: LABEL,
    color: 'bd4111',
    description: 'Opened by the probe when the live site fails a check; closed by it when the check passes again',
  });
  // 422 means it is already there.
  if (status !== 201 && status !== 422 && status !== 200) console.warn(`[probe] label: HTTP ${status}`);
}

// ---- the rollback ------------------------------------------------------------------

// The last completed, successful deploys, newest first, with the branch
// they were built from.
async function recentDeploys() {
  const { status, json } = await api('GET', '/actions/workflows/deploy.yml/runs?per_page=20');
  if (status !== 200 || !Array.isArray(json?.workflow_runs)) return [];
  return json.workflow_runs
    .filter((r) => r.status === 'completed' && r.conclusion === 'success')
    .sort((a, b) => Date.parse(b.run_started_at || b.created_at) - Date.parse(a.run_started_at || a.created_at))
    .map((r) => ({
      sha: r.head_sha,
      branch: r.head_branch || 'main',
      done: r.updated_at,
      url: r.html_url,
      msg: ((r.head_commit && r.head_commit.message) || '').split('\n')[0].trim(),
    }));
}

// Two failed probes in a row, and a deploy from main went live less than
// ROLLBACK_WINDOW_MIN ago: put the previous good commit back. Never twice
// for the same deploy, never for a deploy that was itself a rollback.
async function rollback({ t, log }) {
  const runs = await recentDeploys();
  const r0 = runs[0];
  if (!r0) return null;
  if (r0.branch !== 'main') {
    console.log(`[probe] the newest deploy is from ${r0.branch}, not rolling back`);
    return null;
  }
  const ageMin = (t * 1000 - Date.parse(r0.done)) / 60000;
  if (!(ageMin >= 0 && ageMin <= ROLLBACK_WINDOW_MIN)) {
    console.log(`[probe] the newest deploy is ${Math.round(ageMin)} min old, outside the ${ROLLBACK_WINDOW_MIN} min window, not rolling back`);
    return null;
  }
  if (log.rollbacks.some((x) => x[1] === r0.sha)) {
    console.log(`[probe] ${r0.sha.slice(0, 7)} was already rolled back`);
    return null;
  }
  const r1 = runs.find((r) => r.sha !== r0.sha && r.branch === 'main');
  if (!r1) {
    console.log('[probe] no earlier deploy to roll back to');
    return null;
  }
  let ref = await api('PATCH', '/git/refs/heads/rollback', { sha: r1.sha, force: true });
  if (ref.status === 404 || ref.status === 422) ref = await api('POST', '/git/refs', { ref: 'refs/heads/rollback', sha: r1.sha });
  if (ref.status >= 300 && !DRY) {
    console.warn(`[probe] could not point the rollback branch: HTTP ${ref.status}`);
    return null;
  }
  const d = await api('POST', '/actions/workflows/deploy.yml/dispatches', { ref: 'rollback' });
  if (d.status !== 204 && !DRY) {
    console.warn(`[probe] could not dispatch the deploy: HTTP ${d.status}`);
    return null;
  }
  log.rollbacks.push([t, r0.sha, r1.sha]);
  console.log(`[probe] rolled back ${r0.sha.slice(0, 7)} to ${r1.sha.slice(0, 7)}; the deploy is dispatched from the rollback branch`);
  return { from: r0, to: r1 };
}

async function noteRollback(rb, t) {
  const open = await openIncidents();
  if (!open.length) return;
  const body = [
    `**Rolled back** ${whenUTC(t)}. Two probes in a row failed within an hour of a deploy, so the probe treated the deploy as the cause: the rollback branch now points at [\`${rb.to.sha.slice(0, 7)}\`](https://github.com/${REPO}/commit/${rb.to.sha}) "${rb.to.msg}" and the deploy workflow was dispatched there, replacing [\`${rb.from.sha.slice(0, 7)}\`](${rb.from.url}) "${rb.from.msg}".`,
    '',
    `main still points at \`${rb.from.sha.slice(0, 7)}\`. Fix it there and push, which deploys over the rollback; the next passing probe closes this issue either way. If the failure was not the deploy, the rollback did no harm, and pushing main again restores it.`,
  ].join('\n');
  const c = await api('POST', `/issues/${open[0].number}/comments`, { body });
  if (c.status !== 201 && !DRY) console.warn(`[probe] could not comment the rollback on #${open[0].number}: HTTP ${c.status}`);
}

// ---- the issue -------------------------------------------------------------------

function incidentTitle(t, bad) {
  const first = bad[0];
  const code = first[1].code === 0 ? 'no answer' : first[1].code;
  return `Probe failed: ${first[0]} ${code} (${whenUTC(t)})`;
}

function incidentBody({ t, results, bad, deploy, runUrl }) {
  const lines = results.map(([path, r]) =>
    r.code === 200
      ? `- \`${path}\` answered 200 in ${r.total} ms`
      : r.code === 0
        ? `- \`${path}\` did not answer within ${TIMEOUT_MS / 1000} s, after one retry`
        : `- \`${path}\` answered ${r.code}, after one retry`,
  );
  const deployLine = deploy
    ? `[\`${deploy.sha.slice(0, 7)}\`](${deploy.url}) "${deploy.msg}", live since ${whenUTC(Math.floor(Date.parse(deploy.done) / 1000))}`
    : 'not known (the deploy log could not be read)';
  return [
    '## Opened by the probe',
    '',
    `**Detected** ${whenUTC(t)} by [the probe](${runUrl}) from a GitHub-hosted runner, after one retry ten seconds later.`,
    '',
    '**What it saw**',
    '',
    ...lines,
    '',
    `**Deploy live at the time**: ${deployLine}`,
    '',
    `**Error budget**: a failed probe costs ${INTERVAL / 60} minutes of the ${BUDGET_MIN.toFixed(1)} the SLO allows per thirty days. The running total is on [the status page](${SITE}/status/).`,
    '',
    `**Where to start**: [the runbook](${SITE}/runbook/) runs the five checks (DNS, the edge, the last deploy, the probe, GitHub) from a browser and says what to do for each way this can fail.`,
    '',
    `The first failed check was \`${bad[0][0]}\`. GitHub Pages serves the last good build until a new one replaces it, so a failed deploy on its own does not cause this; a 404 after a deploy, a 5xx from the edge, or no answer at all does.`,
    '',
    `**If it was the deploy**: two failed probes in a row within an hour of a deploy roll the site back to the previous commit automatically, and a comment below says so when it happens.`,
    '',
    '## What happened',
    '',
    '_For a human to write. The probe knows what it saw, not why._',
    '',
    '## Timeline (UTC)',
    '',
    `- ${whenUTC(t).split(',')[0]} detected by the probe`,
    '',
    '## Follow-ups',
    '',
    '- [ ] Cause',
    '- [ ] What changes so it does not happen again',
    '',
    '---',
    '',
    'Opened automatically by `scripts/probe.mjs`. The next passing probe comments with the duration and closes this issue; opening and closing are mechanical, the sections above the line are the human part.',
  ].join('\n');
}

function recoveryComment({ t, opened, failed, log }) {
  const downMs = t * 1000 - Date.parse(opened);
  const burned = failed * (INTERVAL / 60);
  const since = Date.now() / 1000 - 30 * 24 * 3600;
  const inWindow = log.points.filter((p) => p[0] >= since);
  const bad = inWindow.filter((p) => p[1] !== 200).length;
  const left = Math.max(0, BUDGET_MIN - (bad * INTERVAL) / 60);
  return [
    `**Recovered** ${whenUTC(t)}. Every check answered 200.`,
    '',
    `Down for ${minutes(downMs)} by the probe's clock, ${failed} failed ${failed === 1 ? 'probe' : 'probes'} in that time, ${burned.toFixed(0)} min of error budget burned. ${left.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} min left in the thirty-day window.`,
    '',
    'Closed automatically by the next passing probe. If nothing was deployed in between, the cause may have been between the runner and the edge rather than the site; the write-up decides.',
  ].join('\n');
}

async function openIncident({ t, results, bad }) {
  const already = await openIncidents();
  if (already.length) {
    console.log(`[probe] incident #${already[0].number} is already open`);
    return;
  }
  const deploy = await lastDeploy();
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : `https://github.com/${REPO}/actions/workflows/probe.yml`;
  await ensureLabel();
  const { status, json } = await api('POST', '/issues', {
    title: incidentTitle(t, bad),
    body: incidentBody({ t, results, bad, deploy, runUrl }),
    labels: [LABEL],
  });
  if (status === 201 || (DRY && status === 200)) console.log(`[probe] opened incident #${json.number}: ${json.html_url}`);
  else console.warn(`[probe] could not open the incident: HTTP ${status} ${JSON.stringify(json).slice(0, 200)}`);
}

async function closeIncidents({ t, log }) {
  const open = await openIncidents();
  if (!open.length) return;
  for (const issue of open) {
    const openedAt = Math.floor(Date.parse(issue.created_at) / 1000);
    // Failed probes since the issue was opened, the one that opened it
    // included (it is recorded a moment before the issue exists).
    const failed = Math.max(1, log.points.filter((p) => p[0] >= openedAt - INTERVAL && p[0] < t && p[1] !== 200).length);
    const body = recoveryComment({ t, opened: issue.created_at, failed, log });
    const c = await api('POST', `/issues/${issue.number}/comments`, { body });
    if (c.status !== 201 && !DRY) console.warn(`[probe] could not comment on #${issue.number}: HTTP ${c.status}`);
    const p = await api('PATCH', `/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
    if (p.status === 200) console.log(`[probe] closed incident #${issue.number}`);
    else console.warn(`[probe] could not close #${issue.number}: HTTP ${p.status}`);
  }
}

// ---- the badge -------------------------------------------------------------------

// A small SVG next to the log, so the README (or anyone) can show the state
// without running the arithmetic: "site | up, 99.98%" over the last thirty
// days, or "site | down". Same paper and vermilion as the pages.
function badge(log, now) {
  const since = now - 30 * 24 * 3600;
  const pts = log.points.filter((p) => p[0] >= since);
  const ok = pts.filter((p) => p[1] === 200).length;
  const up = pts.length ? pts[pts.length - 1][1] === 200 : true;
  const ratio = pts.length ? ok / pts.length : 1;
  const pct = ratio >= 1 ? '100%' : ratio >= 0.9995 ? `${(ratio * 100).toFixed(3)}%` : `${(ratio * 100).toFixed(2)}%`;
  const right = up ? `up, ${pct}` : `down, ${pct}`;
  const color = up ? '#5a5750' : '#bd4111';
  const lw = 34;
  const rw = 7 + right.length * 6.4 + 7;
  const w = Math.round(lw + rw);
  const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="site: ${esc(right)}">
<title>site: ${esc(right)}</title>
<rect width="${lw}" height="20" fill="#1b1a17"/>
<rect x="${lw}" width="${w - lw}" height="20" fill="${color}"/>
<g fill="#f4f2ed" font-family="ui-monospace,Menlo,monospace" font-size="11">
<text x="7" y="14">site</text>
<text x="${lw + 7}" y="14">${esc(right)}</text>
</g>
</svg>
`;
}

// ---- main ------------------------------------------------------------------------

const prev = await previous();
const log = {
  v: 1,
  interval: INTERVAL,
  from: 'a GitHub-hosted runner',
  paths: PATHS,
  points: Array.isArray(prev?.points) ? prev.points : [],
  fails: Array.isArray(prev?.fails) ? prev.fails : [],
  // [epoch seconds, sha rolled back, sha rolled back to]
  rollbacks: Array.isArray(prev?.rollbacks) ? prev.rollbacks : [],
};
const prevWorst = process.env.FORCE_PREV_CODE ? Number(process.env.FORCE_PREV_CODE) : log.points.length ? log.points[log.points.length - 1][1] : null;

const t = Math.floor(Date.now() / 1000);
const results = [];
for (const path of PATHS) results.push([path, await probePath(path)]);
if (process.env.FORCE_CODE) results[0][1] = { ...results[0][1], code: Number(process.env.FORCE_CODE) };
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
fs.writeFileSync(path.join(path.dirname(OUT), 'badge.svg'), badge(log, t));
console.log(
  `[probe] ${new Date(t * 1000).toISOString()} ${worst === 200 ? 'up' : `down (${bad.map(([p, r]) => `${p} ${r.code}`).join(', ')})`}; home first byte ${home.ttfb} ms, full ${home.total} ms; ${log.points.length} rows kept`,
);

// The incident, on the transitions only (and on a failure with no history,
// since the first probe ever can also be the first failure). Without a
// token there is no way to write an issue, and the log is still the record.
if (TOKEN || DRY) {
  try {
    if (worst !== 200 && (prevWorst === null || prevWorst === 200)) await openIncident({ t, results, bad });
    else if (worst !== 200 && prevWorst !== null && prevWorst !== 200) {
      const rb = await rollback({ t, log });
      if (rb) {
        fs.writeFileSync(OUT, `${JSON.stringify(log)}\n`);
        await noteRollback(rb, t);
      }
    } else if (worst === 200 && prevWorst !== null && prevWorst !== 200) await closeIncidents({ t, log });
  } catch (e) {
    console.warn(`[probe] incident handling: ${e.message}`);
  }
} else if (worst !== 200) {
  console.log('[probe] no token, so no incident issue; the log records the failure');
}

// A bad probe is still a successful run: the log is the point.
process.exit(0);
