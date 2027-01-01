// The arithmetic behind the Journeys section of /status. Every hour and
// after every deploy, a real browser on a GitHub-hosted runner walks six
// journeys through the live site (e2e/journeys.spec.ts, driven by
// scripts/journeys.mjs) and the outcome of each is kept on the `journeys`
// branch. Pure, so the page and a test ask the same questions and get
// the same answers. Nothing here touches the network or the DOM.

import { REPO } from './status';

export const JOURNEYS_URL = `https://raw.githubusercontent.com/${REPO}/journeys/journeys.json`;
export const JOURNEYS_WORKFLOW_URL = `https://github.com/${REPO}/blob/main/.github/workflows/journeys.yml`;
export const JOURNEYS_BRANCH_URL = `https://github.com/${REPO}/blob/journeys/journeys.json`;

export interface JourneyResult {
  // The stable id from the test title, e.g. home-outage.
  id: string;
  title: string;
  ok: boolean;
  // How long the outcome took, in ms: the retry's time when it was retried.
  ms: number;
  retried: boolean;
  // The first line of the failure, or null when it passed.
  error: string | null;
}

export interface JourneyRun {
  // ISO timestamp of the walk.
  at: string;
  // The commit the live site reported at the time, when version.json answered.
  sha: string | null;
  journeys: JourneyResult[];
  passed: number;
  total: number;
  // The issue the workflow opened for this walk, while it is open.
  issue: { n: number; url: string } | null;
}

export interface JourneyLog {
  v: number;
  runs: JourneyRun[];
}

function num(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}

/** The log as the branch holds it, reduced to what the page shows. A run
 *  without a time is dropped; a journey without an id is dropped; every
 *  other missing field gets the value that claims least. */
export function parseJourneys(json: unknown): JourneyLog | null {
  const q = json as { v?: unknown; runs?: unknown } | null;
  if (!q || typeof q !== 'object' || !Array.isArray(q.runs)) return null;
  const runs: JourneyRun[] = [];
  for (const r of q.runs as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object' || typeof r.at !== 'string') continue;
    const journeys: JourneyResult[] = [];
    for (const j of Array.isArray(r.journeys) ? (r.journeys as Record<string, unknown>[]) : []) {
      if (!j || typeof j !== 'object' || typeof j.id !== 'string') continue;
      journeys.push({
        id: j.id,
        title: typeof j.title === 'string' && j.title ? j.title : j.id,
        ok: j.ok === true,
        ms: Math.max(0, num(j.ms) ?? 0),
        retried: j.retried === true,
        error: typeof j.error === 'string' && j.error ? j.error : null,
      });
    }
    const iss = r.issue as { n?: unknown; url?: unknown } | null | undefined;
    const issue = iss && typeof iss.n === 'number' && typeof iss.url === 'string' ? { n: iss.n, url: iss.url } : null;
    runs.push({
      at: r.at,
      sha: typeof r.sha === 'string' ? r.sha : null,
      journeys,
      passed: num(r.passed) ?? journeys.filter((j) => j.ok).length,
      total: num(r.total) ?? journeys.length,
      issue,
    });
  }
  return { v: num(q.v) ?? 1, runs: runs.sort((x, y) => Date.parse(x.at) - Date.parse(y.at)) };
}

/** The newest run, or null. */
export function latestJourneys(log: JourneyLog | null): JourneyRun | null {
  return log && log.runs.length ? log.runs[log.runs.length - 1] : null;
}

/** The last `n` outcomes of one journey, oldest first. Runs that did not
 *  carry the journey are skipped, so a journey added last week has a
 *  week of history, not a week of blanks. */
export function journeyHistory(log: JourneyLog | null, id: string, n = 24): boolean[] {
  if (!log) return [];
  const out: boolean[] = [];
  for (let i = log.runs.length - 1; i >= 0 && out.length < n; i--) {
    const j = log.runs[i].journeys.find((x) => x.id === id);
    if (j) out.push(j.ok);
  }
  return out.reverse();
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Median duration over the last `n` runs, in ms, of one journey when `id`
 *  is given and of every journey otherwise. Only passing outcomes count:
 *  a failure's duration is mostly the timeout, which says nothing about
 *  how long the thing takes when it works. null without one. */
export function medianMs(log: JourneyLog | null, id?: string, n = 24): number | null {
  if (!log) return null;
  const xs: number[] = [];
  for (const r of log.runs.slice(-n)) {
    for (const j of r.journeys) if (j.ok && (id === undefined || j.id === id)) xs.push(j.ms);
  }
  return median(xs);
}

/** Journeys passed and journeys walked over the last `n` runs. */
export function passRate(log: JourneyLog | null, n = 24): { passed: number; total: number } {
  let passed = 0;
  let total = 0;
  for (const r of log?.runs.slice(-n) ?? []) {
    for (const j of r.journeys) {
      total += 1;
      if (j.ok) passed += 1;
    }
  }
  return { passed, total };
}
