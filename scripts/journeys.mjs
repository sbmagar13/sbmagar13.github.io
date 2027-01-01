// The journeys behind the Journeys section of /status. Runs on a
// GitHub-hosted runner every hour and after every successful deploy
// (.github/workflows/journeys.yml), opens a real browser on the live site
// and does what a visitor does: takes the home model down and brings it
// back, searches, asks, plays, reads the status page, uses the terminal
// (e2e/journeys.spec.ts, run with playwright.live.config.ts). Pass or fail
// and the time each took are appended to journeys.json on the `journeys`
// branch, which the site reads back in the visitor's browser. The HTTP
// probe says a page answered 200; this says the page worked.
//
// When a journey fails, one issue labelled `incident` and `journey` is
// opened with what failed and what passed; the first walk where every
// journey passes comments and closes it. What happened and why is for a
// human to add afterwards; the mechanical parts are here.
//
// Usage: node scripts/journeys.mjs <out-file>
// Env:   SITE (default https://sagarbudhathoki.com),
//        GITHUB_TOKEN (to read the previous file without the raw cache,
//          and to open and close the issue; without it only the file is
//          written),
//        REPO (owner/name, default sbmagar13/sbmagar13.github.io),
//        DRY_RUN=1 (print the issue calls instead of making them),
//        JOURNEYS_FORCE_FAIL=<id> (treat that journey as failed, for
//          testing the issue path).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SITE = (process.env.SITE || 'https://sagarbudhathoki.com').replace(/\/$/, '');
const REPO = process.env.REPO || 'sbmagar13/sbmagar13.github.io';
const TOKEN = process.env.GITHUB_TOKEN || '';
const DRY = process.env.DRY_RUN === '1';
const FORCE_FAIL = process.env.JOURNEYS_FORCE_FAIL || '';
const OUT = process.argv[2];
const KEEP = 200;
const LABEL = 'journey';
// One walk is six short tests with one retry each, on two workers; a
// quarter of an hour is far more than it needs and far less than forever.
const WALK_TIMEOUT_MS = 15 * 60 * 1000;
// The journeys the spec is expected to carry. The report is the source of
// truth for what ran; this list only says what must have run, so a walk
// that crashes before writing a report is a failure, not a quiet "0 of 0".
const JOURNEYS = ['home-outage', 'palette-search', 'ask', 'play-bytes', 'terminal-help', 'status-live'];
const UA = 'sagarbudhathoki-journeys (+https://sagarbudhathoki.com/status/)';

if (!OUT) {
  console.error('usage: node scripts/journeys.mjs <out-file>');
  process.exit(2);
}

const log = (m) => console.log(`[journeys] ${m}`);
const warn = (m) => console.warn(`[journeys] ${m}`);
const short = (sha) => (sha ? sha.slice(0, 7) : 'unknown');

// ---- the previous file -----------------------------------------------------------

async function previous() {
  const headers = { 'User-Agent': UA };
  if (TOKEN) {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/journeys.json?ref=journeys`, {
        headers: { ...headers, Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github.raw+json' },
      });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
      warn(`previous via api: HTTP ${res.status}`);
    } catch (e) {
      warn(`previous via api: ${e.message}`);
    }
  }
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/journeys/journeys.json`, { headers });
    if (res.status === 404) return null;
    if (res.ok) return await res.json();
    warn(`previous via raw: HTTP ${res.status}`);
  } catch (e) {
    warn(`previous via raw: ${e.message}`);
  }
  return null;
}

// ---- what is live ----------------------------------------------------------------

async function liveSha() {
  try {
    const res = await fetch(`${SITE}/version.json?t=${Date.now()}`, { headers: { 'User-Agent': UA }, cache: 'no-store' });
    if (!res.ok) return null;
    const j = await res.json();
    return typeof j.sha === 'string' ? j.sha : null;
  } catch {
    return null;
  }
}

// ---- the walk ------------------------------------------------------------------------

function walk() {
  const dir = process.env.RUNNER_TEMP || path.join(ROOT, 'node_modules', '.scratch');
  fs.mkdirSync(dir, { recursive: true });
  const report = path.join(dir, `journeys-report-${Date.now()}.json`);
  try {
    execFileSync('npx', ['playwright', 'test', '-c', 'playwright.live.config.ts'], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, SITE, JOURNEYS_REPORT: report },
      timeout: WALK_TIMEOUT_MS,
    });
  } catch (e) {
    // A failing journey exits non-zero; that is a result, not an error.
    // Only a walk that left no report is worth a line here.
    if (!fs.existsSync(report)) warn(`playwright: ${String(e.message).split('\n')[0]}`);
  }
  return report;
}

// Playwright's JSON report: files are suites, describes are suites inside
// them, and the tests are specs wherever they sit.
function specs(suites, out = []) {
  for (const s of suites || []) {
    for (const sp of s.specs || []) out.push(sp);
    specs(s.suites, out);
  }
  return out;
}

function firstLine(message) {
  const lines = String(message || '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length ? lines[0].slice(0, 200) : null;
}

function parseReport(file) {
  let json;
  try {
    json = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    warn(`no report at ${file}: ${e.message}`);
    return [];
  }
  const out = [];
  for (const sp of specs(json.suites)) {
    const m = /^\[([a-z0-9-]+)\]\s*(.*)$/.exec(sp.title || '');
    if (!m) continue;
    const results = (sp.tests && sp.tests[0] && sp.tests[0].results) || [];
    // The last result is the outcome: a retry that passed counts as passed.
    const last = results[results.length - 1];
    if (!last) {
      out.push({ id: m[1], title: m[2], ok: false, ms: 0, retried: false, error: 'no result in the report' });
      continue;
    }
    const ok = last.status === 'passed';
    const j = { id: m[1], title: m[2], ok, ms: Math.round(last.duration || 0), retried: results.length > 1 };
    if (!ok) {
      j.error = firstLine(last.error && last.error.message) || (last.status === 'timedOut' ? 'timed out' : last.status === 'skipped' ? 'skipped' : 'failed');
    }
    out.push(j);
  }
  return out;
}

// ---- the issue ------------------------------------------------------------------------------

async function api(method, p, body) {
  if (DRY && method !== 'GET') {
    log(`dry run: ${method} ${p} ${body ? JSON.stringify(body).slice(0, 2000) : ''}`);
    return { status: method === 'POST' && p === '/issues' ? 201 : 200, json: { number: 0, html_url: `https://github.com/${REPO}/issues/0` } };
  }
  const headers = { 'User-Agent': UA, Accept: 'application/vnd.github+json' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`https://api.github.com/repos/${REPO}${p}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

async function openJourneyIssue() {
  const { status, json } = await api('GET', `/issues?labels=${LABEL}&state=open&per_page=5`);
  if (status !== 200 || !Array.isArray(json)) return null;
  const i = json.find((x) => !x.pull_request);
  return i ? { n: i.number, url: i.html_url } : null;
}

function runUrl() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  return GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null;
}

function issueBody(run, failed, passed) {
  const url = runUrl();
  const by = url ? `by [this run](${url}) of [the journeys workflow]` : 'by [the journeys workflow]';
  return [
    '## Opened by the journeys workflow',
    '',
    `**Walked** ${run.at} against the live site at \`${short(run.sha)}\`, ${by}(https://github.com/${REPO}/actions/workflows/journeys.yml): a real browser on a GitHub-hosted runner, doing what a visitor does.`,
    '',
    '**What failed**',
    '',
    ...failed.map((j) => `- **${j.title}** (\`${j.id}\`), after ${j.ms} ms${j.retried ? ', on the second try as well' : ''}: \`${j.error || 'failed'}\``),
    '',
    '**What passed**',
    '',
    ...(passed.length ? passed.map((j) => `- ${j.title} (\`${j.id}\`), ${j.ms} ms${j.retried ? ', on retry' : ''}`) : ['- nothing']),
    '',
    `The HTTP probe may still say up. A page can answer 200 and still not work; that is what a journey catches and a probe cannot. The walks are on [the status page](${SITE}/status/), under Journeys.`,
    '',
    '## What happened',
    '',
    '_For a human to write. The journey knows what it could not do, not why._',
    '',
    '---',
    '',
    'Opened automatically by `scripts/journeys.mjs`. The first walk where every journey passes comments and closes this issue; opening and closing are mechanical, the section above the line is the human part.',
  ].join('\n');
}

async function fileOrClose(run) {
  if (!TOKEN && !DRY) {
    log('no GITHUB_TOKEN; the issue is neither filed nor closed from here');
    return null;
  }
  const failed = run.journeys.filter((j) => !j.ok);
  const passed = run.journeys.filter((j) => j.ok);
  const open = await openJourneyIssue();
  if (failed.length) {
    if (open) {
      log(`journey issue #${open.n} is already open (${failed.map((j) => j.id).join(', ')} still failing)`);
      return open;
    }
    // 422 when the label exists already, which is every time but the first.
    const l = await api('POST', '/labels', { name: LABEL, color: '5a5750', description: 'Opened by the journeys workflow when a journey fails; closed by the first walk where every journey passes' });
    if (l.status !== 201 && l.status !== 422 && !DRY) warn(`label: HTTP ${l.status}`);
    const { status, json } = await api('POST', '/issues', {
      title: `Journey failed: ${failed[0].title} (${short(run.sha)})`,
      body: issueBody(run, failed, passed),
      labels: ['incident', LABEL],
    });
    if (status === 201 && json) {
      log(`opened journey issue #${json.number}: ${json.html_url}`);
      return { n: json.number, url: json.html_url };
    }
    warn(`could not open the issue: HTTP ${status}`);
    return null;
  }
  if (open) {
    await api('POST', `/issues/${open.n}/comments`, { body: `Every journey passed at ${run.at} against ${short(run.sha)}; closed automatically.` });
    const p = await api('PATCH', `/issues/${open.n}`, { state: 'closed', state_reason: 'completed' });
    log(p.status === 200 ? `closed journey issue #${open.n}` : `could not close #${open.n}: HTTP ${p.status}`);
  }
  return null;
}

// ---- main ---------------------------------------------------------------------------------

const prev = await previous();
const file = { v: 1, site: SITE, runs: Array.isArray(prev && prev.runs) ? prev.runs : [] };

const sha = await liveSha();
const at = new Date().toISOString();
log(`walking ${SITE} (${short(sha)})`);

const journeys = parseReport(walk());
// A journey the report does not mention did not run, and one that did not
// run did not pass.
for (const id of JOURNEYS) {
  if (!journeys.some((j) => j.id === id)) journeys.push({ id, title: id, ok: false, ms: 0, retried: false, error: 'the walk produced no result for this journey' });
}
if (FORCE_FAIL) {
  const j = journeys.find((x) => x.id === FORCE_FAIL);
  if (j) {
    j.ok = false;
    j.error = `forced by JOURNEYS_FORCE_FAIL (${FORCE_FAIL})`;
  } else warn(`JOURNEYS_FORCE_FAIL names ${FORCE_FAIL}, which is not a journey in the report`);
}

const run = { at, sha, journeys, passed: journeys.filter((j) => j.ok).length, total: journeys.length, issue: null };
for (const j of journeys) {
  log(`${j.ok ? 'pass' : 'FAIL'} ${j.id.padEnd(15)} ${String(j.ms).padStart(6)} ms${j.retried ? ' (on retry)' : ''}${j.error ? `: ${j.error}` : ''}`);
}
log(`${run.passed} of ${run.total} journeys passed against ${short(sha)}`);

try {
  run.issue = await fileOrClose(run);
} catch (e) {
  warn(`issue handling: ${e.message}`);
}
file.runs.push(run);
file.runs = file.runs.slice(-KEEP);
fs.writeFileSync(OUT, `${JSON.stringify(file)}\n`);
log(`wrote ${OUT} with ${file.runs.length} runs`);
process.exit(0);
