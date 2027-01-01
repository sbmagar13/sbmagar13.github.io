// The arithmetic behind /status: availability and the error budget from the
// probe log, the four DORA measures from the deploy log. Pure, so the page,
// the line on the home page and a test can all ask the same questions and
// get the same answers. Nothing here touches the network or the DOM.

export const REPO = 'sbmagar13/sbmagar13.github.io';
// No status filter: that view of the API lags behind by hours; the list
// without it is current and is filtered here.
export const RUNS_URL = `https://api.github.com/repos/${REPO}/actions/workflows/deploy.yml/runs?per_page=100`;
export const PROBES_URL = `https://raw.githubusercontent.com/${REPO}/status/probes.json`;
export const WORKFLOW_URL = `https://github.com/${REPO}/blob/main/.github/workflows/probe.yml`;
export const STATUS_BRANCH_URL = `https://github.com/${REPO}/blob/status/probes.json`;

// The objective: three nines over a rolling thirty days.
export const SLO = 0.999;
export const WINDOW_DAYS = 30;
export const WINDOW_MIN = WINDOW_DAYS * 24 * 60;
export const BUDGET_MIN = WINDOW_MIN * (1 - SLO);

// ---- deploys ---------------------------------------------------------------

export interface Deploy {
  id: number;
  n: number;
  ok: boolean;
  // ISO timestamps: when the run started, when it finished, when the commit
  // it deployed was made.
  started: string;
  done: string;
  commit: string;
  sha: string;
  msg: string;
  url: string;
  // The branch the run was built from: main, or rollback when the probe
  // put a previous commit back. Absent in older snapshots.
  branch?: string;
}

interface ApiRun {
  id: number;
  run_number: number;
  status: string;
  conclusion: string | null;
  run_started_at?: string;
  created_at: string;
  updated_at: string;
  head_sha: string;
  head_branch?: string | null;
  html_url: string;
  head_commit?: { message?: string; timestamp?: string } | null;
}

/** The deploy log as the GitHub API returns it, reduced to what the page
 *  shows. Cancelled and skipped runs are not deploys and are dropped. */
export function parseRuns(json: unknown): Deploy[] {
  const runs = (json as { workflow_runs?: ApiRun[] } | null)?.workflow_runs;
  if (!Array.isArray(runs)) return [];
  return runs
    .filter((r) => r.status === 'completed' && (r.conclusion === 'success' || r.conclusion === 'failure'))
    .map((r) => ({
      id: r.id,
      n: r.run_number,
      ok: r.conclusion === 'success',
      started: r.run_started_at ?? r.created_at,
      done: r.updated_at,
      commit: r.head_commit?.timestamp ?? r.run_started_at ?? r.created_at,
      sha: r.head_sha,
      msg: (r.head_commit?.message ?? '').split('\n')[0].trim(),
      url: r.html_url,
      branch: r.head_branch ?? 'main',
    }))
    .sort((a, b) => Date.parse(b.started) - Date.parse(a.started));
}

export type Band = 'elite' | 'high' | 'medium' | 'low';

export interface Dora {
  // Deploys in the window, and the window itself.
  deploys: number;
  failures: number;
  days: number;
  since: string | null;
  // Successful deploys per day, averaged over the window.
  perDay: number;
  // Median commit-to-live, in ms. null without a successful deploy.
  leadMs: number | null;
  // Failed runs over all runs, 0 to 1.
  failRate: number;
  // Median gap from a failed run to the next success, in ms. null when
  // nothing ever failed, or nothing failed and then recovered.
  restoreMs: number | null;
  bands: { frequency: Band; lead: Band; fail: Band; restore: Band };
}

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** How long a run took, or null when the log cannot say: the API's
 *  updated_at is the finish time while a run is fresh, but it moves again
 *  months later when the logs expire, so anything over six hours is not
 *  believed. */
export function durationMs(d: Deploy): number | null {
  const ms = Date.parse(d.done) - Date.parse(d.started);
  return ms > 0 && ms < 6 * HOUR ? ms : null;
}

/** Commit to live, or null when the finish time is not believed. */
export function leadMs(d: Deploy): number | null {
  if (durationMs(d) === null) return null;
  return Math.max(0, Date.parse(d.done) - Date.parse(d.commit));
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// The four bands as the 2023 State of DevOps report draws them.
export function bandFrequency(perDay: number): Band {
  if (perDay >= 1) return 'elite';
  if (perDay >= 1 / 7) return 'high';
  if (perDay >= 1 / 30) return 'medium';
  return 'low';
}
export function bandLead(ms: number | null): Band {
  if (ms === null) return 'low';
  if (ms < DAY) return 'elite';
  if (ms < 7 * DAY) return 'high';
  if (ms < 30 * DAY) return 'medium';
  return 'low';
}
export function bandFail(rate: number): Band {
  if (rate <= 0.05) return 'elite';
  if (rate <= 0.1) return 'high';
  if (rate <= 0.15) return 'medium';
  return 'low';
}
export function bandRestore(ms: number | null, failures: number): Band {
  if (failures === 0) return 'elite';
  if (ms === null) return 'low';
  if (ms < HOUR) return 'elite';
  if (ms < DAY) return 'high';
  if (ms < 7 * DAY) return 'medium';
  return 'low';
}

/** DORA over the deploys in the last `days` days (default 90), measured at
 *  `now`. Lead time is commit to live; restore is failed run to next good
 *  run, which for a static site is the pipeline recovering, not the site. */
export function dora(all: Deploy[], now: number, days = 90): Dora {
  const from = now - days * DAY;
  const runs = all.filter((d) => Date.parse(d.started) >= from).sort((a, b) => Date.parse(a.started) - Date.parse(b.started));
  const good = runs.filter((d) => d.ok);
  const bad = runs.filter((d) => !d.ok);
  const since = runs.length ? runs[0].started : null;
  // The rate is over the whole window, quiet months included. Only a log
  // younger than the window shortens it: a site three weeks old has three
  // weeks of deploys, not ninety days of them.
  const oldest = all.reduce<number | null>((acc, d) => {
    const t = Date.parse(d.started);
    return acc === null || t < acc ? t : acc;
  }, null);
  const span = Math.max(DAY, oldest === null ? days * DAY : Math.min(days * DAY, now - oldest));
  const perDay = good.length / (span / DAY);
  const leads = good.map(leadMs).filter((x): x is number => x !== null);
  const restores: number[] = [];
  for (const f of bad) {
    if (durationMs(f) === null) continue;
    const next = good.find((g) => Date.parse(g.started) > Date.parse(f.done) && durationMs(g) !== null);
    if (next) restores.push(Date.parse(next.done) - Date.parse(f.done));
  }
  const failRate = runs.length ? bad.length / runs.length : 0;
  const lead = median(leads);
  const restoreMs = median(restores);
  return {
    deploys: runs.length,
    failures: bad.length,
    days: Math.round(span / DAY),
    since,
    perDay,
    leadMs: lead,
    failRate,
    restoreMs,
    bands: {
      frequency: bandFrequency(perDay),
      lead: bandLead(lead),
      fail: bandFail(failRate),
      restore: bandRestore(restoreMs, bad.length),
    },
  };
}

// ---- probes ----------------------------------------------------------------

// One row per probe: [epoch seconds, worst HTTP status (0 for no answer),
// first byte of the home page in ms, full home page in ms].
export type ProbePoint = [number, number, number, number];

export interface ProbeLog {
  v: number;
  // Seconds between probes.
  interval: number;
  from: string;
  paths: string[];
  points: ProbePoint[];
  // [epoch seconds, path, status] for every path that did not answer 200.
  fails: [number, string, number][];
  // [epoch seconds, sha rolled back, sha rolled back to], when the probe
  // put a previous commit back after a deploy went wrong.
  rollbacks?: [number, string, string][];
}

export function parseProbes(json: unknown): ProbeLog | null {
  const p = json as Partial<ProbeLog> | null;
  if (!p || !Array.isArray(p.points) || typeof p.interval !== 'number') return null;
  return {
    v: typeof p.v === 'number' ? p.v : 1,
    interval: p.interval,
    from: typeof p.from === 'string' ? p.from : 'a GitHub-hosted runner',
    paths: Array.isArray(p.paths) ? p.paths : [],
    points: p.points.filter((x): x is ProbePoint => Array.isArray(x) && x.length === 4),
    fails: Array.isArray(p.fails) ? p.fails : [],
    rollbacks: Array.isArray(p.rollbacks) ? p.rollbacks : [],
  };
}

export interface DayCell {
  // Start of the day, epoch ms, in UTC.
  day: number;
  probes: number;
  ok: number;
}

export interface Availability {
  probes: number;
  ok: number;
  // 0 to 1 over the probes in the window.
  ratio: number;
  // Minutes burned: one failed probe is the whole interval.
  downMin: number;
  budgetMin: number;
  leftMin: number;
  // Days covered by the probes in hand (the first month is shorter).
  daysMeasured: number;
  last: ProbePoint | null;
  up: boolean;
  days: DayCell[];
  // First byte of the home page for the last 24 hours, oldest first.
  recent: ProbePoint[];
}

/** Availability over the last WINDOW_DAYS days of the log, as of `now`. */
export function availability(log: ProbeLog | null, now: number): Availability {
  const from = now - WINDOW_DAYS * DAY;
  // Bounded on both sides: "as of" an earlier moment must not see the
  // probes that came after it (the strip can be scrubbed into the past).
  const pts = (log?.points ?? []).filter((p) => p[0] * 1000 >= from && p[0] * 1000 <= now).sort((a, b) => a[0] - b[0]);
  const interval = log?.interval ?? 900;
  const ok = pts.filter((p) => p[1] === 200).length;
  const fails = pts.length - ok;
  const downMin = (fails * interval) / 60;
  const last = pts.length ? pts[pts.length - 1] : null;
  const first = pts.length ? pts[0][0] * 1000 : now;
  const days: DayCell[] = [];
  for (let i = WINDOW_DAYS - 1; i >= 0; i--) {
    const day = Math.floor((now - i * DAY) / DAY) * DAY;
    const inDay = pts.filter((p) => p[0] * 1000 >= day && p[0] * 1000 < day + DAY);
    days.push({ day, probes: inDay.length, ok: inDay.filter((p) => p[1] === 200).length });
  }
  return {
    probes: pts.length,
    ok,
    ratio: pts.length ? ok / pts.length : 1,
    downMin,
    budgetMin: BUDGET_MIN,
    leftMin: Math.max(0, BUDGET_MIN - downMin),
    daysMeasured: pts.length ? Math.max(1, Math.ceil((now - first) / DAY)) : 0,
    last,
    up: last ? last[1] === 200 : true,
    days,
    recent: pts.filter((p) => p[0] * 1000 >= now - DAY),
  };
}

// ---- words -----------------------------------------------------------------

/** "4 min 12 s", "1 h 3 min", "2 d 4 h". */
export function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${s % 60} s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} min`;
  const d = Math.floor(h / 24);
  return `${d} d ${h % 24} h`;
}

/** "just now", "6 min ago", "3 h ago", "2 d ago". */
export function ago(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

/** Availability as a percentage with as many decimals as the nines need. */
export function percent(ratio: number): string {
  if (ratio >= 1) return '100';
  if (ratio >= 0.9995) return (ratio * 100).toFixed(3);
  return (ratio * 100).toFixed(2);
}

export const BAND_WORD: Record<Band, string> = { elite: 'Elite', high: 'High', medium: 'Medium', low: 'Low' };

// ---- incidents ---------------------------------------------------------------

// The probe opens an issue labelled `incident` when a check fails and closes
// it when the next check passes (scripts/probe.mjs). The page reads the
// list back from the Issues API; pull requests share that API and are
// dropped.
export const ISSUES_URL = `https://api.github.com/repos/${REPO}/issues?labels=incident&state=all&per_page=20`;
export const INCIDENTS_URL = `https://github.com/${REPO}/issues?q=label%3Aincident+sort%3Acreated-desc`;

export interface Incident {
  n: number;
  title: string;
  // ISO timestamps; closed is null while the incident is open.
  opened: string;
  closed: string | null;
  url: string;
}

interface ApiIssue {
  number: number;
  title: string;
  created_at: string;
  closed_at: string | null;
  html_url: string;
  pull_request?: unknown;
  labels?: { name?: string }[];
}

export function parseIncidents(json: unknown): Incident[] {
  if (!Array.isArray(json)) return [];
  return (json as ApiIssue[])
    .filter((i) => i && typeof i.number === 'number' && !i.pull_request && (i.labels ?? []).some((l) => l.name === 'incident'))
    .map((i) => ({ n: i.number, title: i.title, opened: i.created_at, closed: i.closed_at, url: i.html_url }))
    .sort((a, b) => Date.parse(b.opened) - Date.parse(a.opened));
}

/** How long an incident lasted, or has lasted so far, in ms. */
export function incidentMs(i: Incident, now: number): number {
  return Math.max(0, (i.closed ? Date.parse(i.closed) : now) - Date.parse(i.opened));
}

// ---- a deploy in progress ------------------------------------------------------

export interface ActiveRun {
  id: number;
  n: number;
  sha: string;
  msg: string;
  started: string;
  url: string;
  status: string;
}

/** The newest run that has not finished, or null. */
export function parseActive(json: unknown): ActiveRun | null {
  const runs = (json as { workflow_runs?: ApiRun[] } | null)?.workflow_runs;
  if (!Array.isArray(runs)) return null;
  const live = runs
    .filter((r) => r.status !== 'completed')
    .sort((a, b) => Date.parse(b.run_started_at ?? b.created_at) - Date.parse(a.run_started_at ?? a.created_at));
  const r = live[0];
  if (!r) return null;
  return {
    id: r.id,
    n: r.run_number,
    sha: r.head_sha,
    msg: (r.head_commit?.message ?? '').split('\n')[0].trim(),
    started: r.run_started_at ?? r.created_at,
    url: r.html_url,
    status: r.status,
  };
}

export const jobsUrl = (runId: number) => `https://api.github.com/repos/${REPO}/actions/runs/${runId}/jobs?per_page=20`;

export type StepState = 'done' | 'running' | 'queued' | 'failed' | 'skipped';

export interface Step {
  job: string;
  name: string;
  state: StepState;
  // ISO timestamps when the API has them.
  started: string | null;
  done: string | null;
}

interface ApiJob {
  name: string;
  status: string;
  conclusion: string | null;
  steps?: { name: string; status: string; conclusion: string | null; started_at?: string | null; completed_at?: string | null }[];
}

function stepState(status: string, conclusion: string | null): StepState {
  if (status === 'in_progress') return 'running';
  if (status !== 'completed') return 'queued';
  if (conclusion === 'success') return 'done';
  if (conclusion === 'skipped') return 'skipped';
  return 'failed';
}

/** Every step of every job of a run, in order, plus whether the run's jobs
 *  have all finished (the run itself flips to completed a moment later). */
export function parseJobs(json: unknown): { steps: Step[]; finished: boolean } {
  const jobs = (json as { jobs?: ApiJob[] } | null)?.jobs;
  if (!Array.isArray(jobs) || !jobs.length) return { steps: [], finished: false };
  const steps: Step[] = [];
  for (const j of jobs) {
    for (const s of j.steps ?? []) {
      steps.push({
        job: j.name,
        name: s.name,
        state: stepState(s.status, s.conclusion),
        started: s.started_at ?? null,
        done: s.completed_at ?? null,
      });
    }
  }
  return { steps, finished: jobs.every((j) => j.status === 'completed') };
}

// ---- quality -----------------------------------------------------------------

// After every deploy, a second workflow measures the live site (Lighthouse
// on a few pages, axe on every page in the sitemap) and keeps the result on
// the `quality` branch (scripts/quality.mjs). One run per deploy.
export const QUALITY_URL = `https://raw.githubusercontent.com/${REPO}/quality/quality.json`;
export const QUALITY_WORKFLOW_URL = `https://github.com/${REPO}/blob/main/.github/workflows/quality.yml`;
export const QUALITY_BRANCH_URL = `https://github.com/${REPO}/blob/quality/quality.json`;

export interface LighthouseScore {
  perf: number | null;
  a11y: number | null;
  bp: number | null;
  seo: number | null;
  fcp: number | null;
  lcp: number | null;
  tbt: number | null;
  cls: number | null;
}

export interface AxeSummary {
  pages: number;
  failed: number;
  violations: { critical: number; serious: number; moderate: number; minor: number };
  items: { path: string; id: string; impact: string; nodes: number }[];
}

export interface QualityRun {
  sha: string | null;
  at: string;
  lighthouse: Record<string, LighthouseScore>;
  axe: AxeSummary | null;
  // The issue the workflow opened for this grade, while it is open.
  issue: { n: number; url: string } | null;
}

export interface QualityLog {
  v: number;
  runs: QualityRun[];
}

function num(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}

export function parseQuality(json: unknown): QualityLog | null {
  const q = json as { v?: unknown; runs?: unknown } | null;
  if (!q || !Array.isArray(q.runs)) return null;
  const runs: QualityRun[] = [];
  for (const r of q.runs as Record<string, unknown>[]) {
    if (!r || typeof r.at !== 'string') continue;
    const lighthouse: Record<string, LighthouseScore> = {};
    const lh = (r.lighthouse ?? {}) as Record<string, Record<string, unknown>>;
    for (const [path, s] of Object.entries(lh)) {
      if (!s || typeof s !== 'object') continue;
      lighthouse[path] = {
        perf: num(s.perf),
        a11y: num(s.a11y),
        bp: num(s.bp),
        seo: num(s.seo),
        fcp: num(s.fcp),
        lcp: num(s.lcp),
        tbt: num(s.tbt),
        cls: num(s.cls),
      };
    }
    const a = r.axe as Record<string, unknown> | null | undefined;
    const v = (a?.violations ?? {}) as Record<string, unknown>;
    const axe: AxeSummary | null =
      a && typeof a === 'object' && typeof a.pages === 'number'
        ? {
            pages: a.pages,
            failed: num(a.failed) ?? 0,
            violations: {
              critical: num(v.critical) ?? 0,
              serious: num(v.serious) ?? 0,
              moderate: num(v.moderate) ?? 0,
              minor: num(v.minor) ?? 0,
            },
            items: Array.isArray(a.items)
              ? (a.items as Record<string, unknown>[])
                  .filter((i) => i && typeof i.path === 'string' && typeof i.id === 'string')
                  .map((i) => ({ path: i.path as string, id: i.id as string, impact: String(i.impact ?? ''), nodes: num(i.nodes) ?? 0 }))
              : [],
          }
        : null;
    const iss = r.issue as { n?: unknown; url?: unknown } | null | undefined;
    const issue = iss && typeof iss.n === 'number' && typeof iss.url === 'string' ? { n: iss.n, url: iss.url } : null;
    runs.push({ sha: typeof r.sha === 'string' ? r.sha : null, at: r.at, lighthouse, axe, issue });
  }
  return { v: num(q.v) ?? 1, runs: runs.sort((x, y) => Date.parse(x.at) - Date.parse(y.at)) };
}

/** The newest run, or null. */
export function latestQuality(q: QualityLog | null): QualityRun | null {
  return q && q.runs.length ? q.runs[q.runs.length - 1] : null;
}

/** Total axe violations in a run (every impact), or null without an axe pass. */
export function axeTotal(a: AxeSummary | null): number | null {
  if (!a) return null;
  return a.violations.critical + a.violations.serious + a.violations.moderate + a.violations.minor;
}

/** Lighthouse's own bands: 90 and up is good, 50 to 89 needs work, under 50 is poor. */
export function scoreBand(s: number | null): 'good' | 'ok' | 'poor' | 'none' {
  if (s === null) return 'none';
  if (s >= 90) return 'good';
  if (s >= 50) return 'ok';
  return 'poor';
}
