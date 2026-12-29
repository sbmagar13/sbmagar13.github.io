// =============================================================================
// Pure helpers for the latency ladder: the log scale, the two formatters
// (real time and human scale), light in fibre, and the row placement that
// keeps labels from overlapping. No DOM, no React, so node can check it.
// =============================================================================

import { distanceKm, type LatLon } from '@/components/Atlas/geo';
import { FIBRE_KM_PER_S } from './content';

// The ladder runs from one nanosecond to one second: nine decades.
export const NS_MIN = 1;
export const NS_MAX = 1e9;
export const DECADES = 9;

// Human scale: an L1 cache hit, one nanosecond, is stretched to one second.
// So one nanosecond becomes one second and the factor is a thousand million.
export const HUMAN_FACTOR = 1e9;

export function humanSeconds(ns: number): number {
  return (ns * HUMAN_FACTOR) / 1e9;
}

// Two significant figures below ten, whole numbers above. "4.4", "23", "100".
export function sig(x: number): string {
  if (!Number.isFinite(x)) return '';
  if (x < 10) {
    const s = x.toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
  }
  return String(Math.round(x));
}

function withUnit(n: string, singular: string, plural: string): string {
  return `${n} ${n === '1' ? singular : plural}`;
}

// Real time, nearest sensible unit: "1 ns", "17 ns", "2 µs", "500 µs",
// "150 ms", "1 s".
export function fmtNs(ns: number): string {
  if (ns < 1e3) return `${sig(ns)} ns`;
  if (ns < 1e6) return `${sig(ns / 1e3)} µs`;
  if (ns < 1e9) return `${sig(ns / 1e6)} ms`;
  return `${sig(ns / 1e9)} s`;
}

// The same duration at human scale, in the unit a person would reach for:
// "100 s", "33 min", "4.4 hours", "5.8 days", "23 days", "9.5 months",
// "4.8 years".
export function fmtHuman(ns: number): string {
  const s = humanSeconds(ns);
  if (s < 120) return `${sig(s)} s`;
  const min = s / 60;
  if (min < 90) return `${sig(min)} min`;
  const h = s / 3600;
  if (h < 48) return withUnit(sig(h), 'hour', 'hours');
  const d = s / 86_400;
  if (d < 60) return withUnit(sig(d), 'day', 'days');
  const mo = d / 30.436875;
  if (mo < 18) return withUnit(sig(mo), 'month', 'months');
  return withUnit(sig(d / 365.25), 'year', 'years');
}

// A ratio for prose: "100", "5,000", "150 million".
export function fmtRatio(x: number): string {
  if (x >= 1e6) return `${sig(x / 1e6)} million`;
  const r = x < 10 ? Number(sig(x)) : Math.round(x);
  return r.toLocaleString('en-GB');
}

// A count for prose where the ratio is not exact: one significant figure
// above ten, so 31.25 reads as "30" and 3.06 as "3".
export function fmtRough(x: number): string {
  if (x < 10) return String(Math.round(x));
  const mag = 10 ** Math.floor(Math.log10(x));
  return (Math.round(x / mag) * mag).toLocaleString('en-GB');
}

export function fmtKm(km: number): string {
  return `${Math.round(km / 100) * 100} km`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// --- light in fibre -------------------------------------------------------------

export function fibreRoundTripNs(km: number): number {
  return ((2 * km) / FIBRE_KM_PER_S) * 1e9;
}

export function fibreRoundTripMs(km: number): number {
  return fibreRoundTripNs(km) / 1e6;
}

export function fibreBetween(a: LatLon, b: LatLon): { km: number; ns: number } {
  const km = distanceKm(a, b);
  return { km, ns: fibreRoundTripNs(km) };
}

// --- the scale --------------------------------------------------------------------

export interface Scale {
  // y of one nanosecond and y of one second.
  top: number;
  bottom: number;
}

export function yFor(ns: number, scale: Scale): number {
  const clamped = Math.min(NS_MAX, Math.max(NS_MIN, ns));
  const t = Math.log10(clamped) / DECADES;
  return scale.top + t * (scale.bottom - scale.top);
}

export interface Decade {
  ns: number;
  y: number;
  // Every third decade carries a label; the rest are quiet lines.
  labelled: boolean;
}

export function decades(scale: Scale): Decade[] {
  const out: Decade[] = [];
  for (let d = 0; d <= DECADES; d++) {
    const ns = 10 ** d;
    out.push({ ns, y: yFor(ns, scale), labelled: d % 3 === 0 });
  }
  return out;
}

// --- row placement ---------------------------------------------------------------

export interface Slot {
  // Where the row wants to be (the true y of its value) and how tall it is.
  y: number;
  h: number;
}

// Places rows along one axis so none overlap, each as close to its wanted
// position as the others allow, inside [lo, hi]. Rows that would collide
// are gathered into a cluster and the cluster is centred on the mean of its
// wanted positions, then pushed inside the bounds; clusters that then touch
// merge and the process repeats until nothing moves. Order is preserved.
export function placeRows(slots: Slot[], lo: number, hi: number, gap = 2): number[] {
  const n = slots.length;
  if (n === 0) return [];
  const order = slots.map((_, i) => i).sort((a, b) => slots[a].y - slots[b].y);

  interface Cluster {
    idx: number[];
    offs: number[];
    start: number;
  }

  const build = (idx: number[]): Cluster => {
    const offs: number[] = [0];
    for (let k = 1; k < idx.length; k++) {
      offs.push(offs[k - 1] + (slots[idx[k - 1]].h + slots[idx[k]].h) / 2 + gap);
    }
    const first = slots[idx[0]].h;
    const last = slots[idx[idx.length - 1]].h;
    const height = offs[offs.length - 1] + first / 2 + last / 2;
    let start = 0;
    for (let k = 0; k < idx.length; k++) start += slots[idx[k]].y - offs[k];
    start /= idx.length;
    const minStart = lo + first / 2;
    const maxStart = hi - height + first / 2;
    start = Math.max(minStart, Math.min(maxStart, start));
    if (maxStart < minStart) start = minStart;
    return { idx, offs, start };
  };

  let clusters: Cluster[] = order.map((i) => build([i]));
  for (let pass = 0; pass < n; pass++) {
    let merged = false;
    for (let i = 0; i + 1 < clusters.length; i++) {
      const a = clusters[i];
      const b = clusters[i + 1];
      const aBottom = a.start + a.offs[a.offs.length - 1] + slots[a.idx[a.idx.length - 1]].h / 2;
      const bTop = b.start - slots[b.idx[0]].h / 2;
      if (aBottom + gap > bTop + 1e-6) {
        clusters = [...clusters.slice(0, i), build([...a.idx, ...b.idx]), ...clusters.slice(i + 2)];
        merged = true;
        break;
      }
    }
    if (!merged) break;
  }

  const out = new Array<number>(n);
  for (const c of clusters) {
    c.idx.forEach((i, k) => {
      out[i] = c.start + c.offs[k];
    });
  }
  return out;
}

// --- the ladder as a whole -------------------------------------------------------

export interface LadderItem {
  id: string;
  ns: number;
  // How many text lines the row carries (label alone, or label and a sub).
  lines: number;
}

export interface LadderGeom extends Scale {
  // Rows may sit a little above the first decade and below the last.
  lo: number;
  hi: number;
  lineH: number;
  gap: number;
}

export interface LadderRow {
  id: string;
  ns: number;
  // Where the value truly falls on the scale.
  yTrue: number;
  // Where the row's text sits after collision avoidance.
  yRow: number;
  h: number;
}

export function layoutLadder(items: LadderItem[], geom: LadderGeom): LadderRow[] {
  const slots: Slot[] = items.map((it) => ({ y: yFor(it.ns, geom), h: it.lines * geom.lineH + 4 }));
  const ys = placeRows(slots, geom.lo, geom.hi, geom.gap);
  return items.map((it, i) => ({ id: it.id, ns: it.ns, yTrue: slots[i].y, yRow: ys[i], h: slots[i].h }));
}
