// The browser side of /status: the fetches, with the small caches that keep
// a reload from spending the unauthenticated rate limit of the GitHub API
// (sixty requests an hour per address). The deploy log and the incident
// list are kept in sessionStorage for five minutes; the probe log comes
// from raw.githubusercontent.com, which has no such limit, and the job
// steps of a running deploy are never cached, since they change by the
// second. Everything returns null when the network says no, and the
// caller keeps whatever it had.

import {
  ISSUES_URL,
  PROBES_URL,
  QUALITY_URL,
  RUNS_URL,
  jobsUrl,
  parseActive,
  parseIncidents,
  parseJobs,
  parseProbes,
  parseQuality,
  parseRuns,
  type ActiveRun,
  type Deploy,
  type Incident,
  type ProbeLog,
  type QualityLog,
  type Step,
} from './status';

const TTL = 5 * 60 * 1000;
const RUNS_KEY = 'site:status-runs';
const ISSUES_KEY = 'site:status-incidents';

const GH = { Accept: 'application/vnd.github+json' };

function cached<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw) as { at: number; value: T };
    return Date.now() - at < TTL ? value : null;
  } catch {
    return null;
  }
}

function keep<T>(key: string, value: T) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // storage is optional
  }
}

export interface RunsView {
  runs: Deploy[];
  active: ActiveRun | null;
}

/** The deploy log and whichever run is in flight. A view with a run in
 *  flight is not cached, so the next look sees it finish. */
export async function loadRuns(force = false): Promise<RunsView | null> {
  if (!force) {
    const hit = cached<RunsView>(RUNS_KEY);
    if (hit && Array.isArray(hit.runs)) return hit;
  }
  try {
    const res = await fetch(RUNS_URL, { headers: GH });
    if (!res.ok) return null;
    const json = await res.json();
    const view = { runs: parseRuns(json), active: parseActive(json) };
    if (!view.runs.length && !view.active) return null;
    if (!view.active) keep(RUNS_KEY, view);
    return view;
  } catch {
    return null;
  }
}

export async function loadJobs(runId: number): Promise<{ steps: Step[]; finished: boolean } | null> {
  try {
    const res = await fetch(jobsUrl(runId), { headers: GH, cache: 'no-store' });
    if (!res.ok) return null;
    return parseJobs(await res.json());
  } catch {
    return null;
  }
}

export async function loadIncidents(force = false): Promise<Incident[] | null> {
  if (!force) {
    const hit = cached<Incident[]>(ISSUES_KEY);
    if (hit && Array.isArray(hit)) return hit;
  }
  try {
    const res = await fetch(ISSUES_URL, { headers: GH });
    if (!res.ok) return null;
    const list = parseIncidents(await res.json());
    keep(ISSUES_KEY, list);
    return list;
  } catch {
    return null;
  }
}

/** The probe log, 'missing' before the first probe has written it. */
export async function loadProbes(): Promise<ProbeLog | null | 'missing'> {
  try {
    const res = await fetch(PROBES_URL, { cache: 'no-store' });
    if (res.status === 404) return 'missing';
    if (!res.ok) return null;
    return parseProbes(await res.json());
  } catch {
    return null;
  }
}

/** The quality log, 'missing' before the first measurement has been kept. */
export async function loadQuality(): Promise<QualityLog | null | 'missing'> {
  try {
    const res = await fetch(QUALITY_URL, { cache: 'no-store' });
    if (res.status === 404) return 'missing';
    if (!res.ok) return null;
    return parseQuality(await res.json());
  } catch {
    return null;
  }
}
