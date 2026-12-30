'use client';

// =============================================================================
// The system: a live model of the platform, drawn as a wiring diagram the
// visitor can break. Nodes are HTML (crisp type, easy states); the wires and
// the traffic are an SVG overlay positioned from the nodes' measured boxes,
// so the same code lays out on a phone, where everything stacks.
// =============================================================================

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import CountUp from '@/components/Site/CountUp';
import { useLatency, useVisitor, clock, HOME_ZONE, homeAsleep } from '@/components/Site/visitor';
import {
  act,
  createSim,
  fmtBudget,
  fmtDuration,
  regionStatus,
  tick,
  BUDGET_MS,
  MAX_TASKS,
  REGION_META,
  type ActionId,
  type Ctx,
  type Region,
  type RegionId,
  type Sim,
  type Task,
} from './sim';
import { publishOutage, registerRestore } from './store';
import { postmortem, postmortemFileName } from './postmortem';
import Writeup from './Writeup';
import styles from './system.module.css';

const TICK_MS = 250;

interface Control {
  id: ActionId;
  label: string;
  hint: string;
}

const CONTROLS: Control[] = [
  { id: 'kill-task', label: 'Kill a task', hint: 'ECS replaces it; the ALB stops sending it traffic first.' },
  { id: 'redis-keys', label: 'Run KEYS * on Redis', hint: 'The 2024 outage. Pool checkout timeouts now keep it short.' },
  { id: 'db-failover', label: 'Fail the database writer', hint: 'Aurora promotes a reader in another zone.' },
  { id: 'traffic', label: 'Triple the traffic', hint: 'An event goes on sale. Autoscaling catches up.' },
  { id: 'lose-sto', label: 'Lose Stockholm', hint: 'The production region. Frankfurt pages, Dublin takes over.' },
  { id: 'lose-dub', label: 'Lose Dublin', hint: 'The standby. Quiet, until you also lose the other one.' },
  { id: 'lose-fra', label: 'Lose Frankfurt', hint: 'The pager lives there. Nothing breaks. Yet.' },
];

// --- geometry -------------------------------------------------------------------

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Geom = Record<string, Box>;

function center(b: Box): [number, number] {
  return [b.x + b.w / 2, b.y + b.h / 2];
}

// Wire between two boxes: leaves the nearer edge, lands on the nearer edge,
// as a soft S-curve. Returns the four cubic control points.
function wire(a: Box, b: Box): [number, number][] {
  const [ax, ay] = center(a);
  const [bx, by] = center(b);
  const horizontal = Math.abs(bx - ax) > Math.abs(by - ay);
  if (horizontal) {
    const x0 = bx > ax ? a.x + a.w : a.x;
    const x1 = bx > ax ? b.x : b.x + b.w;
    const xm = (x0 + x1) / 2;
    return [
      [x0, ay],
      [xm, ay],
      [xm, by],
      [x1, by],
    ];
  }
  const y0 = by > ay ? a.y + a.h : a.y;
  const y1 = by > ay ? b.y : b.y + b.h;
  const ym = (y0 + y1) / 2;
  return [
    [ax, y0],
    [ax, ym],
    [bx, ym],
    [bx, y1],
  ];
}

function cubicPath(p: [number, number][]): string {
  return `M${p[0][0]} ${p[0][1]}C${p[1][0]} ${p[1][1]},${p[2][0]} ${p[2][1]},${p[3][0]} ${p[3][1]}`;
}

function cubicAt(p: [number, number][], t: number): [number, number] {
  const u = 1 - t;
  const x = u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0];
  const y = u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1];
  return [x, y];
}

// A route is a polyline with arc-length lookup, so traffic can travel along
// it at a steady speed whatever its shape.
interface Route {
  pts: [number, number][];
  cum: number[];
  len: number;
}

function routeFrom(pts: [number, number][]): Route {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  return { pts, cum, len: cum[cum.length - 1] || 1 };
}

function routeAt(r: Route, t: number): [number, number] {
  const d = Math.max(0, Math.min(1, t)) * r.len;
  let i = 1;
  while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const a = r.pts[i - 1];
  const b = r.pts[i];
  const seg = r.cum[i] - r.cum[i - 1] || 1;
  const k = (d - r.cum[i - 1]) / seg;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

function routePath(r: Route): string {
  return r.pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
}

function sampleCubic(p: [number, number][], n = 18): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) out.push(cubicAt(p, i / n));
  return out;
}

// The visitor's line into the serving region: an S-curve up to the region's
// edge, then straight to the balancer, so it never crosses the box's header.
function trunkRoute(you: Box, alb: Box, region: Box): Route {
  const [ycx, ycy] = center(you);
  const [acx, acy] = center(alb);
  const horizontal = region.x > you.x + you.w;
  if (horizontal) {
    const x0 = you.x + you.w;
    const x1 = region.x;
    const xm = (x0 + x1) / 2;
    const curve = sampleCubic([
      [x0, ycy],
      [xm, ycy],
      [xm, acy],
      [x1, acy],
    ]);
    return routeFrom([...curve, [alb.x, acy]]);
  }
  const y0 = you.y + you.h;
  const y1 = region.y;
  const ym = (y0 + y1) / 2;
  const curve = sampleCubic([
    [ycx, y0],
    [ycx, ym],
    [acx, ym],
    [acx, y1],
  ]);
  return routeFrom([...curve, [acx, alb.y]]);
}

// Replication between the two databases. Side by side: a soft S. Stacked:
// out to the right margin of the boxes and down, like a cable run.
function replRoute(a: Box, b: Box, regionA: Box, regionB: Box): Route {
  const stacked = regionB.y > regionA.y + regionA.h - 1 || regionA.y > regionB.y + regionB.h - 1;
  if (!stacked) return routeFrom(sampleCubic(wire(a, b)));
  const [, acy] = center(a);
  const [, bcy] = center(b);
  const busX = Math.max(regionA.x + regionA.w, regionB.x + regionB.w) - 10;
  return routeFrom([
    [a.x + a.w, acy],
    [busX, acy],
    [busX, bcy],
    [b.x + b.w, bcy],
  ]);
}

function line(a: Box, b: Box): string {
  const [ax, ay] = center(a);
  const [bx, by] = center(b);
  const vertical = Math.abs(by - ay) >= Math.abs(bx - ax);
  if (vertical) {
    const y0 = by > ay ? a.y + a.h : a.y;
    const y1 = by > ay ? b.y : b.y + b.h;
    return `M${ax} ${y0}L${bx} ${y1}`;
  }
  const x0 = bx > ax ? a.x + a.w : a.x;
  const x1 = bx > ax ? b.x : b.x + b.w;
  return `M${x0} ${ay}L${x1} ${by}`;
}

// --- traffic particles (imperative, off React) ---------------------------------

interface Particle {
  el: SVGCircleElement;
  born: number;
  dur: number;
  fail: boolean;
  leg2: [number, number][] | null; // straight segment ALB -> task
  trunk: Route; // you -> ALB (or to the dark region)
  stop: number; // fraction of trunk where failures drop
  active: boolean;
}

const POOL = 48;
const TRUNK_SHARE = 0.6;

// --- small views -----------------------------------------------------------------

function TaskChip({ t, region }: { t: Task; region: RegionId }) {
  const cls =
    t.state === 'healthy'
      ? styles.taskOk
      : t.state === 'starting'
        ? styles.taskStarting
        : t.state === 'dead'
          ? styles.taskDead
          : styles.taskDraining;
  const word =
    t.state === 'healthy' ? 'ok' : t.state === 'starting' ? 'starting' : t.state === 'dead' ? 'dead' : 'draining';
  return (
    <span className={`${styles.task} ${cls}`} data-node={`task-${region}-${t.id}`}>
      <span className={styles.taskId}>app-{t.id}</span>
      <span className={styles.taskState}>{word}</span>
    </span>
  );
}

function RegionBox({ s, id, rtt }: { s: Sim; id: RegionId; rtt: number | null }) {
  const r: Region = id === 'sto' ? s.sto : s.dub;
  const status = regionStatus(s, id);
  const meta = REGION_META[id];
  const writer = s.writer === id;
  const dbWord = !r.up
    ? 'dark'
    : r.dbFailoverUntil > s.t
      ? 'failing over'
      : r.dbPromotingUntil > s.t
        ? 'promoting'
        : writer
          ? 'writer'
          : 'replica';
  const redisBusy = r.up && r.redisBlockedUntil > s.t;
  const healthyCount = r.tasks.filter((t) => t.state === 'healthy').length;
  const slots = Math.max(r.tasks.length, id === 'sto' ? 3 : 3);
  return (
    <section
      className={`${styles.region} ${status === 'dark' ? styles.regionDark : ''} ${status === 'serving' ? styles.regionServing : ''}`}
      data-node={`region-${id}`}
      aria-label={`${meta.aws}, ${meta.city}, ${status}`}
    >
      <header className={styles.regionHead}>
        <span className={styles.regionId}>{meta.aws}</span>
        <span className={styles.regionCity}>{meta.city}</span>
        <span className={`${styles.regionStatus} ${status === 'dark' ? styles.bad : ''}`}>
          {status === 'serving' ? 'serving you' : status}
          {status === 'serving' && rtt !== null ? `, ${rtt} ms away` : ''}
        </span>
      </header>

      <div className={styles.regionBody}>
        <div className={`${styles.node} ${styles.alb}`} data-node={`alb-${id}`}>
          <span className={styles.nodeName}>ALB</span>
          <span className={styles.nodeSub}>
            {r.up ? `${healthyCount}/${Math.max(r.desired, r.tasks.length)} healthy` : 'dark'}
          </span>
        </div>

        <div className={styles.tasks} data-node={`tasks-${id}`}>
          {r.up && r.tasks.length > 0
            ? r.tasks.map((t) => <TaskChip key={t.id} t={t} region={id} />)
            : Array.from({ length: slots }, (_, i) => (
                <span key={i} className={`${styles.task} ${styles.taskEmpty}`}>
                  <span className={styles.taskId}>{r.up ? 'no task' : ''}</span>
                </span>
              ))}
          {r.up && r.tasks.length > 0 && r.tasks.length < MAX_TASKS && r.desired > r.tasks.length ? (
            <span className={`${styles.task} ${styles.taskEmpty}`} />
          ) : null}
        </div>

        <div className={styles.data}>
          <div className={`${styles.node} ${redisBusy ? styles.nodeBad : ''} ${!r.up ? styles.nodeDark : ''}`} data-node={`redis-${id}`}>
            <span className={styles.nodeName}>Redis</span>
            <span className={styles.nodeSub}>{!r.up ? 'dark' : redisBusy ? 'busy' : 'ok'}</span>
          </div>
          <div
            className={`${styles.node} ${dbWord === 'failing over' || dbWord === 'promoting' ? styles.nodeBad : ''} ${!r.up ? styles.nodeDark : ''}`}
            data-node={`db-${id}`}
          >
            <span className={styles.nodeName}>Aurora</span>
            <span className={styles.nodeSub}>{dbWord}</span>
          </div>
          {id === 'sto' ? (
            <div className={`${styles.node} ${!r.up ? styles.nodeDark : ''}`} data-node="obs-sto">
              <span className={styles.nodeName}>Grafana, Loki</span>
              <span className={styles.nodeSub}>{r.up ? 'watching' : 'dark'}</span>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Spark({ values, max, bad }: { values: number[]; max: number; bad: (v: number) => boolean }) {
  const w = 120;
  const h = 22;
  const n = values.length;
  const pts = values.map((v, i) => `${((i / (n - 1)) * w).toFixed(1)},${(h - 1 - Math.min(1, v / max) * (h - 2)).toFixed(1)}`);
  const anyBad = values.some(bad);
  return (
    <svg className={styles.spark} viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
      <polyline points={pts.join(' ')} className={anyBad ? styles.sparkBad : styles.sparkOk} />
    </svg>
  );
}

// --- the component -----------------------------------------------------------

export default function System() {
  const simRef = useRef<Sim | null>(null);
  if (simRef.current === null) simRef.current = createSim();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const latency = useLatency();
  const visitor = useVisitor();
  const [reduced, setReduced] = useState(false);
  const [mounted, setMounted] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [geom, setGeom] = useState<Geom>({});
  const geomRef = useRef<Geom>({});
  const announcedRef = useRef(false);

  const ctx: Ctx = useMemo(
    () => ({
      rtt: {
        sto: latency.pings['eu-north-1'].status === 'ok' ? latency.pings['eu-north-1'].ms : null,
        dub: latency.pings['eu-west-1'].status === 'ok' ? latency.pings['eu-west-1'].ms : null,
      },
      asleep: homeAsleep(new Date()),
      visitorLabel: visitor?.label ?? null,
    }),
    [latency, visitor],
  );
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // The clock.
  useEffect(() => {
    const s = simRef.current!;
    const id = setInterval(() => {
      tick(s, TICK_MS, ctxRef.current);
      publishOutage({
        down: s.down,
        sinceMs: s.open ? s.t - s.open.start : 0,
        incident: s.open?.n ?? 0,
        touched: s.touched,
      });
      bump();
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  // First lines, once the measurement lands.
  useEffect(() => {
    const s = simRef.current!;
    if (s.log.length === 0) {
      s.log.unshift({
        id: 0,
        t: 0,
        wall: new Date(),
        text: 'Steady. 120 requests a second across three tasks, zero errors. Served from eu-north-1.',
        tone: 'info',
      });
    }
    const p = latency.pings;
    const done = (['eu-north-1', 'eu-west-1', 'eu-central-1'] as const).every(
      (r) => p[r].status === 'ok' || p[r].status === 'blocked',
    );
    if (done && !announcedRef.current) {
      announcedRef.current = true;
      const parts = (
        [
          ['eu-north-1', 'Stockholm'],
          ['eu-west-1', 'Dublin'],
          ['eu-central-1', 'Frankfurt'],
        ] as const
      )
        .filter(([r]) => p[r].status === 'ok')
        .map(([r, city]) => `${city} ${p[r].ms} ms`);
      s.log.unshift({
        id: -1,
        t: s.t,
        wall: new Date(),
        text: parts.length
          ? `Measured from your browser just now: ${parts.join(', ')}. Those are the real numbers in this model.`
          : 'Your browser could not reach the AWS health endpoints (a content blocker, probably), so round trips here are typical values, not yours.',
        tone: 'info',
      });
      bump();
    }
  }, [latency]);

  const doAct = useCallback((id: ActionId) => {
    const s = simRef.current!;
    act(s, id, ctxRef.current);
    bump();
  }, []);

  useEffect(() => {
    registerRestore(() => doAct('restore'));
    return () => registerRestore(null);
  }, [doAct]);

  // The write-up: a snapshot of the model's own postmortem, taken when the
  // visitor asks for it. Pressing again rewrites it from the current log.
  const [writeup, setWriteup] = useState<{ md: string; name: string } | null>(null);
  const writeBtnRef = useRef<HTMLButtonElement>(null);
  const writeUp = useCallback(() => {
    const now = new Date();
    setWriteup({ md: postmortem(simRef.current!, now), name: postmortemFileName(now) });
  }, []);
  const closeWriteup = useCallback(() => {
    setWriteup(null);
    writeBtnRef.current?.focus();
  }, []);

  // Measure every node box after each render; only publish when changed.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const base = board.getBoundingClientRect();
      const next: Geom = {};
      board.querySelectorAll<HTMLElement>('[data-node]').forEach((el) => {
        const r = el.getBoundingClientRect();
        next[el.dataset.node!] = { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
      });
      next.__board = { x: 0, y: 0, w: base.width, h: base.height };
      const a = JSON.stringify(next);
      if (a !== JSON.stringify(geomRef.current)) {
        geomRef.current = next;
        setGeom(next);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(board);
    return () => ro.disconnect();
  });

  // Particles.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || reduced) return;
    const layer = svg.querySelector<SVGGElement>('[data-layer="traffic"]');
    if (!layer) return;
    const pool: Particle[] = [];
    for (let i = 0; i < POOL; i++) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      el.setAttribute('r', '2.6');
      el.setAttribute('class', styles.packet);
      el.style.opacity = '0';
      layer.appendChild(el);
      pool.push({ el, born: 0, dur: 1200, fail: false, leg2: null, trunk: routeFrom([[0, 0], [1, 1]]), stop: 1, active: false });
    }
    let raf = 0;
    let acc = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = simRef.current!;
      const g = geomRef.current;
      const dt = now - last;
      last = now;
      const you = g.you;
      const alb = g[`alb-${s.serving}`];
      const regionBox = g[`region-${s.serving}`];
      if (!you || !regionBox) return;
      const rate = 6 + 8 * (s.surge - 1);
      acc += (dt / 1000) * rate;
      while (acc >= 1) {
        acc -= 1;
        const p = pool.find((q) => !q.active);
        if (!p) break;
        const serving = s.serving === 'sto' ? s.sto : s.dub;
        const healthy = serving.up ? serving.tasks.filter((t) => t.state === 'healthy') : [];
        const fail = Math.random() < s.errorRate || !alb || healthy.length === 0;
        const target = healthy.length ? healthy[Math.floor(Math.random() * healthy.length)] : null;
        const tb = target ? g[`task-${s.serving}-${target.id}`] : undefined;
        p.trunk = trunkRoute(you, alb ?? regionBox, regionBox);
        p.leg2 = alb && tb ? [center(alb), center(tb)] : null;
        p.fail = fail;
        p.stop = !serving.up ? 0.82 : 1;
        p.born = now;
        p.dur = 1300 + Math.random() * 300;
        p.active = true;
        p.el.setAttribute('class', `${styles.packet}`);
      }
      for (const p of pool) {
        if (!p.active) continue;
        const u = (now - p.born) / p.dur;
        if (u >= 1) {
          p.active = false;
          p.el.style.opacity = '0';
          continue;
        }
        let x: number;
        let y: number;
        let opacity = 1;
        if (u < TRUNK_SHARE) {
          const tt = Math.min(1, u / TRUNK_SHARE / p.stop);
          [x, y] = routeAt(p.trunk, tt * p.stop);
          if (p.fail && tt >= 1) {
            opacity = 0;
          }
        } else if (p.fail || !p.leg2) {
          // Dropped at the balancer: flare and fade.
          [x, y] = routeAt(p.trunk, p.stop);
          const k = (u - TRUNK_SHARE) / (1 - TRUNK_SHARE);
          opacity = Math.max(0, 1 - k * 1.6);
          if (p.el.getAttribute('class') !== `${styles.packet} ${styles.packetBad}`) {
            p.el.setAttribute('class', `${styles.packet} ${styles.packetBad}`);
          }
        } else {
          const k = (u - TRUNK_SHARE) / (1 - TRUNK_SHARE);
          x = p.leg2[0][0] + (p.leg2[1][0] - p.leg2[0][0]) * k;
          y = p.leg2[0][1] + (p.leg2[1][1] - p.leg2[0][1]) * k;
          opacity = k > 0.85 ? (1 - k) / 0.15 : 1;
        }
        p.el.setAttribute('cx', x.toFixed(1));
        p.el.setAttribute('cy', y.toFixed(1));
        p.el.style.opacity = opacity.toFixed(2);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      pool.forEach((p) => p.el.remove());
    };
  }, [reduced]);

  const s = simRef.current;
  const now = s.wall;
  const servingRtt = ctx.rtt[s.serving];
  const board = geom.__board;

  // Wires, from the measured boxes.
  const wires = useMemo(() => {
    const out: { d: string; cls: string; key: string }[] = [];
    const you = geom.you;
    for (const id of ['sto', 'dub'] as RegionId[]) {
      const r = id === 'sto' ? s.sto : s.dub;
      const alb = geom[`alb-${id}`];
      const regionBox = geom[`region-${id}`];
      if (you && regionBox && s.serving === id) {
        out.push({
          key: `trunk-${id}`,
          d: routePath(trunkRoute(you, alb ?? regionBox, regionBox)),
          cls: r.up ? styles.wireTrunk : styles.wireTrunkDead,
        });
      }
      if (alb && r.up) {
        for (const t of r.tasks) {
          const tb = geom[`task-${id}-${t.id}`];
          if (!tb) continue;
          out.push({
            key: `alb-${id}-${t.id}`,
            d: line(alb, tb),
            cls: t.state === 'healthy' ? styles.wire : t.state === 'starting' ? styles.wireFaint : styles.wireDead,
          });
        }
        const tasks = geom[`tasks-${id}`];
        const redis = geom[`redis-${id}`];
        const db = geom[`db-${id}`];
        if (tasks && redis) out.push({ key: `t-redis-${id}`, d: line(tasks, redis), cls: styles.wireFaint });
        if (tasks && db) out.push({ key: `t-db-${id}`, d: line(tasks, db), cls: styles.wireFaint });
      }
    }
    // Replication between the two Auroras.
    const w = geom[`db-${s.writer}`];
    const o = geom[`db-${s.writer === 'sto' ? 'dub' : 'sto'}`];
    const rw = geom[`region-${s.writer}`];
    const ro = geom[`region-${s.writer === 'sto' ? 'dub' : 'sto'}`];
    const writerUp = (s.writer === 'sto' ? s.sto : s.dub).up;
    const otherUp = (s.writer === 'sto' ? s.dub : s.sto).up;
    if (w && o && rw && ro && writerUp && otherUp) {
      out.push({ key: 'repl', d: routePath(replRoute(w, o, rw, ro)), cls: styles.wireRepl });
    }
    const stacked = !!(geom['region-sto'] && geom['region-dub'] && geom['region-dub'].y > geom['region-sto'].y + 10);
    // Pager: Frankfurt to Kathmandu.
    const fra = geom.oneuptime ?? geom.fra;
    const me = geom.sagar;
    if (fra && me && s.fraUp) {
      out.push({ key: 'pager', d: cubicPath(wire(fra, me)), cls: s.pager === 'paging' ? styles.wirePaging : styles.wireFaint });
    }
    // Probes: Frankfurt to each region. Only where there is room beside the
    // boxes; stacked on a phone they would cut through everything.
    if (geom.fra && s.fraUp && !stacked) {
      for (const id of ['sto', 'dub'] as RegionId[]) {
        const rb = geom[`alb-${id}`] ?? geom[`region-${id}`];
        if (rb) out.push({ key: `probe-${id}`, d: cubicPath(wire(geom.fra, rb)), cls: styles.wireProbe });
      }
    }
    return out;
  }, [geom, s.sto, s.dub, s.serving, s.writer, s.fraUp, s.pager, s.t]); // eslint-disable-line react-hooks/exhaustive-deps

  const errPct = (s.errorRate * 100).toFixed(s.errorRate > 0 && s.errorRate < 0.1 ? 1 : 0);
  const budgetFrac = s.budgetMs / BUDGET_MS;
  const visible = s.log.slice(0, 9);
  const asleep = mounted ? homeAsleep(now) : false;

  return (
    <section className={styles.system} aria-labelledby="system-title">
      <h2 id="system-title" className={styles.srOnly}>
        A live model of the platform, with controls that break it
      </h2>

      <div className={styles.board} ref={boardRef}>
        <svg
          ref={svgRef}
          className={styles.wires}
          viewBox={board ? `0 0 ${board.w} ${board.h}` : undefined}
          width={board?.w}
          height={board?.h}
          aria-hidden
        >
          {wires.map((w) => (
            <path key={w.key} d={w.d} className={w.cls} />
          ))}
          <g data-layer="traffic" />
        </svg>

        <div className={styles.grid}>
          <div className={`${styles.node} ${styles.you}`} data-node="you">
            <span className={styles.nodeName}>you</span>
            <span className={styles.nodeSub}>
              {visitor ? visitor.label : 'somewhere'}
              {servingRtt !== null ? `, ${servingRtt} ms to ${REGION_META[s.serving].city}` : ''}
            </span>
          </div>

          <RegionBox s={s} id="sto" rtt={ctx.rtt.sto} />
          <RegionBox s={s} id="dub" rtt={ctx.rtt.dub} />

          <section
            className={`${styles.region} ${styles.fra} ${!s.fraUp ? styles.regionDark : ''}`}
            data-node="fra"
            aria-label={`eu-central-1, Frankfurt, ${s.fraUp ? 'watching' : 'dark'}`}
          >
            <header className={styles.regionHead}>
              <span className={styles.regionId}>eu-central-1</span>
              <span className={styles.regionCity}>Frankfurt</span>
              <span className={`${styles.regionStatus} ${!s.fraUp ? styles.bad : ''}`}>{s.fraUp ? 'watching' : 'dark'}</span>
            </header>
            <div className={styles.fraBody}>
              <div className={`${styles.node} ${!s.fraUp ? styles.nodeDark : ''}`}>
                <span className={styles.nodeName}>OTel collector</span>
                <span className={styles.nodeSub}>{s.fraUp ? 'metrics, logs, traces' : 'dark'}</span>
              </div>
              <div className={`${styles.node} ${!s.fraUp ? styles.nodeDark : ''} ${s.pager === 'paging' ? styles.nodeBad : ''}`} data-node="oneuptime">
                <span className={styles.nodeName}>OneUptime</span>
                <span className={styles.nodeSub}>
                  {!s.fraUp ? 'dark' : s.pager === 'paging' ? 'paging' : 'status page, on-call'}
                </span>
              </div>
            </div>
          </section>

          <div
            className={`${styles.node} ${styles.sagar} ${s.pager === 'paging' ? styles.nodeBad : ''}`}
            data-node="sagar"
          >
            <span className={styles.nodeName}>Sagar, Kathmandu</span>
            <span className={styles.nodeSub}>
              {mounted ? `${clock(now, HOME_ZONE)}, ` : ''}
              {s.pager === 'paging'
                ? asleep
                  ? 'phone buzzing on the nightstand'
                  : 'phone buzzing'
                : s.pager === 'acked'
                  ? 'on the laptop, running the runbook'
                  : asleep
                    ? 'asleep, probably'
                    : 'awake, probably'}
            </span>
          </div>
        </div>
      </div>

      <div className={styles.panel}>
        <dl className={styles.metrics}>
          <div className={styles.metric}>
            <dt>requests / s</dt>
            <dd>
              <CountUp value={Math.round(s.load)} />
            </dd>
          </div>
          <div className={styles.metric}>
            <dt>errors</dt>
            <dd className={s.errorRate > 0.01 ? styles.bad : ''}>{errPct}%</dd>
            <Spark values={s.history.errors} max={1} bad={(v) => v > 0.01} />
          </div>
          <div className={styles.metric}>
            <dt>p99</dt>
            <dd className={s.p99 === null || s.p99 > 600 ? styles.bad : ''}>
              {s.p99 === null ? (
                'timeout'
              ) : (
                <>
                  <CountUp value={s.p99} /> ms
                </>
              )}
            </dd>
            <Spark values={s.history.p99} max={1500} bad={(v) => v > 600} />
          </div>
          <div className={styles.metric}>
            <dt>downtime you caused</dt>
            <dd className={s.downtimeMs > 0 ? styles.bad : ''}>{fmtDuration(s.downtimeMs)}</dd>
          </div>
          <div className={styles.metric}>
            <dt>error budget left this month</dt>
            <dd className={budgetFrac < 0.5 ? styles.bad : ''}>{fmtBudget(s.budgetMs)}</dd>
            <span className={styles.budgetBar} aria-hidden>
              <span className={styles.budgetFill} style={{ width: `${Math.max(0, budgetFrac * 100).toFixed(1)}%` }} />
            </span>
          </div>
        </dl>

        <div className={styles.controls}>
          <p className={styles.controlsLede}>
            Every control is a failure this platform is built to survive. One of them is an outage I
            lived through. See how long you can keep it down.
          </p>
          <ul className={styles.buttons}>
            {CONTROLS.map((c) => (
              <li key={c.id}>
                <button type="button" className={styles.button} onClick={() => doAct(c.id)}>
                  <span className={styles.buttonLabel}>{c.label}</span>
                  <span className={styles.buttonHint}>{c.hint}</span>
                </button>
                {c.id === 'redis-keys' ? (
                  <button
                    type="button"
                    className={styles.replay}
                    onClick={() => doAct('replay-2024')}
                    disabled={s.replay !== null}
                  >
                    {s.replay ? 'Replaying 2024, before the fix' : 'Replay it the way it went in 2024'}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className={styles.restoreRow}>
            <button type="button" className={styles.restore} onClick={() => doAct('restore')} data-magnet="">
              Restore everything
            </button>
            <span className={styles.restoreNote}>
              Minutes are compressed into seconds. Round trips are measured from your browser; the
              rest is the shape of the real thing.{' '}
              <Link href="/writing/redis-keys-outage" className={styles.inlineLink}>
                The 2024 postmortem
              </Link>{' '}
              is the long version.
            </span>
          </div>
        </div>

        <div className={styles.logCell}>
          <ol className={styles.log} aria-live="polite" aria-label="Incident log">
            {visible.map((l, i) => (
              <li key={l.id} className={`${styles.line} ${styles[`tone_${l.tone}`]}`} style={{ opacity: i < 6 ? 1 : 1 - (i - 5) * 0.22 }}>
                <span className={styles.stamp}>{mounted ? stamp(l.wall) : ''}</span>
                <span className={styles.text}>{l.text}</span>
              </li>
            ))}
          </ol>
          <div className={styles.logFoot}>
            <button
              type="button"
              ref={writeBtnRef}
              className={styles.writeUp}
              onClick={writeUp}
              disabled={s.log.length === 0}
              aria-expanded={writeup !== null}
              aria-controls="writeup"
            >
              Write it up
            </button>
            <span className={styles.writeUpNote}>
              The platform writes the postmortem from its own log. Markdown, yours to keep.
            </span>
          </div>
        </div>

        {writeup ? <Writeup md={writeup.md} name={writeup.name} onClose={closeWriteup} /> : null}
      </div>
    </section>
  );
}

function stamp(d: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(d);
  } catch {
    return '';
  }
}
