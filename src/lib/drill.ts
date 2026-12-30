// The drill: a pager goes off, and five things an on-call engineer would do
// are scattered across this site. The clock runs from the moment the visitor
// starts; each step completes when the real action happens in its room (the
// watcher in components/Drill/DrillWatch.tsx listens for them); the time to
// the last step is the visitor's MTTR. Pure TS, SSR-safe; state lives under
// a `site:` key so the map's forget button clears it with everything else.

import { unlockDiscovery } from '@/lib/discoveries';

export type StepId = 'page' | 'dns' | 'bisect' | 'read' | 'writeup';

export interface DrillStep {
  id: StepId;
  title: string;
  // What to do, in one line.
  detail: string;
  // Where, as a phrase, and the room.
  where: string;
  href: string;
  // The call to action.
  go: string;
}

export const DRILL_STEPS: DrillStep[] = [
  {
    id: 'page',
    title: 'Take the page',
    detail: 'Lose both regions on the home page, live through the 503, then restore everything.',
    where: 'the home page',
    href: '/',
    go: 'Open the home page',
  },
  {
    id: 'dns',
    title: 'Check DNS',
    detail: 'Look up a name with dig, in the tool or in the terminal, and read what the resolvers say.',
    where: 'the dig tool',
    href: '/tools/dig',
    go: 'Open the dig tool',
  },
  {
    id: 'bisect',
    title: 'Find the bad commit',
    detail: 'Bisect the log in Bisect until the commit that broke the build is the only one left.',
    where: 'Bisect',
    href: '/play/bisect',
    go: 'Open Bisect',
  },
  {
    id: 'read',
    title: 'Read the real one',
    detail: 'Open the postmortem of the 19 minute outage and stay long enough to read the root cause.',
    where: 'the postmortem',
    href: '/writing/redis-keys-outage',
    go: 'Read the postmortem',
  },
  {
    id: 'writeup',
    title: 'Write it up',
    detail: 'Back on the home page, open the postmortem the model writes for the outage you caused.',
    where: 'the home page',
    href: '/',
    go: 'Write it up',
  },
];

export const STEP_COUNT = DRILL_STEPS.length;

const BY_ID: Record<string, DrillStep> = Object.fromEntries(DRILL_STEPS.map((s) => [s.id, s]));

export function stepById(id: string): DrillStep | null {
  return BY_ID[id] ?? null;
}

export interface DrillState {
  startedAt: number | null;
  // Step id to the time it was done.
  done: Partial<Record<StepId, number>>;
  finishedAt: number | null;
}

const KEY = 'site:drill';
const BEST_KEY = 'site:drill-best';
const EVENT = 'site:drill';

const EMPTY: DrillState = { startedAt: null, done: {}, finishedAt: null };

function read(): DrillState {
  if (typeof window === 'undefined') return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return EMPTY;
    const done: Partial<Record<StepId, number>> = {};
    if (p.done && typeof p.done === 'object') {
      for (const k of Object.keys(p.done)) {
        if (k in BY_ID && typeof p.done[k] === 'number') done[k as StepId] = p.done[k];
      }
    }
    return {
      startedAt: typeof p.startedAt === 'number' ? p.startedAt : null,
      done,
      finishedAt: typeof p.finishedAt === 'number' ? p.finishedAt : null,
    };
  } catch {
    return EMPTY;
  }
}

function write(state: DrillState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode: the drill just will not persist */
  }
}

function notify(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT));
}

export function readDrill(): DrillState {
  return read();
}

export function isRunning(state: DrillState = read()): boolean {
  return state.startedAt !== null && state.finishedAt === null;
}

export function isFinished(state: DrillState = read()): boolean {
  return state.startedAt !== null && state.finishedAt !== null;
}

/** Milliseconds on the clock: to now while running, to the finish once done. */
export function elapsedMs(state: DrillState = read(), now: number = Date.now()): number {
  if (state.startedAt === null) return 0;
  return Math.max(0, (state.finishedAt ?? now) - state.startedAt);
}

/** The best finish so far, in milliseconds, or null. */
export function bestMs(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Start the clock. A drill already running is left alone. */
export function startDrill(): DrillState {
  const cur = read();
  if (isRunning(cur)) return cur;
  const next: DrillState = { startedAt: Date.now(), done: {}, finishedAt: null };
  write(next);
  notify();
  return next;
}

/** Forget the current run (the best time stays). */
export function resetDrill(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  notify();
}

export interface Completion {
  step: DrillStep;
  // 1-based count of steps done, including this one.
  index: number;
  total: number;
  elapsedMs: number;
  finished: boolean;
}

type Listener = (c: Completion) => void;
const listeners = new Set<Listener>();
let pending: Completion[] = [];

/** Hear about completed steps. Returns the unsubscribe. */
export function onDrill(fn: Listener): () => void {
  listeners.add(fn);
  if (pending.length) {
    const held = pending;
    pending = [];
    held.forEach((c) => fn(c));
  }
  return () => {
    listeners.delete(fn);
  };
}

/** Hear about any change to the drill state (start, step, reset). */
export function onDrillChange(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

/**
 * Mark a step done. Only counts while a drill is running and the step is
 * not done yet; returns the completion then, null otherwise. The last step
 * stops the clock, records a best time and lands the stamp.
 */
export function completeStep(id: string): Completion | null {
  const step = BY_ID[id];
  if (!step) return null;
  const cur = read();
  if (!isRunning(cur) || cur.done[step.id] !== undefined) return null;
  const now = Date.now();
  const done = { ...cur.done, [step.id]: now };
  const count = Object.keys(done).length;
  const finished = count === STEP_COUNT;
  const next: DrillState = { startedAt: cur.startedAt, done, finishedAt: finished ? now : null };
  write(next);
  if (finished) {
    const ms = elapsedMs(next, now);
    const best = bestMs();
    if (best === null || ms < best) {
      try {
        window.localStorage.setItem(BEST_KEY, String(ms));
      } catch {
        /* ignore */
      }
    }
    unlockDiscovery('drill');
  }
  const c: Completion = { step, index: count, total: STEP_COUNT, elapsedMs: elapsedMs(next, now), finished };
  notify();
  if (listeners.size === 0) {
    pending = [...pending, c].slice(-3);
  } else {
    queueMicrotask(() => listeners.forEach((l) => l(c)));
  }
  return c;
}

/** Rooms and tools call this when the real action happens. */
export function drillEvent(id: StepId): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('sb:drill', { detail: id }));
}

/** "4 m 20 s", "48 s", "1 h 02 m". */
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} m`;
  if (m > 0) return `${m} m ${sec} s`;
  return `${sec} s`;
}
