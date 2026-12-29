// Untangle: pure puzzle logic. No DOM, no React, so it can be reasoned
// about and checked on its own.
//
// Generation follows the classic Planarity method, which guarantees a
// solvable board: throw L lines across the plane, make every pairwise
// intersection a port, and along each line join consecutive intersections
// with a cable. The arrangement itself is a planar drawing, so the graph is
// planar by construction. We keep that drawing (normalised into the unit
// square) as `solution`, then hand the player a scrambled layout.

import { clamp, mulberry32, shuffle, SITE } from '@/components/Play/lib';

export interface Pt {
  x: number;
  y: number;
}

export interface Edge {
  a: number;
  b: number;
}

export interface Rack {
  level: number;
  seed: number;
  lines: number;
  // Number of ports.
  n: number;
  edges: Edge[];
  // Edge indices touching each port, for the incremental crossing update.
  incident: number[][];
  // A planar layout in the unit square (the arrangement, normalised).
  solution: Pt[];
  // The ports along each generating line, in order. Consecutive pairs are
  // the edges; the whole chain is one straight run in `solution`.
  runs: number[][];
}

export interface Crossings {
  // Crossing edge pairs, keyed `i * E + j` with i < j.
  pairs: Set<number>;
  // How many other cables each cable crosses right now.
  perEdge: number[];
}

export const DAILY_LEVEL = 4;

// Lines for a level: 4 lines (6 ports) at level 1, 8 lines (28 ports) by
// level 8, capped at 10 lines (45 ports).
export function linesFor(level: number): number {
  return Math.min(10, 3 + Math.ceil((Math.max(1, level) * 5) / 8));
}

interface Line {
  p: Pt;
  d: Pt;
}

// A random chord of the unit square: two points on two different sides.
function randomChord(rand: () => number): Line {
  const s1 = Math.floor(rand() * 4);
  let s2 = Math.floor(rand() * 3);
  if (s2 >= s1) s2++;
  const onSide = (s: number, t: number): Pt =>
    s === 0 ? { x: t, y: 0 } : s === 1 ? { x: 1, y: t } : s === 2 ? { x: t, y: 1 } : { x: 0, y: t };
  const a = onSide(s1, rand());
  const b = onSide(s2, rand());
  return { p: a, d: { x: b.x - a.x, y: b.y - a.y } };
}

function intersectLines(l1: Line, l2: Line): Pt | null {
  const den = l1.d.x * l2.d.y - l1.d.y * l2.d.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((l2.p.x - l1.p.x) * l2.d.y - (l2.p.y - l1.p.y) * l2.d.x) / den;
  return { x: l1.p.x + t * l1.d.x, y: l1.p.y + t * l1.d.y };
}

interface Arrangement {
  pts: Pt[];
  edges: Edge[];
  runs: number[][];
}

function arrangement(lines: Line[]): Arrangement | null {
  const pts: Pt[] = [];
  const onLine: number[][] = lines.map(() => []);
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const q = intersectLines(lines[i], lines[j]);
      if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) return null;
      if (Math.abs(q.x) > 40 || Math.abs(q.y) > 40) return null;
      const id = pts.push(q) - 1;
      onLine[i].push(id);
      onLine[j].push(id);
    }
  }
  const edges: Edge[] = [];
  const runs: number[][] = [];
  lines.forEach((l, i) => {
    const along = (id: number) => (pts[id].x - l.p.x) * l.d.x + (pts[id].y - l.p.y) * l.d.y;
    const ids = onLine[i].slice().sort((a, b) => along(a) - along(b));
    for (let k = 0; k + 1 < ids.length; k++) edges.push({ a: ids[k], b: ids[k + 1] });
    runs.push(ids);
  });
  return { pts, edges, runs };
}

// Fit the points into [margin, 1 - margin] on both axes. Affine, so the
// drawing stays planar.
function normalise(pts: Pt[], margin: number): Pt[] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const sx = maxX - minX || 1;
  const sy = maxY - minY || 1;
  const span = 1 - 2 * margin;
  return pts.map((p) => ({
    x: margin + ((p.x - minX) / sx) * span,
    y: margin + ((p.y - minY) / sy) * span,
  }));
}

function minSeparation(pts: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i].x - pts[j].x;
      const dy = pts[i].y - pts[j].y;
      best = Math.min(best, dx * dx + dy * dy);
    }
  }
  return Math.sqrt(best);
}

interface Throw {
  arr: Arrangement;
  sol: Pt[];
  sep: number;
}

export function makeRack(level: number, seed: number): Rack {
  const rand = mulberry32(seed);
  const L = linesFor(level);
  let best: Throw | null = null;
  let fallback: Throw | null = null;
  // Several throws of the lines; keep the one whose ports sit furthest
  // apart once fitted to the board, so no corner of the solution is a knot.
  // Two cables along one line are collinear, and after the fit rounding can
  // turn that into a hair of a crossing; a throw where that happens is
  // skipped, so the kept layout really has none.
  for (let attempt = 0; attempt < 40; attempt++) {
    const lines: Line[] = [];
    for (let i = 0; i < L; i++) lines.push(randomChord(rand));
    const arr = arrangement(lines);
    if (!arr) continue;
    const sol = normalise(arr.pts, 0.08);
    const sep = minSeparation(sol);
    if (!fallback || sep > fallback.sep) fallback = { arr, sol, sep };
    if (fullCrossings(sol, arr.edges).pairs.size > 0) continue;
    if (!best || sep > best.sep) best = { arr, sol, sep };
  }
  best ??= fallback;
  if (!best) throw new Error('untangle: could not lay lines');
  const n = best.arr.pts.length;
  const incident: number[][] = Array.from({ length: n }, () => []);
  best.arr.edges.forEach((e, i) => {
    incident[e.a].push(i);
    incident[e.b].push(i);
  });
  return { level, seed, lines: L, n, edges: best.arr.edges, incident, solution: best.sol, runs: best.arr.runs };
}

// Ports spread around a ring in a shuffled order. Retries until the layout
// actually has a crossing, so a fresh board is never already solved.
export function scramble(rack: Rack, seed: number): Pt[] {
  const rand = mulberry32(seed);
  let pos: Pt[] = [];
  for (let attempt = 0; attempt < 24; attempt++) {
    const order = shuffle(
      Array.from({ length: rack.n }, (_, i) => i),
      rand,
    );
    const offset = rand() * Math.PI * 2;
    pos = new Array<Pt>(rack.n);
    order.forEach((id, k) => {
      const a = offset + (Math.PI * 2 * k) / rack.n;
      const r = 0.36 + rand() * 0.06;
      pos[id] = { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) };
    });
    if (fullCrossings(pos, rack.edges).pairs.size > 0) return pos;
  }
  return pos;
}

function orient(a: Pt, b: Pt, c: Pt): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

// Proper crossing of two segments: they meet at an interior point of both.
// Touching at an endpoint or lying along each other does not count.
export function segmentsCross(p1: Pt, p2: Pt, p3: Pt, p4: Pt): boolean {
  const d1 = orient(p3, p4, p1);
  const d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3);
  const d4 = orient(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function edgesCross(pos: Pt[], e: Edge, f: Edge): boolean {
  // Cables that share a port never count as crossing.
  if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) return false;
  return segmentsCross(pos[e.a], pos[e.b], pos[f.a], pos[f.b]);
}

export function fullCrossings(pos: Pt[], edges: Edge[]): Crossings {
  const E = edges.length;
  const pairs = new Set<number>();
  const perEdge = new Array<number>(E).fill(0);
  for (let i = 0; i < E; i++) {
    for (let j = i + 1; j < E; j++) {
      if (edgesCross(pos, edges[i], edges[j])) {
        pairs.add(i * E + j);
        perEdge[i]++;
        perEdge[j]++;
      }
    }
  }
  return { pairs, perEdge };
}

// Recompute only the pairs that involve the given edges (those touching the
// port that just moved). Mutates and returns `c`.
export function updateCrossings(c: Crossings, pos: Pt[], edges: Edge[], touched: number[]): Crossings {
  const E = edges.length;
  const touchedSet = new Set(touched);
  for (const t of touched) {
    for (let j = 0; j < E; j++) {
      if (j === t) continue;
      const i = Math.min(t, j);
      const k = Math.max(t, j);
      const key = i * E + k;
      const was = c.pairs.has(key);
      // A pair of two touched edges is visited twice; handle it once.
      if (touchedSet.has(j) && j < t) continue;
      const now = edgesCross(pos, edges[i], edges[k]);
      if (was && !now) {
        c.pairs.delete(key);
        c.perEdge[i]--;
        c.perEdge[k]--;
      } else if (!was && now) {
        c.pairs.add(key);
        c.perEdge[i]++;
        c.perEdge[k]++;
      }
    }
  }
  return c;
}

export function clampUnit(p: Pt, padX: number, padY: number): Pt {
  return { x: clamp(p.x, padX, 1 - padX), y: clamp(p.y, padY, 1 - padY) };
}

// "0:42", "12:05"
export function fmtClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// "with 2 hints", or nothing when there were none.
export function hintsPhrase(hints: number): string {
  return hints > 0 ? `with ${hints} hint${hints === 1 ? '' : 's'}` : '';
}

export function resultText(o: {
  level: number;
  daily: boolean;
  date: string;
  ms: number;
  moves: number;
  hints?: number;
}): string {
  const which = o.daily ? `level ${o.level} (daily, ${o.date})` : `level ${o.level}`;
  const h = o.hints ? `, ${hintsPhrase(o.hints)}` : '';
  return `Untangle, ${which}: ${fmtClock(o.ms)}, ${o.moves} move${o.moves === 1 ? '' : 's'}${h}\n${SITE}/play/untangle/`;
}

export function bestKey(level: number): string {
  return `play:untangle:best:${level}`;
}

// The highest non-daily level solved without a hint.
export function levelKey(): string {
  return 'play:untangle:level';
}

// A line for the end card, from how long it took.
export function quip(ms: number, daily: boolean): string {
  if (ms < 12_000) return 'Suspiciously quick. Have you seen this rack before?';
  if (ms > 180_000) return 'A long one. The cables are tidy now; whoever did this before you is not forgiven.';
  return daily
    ? 'Untangled. Everyone else got the same mess today, so feel free to compare times and be smug.'
    : 'Untangled. It will be a mess again by Friday. It always is.';
}

// --- hints -----------------------------------------------------------------------

// What a hint costs, on the clock.
export const HINT_MS = 10_000;

// How close to its spot a hinted port has to get before it snaps onto it, in
// board units. One keyboard step, so arrows can always land it.
export const SNAP = 0.02;

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// How many crossings each port is party to: the crossing counts of its
// cables, summed.
export function portCrossings(rack: Rack, perEdge: number[]): number[] {
  return rack.incident.map((es) => es.reduce((sum, e) => sum + perEdge[e], 0));
}

// The port a hint points at: the one in the most crossings, skipping ports
// already sitting where the arrangement puts them (moving those does
// nothing). If every crossed port is that close, the one furthest off, so a
// hint always has somewhere to send you. Null once nothing crosses.
export function hintPort(rack: Rack, pos: Pt[], perEdge: number[]): number | null {
  const counts = portCrossings(rack, perEdge);
  let best = -1;
  let bestCount = 0;
  let far = -1;
  let farDist = 0;
  for (let i = 0; i < rack.n; i++) {
    if (counts[i] === 0) continue;
    const d = dist(pos[i], rack.solution[i]);
    if (d > farDist) {
      far = i;
      farDist = d;
    }
    if (d > SNAP && counts[i] > bestCount) {
      best = i;
      bestCount = counts[i];
    }
  }
  return best >= 0 ? best : far >= 0 ? far : null;
}

// The next port with a crossing, in port order after `from`, wrapping round.
// From nothing (null), the first one. Null once nothing crosses.
export function nextCrossedPort(rack: Rack, perEdge: number[], from: number | null): number | null {
  const counts = portCrossings(rack, perEdge);
  const crossed: number[] = [];
  for (let i = 0; i < rack.n; i++) if (counts[i] > 0) crossed.push(i);
  if (crossed.length === 0) return null;
  if (from === null) return crossed[0];
  const after = crossed.find((id) => id > from);
  return after === undefined ? crossed[0] : after;
}

// --- the maths on the end card ---------------------------------------------------

export interface GraphStats {
  // Ports, cables, faces (the one outside included), connected pieces.
  V: number;
  E: number;
  F: number;
  k: number;
  // The planar bound 3V minus 6, or null when V is under 3 and it does not apply.
  maxE: number | null;
}

// Connected pieces of the graph, by union find.
export function countComponents(n: number, edges: Edge[]): number {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  let k = n;
  for (const e of edges) {
    const a = find(e.a);
    const b = find(e.b);
    if (a !== b) {
      parent[a] = b;
      k--;
    }
  }
  return k;
}

// Euler for a planar drawing with k connected pieces: V minus E plus F
// equals 1 plus k (the familiar 2 when k is 1). The faces follow from that;
// the arrangement is planar by construction, so the count is exact.
export function graphStats(rack: Rack): GraphStats {
  const V = rack.n;
  const E = rack.edges.length;
  const k = countComponents(V, rack.edges);
  const F = E - V + 1 + k;
  return { V, E, F, k, maxE: V >= 3 ? 3 * V - 6 : null };
}

// --- challenge links ("bet you cannot beat this") -------------------------------
//
// A link reopens the exact rack somebody played: `?level=L&seed=S` names the
// rack, `&shuffle=X` is added only when Scramble gave it a layout other than
// the seed's own, and `&c=<ms>` is the sender's time.

// The `c` param: the sender's time in whole milliseconds. Null for anything
// that is not a positive integer.
export function parseChallengeMs(c: string | null): number | null {
  if (!c || !/^\d{1,9}$/.test(c)) return null;
  const ms = Number(c);
  return ms > 0 ? ms : null;
}

// Query params that deal the same rack again.
export function rackParams(o: { level: number; seed: number; shuffleSeed: number }): Record<string, number> {
  const p: Record<string, number> = { level: o.level, seed: o.seed };
  if (o.shuffleSeed !== o.seed) p.shuffle = o.shuffleSeed;
  return p;
}

// "48 s", "1 m 02 s": a time as you would say it, for the banner and the
// verdict. The clock and the result line keep fmtClock's "1:02".
export function fmtSpan(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m === 0 ? `${s} s` : `${m} m ${s.toString().padStart(2, '0')} s`;
}

// Faster wins. The same whole second is a tie, since that is all the clock shows.
export function verdict(youMs: number, themMs: number): 'win' | 'lose' | 'tie' {
  const you = Math.floor(youMs / 1000);
  const them = Math.floor(themMs / 1000);
  return you < them ? 'win' : you > them ? 'lose' : 'tie';
}

export function versusText(youMs: number, themMs: number): string {
  const v = verdict(youMs, themMs);
  const call = v === 'win' ? 'You win.' : v === 'lose' ? 'They win.' : 'A tie.';
  return `You ${fmtSpan(youMs)}, them ${fmtSpan(themMs)}. ${call}`;
}

export function challengeBanner(o: { level: number; daily: boolean; ms: number }): string {
  const which = o.daily ? `today's rack (level ${o.level})` : `this rack (level ${o.level})`;
  return `Someone untangled ${which} in ${fmtSpan(o.ms)}. Beat it.`;
}

// The "Copy challenge link" text.
export function challengeText(o: { level: number; daily: boolean; ms: number; url: string }): string {
  const which = o.daily ? `today's Untangle rack (level ${o.level})` : `this Untangle rack (level ${o.level})`;
  return `Bet you cannot beat ${fmtSpan(o.ms)} on ${which}. ${o.url}`;
}
