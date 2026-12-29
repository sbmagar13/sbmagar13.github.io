// Pure logic for Cron, the drum machine. No DOM, no audio: the grid is a
// 5 x 16 boolean matrix, and everything here is a function of that.

import { BLOCKS, SITE, challengeUrl, dayLabelFor, fmtMs, mulberry32, shuffle } from '../../../components/Play/lib';

export const STEPS = 16;

export const ROWS = ['kick', 'snare', 'hat', 'clap', 'blip'] as const;
export type RowId = (typeof ROWS)[number];

export const ROW_LABEL: Record<RowId, string> = {
  kick: 'Kick',
  snare: 'Snare',
  hat: 'Hat',
  clap: 'Clap',
  blip: 'Blip',
};

// pattern[row][step]
export type Pattern = boolean[][];

export const TEMPO_MIN = 60;
export const TEMPO_MAX = 180;
export const TEMPO_DEFAULT = 112;
export const SWING_MAX = 60;

export function emptyPattern(): Pattern {
  return ROWS.map(() => Array<boolean>(STEPS).fill(false));
}

function rowFrom(steps: number[]): boolean[] {
  const r = Array<boolean>(STEPS).fill(false);
  for (const s of steps) if (s >= 0 && s < STEPS) r[s] = true;
  return r;
}

export function patternFrom(rows: Partial<Record<RowId, number[]>>): Pattern {
  return ROWS.map((id) => rowFrom(rows[id] ?? []));
}

export const PRESETS: { name: string; pattern: Pattern }[] = [
  {
    name: 'Four on the floor',
    pattern: patternFrom({
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      hat: [2, 6, 10, 14],
      clap: [4, 12],
      blip: [],
    }),
  },
  {
    name: 'Break',
    pattern: patternFrom({
      kick: [0, 2, 10],
      snare: [4, 12, 15],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
      clap: [7],
      blip: [6, 14],
    }),
  },
  {
    name: 'Hats',
    pattern: patternFrom({
      kick: [0, 8],
      snare: [4, 12],
      hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      clap: [],
      blip: [3, 7, 11, 15],
    }),
  },
];

export function toggleStep(p: Pattern, row: number, step: number, value?: boolean): Pattern {
  const next = p.map((r) => r.slice());
  next[row][step] = value ?? !next[row][step];
  return next;
}

export function setStep(p: Pattern, row: number, step: number, value: boolean): Pattern {
  if (p[row][step] === value) return p;
  return toggleStep(p, row, step, value);
}

export function isSamePattern(a: Pattern, b: Pattern): boolean {
  return a.every((r, i) => r.every((v, j) => v === b[i][j]));
}

// How a row reads. One classification feeds both the cron line and the
// plain words under the grid, so the two can never disagree.
//   all on            -> all    "* * * * *"
//   all off           -> none   "# no schedule"
//   a run of 2+       -> range  "0-3 * * * *"
//   regular to the end-> step   "*/4 * * * *" or "5/5 * * * *"
//   otherwise         -> list   "0,3,7,12 * * * *"
// A step only counts when the run reaches the end of the bar, because
// "*/4" means 0, 4, 8 and 12, not three of them. A range has no such
// rule; "0-3" is 0 to 3 and says nothing about 4.
export type Reading =
  | { kind: 'all' }
  | { kind: 'none' }
  | { kind: 'range'; a: number; b: number }
  | { kind: 'step'; k: number; n: number }
  | { kind: 'list'; steps: number[] };

export type Kind = Reading['kind'];

export function classify(row: boolean[]): Reading {
  const on: number[] = [];
  row.forEach((v, i) => {
    if (v) on.push(i);
  });
  if (on.length === STEPS) return { kind: 'all' };
  if (on.length === 0) return { kind: 'none' };
  if (on.length >= 2) {
    const k = on[0];
    const n = on[1] - on[0];
    const regular = on.every((s, i) => s === k + i * n);
    if (regular && n === 1) return { kind: 'range', a: k, b: on[on.length - 1] };
    if (regular && k + on.length * n >= STEPS) return { kind: 'step', k, n };
  }
  return { kind: 'list', steps: on };
}

function fieldFor(r: Reading): string {
  switch (r.kind) {
    case 'all':
      return '*';
    case 'none':
      return '';
    case 'range':
      return `${r.a}-${r.b}`;
    case 'step':
      return r.k === 0 ? `*/${r.n}` : `${r.k}/${r.n}`;
    case 'list':
      return r.steps.join(',');
  }
}

// The cron expression for one row. The first field is the step (0 to 15);
// the other four are left as "*" because a bar has no hours or weekdays.
export function cronFor(row: boolean[]): string {
  const r = classify(row);
  return r.kind === 'none' ? '# no schedule' : `${fieldFor(r)} * * * *`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

// "2, 7 and 13"
function wordsFor(steps: number[]): string {
  if (steps.length <= 1) return steps.join('');
  return `${steps.slice(0, -1).join(', ')} and ${steps[steps.length - 1]}`;
}

export function meaningOf(r: Reading): string {
  switch (r.kind) {
    case 'all':
      return 'every step';
    case 'none':
      return 'nothing, this row is silent';
    case 'range':
      return `steps ${r.a} to ${r.b}`;
    case 'step':
      return `every ${ordinal(r.n)} step from ${r.k}`;
    case 'list':
      return r.steps.length === 1 ? `step ${r.steps[0]}` : `steps ${wordsFor(r.steps)}`;
  }
}

// The cron line and what it means, as two parts so the UI can set them
// differently, and as one line for everything else.
export function readRow(row: boolean[]): { cron: string; meaning: string } {
  return { cron: cronFor(row), meaning: meaningOf(classify(row)) };
}

export function describeCron(row: boolean[]): string {
  const r = readRow(row);
  return `${r.cron}: ${r.meaning}`;
}

// The row a cron line stands for, or null if it is not one. Reads the
// first field the way Vixie cron would, with the other four left as stars:
//   *        every step            a        that step
//   a-b      a to b, inclusive     a,b,c    a list, each item any of these
//   */n      0, n, 2n ...          a/n      a, a+n ... to the end of the bar
//   a-b/n    a, a+n ... up to b
export function rowFor(cron: string): boolean[] | null {
  if (cron === '# no schedule') return Array<boolean>(STEPS).fill(false);
  const m = /^(\S+) \* \* \* \*$/.exec(cron);
  if (!m) return null;
  const row = Array<boolean>(STEPS).fill(false);
  for (const item of m[1].split(',')) {
    const p = /^(\*|(\d{1,2})(?:-(\d{1,2}))?)(?:\/(\d{1,2}))?$/.exec(item);
    if (!p) return null;
    const star = p[1] === '*';
    const a = star ? 0 : Number(p[2]);
    const n = p[4] === undefined ? 1 : Number(p[4]);
    const b = p[3] !== undefined ? Number(p[3]) : star || p[4] !== undefined ? STEPS - 1 : a;
    if (n < 1 || a > b || b >= STEPS) return null;
    for (let s = a; s <= b; s += n) row[s] = true;
  }
  return row;
}

// A row as a 16 bit word, step 0 in the top bit so the hex reads left to
// right like the row does. Five words, dot separated, make the p= field.
export function encodeRow(row: boolean[]): string {
  let w = 0;
  for (let i = 0; i < STEPS; i++) if (row[i]) w |= 1 << (STEPS - 1 - i);
  return w.toString(16).padStart(4, '0');
}

export function decodeRow(hex: string): boolean[] | null {
  if (!/^[0-9a-f]{1,4}$/i.test(hex)) return null;
  const w = parseInt(hex, 16);
  const r = Array<boolean>(STEPS).fill(false);
  for (let i = 0; i < STEPS; i++) r[i] = ((w >> (STEPS - 1 - i)) & 1) === 1;
  return r;
}

export function encodePattern(p: Pattern): string {
  return p.map(encodeRow).join('.');
}

export function decodePattern(s: string): Pattern | null {
  const words = s.split('.');
  if (words.length !== ROWS.length) return null;
  const rows = words.map(decodeRow);
  if (rows.some((r) => r === null)) return null;
  return rows as Pattern;
}

export interface Shared {
  tempo: number;
  swing: number;
  pattern: Pattern;
}

export function buildHash(s: Shared): string {
  return `#t=${s.tempo}&s=${s.swing}&p=${encodePattern(s.pattern)}`;
}

// Tolerant: any field missing or malformed falls back to the given state.
export function parseHash(hash: string, fallback: Shared): Shared {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const out: Shared = { ...fallback };
  const t = Number(q.get('t'));
  if (Number.isFinite(t) && t >= TEMPO_MIN && t <= TEMPO_MAX) out.tempo = Math.round(t);
  const sw = Number(q.get('s'));
  if (q.has('s') && Number.isFinite(sw) && sw >= 0 && sw <= SWING_MAX) out.swing = Math.round(sw);
  const p = q.get('p');
  if (p) {
    const decoded = decodePattern(p);
    if (decoded) out.pattern = decoded;
  }
  return out;
}

// Timing. Sixteenth notes; swing (0 to 60) pushes every odd step later by
// up to 30 percent of a step, which lands around a triplet shuffle at 60.
export function secondsPerStep(tempo: number): number {
  return 60 / tempo / 4;
}

export function swingOffset(step: number, tempo: number, swing: number): number {
  if (step % 2 === 0) return 0;
  return (secondsPerStep(tempo) * swing) / 100 / 2;
}

// --- Today's schedule: three cron lines to set by hand --------------------

export type GivenKind = 'range' | 'step' | 'list';

export interface Given {
  // Row index into ROWS.
  row: number;
  kind: GivenKind;
  // The line to match, as cronFor writes it.
  cron: string;
  // The one row that reads as that line.
  steps: boolean[];
}

export interface Schedule {
  // Exactly three, sorted by row. The other two rows are free.
  given: Given[];
}

function rangeRow(rand: () => number): boolean[] {
  const len = 3 + Math.floor(rand() * 6);
  const a = Math.floor(rand() * (STEPS - len + 1));
  return rowFrom(Array.from({ length: len }, (_, i) => a + i));
}

// "*/n" half the time, "k/n" otherwise, always with at least two hits.
function stepRow(rand: () => number): boolean[] {
  const n = 2 + Math.floor(rand() * 6);
  const k = rand() < 0.5 ? 0 : 1 + Math.floor(rand() * (STEPS - n - 1));
  const steps: number[] = [];
  for (let s = k; s < STEPS; s += n) steps.push(s);
  return rowFrom(steps);
}

// Three or four steps that are neither a run nor evenly spaced to the end,
// so the row reads as a list and nothing else.
function listRow(rand: () => number): boolean[] {
  for (let tries = 0; tries < 100; tries++) {
    const count = 3 + Math.floor(rand() * 2);
    const steps = shuffle(
      Array.from({ length: STEPS }, (_, i) => i),
      rand,
    )
      .slice(0, count)
      .sort((x, y) => x - y);
    const row = rowFrom(steps);
    if (classify(row).kind === 'list') return row;
  }
  return rowFrom([1, 6, 10]);
}

const MAKE: Record<GivenKind, (rand: () => number) => boolean[]> = {
  range: rangeRow,
  step: stepRow,
  list: listRow,
};

// The day's puzzle from its seed: one range, one step, one list, on three
// different rows.
export function dailySchedule(seed: number): Schedule {
  const rand = mulberry32(seed);
  const rows = shuffle([0, 1, 2, 3, 4], rand).slice(0, 3);
  const kinds = shuffle<GivenKind>(['range', 'step', 'list'], rand);
  const given = kinds.map((kind, i) => {
    const steps = MAKE[kind](rand);
    return { row: rows[i], kind, cron: cronFor(steps), steps };
  });
  given.sort((x, y) => x.row - y.row);
  return { given };
}

// The grid with every given row set to its answer and the free rows empty.
export function scheduleGrid(s: Schedule): Pattern {
  const p = emptyPattern();
  for (const g of s.given) p[g.row] = g.steps.slice();
  return p;
}

// Which given rows the grid currently matches, in the order of s.given.
export function matchedRows(s: Schedule, p: Pattern): boolean[] {
  return s.given.map((g) => cronFor(p[g.row]) === g.cron);
}

export function isScheduleDone(s: Schedule, p: Pattern): boolean {
  return matchedRows(s, p).every(Boolean);
}

export function togglesWord(n: number): string {
  return n === 1 ? 'toggle' : 'toggles';
}

// The "Copy result" text: the day, three full blocks, the time and the
// toggle count, then the url. No grid picture, the three lines are the puzzle.
export function shareSchedule(label: string, ms: number, toggles: number): string {
  const blocks = BLOCKS.full.repeat(3);
  return `Cron, ${label}: ${blocks} three schedules matched in ${fmtMs(ms)}, ${toggles} ${togglesWord(toggles)}\n${SITE}/play/cron/`;
}

// --- challenge links: the same three lines, somebody's time to beat ---------

export interface Challenge {
  // dayIndex of the schedule.
  day: number;
  // The sender's time in whole seconds. Lower wins.
  seconds: number;
}

export const CHALLENGE_MAX_AGE_DAYS = 60;

// Keep a parsed ?c= only if it points at a real, recent schedule. Future
// days, schedules older than 60 days and nonsense times fall back to today.
export function challengeFor(c: { day: number; score: number } | null, today: number): Challenge | null {
  if (!c) return null;
  if (!Number.isInteger(c.day) || !Number.isInteger(c.score)) return null;
  if (c.day > today || today - c.day > CHALLENGE_MAX_AGE_DAYS) return null;
  if (c.score < 1) return null;
  return { day: c.day, seconds: c.score };
}

// A time as the link carries it: whole seconds, never zero, so there is
// always something to beat. Both sides of a challenge go through this, so
// the comparison is fair to the half second.
export function challengeSeconds(ms: number): number {
  return Math.max(1, Math.round(ms / 1000));
}

// "47 s", "1 m 2 s": whole seconds as you would say them. Same shape as
// fmtMs on the result card, without the decimals a link does not carry.
export function fmtSpan(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m === 0 ? `${s} s` : `${m} m ${s} s`;
}

export function challengeBanner(seconds: number, isToday: boolean, label: string): string {
  const which = isToday ? "today's three schedules" : `the three schedules from ${label}`;
  return `Someone matched ${which} in ${fmtSpan(seconds)}. Beat it.`;
}

// Faster wins. The same whole second is a tie, since that is all the link carries.
export function verdict(youMs: number, themSeconds: number): 'win' | 'lose' | 'tie' {
  const you = challengeSeconds(youMs);
  return you < themSeconds ? 'win' : you > themSeconds ? 'lose' : 'tie';
}

// "You 41 s, them 47 s. You win."
export function versusLine(youMs: number, themSeconds: number): string {
  const v = verdict(youMs, themSeconds);
  const call = v === 'win' ? 'You win.' : v === 'lose' ? 'They win.' : 'A tie.';
  return `You ${fmtSpan(challengeSeconds(youMs))}, them ${fmtSpan(themSeconds)}. ${call}`;
}

// The text behind "Copy challenge link".
export function challengeText(day: number, seconds: number, isToday: boolean): string {
  const which = isToday ? "today's Cron schedule" : `the Cron schedule from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${fmtSpan(seconds)} on ${which}. ${challengeUrl('cron', { c: `${day}.${seconds}` })}`;
}
