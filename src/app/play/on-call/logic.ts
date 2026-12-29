// On call: the pure game. No DOM, no React, no imports, so it can be run
// straight from node for a sanity check. Time is game time in
// milliseconds: the component feeds frame deltas, so a background tab or a
// slow frame never piles alerts up.

export type Tag = 'firing' | 'flapping' | 'resolved' | 'staging' | 'duplicate';
export type Status = 'live' | 'acked' | 'wrong' | 'missed' | 'out';
export type Phase = 'idle' | 'running' | 'paused' | 'over';
// Why a strike happened. The debrief on the end card picks its lesson by it.
export type StrikeKind = 'missed' | 'flapping' | 'resolved' | 'staging' | 'duplicate';

export interface Alert {
  id: number;
  service: string;
  symptom: string;
  // 'firing' is real; the other four are noise.
  tag: Tag;
  // ms a live card stays before it drains (real) or leaves (noise).
  window: number;
  // ms since arrival.
  age: number;
  status: Status;
  // age when the status last changed; the hold and exit timers count from it.
  since: number;
  // time to acknowledge, for a real alert that was acknowledged.
  ackMs: number | null;
}

export interface Strike {
  at: number;
  service: string;
  symptom: string;
  kind: StrikeKind;
  reason: string;
}

export interface State {
  phase: Phase;
  t: number;
  slots: (Alert | null)[];
  nextArrival: number;
  spawned: number;
  acked: number;
  ackTimes: number[];
  strikes: Strike[];
  streak: number;
  bestStreak: number;
  nextId: number;
  // Bumps on every discrete change (arrival, status, strike, phase), so the
  // view can skip re-rendering on frames where only time moved.
  rev: number;
  // Latest line for the live region.
  last: string | null;
  // Real alerts acknowledged lately, by shift time, so a noise pick can page
  // the same service again as a duplicate.
  recent: { service: string; at: number }[];
  // The symptom of every real alert acknowledged, in order, for the debrief.
  ackedSymptoms: string[];
}

export const SLOTS = 4;
export const STRIKES_TO_END = 3;
export const FIRST_ALERT_AT = 1000;
// An acknowledged, wrongly acknowledged, or drained card stays this long.
export const HOLD_MS = 800;
// Then it fades for this long before the slot is free again.
export const EXIT_MS = 120;
export const NOISE_SHARE = 0.35;
// The pace ramps over this long, then holds.
export const RAMP_MS = 90_000;
// A service acknowledged within this long can come back as a duplicate,
// on this share of noise picks.
export const DUPLICATE_WINDOW_MS = 8000;
export const DUPLICATE_SHARE = 1 / 3;
export const DUPLICATE_SYMPTOM = 'same alert, again';

// What the night is doing, by shift time. The pace ramps on its own
// numbers above; these are the words over it.
export const NIGHT: { from: number; label: string }[] = [
  { from: 0, label: 'Quiet night' },
  { from: 30_000, label: 'A deploy went out' },
  { from: 60_000, label: 'Traffic spike' },
  { from: 90_000, label: 'Everything at once' },
];

export function nightPhase(t: number): string {
  let label = NIGHT[0].label;
  for (const n of NIGHT) if (t >= n.from) label = n.label;
  return label;
}

export const SERVICES = [
  'api-gateway',
  'billing-worker',
  'search-indexer',
  'tenant-provisioner',
  'image-resizer',
  'mail-relay',
  'auth-service',
  'session-cache',
  'payments-webhook',
  'invoice-renderer',
  'feature-flags',
  'rate-limiter',
  'audit-log',
  'event-bus',
  'cdn-origin',
  'notify-dispatcher',
  'cron-scheduler',
  'metrics-collector',
  'backup-runner',
  'dns-sync',
  'oauth-proxy',
  'queue-consumer',
  'object-store-gc',
  'db-pooler',
];

export const REAL_SYMPTOMS = [
  'p99 above 2 s for 3 min',
  '5xx at 14%',
  'disk 97% on db-2',
  'certificate expires in 2 h',
  'queue depth 40k and rising',
  'OOM killed twice in 5 min',
  'replica lag 48 s',
  'error budget burning 14x',
  'pod crash looping',
  'no heartbeat for 90 s',
  'connection pool exhausted',
  'latency 4x baseline',
  'TLS handshakes failing',
  'DNS lookups timing out',
  'writes rejected, read only',
  'memory 94% and climbing',
];

export const NOISE_SYMPTOMS: Record<Exclude<Tag, 'firing'>, string[]> = {
  flapping: [
    'CPU 61%, threshold 60',
    'healthcheck flapped once',
    'latency blipped for 2 s',
    'one pod restarted on rollout',
    'disk 80%, threshold 80',
    '1 of 40 probes timed out',
  ],
  resolved: [
    'resolved itself after 20 s',
    'resolved before anyone looked',
    'recovered on first retry',
    'cleared after the deploy',
    'back to normal, 2 min ago',
  ],
  staging: [
    'test alert from staging',
    'load test running in staging',
    'staging deploy in progress',
    'synthetic check from staging',
  ],
  duplicate: [DUPLICATE_SYMPTOM],
};

// The noise picked at random. A duplicate is picked on its own rule.
const NOISE_TAGS: Exclude<Tag, 'firing' | 'duplicate'>[] = ['flapping', 'resolved', 'staging'];

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const pick = <T,>(arr: T[], rand: () => number): T => arr[Math.floor(rand() * arr.length)];

// Seconds between alerts: 2.4 s at the start, 0.7 s after the ramp.
export function arrivalInterval(t: number): number {
  return lerp(2400, 700, clamp01(t / RAMP_MS));
}

// How long a real alert waits for you: 4 s at the start, 1.8 s after the ramp.
export function realWindow(t: number): number {
  return lerp(4000, 1800, clamp01(t / RAMP_MS));
}

// Noise leaves on its own after about 2 s.
export function noiseWindow(rand: () => number): number {
  return 1800 + rand() * 400;
}

export function isReal(a: Alert): boolean {
  return a.tag === 'firing';
}

export function create(): State {
  return {
    phase: 'idle',
    t: 0,
    slots: new Array<Alert | null>(SLOTS).fill(null),
    nextArrival: FIRST_ALERT_AT,
    spawned: 0,
    acked: 0,
    ackTimes: [],
    strikes: [],
    streak: 0,
    bestStreak: 0,
    nextId: 1,
    rev: 0,
    last: null,
    recent: [],
    ackedSymptoms: [],
  };
}

// A fresh running shift. Keeps the revision counter moving so the view
// always sees the change.
export function start(prev?: State): State {
  return { ...create(), phase: 'running', rev: (prev?.rev ?? 0) + 1 };
}

export function pause(s: State): State {
  return s.phase === 'running' ? { ...s, phase: 'paused', rev: s.rev + 1 } : s;
}

export function resume(s: State): State {
  return s.phase === 'paused' ? { ...s, phase: 'running', rev: s.rev + 1 } : s;
}

export function makeAlert(s: State, rand: () => number): Alert {
  // The first alert of a shift is always real, so the first thing you learn
  // is how to acknowledge.
  const real = s.spawned === 0 || rand() >= NOISE_SHARE;
  const onBoard = new Set(s.slots.filter((a): a is Alert => a !== null).map((a) => a.service));
  const blank = { id: s.nextId, age: 0, status: 'live' as Status, since: 0, ackMs: null };
  if (!real) {
    // One noise pick in three repeats a service acknowledged in the last few
    // seconds, once its card has left the board.
    const repeats = s.recent.filter((r) => s.t - r.at <= DUPLICATE_WINDOW_MS && !onBoard.has(r.service));
    if (repeats.length > 0 && rand() < DUPLICATE_SHARE) {
      const service = pick(repeats, rand).service;
      return { ...blank, service, tag: 'duplicate', symptom: DUPLICATE_SYMPTOM, window: noiseWindow(rand) };
    }
  }
  let service = pick(SERVICES, rand);
  for (let i = 0; i < 8 && onBoard.has(service); i++) service = pick(SERVICES, rand);
  const base = { ...blank, service };
  if (real) {
    return { ...base, tag: 'firing', symptom: pick(REAL_SYMPTOMS, rand), window: realWindow(s.t) };
  }
  const tag = pick(NOISE_TAGS, rand);
  return { ...base, tag, symptom: pick(NOISE_SYMPTOMS[tag], rand), window: noiseWindow(rand) };
}

function strikeLine(n: number, reason: string): string {
  return `Strike ${n} of ${STRIKES_TO_END}: ${reason}.`;
}

export function tick(s: State, dt: number, rand: () => number): State {
  if (s.phase !== 'running' || dt <= 0) return s;
  const t = s.t + dt;
  let rev = s.rev;
  let strikes = s.strikes;
  let streak = s.streak;
  let last = s.last;

  // The night moves on. Say so, unless a strike in the same frame has more
  // to say.
  const night = nightPhase(t);
  if (night !== nightPhase(s.t)) {
    rev++;
    last = `${night}.`;
  }

  const slots = s.slots.map((a) => {
    if (!a) return a;
    const age = a.age + dt;
    if (a.status === 'live') {
      if (age < a.window) return { ...a, age };
      rev++;
      if (a.tag === 'firing') {
        const reason = `${a.service} drained, paged out to the CEO`;
        strikes = [...strikes, { at: t, service: a.service, symptom: a.symptom, kind: 'missed', reason }];
        last = strikeLine(strikes.length, reason);
        streak = 0;
        return { ...a, age, status: 'missed' as Status, since: age };
      }
      return { ...a, age, status: 'out' as Status, since: age };
    }
    if (a.status === 'out') {
      if (age - a.since < EXIT_MS) return { ...a, age };
      rev++;
      return null;
    }
    // acked, wrong, missed: hold, then leave
    if (age - a.since < HOLD_MS) return { ...a, age };
    rev++;
    return { ...a, age, status: 'out' as Status, since: age };
  });

  let nextArrival = s.nextArrival;
  let nextId = s.nextId;
  let spawned = s.spawned;
  if (t >= nextArrival) {
    const free: number[] = [];
    slots.forEach((a, i) => {
      if (a === null) free.push(i);
    });
    if (free.length > 0) {
      const i = free[Math.floor(rand() * free.length)];
      slots[i] = makeAlert({ ...s, t, slots, nextId }, rand);
      nextId++;
      spawned++;
      rev++;
      nextArrival = t + arrivalInterval(t) * (0.8 + rand() * 0.4);
    } else {
      // Pager full. Try again shortly rather than queueing a backlog.
      nextArrival = t + 150;
    }
  }

  const over = strikes.length >= STRIKES_TO_END;
  if (over) rev++;
  return {
    ...s,
    phase: over ? 'over' : 'running',
    t,
    slots,
    nextArrival,
    spawned,
    strikes,
    streak,
    nextId,
    rev,
    last,
  };
}

// Acknowledge the card in a slot. A no-op unless the shift is running and
// the slot holds a live card, so a double tap or a stale key is harmless.
export function ack(s: State, slot: number): State {
  if (s.phase !== 'running') return s;
  const a = s.slots[slot];
  if (!a || a.status !== 'live') return s;
  const slots = s.slots.slice();
  if (a.tag === 'firing') {
    const ackMs = a.age;
    slots[slot] = { ...a, status: 'acked', since: a.age, ackMs };
    const streak = s.streak + 1;
    return {
      ...s,
      slots,
      acked: s.acked + 1,
      ackTimes: [...s.ackTimes, ackMs],
      streak,
      bestStreak: Math.max(s.bestStreak, streak),
      rev: s.rev + 1,
      recent: [...s.recent.filter((r) => s.t - r.at <= DUPLICATE_WINDOW_MS), { service: a.service, at: s.t }],
      ackedSymptoms: [...s.ackedSymptoms, a.symptom],
    };
  }
  const reason =
    a.tag === 'duplicate'
      ? `${a.service} was already acknowledged, the pager should have grouped it`
      : a.tag === 'flapping'
        ? `${a.service} was only flapping, paged the whole team for nothing`
        : a.tag === 'resolved'
          ? `${a.service} had already resolved, paged the whole team for nothing`
          : `${a.service} was a staging alert, paged the whole team for nothing`;
  const strikes = [...s.strikes, { at: s.t, service: a.service, symptom: a.symptom, kind: a.tag, reason }];
  slots[slot] = { ...a, status: 'wrong', since: a.age };
  const over = strikes.length >= STRIKES_TO_END;
  return {
    ...s,
    phase: over ? 'over' : s.phase,
    slots,
    strikes,
    streak: 0,
    rev: s.rev + 1,
    last: strikeLine(strikes.length, reason),
  };
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const a = xs.slice().sort((p, q) => p - q);
  const mid = a.length >> 1;
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

// Distinct symptoms, most frequent first, ties in the order they first came
// up. For the acknowledged list on the end card.
export function topSymptoms(xs: string[], n: number): { symptom: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  return Array.from(counts, ([symptom, count]) => ({ symptom, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

// What the card's state tag should say.
export function tagText(a: Alert, fmt: (ms: number) => string): string {
  switch (a.status) {
    case 'acked':
      return `acked, ${fmt(a.ackMs ?? 0)}`;
    case 'wrong':
      return 'noise, team paged';
    case 'missed':
      return 'drained, escalated';
    default:
      return a.tag;
  }
}

// A line for the end card, from how long the shift lasted.
export function shiftQuip(ms: number): string {
  if (ms < 20_000) return 'A short shift. The pager won this round, and it did not even try.';
  if (ms < 45_000) return 'Under a minute. Long enough to learn the word flapping, not long enough to hate it.';
  if (ms < 90_000) return 'Over a minute. On a real rota this is the bit just before the second coffee.';
  if (ms < 150_000) return 'Two minutes and change. Respectable. Go to bed; the pager will find you anyway.';
  return 'A long shift. The pager has given up and gone home. You are the pager now.';
}
