// Exponential backoff with the four jitter shapes from the AWS Architecture
// Blog post "Exponential Backoff And Jitter" (Marc Brooker, 2015). The
// sampled column comes from a small seeded PRNG so a table stays put until
// the seed changes.

export type Jitter = 'none' | 'full' | 'equal' | 'decorrelated';
export const JITTERS: { id: Jitter; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'full', label: 'Full' },
  { id: 'equal', label: 'Equal' },
  { id: 'decorrelated', label: 'Decorrelated' },
];

export interface Params {
  // ms
  base: number;
  multiplier: number;
  // ms, the longest any single wait may be
  cap: number;
  attempts: number;
  jitter: Jitter;
  seed: number;
}

export const DEFAULTS: Params = { base: 200, multiplier: 2, cap: 30_000, attempts: 8, jitter: 'full', seed: 7 };
export const MAX_ATTEMPTS = 100;

// Row n is the nth retry. The first attempt happens at time zero and is
// not in the table; the wait is the sleep before this retry.
export interface Attempt {
  n: number;
  min: number;
  max: number;
  sample: number;
  // time from the first attempt to this retry, using the samples
  at: number;
}

export interface Schedule {
  attempts: Attempt[];
  // time to the last retry if every wait is its longest
  worst: number;
  // expected time to the last retry (estimated by simulation for decorrelated)
  expected: number;
  // time to the last retry with the sampled waits
  sampled: number;
}

// mulberry32: 32 bits of state, good enough to spread a table.
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Anything typed in the seed box becomes a number: digits as they are,
// words through FNV-1a.
export function seedOf(text: string): number {
  const t = text.trim();
  if (/^\d{1,10}$/.test(t)) return Number(t) >>> 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// The uncapped exponential delay after the nth failure (n from 1).
function exponential(p: Params, n: number): number {
  return Math.min(p.cap, p.base * Math.pow(p.multiplier, n - 1));
}

function run(p: Params, random: () => number): Attempt[] {
  const out: Attempt[] = [];
  let prev = p.base;
  let prevMax = p.base;
  let at = 0;
  for (let n = 1; n <= p.attempts; n++) {
    let min: number;
    let max: number;
    let sample: number;
    if (p.jitter === 'decorrelated') {
      // sleep = min(cap, random_between(base, sleep * 3)), sleep starting at base
      min = Math.min(p.cap, p.base);
      max = Math.min(p.cap, prevMax * 3);
      sample = Math.min(p.cap, p.base + random() * Math.max(0, prev * 3 - p.base));
      prev = sample;
      prevMax = max;
    } else {
      const d = exponential(p, n);
      if (p.jitter === 'none') {
        min = max = sample = d;
      } else if (p.jitter === 'full') {
        // sleep = random_between(0, min(cap, base * 2^n))
        min = 0;
        max = d;
        sample = random() * d;
      } else {
        // sleep = temp / 2 + random_between(0, temp / 2)
        min = d / 2;
        max = d;
        sample = d / 2 + random() * (d / 2);
      }
    }
    at += sample;
    out.push({ n, min, max, sample, at });
  }
  return out;
}

const SIMULATIONS = 2000;

export function schedule(p: Params): Schedule {
  const attempts = run(p, mulberry32(p.seed));
  const worst = attempts.reduce((s, a) => s + a.max, 0);
  const sampled = attempts.reduce((s, a) => s + a.sample, 0);
  let expected: number;
  if (p.jitter === 'decorrelated') {
    let total = 0;
    const rnd = mulberry32(p.seed ^ 0x9e3779b9);
    for (let i = 0; i < SIMULATIONS; i++) {
      total += run(p, rnd).reduce((s, a) => s + a.sample, 0);
    }
    expected = total / SIMULATIONS;
  } else {
    expected = attempts.reduce((s, a) => {
      if (p.jitter === 'none') return s + a.max;
      if (p.jitter === 'full') return s + a.max / 2;
      return s + a.max * 0.75;
    }, 0);
  }
  return { attempts, worst, expected, sampled };
}

/* ---- input ------------------------------------------------------------------- */

export interface RawParams {
  base: string;
  multiplier: string;
  cap: string;
  attempts: string;
  jitter: Jitter;
  seed: string;
}

export type ParseResult = { ok: true; params: Params } | { ok: false; error: string };

function num(text: string): number {
  return Number(text.trim().replace(',', '.'));
}

export function parseParams(raw: RawParams): ParseResult {
  const base = num(raw.base);
  const multiplier = num(raw.multiplier);
  const cap = num(raw.cap);
  const attempts = num(raw.attempts);
  if (!raw.base.trim() || !Number.isFinite(base) || base <= 0) {
    return { ok: false, error: 'The base delay is a number of milliseconds above zero, like 200.' };
  }
  if (!raw.multiplier.trim() || !Number.isFinite(multiplier) || multiplier <= 0) {
    return { ok: false, error: 'The multiplier is a number above zero. 2 doubles the wait each time.' };
  }
  if (!raw.cap.trim() || !Number.isFinite(cap) || cap < 0) {
    return { ok: false, error: 'The max delay is a number of milliseconds, 0 or more.' };
  }
  if (!raw.attempts.trim() || !Number.isInteger(attempts) || attempts < 1) {
    return { ok: false, error: 'Attempts is a whole number, 1 or more.' };
  }
  if (attempts > MAX_ATTEMPTS) {
    return { ok: false, error: `${MAX_ATTEMPTS} attempts is enough of a table. Past that the waits are all at the cap anyway.` };
  }
  return { ok: true, params: { base, multiplier, cap, attempts, jitter: raw.jitter, seed: seedOf(raw.seed) } };
}

/* ---- formatting ----------------------------------------------------------------- */

// "200 ms", "1.6 s", "25.6 s", "1 min 5 s", "2 h 10 min"
export function fmtMs(ms: number): string {
  if (!Number.isFinite(ms)) return '?';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) {
    const s = ms / 1000;
    return `${parseFloat(s.toFixed(s < 10 ? 2 : 1))} s`;
  }
  if (ms < 3_600_000) {
    const m = Math.floor(ms / 60_000);
    const s = Math.round((ms % 60_000) / 1000);
    return s === 0 ? `${m} min` : `${m} min ${s} s`;
  }
  const h = Math.floor(ms / 3_600_000);
  const m = Math.round((ms % 3_600_000) / 60_000);
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const WHY_JITTER =
  'Without jitter, every client that failed at the same moment also retries at the same moment, so the retries arrive in waves and the second wave can be as heavy as the first. Full jitter picks a random wait between zero and the exponential delay, which spreads the wave out; in the simulations in the AWS Architecture Blog post "Exponential Backoff And Jitter" (2015) it finished in about the same time with far fewer calls. Equal jitter keeps at least half the delay, so no retry is instant. Decorrelated jitter drops the exponent and computes min(cap, random(base, prev * 3)), where prev is the last wait.';

// One dry line about the parameters, when they deserve it.
export function remark(p: Params): string | null {
  if (p.cap < p.base) {
    return `The cap (${fmtMs(p.cap)}) is below the base delay (${fmtMs(p.base)}), so every wait is the cap and the multiplier never gets a turn.`;
  }
  if (p.multiplier < 1) {
    return 'A multiplier under 1 makes each wait shorter than the last. That is a ramp up, not a backoff, and the thing you are retrying against will notice.';
  }
  if (p.multiplier === 1 && p.jitter !== 'decorrelated') {
    return 'A multiplier of 1 is a fixed interval, not a backoff. Whatever is failing gets the same load on every tick, and never the room to recover.';
  }
  if (p.attempts > 20) {
    return `${p.attempts} retries. By the twentieth the waits are at the cap, or the cap is too high, and either way this is polling with extra steps. A circuit breaker, or a dead letter queue and a human, is usually the honest answer.`;
  }
  if (p.jitter === 'none') {
    return 'No jitter: every client retries at the same moment, which is how a thundering herd starts. The outage that caused the first failure now gets the retries as one wave.';
  }
  return null;
}
