// The monthly review, drafted by the system. On the first of each month
// (.github/workflows/report.yml) this reads what the site recorded about
// itself over the previous month, the probe log, the deploy log, the
// incidents, the rollbacks, the quality runs and the journeys, and writes
// the review every SRE team holds as a markdown file on the `reports`
// branch, which the site renders under /reports. The human's part, what
// was decided, is added by hand afterwards (content/reports/<month>.md on
// main) and shown under the draft.
//
// Usage: node scripts/report.mjs <out-dir> [YYYY-MM]   (default: last month)
// Env:   REPO, GITHUB_TOKEN (for the API calls; without it the public rate
//        limit applies)

import fs from 'node:fs';
import path from 'node:path';

const REPO = process.env.REPO || 'sbmagar13/sbmagar13.github.io';
const TOKEN = process.env.GITHUB_TOKEN || '';
const UA = 'sagarbudhathoki-report';
const SLO = 0.999;
const OUT_DIR = process.argv[2];
if (!OUT_DIR) {
  console.error('usage: node scripts/report.mjs <out-dir> [YYYY-MM]');
  process.exit(2);
}

// ---- the month -------------------------------------------------------------------

function monthArg() {
  const arg = process.argv[3];
  if (arg && /^\d{4}-\d{2}$/.test(arg)) return arg;
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
const MONTH = monthArg();
const [Y, M] = MONTH.split('-').map(Number);
const START = Date.UTC(Y, M - 1, 1);
const END = Date.UTC(Y, M, 1);
const DAYS = Math.round((END - START) / 86400000);
const TITLE = new Date(START).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const inMonth = (iso) => {
  const t = Date.parse(iso);
  return t >= START && t < END;
};
const fmtDay = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtTime = (iso) => `${new Date(iso).toISOString().slice(11, 16)} UTC, ${fmtDay(iso)}`;
const minutes = (ms) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

// ---- sources -----------------------------------------------------------------------

async function getJson(url, headers = {}) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
const gh = (path) => getJson(`https://api.github.com/repos/${REPO}${path}`, { Accept: 'application/vnd.github+json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) });
const raw = (branch, file) => getJson(`https://raw.githubusercontent.com/${REPO}/${branch}/${file}?t=${Date.now()}`);

const [probes, quality, journeys, runsJson, issues] = await Promise.all([
  raw('status', 'probes.json'),
  raw('quality', 'quality.json'),
  raw('journeys', 'journeys.json'),
  gh('/actions/workflows/deploy.yml/runs?per_page=100'),
  gh('/issues?labels=incident&state=all&per_page=100'),
]);

// ---- availability --------------------------------------------------------------------

const interval = probes?.interval ?? 900;
const points = (probes?.points ?? []).filter((p) => p[0] * 1000 >= START && p[0] * 1000 < END);
const okPoints = points.filter((p) => p[1] === 200).length;
const failedPoints = points.length - okPoints;
const ratio = points.length ? okPoints / points.length : null;
const budgetMin = DAYS * 24 * 60 * (1 - SLO);
const burned = (failedPoints * interval) / 60;
const expected = Math.round((DAYS * 86400) / interval);
const firstProbe = points.length ? points[0][0] * 1000 : null;
const ttfbs = points.filter((p) => p[1] === 200 && p[2] > 0).map((p) => p[2]);
const rollbacks = (probes?.rollbacks ?? []).filter((r) => r[0] * 1000 >= START && r[0] * 1000 < END);

// ---- deploys ---------------------------------------------------------------------------

const runs = (runsJson?.workflow_runs ?? [])
  .filter((r) => r.status === 'completed' && (r.conclusion === 'success' || r.conclusion === 'failure') && inMonth(r.run_started_at || r.created_at))
  .sort((a, b) => Date.parse(a.run_started_at) - Date.parse(b.run_started_at));
const good = runs.filter((r) => r.conclusion === 'success');
const bad = runs.filter((r) => r.conclusion === 'failure');
const believable = (r) => {
  const ms = Date.parse(r.updated_at) - Date.parse(r.run_started_at);
  return ms > 0 && ms < 6 * 3600000 ? ms : null;
};
const leads = good.map((r) => (believable(r) !== null && r.head_commit?.timestamp ? Date.parse(r.updated_at) - Date.parse(r.head_commit.timestamp) : null)).filter((x) => x !== null && x >= 0);
const restores = [];
for (const f of bad) {
  const next = good.find((g) => Date.parse(g.run_started_at) > Date.parse(f.updated_at));
  if (next && believable(f) !== null) restores.push(Date.parse(next.updated_at) - Date.parse(f.updated_at));
}
const activeDays = Math.max(1, Math.min(DAYS, runs.length ? Math.ceil((Math.min(END, Date.now()) - Math.max(START, Date.parse(runs[0].run_started_at))) / 86400000) : DAYS));

// ---- incidents ---------------------------------------------------------------------------

const incidents = (Array.isArray(issues) ? issues : []).filter((i) => !i.pull_request && inMonth(i.created_at)).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

// ---- quality and journeys ------------------------------------------------------------------

const qRuns = (quality?.runs ?? []).filter((r) => inMonth(r.at));
const qPages = ['/', '/work/', '/play/', '/learn/', '/status/', '/trace/'];
const qSummary = qPages.map((p) => {
  const perfs = qRuns.map((r) => r.lighthouse?.[p]?.perf).filter((x) => typeof x === 'number');
  const a11y = qRuns.map((r) => r.lighthouse?.[p]?.a11y).filter((x) => typeof x === 'number');
  return { page: p, n: perfs.length, perfMin: perfs.length ? Math.min(...perfs) : null, perfMed: median(perfs), a11yMin: a11y.length ? Math.min(...a11y) : null };
}).filter((x) => x.n);
const axeLast = qRuns.length ? qRuns[qRuns.length - 1].axe : null;
const jRuns = (journeys?.runs ?? []).filter((r) => inMonth(r.at));
const jPassed = jRuns.reduce((a, r) => a + (r.passed ?? 0), 0);
const jTotal = jRuns.reduce((a, r) => a + (r.total ?? 0), 0);
const jFailed = {};
for (const r of jRuns) for (const j of r.journeys ?? []) if (!j.ok) jFailed[j.id] = (jFailed[j.id] ?? 0) + 1;

// ---- the words -----------------------------------------------------------------------------

const pct = (x) => (x === null ? 'no data' : x >= 1 ? '100%' : x >= 0.9995 ? `${(x * 100).toFixed(3)}%` : `${(x * 100).toFixed(2)}%`);
const lines = [];
const h = (s) => lines.push('', `## ${s}`, '');
lines.push(`# ${TITLE}: the monthly review`, '', `_Drafted by the system on ${fmtTime(new Date().toISOString())} from the probe log, the deploy log, the incident issues, the quality runs and the journeys. The decisions at the end are the human's part._`);

h('Availability');
if (!points.length) {
  lines.push(`No probes in ${TITLE}. The probe began after the month ended, or its log does not reach back this far.`);
} else {
  lines.push(
    `**${pct(ratio)}** over ${points.length} probes (${okPoints} up, ${failedPoints} down), against an objective of ${(SLO * 100).toFixed(1)}%.`,
    '',
    `The error budget for a ${DAYS}-day month is ${budgetMin.toFixed(1)} minutes; ${burned.toFixed(0)} were burned, ${Math.max(0, budgetMin - burned).toFixed(1)} were left.`,
    '',
    `The probe should have run about ${expected} times at one every ${interval / 60} minutes; it ran ${points.length} times${firstProbe && firstProbe > START + 86400000 ? `, the first on ${fmtDay(new Date(firstProbe).toISOString())}` : ''}. GitHub runs scheduled workflows late and sometimes not at all, and the gaps are part of the record: a gap is not downtime, it is a minute nobody looked.`,
  );
  if (ttfbs.length) lines.push('', `First byte of the home page from the runner: median ${Math.round(median(ttfbs))} ms, fastest ${Math.min(...ttfbs)} ms, slowest ${Math.max(...ttfbs)} ms.`);
}

h('Incidents');
if (!incidents.length) lines.push(`None opened in ${TITLE}.`);
else {
  for (const i of incidents) {
    const dur = i.closed_at ? minutes(Date.parse(i.closed_at) - Date.parse(i.created_at)) : 'still open';
    lines.push(`- [#${i.number}](${i.html_url}) ${i.title}, opened ${fmtTime(i.created_at)}, ${dur}.`);
  }
}
if (rollbacks.length) {
  lines.push('', `The probe rolled the site back ${rollbacks.length} ${rollbacks.length === 1 ? 'time' : 'times'}:`);
  for (const r of rollbacks) lines.push(`- ${fmtTime(new Date(r[0] * 1000).toISOString())}: from \`${r[1].slice(0, 7)}\` back to \`${r[2].slice(0, 7)}\`.`);
}

h('Delivery');
if (!runs.length) lines.push(`No deploys in ${TITLE}.`);
else {
  const perDay = good.length / activeDays;
  lines.push(
    `**${good.length} deploys** went through and **${bad.length}** failed, over ${activeDays} active ${activeDays === 1 ? 'day' : 'days'}: ${perDay >= 1 ? `${perDay.toFixed(1)} a day` : `${(perDay * 7).toFixed(1)} a week`}.`,
    '',
    `Lead time for changes, commit to live, median ${leads.length ? minutes(median(leads)) : 'no data'}. Change failure rate ${runs.length ? `${((bad.length / runs.length) * 100).toFixed(1)}%` : 'no data'}. Time to restore the pipeline after a failed deploy, median ${restores.length ? minutes(median(restores)) : bad.length ? 'no data' : 'nothing to restore'}.`,
    '',
    'What shipped, newest first:',
  );
  for (const r of [...good].reverse().slice(0, 40)) {
    const msg = (r.head_commit?.message ?? '').split('\n')[0].trim();
    lines.push(`- ${fmtDay(r.run_started_at)} \`${r.head_sha.slice(0, 7)}\`${r.head_branch && r.head_branch !== 'main' ? ` (${r.head_branch})` : ''} ${msg}`);
  }
  if (good.length > 40) lines.push(`- and ${good.length - 40} more.`);
}

h('Quality');
if (!qRuns.length) lines.push(`No quality runs in ${TITLE}.`);
else {
  lines.push(`${qRuns.length} ${qRuns.length === 1 ? 'run' : 'runs'} of Lighthouse and axe against the live site, one after each deploy.`, '', '| page | runs | perf, median | perf, lowest | a11y, lowest |', '|---|---|---|---|---|');
  for (const q of qSummary) lines.push(`| \`${q.page}\` | ${q.n} | ${q.perfMed ?? 'none'} | ${q.perfMin ?? 'none'} | ${q.a11yMin ?? 'none'} |`);
  if (axeLast) {
    const v = axeLast.violations ?? {};
    const total = (v.critical ?? 0) + (v.serious ?? 0) + (v.moderate ?? 0) + (v.minor ?? 0);
    lines.push('', `The last axe pass of the month checked ${axeLast.pages} pages and found ${total} ${total === 1 ? 'finding' : 'findings'}${total ? ` (${v.critical ?? 0} critical, ${v.serious ?? 0} serious, ${v.moderate ?? 0} moderate, ${v.minor ?? 0} minor)` : ''}.`);
    for (const i of (axeLast.items ?? []).slice(0, 8)) lines.push(`- ${i.impact}: \`${i.id}\` on \`${i.path}\`, ${i.nodes} ${i.nodes === 1 ? 'element' : 'elements'}`);
  }
}

h('Journeys');
if (!jRuns.length) lines.push(`No walks in ${TITLE}.`);
else {
  lines.push(`${jRuns.length} ${jRuns.length === 1 ? 'walk' : 'walks'} of the six journeys against the live site: ${jPassed} of ${jTotal} journeys passed${jTotal ? ` (${((jPassed / jTotal) * 100).toFixed(1)}%)` : ''}.`);
  const failedIds = Object.entries(jFailed);
  if (failedIds.length) {
    lines.push('', 'Journeys that failed at least once:');
    for (const [id, n] of failedIds) lines.push(`- \`${id}\`: ${n} ${n === 1 ? 'time' : 'times'}`);
  }
}

h('Decisions');
lines.push(
  '_For a human. The system knows what happened, not what to do about it._',
  '',
  '- Was the SLO the right one? Keep 99.9 percent, or change it, and why.',
  '- Did the error budget policy fire, and was that right?',
  '- Which of the findings above gets fixed this month?',
);

const md = `${lines.join('\n')}\n`;
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, `${MONTH}.md`), md);
fs.writeFileSync(path.join(OUT_DIR, `${MONTH}.json`), `${JSON.stringify({ month: MONTH, title: TITLE, draftedAt: new Date().toISOString() })}\n`);
console.log(`[report] ${MONTH}: ${points.length} probes, ${incidents.length} incidents, ${runs.length} deploys, ${qRuns.length} quality runs, ${jRuns.length} walks -> ${path.join(OUT_DIR, `${MONTH}.md`)}`);
