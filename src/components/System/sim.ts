// =============================================================================
// A small model of the platform: two app regions, a watcher region, a pager
// and a person. Pure state plus a tick; the component renders it.
//
// It is deliberately a model, not a simulator. Each control plays out the
// way the real thing is built to behave, with minutes compressed into
// seconds, and the log says so in plain sentences. Numbers that come from
// the visitor's browser (round trips) are real; the rest is shape.
// =============================================================================

export type RegionId = 'sto' | 'dub';
export type TaskState = 'starting' | 'healthy' | 'dead' | 'draining';

export interface Task {
  id: number;
  state: TaskState;
  // Sim time at which the current state ends.
  until: number;
}

export interface Region {
  id: RegionId;
  up: boolean;
  tasks: Task[];
  desired: number;
  // Aurora: the writer lives in one region; the other holds a replica.
  dbFailoverUntil: number;
  dbPromotingUntil: number;
  redisBlockedUntil: number;
  redisTimeoutsOn: boolean;
}

export type Tone = 'info' | 'bad' | 'good' | 'you';

export interface LogLine {
  id: number;
  t: number;
  wall: Date;
  text: string;
  tone: Tone;
}

export interface Incident {
  n: number;
  start: number;
  end: number | null;
  causes: string[];
  unwatched: boolean;
}

export type ActionId =
  | 'kill-task'
  | 'redis-keys'
  | 'replay-2024'
  | 'db-failover'
  | 'traffic'
  | 'lose-sto'
  | 'lose-dub'
  | 'lose-fra'
  | 'restore';

interface Scheduled {
  at: number;
  run: (s: Sim) => void;
}

export interface Ctx {
  // Measured round trip from the visitor's browser, ms. Null if unknown.
  rtt: Record<RegionId, number | null>;
  asleep: boolean;
  visitorLabel: string | null;
}

export interface Sim {
  t: number;
  wall: Date;
  sto: Region;
  dub: Region;
  fraUp: boolean;
  writer: RegionId;
  serving: RegionId;
  pager: 'idle' | 'paging' | 'acked';
  surge: number;
  surgeTarget: number;
  replay: { start: number } | null;
  // Derived each tick
  load: number;
  capacity: number;
  errorRate: number;
  p99: number | null;
  util: number;
  down: boolean;
  // Scoreboard
  downtimeMs: number;
  budgetMs: number;
  incidents: Incident[];
  open: Incident | null;
  actions: number;
  // Internals
  log: LogLine[];
  queue: Scheduled[];
  history: { errors: number[]; p99: number[] };
  nextTask: number;
  nextLog: number;
  hotSince: number | null;
  coldSince: number | null;
  scaleCooldownUntil: number;
  lastDownAt: number | null;
  touched: boolean;
  pendingCauses: { t: number; label: string }[];
}

export const BASE_RPS = 120;
export const PER_TASK_RPS = 80;
export const MAX_TASKS = 6;
export const MIN_TASKS = 3;
export const HISTORY_LEN = 90;
// 99.9% over 30 days.
export const BUDGET_MS = 0.001 * 30 * 24 * 3600 * 1000;

const S = 1000;

export const REGION_META: Record<RegionId, { aws: string; city: string }> = {
  sto: { aws: 'eu-north-1', city: 'Stockholm' },
  dub: { aws: 'eu-west-1', city: 'Dublin' },
};

function region(id: RegionId, tasks: number): Region {
  return {
    id,
    up: true,
    tasks: Array.from({ length: tasks }, (_, i) => ({ id: i + 1, state: 'healthy', until: 0 })),
    desired: tasks,
    dbFailoverUntil: 0,
    dbPromotingUntil: 0,
    redisBlockedUntil: 0,
    redisTimeoutsOn: true,
  };
}

export function createSim(): Sim {
  const s: Sim = {
    t: 0,
    wall: new Date(),
    sto: region('sto', 3),
    dub: region('dub', 0),
    fraUp: true,
    writer: 'sto',
    serving: 'sto',
    pager: 'idle',
    surge: 1,
    surgeTarget: 1,
    replay: null,
    load: BASE_RPS,
    capacity: 3 * PER_TASK_RPS,
    errorRate: 0,
    p99: null,
    util: 0.5,
    down: false,
    downtimeMs: 0,
    budgetMs: BUDGET_MS,
    incidents: [],
    open: null,
    actions: 0,
    log: [],
    queue: [],
    history: { errors: new Array(HISTORY_LEN).fill(0), p99: new Array(HISTORY_LEN).fill(0) },
    nextTask: 4,
    nextLog: 1,
    hotSince: null,
    coldSince: null,
    scaleCooldownUntil: 0,
    lastDownAt: null,
    touched: false,
    pendingCauses: [],
  };
  s.dub.tasks = [];
  return s;
}

// --- helpers -----------------------------------------------------------------

export function other(id: RegionId): RegionId {
  return id === 'sto' ? 'dub' : 'sto';
}

function reg(s: Sim, id: RegionId): Region {
  return id === 'sto' ? s.sto : s.dub;
}

function log(s: Sim, text: string, tone: Tone = 'info') {
  s.log.unshift({ id: s.nextLog++, t: s.t, wall: new Date(), text, tone });
  if (s.log.length > 80) s.log.length = 80;
}

function at(s: Sim, delayMs: number, run: (s: Sim) => void) {
  s.queue.push({ at: s.t + delayMs, run });
}

function healthy(r: Region): Task[] {
  return r.tasks.filter((t) => t.state === 'healthy');
}

function live(r: Region): Task[] {
  return r.tasks.filter((t) => t.state === 'healthy' || t.state === 'starting');
}

function launch(s: Sim, r: Region, why: string) {
  const id = s.nextTask++;
  r.tasks.push({ id, state: 'starting', until: s.t + 6 * S });
  log(s, `${REGION_META[r.id].aws}: ECS starts app-${id} (${why}). Health checks in a few seconds.`);
}

function rttTo(ctx: Ctx, id: RegionId): number {
  return ctx.rtt[id] ?? (id === 'sto' ? 60 : 70);
}

function fmtSec(ms: number): string {
  return `${Math.round(ms / S)} s`;
}

// --- public API ---------------------------------------------------------------

export function act(s: Sim, action: ActionId, ctx: Ctx) {
  if (action !== 'restore') {
    s.actions += 1;
    s.touched = true;
  }
  switch (action) {
    case 'kill-task':
      return killTask(s);
    case 'redis-keys':
      return redisKeys(s, false);
    case 'replay-2024':
      return redisKeys(s, true);
    case 'db-failover':
      return dbFailover(s);
    case 'traffic':
      return traffic(s);
    case 'lose-sto':
      return loseRegion(s, 'sto', ctx);
    case 'lose-dub':
      return loseRegion(s, 'dub', ctx);
    case 'lose-fra':
      return loseFra(s);
    case 'restore':
      return restore(s);
  }
}

// Causes that land before an incident opens still count for it, as long
// as they are recent.
const CAUSE_WINDOW = 30 * S;

export function recordCause(s: Sim, label: string) {
  if (s.open) s.open.causes.push(label);
  else s.pendingCauses.push({ t: s.t, label });
}

// --- actions ------------------------------------------------------------------

function killTask(s: Sim) {
  const r = reg(s, s.serving);
  const victims = healthy(r);
  if (!r.up) {
    log(s, `${REGION_META[r.id].aws} is already dark. Nothing left to kill there.`);
    return;
  }
  if (victims.length === 0) {
    log(s, `No healthy task to kill in ${REGION_META[r.id].aws}. Replacements are still starting.`);
    return;
  }
  const v = victims[Math.floor(Math.random() * victims.length)];
  v.state = 'dead';
  v.until = s.t + 2 * S;
  recordCause(s, `killed app-${v.id}`);
  log(s, `You killed app-${v.id} in ${REGION_META[r.id].aws}. The ALB has not noticed yet.`, 'you');
}

function redisKeys(s: Sim, replay: boolean) {
  const r = reg(s, s.serving);
  if (!r.up) {
    log(s, `No Redis to run it on. ${REGION_META[r.id].aws} is dark.`);
    return;
  }
  if (replay) {
    if (s.replay) return;
    recordCause(s, 'replayed the 2024 outage');
    s.replay = { start: s.t };
    r.redisTimeoutsOn = false;
    r.redisBlockedUntil = s.t + 17 * S;
    log(s, 'Replay, 2024. The same KEYS call, before the fix. Seconds here were minutes then.', 'you');
    at(s, 1 * S, (s) => log(s, 'Tomcat threads block on Redis one by one. The JDBC pool fills up behind them.', 'bad'));
    at(s, 3 * S, (s) => log(s, 'No threads left. Every request hangs. The whole platform is down.', 'bad'));
    at(s, 7 * S, (s) => log(s, 'Paged. Diagnosis starts: CPU idle, database idle, nothing answers.'));
    at(s, 13 * S, (s) => log(s, 'Found it. KEYS on a hot path, blocking the single Redis thread.'));
    at(s, 17 * S, (s) => {
      log(s, 'App tier restarted. Threads come back.', 'good');
    });
    at(s, 19 * S, (s) => {
      s.replay = null;
      reg(s, s.serving).redisTimeoutsOn = true;
      log(
        s,
        'Recovered after 19 minutes. Then: pool checkout timeouts, RDS tuning, and 68 tasks across 11 epics so it never came back. Press KEYS again to see the difference.',
        'good',
      );
    });
    return;
  }
  if (r.redisBlockedUntil > s.t) {
    log(s, 'Redis is already busy with the last one.');
    return;
  }
  recordCause(s, 'ran KEYS * on Redis');
  r.redisTimeoutsOn = true;
  r.redisBlockedUntil = s.t + 4 * S;
  log(s, 'You ran KEYS * on a Redis with millions of keys. Its single thread is busy now.', 'you');
  at(s, 1 * S, (s) => log(s, 'Requests that touch the cache wait. Threads start to pile up.', 'bad'));
  at(s, 3 * S, (s) =>
    log(s, 'Connection-pool checkout timeout (3 s) trips. Waiting requests fail fast instead of eating a thread each.', 'good'),
  );
  at(s, 4 * S, (s) => log(s, 'KEYS finished. Pool refills. Error rate falls back to zero.', 'good'));
}

function dbFailover(s: Sim) {
  const w = reg(s, s.writer);
  if (!w.up) {
    log(s, 'The writer is in a dark region. That is a different problem, and it is already in progress.');
    return;
  }
  if (w.dbFailoverUntil > s.t) {
    log(s, 'Aurora is already failing over.');
    return;
  }
  recordCause(s, 'failed the Aurora writer');
  w.dbFailoverUntil = s.t + 5 * S;
  log(s, `You failed the Aurora writer in ${REGION_META[w.id].aws}. Writes error until a reader is promoted.`, 'you');
  at(s, 1 * S, (s) => log(s, 'Aurora promotes the reader in another availability zone. Same storage, new writer.'));
  at(s, 5 * S, (s) => log(s, 'Connection pools reconnect to the new writer. Writes are back.', 'good'));
}

function traffic(s: Sim) {
  if (s.surgeTarget > 1) {
    log(s, 'Traffic is already up. Patience; the autoscaler is working.');
    return;
  }
  recordCause(s, 'tripled the traffic');
  s.surgeTarget = 3;
  log(s, 'You put an event on sale. Three times the usual traffic, all at once.', 'you');
  at(s, 26 * S, (s) => {
    s.surgeTarget = 1;
    log(s, 'The rush is over. Traffic settles; the autoscaler will scale in slowly.');
  });
}

function loseRegion(s: Sim, id: RegionId, ctx: Ctx) {
  const r = reg(s, id);
  if (!r.up) {
    log(s, `${REGION_META[id].aws} is already dark.`);
    return;
  }
  const meta = REGION_META[id];
  recordCause(s, `lost ${meta.city}`);
  r.up = false;
  r.tasks = [];
  s.pager = 'idle';
  const wasServing = s.serving === id;
  if (wasServing) {
    log(
      s,
      `You took ${meta.aws} off the map. ALB, tasks, Aurora writer, Redis, and the Grafana and Loki that watch them. Everything you are being served from.`,
      'you',
    );
    failover(s, id, ctx);
  } else {
    log(
      s,
      `You took ${meta.aws} off the map. Nothing user-facing changes; that was the standby. You are one region away from a long night.`,
      'you',
    );
  }
  // Region outages end. Staying failed-over is the correct move afterwards.
  at(s, 75 * S, (s) => {
    if (r.up) return;
    r.up = true;
    r.tasks = [];
    r.redisBlockedUntil = 0;
    r.dbFailoverUntil = 0;
    r.dbPromotingUntil = 0;
    if (s.serving === id) {
      r.desired = MIN_TASKS;
      s.pager = 'idle';
      log(s, `${meta.aws} is back and nothing else could serve, so it serves again. Tasks are starting.`, 'good');
    } else if (!reg(s, s.serving).up) {
      // The other region is still dark: this one takes over.
      r.desired = MIN_TASKS;
      r.dbPromotingUntil = s.t + 5 * S;
      log(s, `${meta.aws} is back while ${REGION_META[s.serving].city} is still dark. Promoting its replica and scaling it up.`, 'good');
      at(s, 7 * S, (s) => {
        if (reg(s, s.serving).up || !r.up) return;
        s.writer = id;
        s.serving = id;
        s.pager = 'idle';
        log(s, `Route 53 points at ${meta.city}. You are being served from ${meta.aws}.`, 'good');
      });
    } else {
      r.desired = 0;
      log(s, `${meta.aws} is back. Staying on ${REGION_META[s.serving].city}: failing back is a planned move, not a reflex.`, 'good');
    }
  });
}

function failover(s: Sim, lost: RegionId, ctx: Ctx) {
  const to = other(lost);
  const detect = (s: Sim, delay: number, unwatched: boolean) => {
    at(s, delay, (s) => {
      if (reg(s, lost).up || s.serving !== lost) return;
      if (unwatched) {
        log(
          s,
          `${fmtSec(delay)} later a customer writes in. No pager fired, because the pager was in Frankfurt and you took Frankfurt. This is how outages get long.`,
          'bad',
        );
        if (s.open) s.open.unwatched = true;
      } else {
        log(s, 'Frankfurt: OneUptime probes fail from eu-central-1. Paging Kathmandu.', 'bad');
      }
      s.pager = 'paging';
      const ack = ctx.asleep ? 9 * S : 4 * S;
      at(s, ack, (s) => {
        if (reg(s, lost).up || s.serving !== lost) return;
        s.pager = 'acked';
        log(
          s,
          ctx.asleep
            ? `Acked after ${fmtSec(ack)}. It is night in Kathmandu; the phone was on the nightstand.`
            : `Acked after ${fmtSec(ack)}. Laptop open.`,
        );
        runbook(s, lost, to);
      });
    });
  };
  if (s.fraUp) detect(s, 3 * S, false);
  else detect(s, 40 * S, true);
}

function runbook(s: Sim, lost: RegionId, to: RegionId) {
  const target = reg(s, to);
  if (!target.up) {
    log(s, `${REGION_META[to].city} is dark too. There is nothing to promote. Waiting for a region to come back.`, 'bad');
    return;
  }
  at(s, 2 * S, (s) => {
    if (!reg(s, to).up || s.serving !== lost) return;
    log(s, `Runbook: declare disaster recovery. Promote the Aurora Global secondary in ${REGION_META[to].aws}; replication lag was under a second.`);
    reg(s, to).dbPromotingUntil = s.t + 5 * S;
  });
  at(s, 7 * S, (s) => {
    const r = reg(s, to);
    if (!r.up || s.serving !== lost) return;
    s.writer = to;
    log(s, `Aurora: ${REGION_META[to].city} is the writer now. Nothing was lost.`, 'good');
    r.desired = MIN_TASKS;
    log(s, `ECS in ${REGION_META[to].aws}: desired 0 to 3. The images are already there; ECR replicates.`);
  });
  at(s, 14 * S, (s) => {
    const r = reg(s, to);
    if (!r.up || s.serving !== lost) return;
    s.serving = to;
    s.pager = 'idle';
    log(s, `Route 53 points at ${REGION_META[to].city}. You are being served from ${REGION_META[to].aws}.`, 'good');
  });
}

function loseFra(s: Sim) {
  if (!s.fraUp) {
    log(s, 'eu-central-1 is already dark.');
    return;
  }
  recordCause(s, 'lost Frankfurt');
  s.fraUp = false;
  log(
    s,
    'You took eu-central-1 off the map: status page, uptime checks, on-call. Nothing is user-facing. Yet. Grafana and Loki in the serving region still see everything.',
    'you',
  );
  at(s, 75 * S, (s) => {
    if (s.fraUp) return;
    s.fraUp = true;
    log(s, 'eu-central-1 is back. The pager works again.', 'good');
  });
}

function restore(s: Sim) {
  s.queue = [];
  s.sto = region('sto', 3);
  s.dub = region('dub', 0);
  s.dub.tasks = [];
  s.fraUp = true;
  s.writer = 'sto';
  s.serving = 'sto';
  s.pager = 'idle';
  s.surge = 1;
  s.surgeTarget = 1;
  s.replay = null;
  s.hotSince = null;
  s.coldSince = null;
  s.nextTask = 4;
  log(s, 'Everything restored. Stockholm serves, Dublin stands by, Frankfurt watches. Your downtime stays on the board.', 'good');
}

// --- tick ---------------------------------------------------------------------

export function tick(s: Sim, dtMs: number, ctx: Ctx) {
  s.t += dtMs;
  s.wall = new Date();

  // Scheduled events, in order.
  if (s.queue.length) {
    s.queue.sort((a, b) => a.at - b.at);
    while (s.queue.length && s.queue[0].at <= s.t) {
      const ev = s.queue.shift()!;
      ev.run(s);
    }
  }

  // Traffic eases toward its target.
  const k = 1 - Math.exp(-dtMs / 900);
  s.surge += (s.surgeTarget - s.surge) * k;
  s.load = BASE_RPS * s.surge;

  // Task lifecycle and ECS reconcile, in both regions.
  for (const r of [s.sto, s.dub]) {
    if (!r.up) continue;
    for (const t of r.tasks) {
      if (t.state === 'starting' && s.t >= t.until) {
        t.state = 'healthy';
        log(s, `${REGION_META[r.id].aws}: app-${t.id} passed its health checks. In service.`, 'good');
      } else if (t.state === 'dead' && s.t >= t.until) {
        t.state = 'draining';
        t.until = s.t + 1 * S;
        log(s, `${REGION_META[r.id].aws}: ALB health check failed for app-${t.id}. Draining it.`, 'bad');
      }
    }
    r.tasks = r.tasks.filter((t) => !(t.state === 'draining' && s.t >= t.until));
    while (live(r).length < r.desired) launch(s, r, live(r).length < MIN_TASKS ? 'replacing a dead task' : 'scaling out');
    if (live(r).length > r.desired) {
      // Scale in: drain the newest healthy task.
      const h = healthy(r);
      const victim = h[h.length - 1];
      if (victim) {
        victim.state = 'draining';
        victim.until = s.t + 1 * S;
        log(s, `${REGION_META[r.id].aws}: scaling in, draining app-${victim.id}.`);
      }
    }
  }

  // Capacity of whatever is serving.
  const r = reg(s, s.serving);
  let capacity = 0;
  let dbPenalty = 0;
  if (r.up) {
    capacity = healthy(r).length * PER_TASK_RPS;
    if (r.redisBlockedUntil > s.t) {
      const since = s.t - (r.redisBlockedUntil - (s.replay ? 17 * S : 4 * S));
      if (r.redisTimeoutsOn) {
        // Threads fill for 3 s, then checkouts time out and shed load:
        // degraded, visibly, but never all the way down.
        capacity *= since < 3 * S ? 1 - 0.45 * (since / (3 * S)) : 0.6;
      } else {
        // 2024: nothing times out, so every thread ends up waiting.
        capacity *= since < 3 * S ? 1 - since / (3 * S) : 0;
      }
    }
    const w = reg(s, s.writer);
    if (!w.up || w.dbFailoverUntil > s.t || w.dbPromotingUntil > s.t) dbPenalty = 0.3;
  }
  s.capacity = capacity;
  const shortfall = s.load > 0 ? Math.max(0, 1 - capacity / s.load) : 0;
  s.errorRate = Math.min(1, shortfall + (capacity > 0 ? dbPenalty * (1 - shortfall) : 0));
  s.util = capacity > 0 ? Math.min(1, s.load / capacity) : 1;
  if (capacity > 0) {
    const base = rttTo(ctx, s.serving) + 45;
    s.p99 = Math.round(base * (1 + 2.5 * s.util ** 4) + (r.redisBlockedUntil > s.t ? 400 : 0));
  } else {
    s.p99 = null;
  }

  // Autoscaling: sustained heat adds a task; sustained quiet removes one.
  if (r.up) {
    if (s.util > 0.8 && capacity > 0) {
      s.hotSince ??= s.t;
      s.coldSince = null;
    } else if (s.util < 0.35 && r.desired > MIN_TASKS) {
      s.coldSince ??= s.t;
      s.hotSince = null;
    } else {
      s.hotSince = null;
      s.coldSince = null;
    }
    if (s.hotSince !== null && s.t - s.hotSince > 2 * S && s.t >= s.scaleCooldownUntil && r.desired < MAX_TASKS) {
      r.desired += 1;
      s.scaleCooldownUntil = s.t + 3 * S;
      s.hotSince = null;
      log(s, `Autoscaling: ${REGION_META[r.id].aws} desired ${r.desired - 1} to ${r.desired} (request count per target).`);
    }
    if (s.coldSince !== null && s.t - s.coldSince > 20 * S && s.t >= s.scaleCooldownUntil && r.desired > MIN_TASKS) {
      r.desired -= 1;
      s.scaleCooldownUntil = s.t + 8 * S;
      s.coldSince = null;
      log(s, `Autoscaling: ${REGION_META[r.id].aws} desired ${r.desired + 1} to ${r.desired}. Scale-in is slower on purpose.`);
    }
  }

  // Up or down, as a user would see it.
  const down = capacity === 0 || s.errorRate >= 0.5;
  if (down && !s.down) {
    const n = s.incidents.length + 1;
    const recent = s.pendingCauses.filter((c) => s.t - c.t < CAUSE_WINDOW).map((c) => c.label);
    s.open = { n, start: s.t, end: null, causes: recent, unwatched: false };
    s.pendingCauses = [];
    s.incidents.push(s.open);
    log(s, `Incident ${n} open. Users see errors. The clock is running.`, 'bad');
  } else if (!down && s.down && s.open) {
    s.open.end = s.t;
    const dur = s.open.end - s.open.start;
    const causes = s.open.causes.length ? `Contributing factors: you ${joinCauses(s.open.causes)}.` : '';
    const replayed = s.open.causes.includes('replayed the 2024 outage');
    const lesson = s.open.unwatched
      ? 'Detection took most of it. The pager has to live somewhere the outage is not.'
      : replayed
        ? 'In 2024 those seconds were minutes. Nothing could fail over; it needed a person to find the cause.'
        : dur > 25 * S
          ? 'Failover worked, and it still cost half a minute. That is what the runbook is for: making half a minute boring.'
          : 'Short, because the thing that failed had somewhere to fail to.';
    log(s, `Incident ${s.open.n} closed after ${fmtSec(dur)}. ${causes} ${lesson}`, 'good');
    s.open = null;
    s.pendingCauses = [];
  }
  if (!down && !s.open) s.pendingCauses = s.pendingCauses.filter((c) => s.t - c.t < CAUSE_WINDOW);
  s.down = down;
  if (down) s.downtimeMs += dtMs;
  s.budgetMs = Math.max(0, s.budgetMs - dtMs * s.errorRate);

  // History for the sparklines, sampled once per tick.
  s.history.errors.push(s.errorRate);
  s.history.p99.push(s.p99 ?? 2000);
  if (s.history.errors.length > HISTORY_LEN) s.history.errors.shift();
  if (s.history.p99.length > HISTORY_LEN) s.history.p99.shift();
}

function joinCauses(c: string[]): string {
  const uniq = c.filter((x, i) => c.indexOf(x) === i);
  if (uniq.length === 1) return uniq[0];
  if (uniq.length === 2) return `${uniq[0]} and ${uniq[1]}`;
  return `${uniq.slice(0, -1).join(', ')}, and ${uniq[uniq.length - 1]}`;
}

// --- view helpers --------------------------------------------------------------

export function regionStatus(s: Sim, id: RegionId): 'serving' | 'standby' | 'dark' | 'promoting' {
  const r = reg(s, id);
  if (!r.up) return 'dark';
  if (s.serving === id) return 'serving';
  if (r.dbPromotingUntil > s.t || (r.desired > 0 && s.serving !== id)) return 'promoting';
  return 'standby';
}

export function fmtDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total} s`;
  const m = Math.floor(total / 60);
  const sec = total % 60;
  if (m < 60) return `${m} m ${sec.toString().padStart(2, '0')} s`;
  const h = Math.floor(m / 60);
  return `${h} h ${(m % 60).toString().padStart(2, '0')} m`;
}

export function fmtBudget(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m} m ${sec.toString().padStart(2, '0')} s`;
}
