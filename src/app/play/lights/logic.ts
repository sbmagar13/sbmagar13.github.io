// Rack lights: Lights Out on an n by n rack, n in 3..7. Pure functions only.
//
// A board is n*n booleans, row major, true = lit. Pressing cell i flips i
// and its four neighbours. Presses commute and undo themselves, so a rack
// scrambled by K distinct presses is solved by the same K presses, or by
// something shorter when the board has quiet patterns (see `shortest`).
//
// The daily and random racks are 5 by 5 (N). The ladder climbs 3 to 7.

import { SITE, blockFor, challengeUrl, dayLabelFor, mulberry32, shuffle } from '../../../components/Play/lib';

export const N = 5;
export const CELLS = N * N;

export type Board = boolean[];

export interface Rack {
  // Board side, 3..7.
  n: number;
  // The scrambled start state.
  start: Board;
  // The presses that produced it (a solution).
  presses: number[];
  // The shortest solution length. Usually presses.length, occasionally less.
  par: number;
}

export function sizeOf(board: Board): number {
  return Math.round(Math.sqrt(board.length));
}

export function emptyBoard(n = N): Board {
  return new Array<boolean>(n * n).fill(false);
}

export function row(i: number, n = N): number {
  return Math.floor(i / n);
}

export function col(i: number, n = N): number {
  return i % n;
}

export function neighbours(i: number, n = N): number[] {
  const r = row(i, n);
  const c = col(i, n);
  const out = [i];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

export function press(board: Board, i: number, n = sizeOf(board)): Board {
  const next = board.slice();
  for (const j of neighbours(i, n)) next[j] = !next[j];
  return next;
}

export function applyAll(board: Board, presses: number[], n = sizeOf(board)): Board {
  return presses.reduce((b, i) => press(b, i, n), board);
}

export function litCount(board: Board): number {
  return board.reduce((n, on) => n + (on ? 1 : 0), 0);
}

export function isDark(board: Board): boolean {
  return board.every((on) => !on);
}

// "R2C3": row 2, column 3, counted from the top left.
export function cellName(i: number, n = N): string {
  return `R${row(i, n) + 1}C${col(i, n) + 1}`;
}

// --- the solver: linear algebra over GF(2) ---------------------------------
//
// Each press is a vector of n*n bits (the cells it flips). A set of presses
// solves a board when the XOR of its vectors equals the board, so solving
// is one linear system, A x = b, with every number 0 or 1. Gaussian
// elimination gives one solution and the null space of A (the "quiet"
// patterns: press sets that leave the board as it was). Every solution is
// the first one XOR some quiet pattern, so the shortest is the lightest of
// those, and there are 2^(nullity) of them.

export interface Solution {
  // The cells to press, ascending.
  cells: number[];
  // cells.length, the par.
  weight: number;
  // How many distinct solutions the board has: 2^nullity.
  count: number;
}

interface Reduced {
  // One solution with the free variables at zero, or null if b is not in
  // the column space (the board cannot be turned dark).
  particular: Uint8Array | null;
  // A basis of the null space.
  basis: Uint8Array[];
  rank: number;
}

function xorInto(target: Uint8Array, source: Uint8Array): void {
  for (let k = 0; k < target.length; k++) target[k] ^= source[k];
}

// Reduce [A | b] to reduced row echelon form.
function reduce(board: Board, n: number): Reduced {
  const m = n * n;
  const rows: Uint8Array[] = [];
  for (let i = 0; i < m; i++) {
    const r = new Uint8Array(m + 1);
    for (const j of neighbours(i, n)) r[j] = 1;
    r[m] = board[i] ? 1 : 0;
    rows.push(r);
  }
  const pivotCol: number[] = [];
  let rank = 0;
  for (let c = 0; c < m && rank < m; c++) {
    let p = -1;
    for (let r = rank; r < m; r++) {
      if (rows[r][c]) {
        p = r;
        break;
      }
    }
    if (p < 0) continue;
    [rows[rank], rows[p]] = [rows[p], rows[rank]];
    for (let r = 0; r < m; r++) if (r !== rank && rows[r][c]) xorInto(rows[r], rows[rank]);
    pivotCol.push(c);
    rank++;
  }
  const isPivot = new Array<boolean>(m).fill(false);
  for (const c of pivotCol) isPivot[c] = true;
  const free: number[] = [];
  for (let c = 0; c < m; c++) if (!isPivot[c]) free.push(c);

  const basis = free.map((f) => {
    const v = new Uint8Array(m);
    v[f] = 1;
    for (let k = 0; k < rank; k++) v[pivotCol[k]] = rows[k][f];
    return v;
  });

  for (let r = rank; r < m; r++) if (rows[r][m]) return { particular: null, basis, rank };
  const particular = new Uint8Array(m);
  for (let k = 0; k < rank; k++) particular[pivotCol[k]] = rows[k][m];
  return { particular, basis, rank };
}

function cellsOf(v: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < v.length; i++) if (v[i]) out.push(i);
  return out;
}

// a before b when it is lighter, or equally light and first in reading order.
function lighter(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return a.length < b.length;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k];
  return false;
}

// The shortest set of presses that turns the board dark, or null when none
// does. Ties go to the solution first in reading order, so a hint is stable.
export function shortest(board: Board, n = sizeOf(board)): Solution | null {
  const { particular, basis } = reduce(board, n);
  if (!particular) return null;
  const count = 1 << basis.length;
  let best = cellsOf(particular);
  for (let mask = 1; mask < count; mask++) {
    const v = particular.slice();
    for (let k = 0; k < basis.length; k++) if (mask & (1 << k)) xorInto(v, basis[k]);
    const cells = cellsOf(v);
    if (lighter(cells, best)) best = cells;
  }
  return { cells: best, weight: best.length, count };
}

// The quiet patterns of an n by n board, as a basis. 5 by 5 has two.
export function quietPatterns(n = N): number[][] {
  return reduce(emptyBoard(n), n).basis.map(cellsOf);
}

// How many of the 2^(n*n) boards can be turned dark: 2^rank.
export function solvableExponent(n = N): number {
  return reduce(emptyBoard(n), n).rank;
}

// --- racks -------------------------------------------------------------------

// Scramble from dark with K distinct presses.
function scramble(n: number, k: number, rand: () => number): Rack {
  const cells = shuffle(
    Array.from({ length: n * n }, (_, i) => i),
    rand,
  );
  const presses = cells.slice(0, k).sort((a, b) => a - b);
  const start = applyAll(emptyBoard(n), presses, n);
  const sol = shortest(start, n);
  return { n, start, presses, par: sol ? sol.weight : presses.length };
}

// The 5 by 5 rack: K in 5..9. The order the random numbers are drawn in is
// part of the daily contract; a given seed must always give the same rack.
export function makeRack(rand: () => number): Rack {
  const k = 5 + Math.floor(rand() * 5);
  return scramble(N, k, rand);
}

export function dailyRack(seed: number): Rack {
  return makeRack(mulberry32(seed));
}

export function randomRack(): Rack {
  return makeRack(Math.random);
}

// The ladder: five rungs, 3 by 3 up to 7 by 7, each scrambled a little
// deeper than the last.
export const RUNGS = [
  { n: 3, k: 4 },
  { n: 4, k: 6 },
  { n: 5, k: 8 },
  { n: 6, k: 11 },
  { n: 7, k: 14 },
] as const;

export function ladderRack(rung: number, rand: () => number = Math.random): Rack {
  const { n, k } = RUNGS[Math.max(0, Math.min(RUNGS.length - 1, rung))];
  return scramble(n, k, rand);
}

export function rungLabel(rung: number): string {
  const { n } = RUNGS[rung];
  return `Rung ${rung + 1} of ${RUNGS.length}, ${n} by ${n}`;
}

// --- text ----------------------------------------------------------------------

// Lines of "o" (lit) and "." (dark), for the share text.
export function picture(board: Board, n = sizeOf(board)): string {
  const lines: string[] = [];
  for (let r = 0; r < n; r++) {
    let line = '';
    for (let c = 0; c < n; c++) line += board[r * n + c] ? 'o' : '.';
    lines.push(line);
  }
  return lines.join('\n');
}

// "43 s", "1 m 02 s"
export function fmtClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  if (total < 60) return `${total} s`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m} m ${String(s).padStart(2, '0')} s`;
}

export function pressesWord(n: number): string {
  return n === 1 ? 'press' : 'presses';
}

export function hintsWord(n: number): string {
  return n === 1 ? 'hint' : 'hints';
}

// ", with 2 hints" or nothing.
export function hintsTail(hints: number): string {
  return hints > 0 ? `, with ${hints} ${hintsWord(hints)}` : '';
}

export function resultLine(presses: number, par: number, hints = 0): string {
  const base = presses <= par ? `Dark in ${presses} presses, par ${par}` : `Dark. Par ${par}, you took ${presses}`;
  return base + hintsTail(hints);
}

// The "Copy result" text. First line is the story in one block: full at
// par, fading as the press count climbs past it. Then the starting rack
// as a picture, so the card does not spoil the solution, then the url.
export function shareLine(label: string, presses: number, par: number, start: Board, hints = 0): string {
  const block = blockFor(presses > 0 ? par / presses : 0);
  return `Rack lights, ${label}: ${block} ${presses} ${pressesWord(presses)}, par ${par}${hintsTail(hints)}\n\n${picture(start)}\n\n${SITE}/play/lights/`;
}

// Presses that cancelled each other: a cell pressed twice is a cell never
// pressed, so what is left is the set pressed an odd number of times.
export function wasted(pressed: number[]): number {
  const odd = new Set<number>();
  for (const i of pressed) {
    if (odd.has(i)) odd.delete(i);
    else odd.add(i);
  }
  return pressed.length - odd.size;
}

// Short enough to list in the result card.
export const LIST_MAX = 12;

export function namesOf(cells: number[], n: number): string {
  return cells.map((i) => cellName(i, n)).join(' ');
}

// --- challenge links: the same rack, somebody's press count to beat ---------

export interface Challenge {
  // dayIndex of the rack.
  day: number;
  // The sender's presses. Lower wins.
  score: number;
}

// Keep a parsed ?c= only if it points at a real, recent rack. Future days,
// racks older than 60 days and nonsense scores fall back to today's rack.
export function challengeFor(c: { day: number; score: number } | null, today: number): Challenge | null {
  if (!c) return null;
  if (!Number.isInteger(c.day) || !Number.isInteger(c.score)) return null;
  if (c.day > today || today - c.day > 60) return null;
  if (c.score < 1) return null;
  return { day: c.day, score: c.score };
}

export function challengeBanner(score: number, isToday: boolean, label: string): string {
  const which = isToday ? "today's rack" : `the rack from ${label}`;
  return `Someone turned ${which} dark in ${score} ${pressesWord(score)}. Beat it.`;
}

// "You 6, them 7. You win." Fewer presses wins.
export function versusLine(you: number, them: number): string {
  const verdict = you < them ? 'You win.' : you > them ? 'They win.' : 'A tie.';
  return `You ${you}, them ${them}. ${verdict}`;
}

export function challengeText(day: number, score: number, isToday: boolean): string {
  const which = isToday ? "today's Rack lights" : `Rack lights from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${score} on ${which}. ${challengeUrl('lights', { c: `${day}.${score}` })}`;
}

// Where arrow keys move focus on the grid. Stays inside the rack.
export function move(i: number, key: string, n = N): number {
  const r = row(i, n);
  const c = col(i, n);
  switch (key) {
    case 'ArrowUp':
      return r > 0 ? i - n : i;
    case 'ArrowDown':
      return r < n - 1 ? i + n : i;
    case 'ArrowLeft':
      return c > 0 ? i - 1 : i;
    case 'ArrowRight':
      return c < n - 1 ? i + 1 : i;
    case 'Home':
      return r * n;
    case 'End':
      return r * n + n - 1;
    default:
      return i;
  }
}

// A line for the end card, from how far over par you went.
export function quip(presses: number, par: number, hints = 0): string {
  const over = presses - par;
  if (over <= 0) {
    return hints > 0
      ? 'Par, with help. The rack does not mind. The stamp does.'
      : 'Par. Now go and turn off the lights in the office as well.';
  }
  if (over <= 2) return 'Almost par. There is always one LED.';
  if (over <= 6) return 'The rack is dark. The route you took to get there was scenic.';
  return 'The rack is dark, eventually. So is the room, and you are still pressing.';
}
