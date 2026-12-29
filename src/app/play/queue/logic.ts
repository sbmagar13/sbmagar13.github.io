// Queue: the pure simulation and the queueing theory under it. No DOM, no
// React; the only import is the shared lib, so node can run it.
//
// Time is game time in milliseconds, fed as frame deltas by the component.
// Arrivals are Poisson with a rate that follows the day's curve (thinning
// against RATE_MAX, so inter-arrival times are exponential at the current
// rate). Service times are exponential with mean 1/MU per worker. The queue
// is first come first served and is kept as arrival times, so the wait of
// every request is known the moment a worker picks it up.

import { SITE, blockFor, challengeUrl, clamp, dayLabelFor, mulberry32 } from '../../../components/Play/lib';

export type Phase = 'idle' | 'running' | 'paused' | 'over';

export const DURATION_MS = 60_000;
// Requests per second one warm worker serves: exponential service, mean 50 ms.
export const MU = 20;
// A new worker is paid for from the start but serves nothing until this has passed.
export const WARM_MS = 3000;
// Credits per worker per second, warming included.
export const COST_PER_SEC = 1;
export const SLO_MS = 500;
// The p95 is measured over the requests of the last this many ms.
export const WINDOW_MS = 2000;
export const RATE_MIN = 40;
export const RATE_MAX = 400;
export const MAX_WORKERS = 40;
// The share grid: one block per five seconds.
export const BLOCKS = 12;
export const BLOCK_MS = DURATION_MS / BLOCKS;
// Histories (capacity, p95) are sampled this often.
export const SAMPLE_MS = 250;
export const SAMPLES = DURATION_MS / SAMPLE_MS;
const P95_EVERY_MS = 50;

// --- the traffic curve --------------------------------------------------------

export interface Curve {
  base: number;
  // Rises from `from` to `to`, holds until `hold`, falls back over `fall` s.
  ramp: { from: number; to: number; hold: number; fall: number; rise: number } | null;
  // A fast rise and a slower decay around `at`, in seconds.
  spikes: { at: number; width: number; height: number }[];
  // Multiplies the rate down by up to `depth` around `at`.
  dip: { at: number; width: number; depth: number } | null;
}

const smooth = (k: number) => k * k * (3 - 2 * k);

// Requests per second at `s` seconds into the minute.
export function rateAt(c: Curve, s: number): number {
  let r = c.base;
  if (c.ramp) {
    const { from, to, hold, fall, rise } = c.ramp;
    let k = 0;
    if (s >= from && s < to) k = (s - from) / (to - from);
    else if (s >= to && s < hold) k = 1;
    else if (s >= hold && s < hold + fall) k = 1 - (s - hold) / fall;
    r += rise * smooth(clamp(k, 0, 1));
  }
  for (const sp of c.spikes) {
    const x = s - sp.at;
    r += sp.height * (x < 0 ? Math.exp(-((x / (sp.width * 0.3)) ** 2)) : Math.exp(-x / (sp.width * 0.55)));
  }
  if (c.dip) {
    const x = (s - c.dip.at) / (c.dip.width / 2);
    r *= 1 - c.dip.depth * Math.exp(-(x * x));
  }
  return clamp(r, RATE_MIN, RATE_MAX);
}

export function flatCurve(rate: number): Curve {
  return { base: rate, ramp: null, spikes: [], dip: null };
}

// A day's traffic: a baseline, one ramp, one or two spikes and a dip. The
// order the random numbers are drawn in is part of the daily contract.
export function makeCurve(rand: () => number): Curve {
  const base = 40 + Math.round(rand() * 80);
  const from = 6 + rand() * 12;
  const to = from + 5 + rand() * 7;
  const hold = to + 4 + rand() * 8;
  const fall = 4 + rand() * 4;
  const rise = 60 + rand() * 120;
  const spikes: Curve['spikes'] = [];
  const first = 24 + rand() * 16;
  spikes.push({ at: first, width: 3 + rand() * 3, height: 110 + rand() * 130 });
  if (rand() < 0.5) {
    const second = Math.min(55, first + 10 + rand() * 12);
    spikes.push({ at: second, width: 3 + rand() * 3, height: 110 + rand() * 130 });
  }
  let dip: Curve['dip'] = null;
  for (let i = 0; i < 8 && !dip; i++) {
    const at = 10 + rand() * 45;
    const width = 4 + rand() * 4;
    if (spikes.every((sp) => Math.abs(sp.at - at) > sp.width + width)) {
      dip = { at, width, depth: 0.3 + rand() * 0.25 };
    }
  }
  return { base, ramp: { from, to, hold, fall, rise }, spikes, dip };
}

export function curveFor(seed: number): Curve {
  return makeCurve(mulberry32(seed));
}

// --- Erlang C and the hindsight path ----------------------------------------

// The probability an arrival has to wait in an M/M/c queue with c servers
// and offered load a = lambda/mu. 1 when the queue cannot keep up.
export function erlangC(c: number, a: number): number {
  if (c <= 0 || a >= c) return 1;
  if (a <= 0) return 0;
  let term = 1;
  let sum = 1;
  for (let k = 1; k < c; k++) {
    term *= a / k;
    sum += term;
  }
  const last = (term * a) / c;
  const tail = (last * c) / (c - a);
  return tail / (sum + tail);
}

// Utilisation of c servers: lambda over c mu.
export function utilisation(c: number, lambda: number, mu = MU): number {
  return c <= 0 ? Infinity : lambda / (c * mu);
}

// Mean time in the queue, in seconds, for an M/M/c queue. Infinite at and
// past utilisation 1.
export function expectedWait(c: number, lambda: number, mu = MU): number {
  if (c * mu <= lambda) return Infinity;
  return erlangC(c, lambda / mu) / (c * mu - lambda);
}

// P(wait > x seconds): the Erlang C probability of waiting at all, times
// the exponential tail of the wait given that you wait.
export function waitTail(c: number, lambda: number, x: number, mu = MU): number {
  if (c * mu <= lambda) return 1;
  return erlangC(c, lambda / mu) * Math.exp(-(c * mu - lambda) * x);
}

// The fewest workers whose p95 wait sits under the SLO at this rate.
export function minWorkers(lambda: number, mu = MU, sloMs = SLO_MS, quantile = 0.95): number {
  for (let c = 1; c <= MAX_WORKERS; c++) {
    if (waitTail(c, lambda, sloMs / 1000, mu) <= 1 - quantile) return c;
  }
  return MAX_WORKERS;
}

export interface Hindsight {
  // Workers needed at each sample: minWorkers plus one spare for warm-up.
  need: number[];
  min: number;
  max: number;
  credits: number;
}

export function hindsight(curve: Curve): Hindsight {
  const need: number[] = [];
  let credits = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const n = minWorkers(rateAt(curve, (i * SAMPLE_MS) / 1000)) + 1;
    need.push(n);
    if (i < SAMPLES) credits += (n * SAMPLE_MS * COST_PER_SEC) / 1000;
  }
  return { need, min: Math.min(...need), max: Math.max(...need), credits: Math.round(credits) };
}

// --- the simulation -------------------------------------------------------------

interface Worker {
  // Serves from here on; warming before it.
  readyAt: number;
  // When it last went idle.
  freeAt: number;
  // -1 when idle.
  busyUntil: number;
  // Arrival time of the request in service, -1 when idle.
  arrival: number;
}

export interface Sim {
  phase: Phase;
  t: number;
  curve: Curve;
  rand: () => number;
  // Next candidate arrival for the thinning.
  nextCand: number;
  // Arrival times of waiting requests, from qHead.
  queue: number[];
  qHead: number;
  workers: Worker[];
  // Waits, logged when service starts, within the window.
  waits: { at: number; w: number }[];
  // Time in the system, logged at completion, within the window.
  sojourns: { at: number; s: number }[];
  // Arrival times within the window, for the measured rate.
  arrivals: number[];
  credits: number;
  arrived: number;
  served: number;
  p95: number;
  p95At: number;
  met: boolean;
  sloMs: number;
  // ms under the SLO in each five second block.
  blocks: number[];
  // Serving workers and p95 at each SAMPLE_MS.
  caps: number[];
  p95s: number[];
  nextSample: number;
  // Bumps on discrete changes: workers, phase.
  rev: number;
}

const expo = (rate: number, rand: () => number) => -Math.log(1 - rand()) / rate;

export function createSim(curve: Curve, seed: number, workers = minWorkers(rateAt(curve, 0)) + 1): Sim {
  const rand = mulberry32(seed);
  return {
    phase: 'idle',
    t: 0,
    curve,
    rand,
    nextCand: expo(RATE_MAX, rand) * 1000,
    queue: [],
    qHead: 0,
    workers: Array.from({ length: workers }, () => ({ readyAt: 0, freeAt: 0, busyUntil: -1, arrival: -1 })),
    waits: [],
    sojourns: [],
    arrivals: [],
    credits: 0,
    arrived: 0,
    served: 0,
    p95: 0,
    p95At: -Infinity,
    met: true,
    sloMs: 0,
    blocks: new Array<number>(BLOCKS).fill(0),
    caps: [],
    p95s: [],
    nextSample: 0,
    rev: 0,
  };
}

export function start(s: Sim): void {
  if (s.phase !== 'idle') return;
  s.phase = 'running';
  s.rev++;
}

export function pause(s: Sim): void {
  if (s.phase !== 'running') return;
  s.phase = 'paused';
  s.rev++;
}

export function resume(s: Sim): void {
  if (s.phase !== 'paused') return;
  s.phase = 'running';
  s.rev++;
}

export function addWorker(s: Sim): boolean {
  if (s.phase === 'over' || s.workers.length >= MAX_WORKERS) return false;
  // Before the start a worker is warm already; after it, it warms up.
  const readyAt = s.phase === 'idle' ? 0 : s.t + WARM_MS;
  s.workers.push({ readyAt, freeAt: s.t, busyUntil: -1, arrival: -1 });
  s.rev++;
  return true;
}

// Removing is instant and takes the newest worker, so a warming one goes
// first. A request caught in service goes back to the head of the queue.
export function removeWorker(s: Sim): boolean {
  if (s.phase === 'over' || s.workers.length === 0) return false;
  const w = s.workers.pop() as Worker;
  if (w.busyUntil >= 0) {
    if (s.qHead > 0) {
      s.qHead--;
      s.queue[s.qHead] = w.arrival;
    } else {
      s.queue.unshift(w.arrival);
    }
  }
  s.rev++;
  return true;
}

export function queueLength(s: Sim): number {
  return s.queue.length - s.qHead;
}

function serve(s: Sim, tEnd: number): void {
  for (;;) {
    let again = false;
    for (const w of s.workers) {
      if (w.busyUntil >= 0 && w.busyUntil <= tEnd) {
        s.sojourns.push({ at: w.busyUntil, s: w.busyUntil - w.arrival });
        s.served++;
        w.freeAt = w.busyUntil;
        w.busyUntil = -1;
        w.arrival = -1;
      }
    }
    while (s.qHead < s.queue.length) {
      let best: Worker | null = null;
      let bestAt = Infinity;
      for (const w of s.workers) {
        if (w.busyUntil >= 0) continue;
        const at = Math.max(w.freeAt, w.readyAt);
        if (at < bestAt) {
          bestAt = at;
          best = w;
        }
      }
      if (!best) break;
      const arrival = s.queue[s.qHead];
      const startAt = Math.max(bestAt, arrival);
      if (startAt > tEnd) break;
      s.qHead++;
      best.busyUntil = startAt + expo(MU, s.rand) * 1000;
      best.arrival = arrival;
      s.waits.push({ at: startAt, w: startAt - arrival });
      if (best.busyUntil <= tEnd) again = true;
    }
    if (!again) break;
  }
  if (s.qHead > 1024 && s.qHead * 2 > s.queue.length) {
    s.queue = s.queue.slice(s.qHead);
    s.qHead = 0;
  }
}

function trim<T extends { at: number }>(xs: T[], since: number): void {
  let i = 0;
  while (i < xs.length && xs[i].at < since) i++;
  if (i > 0) xs.splice(0, i);
}

// The 95th percentile (nearest rank) of the waits that started service in
// the window together with the ages of everything still waiting, which are
// waits that have not finished growing. So a queue nobody serves counts.
export function p95Wait(s: Sim, now: number): number {
  const waits = s.waits.map((x) => x.w).sort((a, b) => a - b);
  const qn = s.qHead < s.queue.length ? s.queue.length - s.qHead : 0;
  const n = waits.length + qn;
  if (n === 0) return 0;
  const target = Math.ceil(0.95 * n) - 1;
  // Queue ages ascend from the tail of the queue to its head.
  let i = 0;
  let j = s.queue.length - 1;
  let k = 0;
  let value = 0;
  while (k <= target) {
    const age = j >= s.qHead ? now - s.queue[j] : Infinity;
    const w = i < waits.length ? waits[i] : Infinity;
    if (w <= age) {
      value = w;
      i++;
    } else {
      value = age;
      j--;
    }
    k++;
  }
  return value;
}

export function tick(s: Sim, dt: number): void {
  if (s.phase !== 'running' || dt <= 0) return;
  const t0 = s.t;
  const tEnd = Math.min(DURATION_MS, t0 + dt);
  const step = tEnd - t0;
  if (step <= 0) return;

  s.credits += (s.workers.length * step * COST_PER_SEC) / 1000;

  // Arrivals: candidates at RATE_MAX, kept with probability rate/RATE_MAX.
  while (s.nextCand <= tEnd) {
    const tc = s.nextCand;
    if (s.rand() * RATE_MAX < rateAt(s.curve, tc / 1000)) {
      s.queue.push(tc);
      s.arrivals.push(tc);
      s.arrived++;
    }
    s.nextCand = tc + expo(RATE_MAX, s.rand) * 1000;
  }

  serve(s, tEnd);

  const since = tEnd - WINDOW_MS;
  trim(s.waits, since);
  trim(s.sojourns, since);
  let a = 0;
  while (a < s.arrivals.length && s.arrivals[a] < since) a++;
  if (a > 0) s.arrivals.splice(0, a);

  if (tEnd - s.p95At >= P95_EVERY_MS || tEnd === DURATION_MS) {
    s.p95 = p95Wait(s, tEnd);
    s.p95At = tEnd;
    // Met only while requests are actually being answered, or none wait.
    s.met = s.p95 <= SLO_MS && (s.waits.length > 0 || queueLength(s) === 0);
  }
  if (s.met) {
    s.sloMs += step;
    s.blocks[Math.min(BLOCKS - 1, Math.floor(t0 / BLOCK_MS))] += step;
  }

  while (s.nextSample <= tEnd && s.caps.length < SAMPLES + 1) {
    s.caps.push(s.workers.filter((w) => w.readyAt <= s.nextSample).length);
    s.p95s.push(s.p95);
    s.nextSample += SAMPLE_MS;
  }

  s.t = tEnd;
  if (tEnd >= DURATION_MS) {
    s.phase = 'over';
    s.rev++;
  }
}

// --- what the view reads ---------------------------------------------------------

export interface View {
  phase: Phase;
  t: number;
  rate: number;
  serving: number;
  warming: number;
  // ms until the next warming worker serves; 0 when none is warming.
  nextReadyMs: number;
  capacity: number;
  rho: number;
  queue: number;
  busy: number;
  inFlight: number;
  p95: number;
  met: boolean;
  credits: number;
  sloMs: number;
  blocks: number[];
  caps: number[];
  p95s: number[];
  // Arrivals per second over the window, and the mean time in the system
  // of what completed in it (seconds; 0 when nothing did).
  measuredRate: number;
  meanSojourn: number;
  completed: number;
  arrived: number;
  served: number;
  rev: number;
}

export function snapshot(s: Sim): View {
  let serving = 0;
  let busy = 0;
  let nextReady = Infinity;
  for (const w of s.workers) {
    if (w.readyAt <= s.t) serving++;
    else nextReady = Math.min(nextReady, w.readyAt - s.t);
    if (w.busyUntil >= 0) busy++;
  }
  const rate = rateAt(s.curve, s.t / 1000);
  const queue = queueLength(s);
  const windowS = Math.min(WINDOW_MS, Math.max(s.t, 1)) / 1000;
  const sojourn = s.sojourns.length ? s.sojourns.reduce((acc, x) => acc + x.s, 0) / s.sojourns.length / 1000 : 0;
  return {
    phase: s.phase,
    t: s.t,
    rate,
    serving,
    warming: s.workers.length - serving,
    nextReadyMs: Number.isFinite(nextReady) ? nextReady : 0,
    capacity: serving * MU,
    rho: utilisation(serving, rate),
    queue,
    busy,
    inFlight: queue + busy,
    p95: s.p95,
    met: s.met,
    credits: s.credits,
    sloMs: s.sloMs,
    blocks: s.blocks,
    caps: s.caps,
    p95s: s.p95s,
    measuredRate: s.arrivals.length / windowS,
    meanSojourn: sojourn,
    completed: s.sojourns.length,
    arrived: s.arrived,
    served: s.served,
    rev: s.rev,
  };
}

// --- text -----------------------------------------------------------------------

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-GB');
}

export function metPercent(sloMs: number): number {
  return Math.round((100 * sloMs) / DURATION_MS);
}

export function gridOf(blocks: number[]): string {
  return blocks.map((ms) => blockFor(ms / BLOCK_MS)).join('');
}

function workers(n: number): string {
  return n === 1 ? 'worker' : 'workers';
}

// One dry sentence that reads the situation. Called once a second.
export function advice(v: View, curve: Curve): string {
  if (v.phase === 'idle') {
    return 'The line is the traffic for the minute. Add workers before the line passes your capacity, not after; each one costs a credit a second and takes 3 s to warm up.';
  }
  if (v.phase === 'over') return '';
  const total = v.serving + v.warming;
  const rate = Math.round(v.rate);
  const sec = Math.floor(v.t / 1000);
  if (total === 0) {
    return `No workers: ${rate} requests a second are arriving and none are being answered. The bill is zero, and so is the service.`;
  }
  if (v.warming > 0) {
    const n = v.warming;
    return `Warming up: ${n} ${workers(n)} will serve in ${(v.nextReadyMs / 1000).toFixed(1)} s. The queue is not waiting for ${n === 1 ? 'it' : 'them'}, and the bill started already.`;
  }
  const pct = Math.round(v.rho * 100);
  if (v.rho >= 1) {
    const excess = Math.max(1, Math.round(v.rate - v.capacity));
    return `Utilisation ${pct} percent: arrivals beat service by about ${excess} a second, so the queue grows with no ceiling until that changes.`;
  }
  const ahead = rateAt(curve, Math.min(DURATION_MS, v.t + WARM_MS) / 1000);
  if (ahead > v.capacity && v.queue < 5) {
    return `Traffic is climbing: in ${WARM_MS / 1000} s the line passes your capacity of ${Math.round(v.capacity)} a second, and a worker started now would be ready just in time.`;
  }
  if (v.p95 > SLO_MS && v.queue > 0) {
    const drainS = v.queue / (v.capacity - v.rate);
    const when = drainS > 30 ? 'in more than half a minute' : `in about ${drainS.toFixed(1)} s`;
    return `Draining: ${Math.round(v.capacity)} a second of capacity against ${rate} arriving clears the backlog of ${v.queue} ${when}. Every extra worker shortens that.`;
  }
  const need = minWorkers(v.rate) + 1;
  const before = rateAt(curve, Math.max(0, v.t - 3000) / 1000);
  if (before > v.rate * 1.3 && total > need) {
    return 'The spike is over; you can let workers go. Removing is instant, which is the one easy thing about this.';
  }
  const canLittle = v.completed > 0 && v.meanSojourn > 0;
  if (v.rho >= 0.8) {
    const double = Math.max(1, Math.round(((1 - v.rho) / 2) * 100));
    if (sec % 6 < 3 || !canLittle) {
      return `Utilisation ${pct} percent: waiting grows like 1 over (1 minus utilisation), so ${double} more ${double === 1 ? 'point' : 'points'} of load would at least double it.`;
    }
    return little(v);
  }
  if (total - need >= 2 && v.queue === 0) {
    const n = total - need;
    return `Overprovisioned by about ${n} ${workers(n)}: the queue is empty and credits are leaving at ${total} a second.`;
  }
  if (sec % 6 < 3 || !canLittle) {
    return `Utilisation ${pct} percent, p95 ${Math.round(v.p95)} ms: the headroom is what you pay for, and it is what keeps the wait short.`;
  }
  return little(v);
}

// L = lambda W: arrivals per second times the mean time in the system in
// seconds is the mean number in the system, whatever the distributions.
function little(v: View): string {
  const L = v.measuredRate * v.meanSojourn;
  return `Little's law: ${Math.round(v.measuredRate)} a second times ${v.meanSojourn.toFixed(2)} s in the system is about ${Math.round(L)} in flight; right now there are ${v.inFlight}, ${v.queue} queued and ${v.busy} being served.`;
}

export function resultTitle(met: number, credits: number): string {
  return `SLO met ${met} percent of the minute for ${fmtInt(credits)} credits`;
}

export function quip(met: number, credits: number, ideal: number): string {
  const perfect = met >= 97;
  const broken = met < 60;
  const pricey = credits > ideal * 1.3;
  if (perfect && !pricey) {
    return 'The SLO held and the bill is near the floor. That is the whole job, and on a good day it looks like nothing happened.';
  }
  if (perfect) return 'The SLO held. So did the invoice. Capacity you never used is the expensive kind, and you bought a lot of it.';
  if (broken && credits < ideal) {
    return 'Cheap, and down for most of the minute. The bill is small because the queue did the waiting instead of your workers.';
  }
  if (broken) {
    return 'Over budget and under the SLO, which takes some doing: the workers arrived after the queue did and stayed after it left.';
  }
  return 'Some of each. The queue noticed the spike before you did, which is how most of these go.';
}

export function hindsightLine(h: Hindsight, credits: number): string {
  return `In hindsight the traffic needed between ${h.min} and ${h.max} workers: the fewest whose p95 wait sits under the SLO by the Erlang C formula, plus one spare for the warm-up. Running exactly that path costs ${fmtInt(h.credits)} credits; you spent ${fmtInt(credits)}.`;
}

export const NOTE =
  "Little's law, L = λW, says the number of requests in the system equals the arrival rate times the time each one spends there, whatever the distributions. Utilisation is arrivals over capacity, λ over cμ; the wait grows like 1 over (1 minus utilisation), so the last ten points of load cost more latency than the first eighty, and at 100 percent the queue has no ceiling. Headroom is the price of latency: the idle workers on the bill are what keep the wait short. An autoscaler sees the queue after it forms and gets a worker after the warm-up, so it is always a little late; the fixes are to scale on a leading signal, or to keep a spare warm.";

export function shareLine(label: string, grid: string, met: number, credits: number): string {
  return `Queue, ${label}: ${grid} SLO met ${met} percent, ${fmtInt(credits)} credits\n${SITE}/play/queue/`;
}

// --- challenge links: the same traffic, somebody's share of the minute to beat --

export interface Challenge {
  day: number;
  // Percent of the minute under the SLO. Higher wins.
  score: number;
}

export function challengeFor(c: { day: number; score: number } | null, today: number): Challenge | null {
  if (!c) return null;
  if (!Number.isInteger(c.day) || !Number.isInteger(c.score)) return null;
  if (c.day > today || today - c.day > 60) return null;
  if (c.score < 0 || c.score > 100) return null;
  return { day: c.day, score: c.score };
}

export function challengeBanner(score: number, isToday: boolean, label: string): string {
  const which = isToday ? "today's traffic" : `the traffic from ${label}`;
  return `Someone met the SLO ${score} percent of the minute on ${which}. Beat it.`;
}

export function versusLine(you: number, them: number): string {
  const verdict = you > them ? 'You win.' : you < them ? 'They win.' : 'A tie.';
  return `You ${you} percent, them ${them}. ${verdict}`;
}

export function challengeText(day: number, score: number, isToday: boolean): string {
  const which = isToday ? "today's Queue" : `Queue from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${score} percent on ${which}. ${challengeUrl('queue', { c: `${day}.${score}` })}`;
}

// "0:42"
export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
