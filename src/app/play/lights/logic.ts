// Rack lights: Lights Out on a 5 by 5 rack. Pure functions only.
//
// A board is 25 booleans, row major, true = lit. Pressing cell i flips i
// and its four neighbours. Presses commute and undo themselves, so a rack
// scrambled by K distinct presses is solved by the same K presses.

import { SITE, blockFor, challengeUrl, dayLabelFor, mulberry32, shuffle } from '../../../components/Play/lib';

export const N = 5;
export const CELLS = N * N;

export type Board = boolean[];

export interface Rack {
  // The scrambled start state.
  start: Board;
  // The presses that produced it (a solution).
  presses: number[];
  // The shortest solution length. Usually presses.length, occasionally less.
  par: number;
}

export function emptyBoard(): Board {
  return new Array<boolean>(CELLS).fill(false);
}

export function row(i: number): number {
  return Math.floor(i / N);
}

export function col(i: number): number {
  return i % N;
}

export function neighbours(i: number): number[] {
  const r = row(i);
  const c = col(i);
  const out = [i];
  if (r > 0) out.push(i - N);
  if (r < N - 1) out.push(i + N);
  if (c > 0) out.push(i - 1);
  if (c < N - 1) out.push(i + 1);
  return out;
}

export function press(board: Board, i: number): Board {
  const next = board.slice();
  for (const j of neighbours(i)) next[j] = !next[j];
  return next;
}

export function applyAll(board: Board, presses: number[]): Board {
  return presses.reduce((b, i) => press(b, i), board);
}

export function litCount(board: Board): number {
  return board.reduce((n, on) => n + (on ? 1 : 0), 0);
}

export function isDark(board: Board): boolean {
  return board.every((on) => !on);
}

// The two independent "quiet" press patterns of the 5 by 5 board: pressing
// every cell in one leaves the board as it was. Any solution XOR a quiet
// pattern is another solution, so the shortest solution is the lightest of
// the four in the coset.
const QUIET: number[][] = [
  [1, 2, 3, 5, 7, 9, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23],
  [0, 2, 4, 5, 7, 9, 15, 17, 19, 20, 22, 24],
];

function xorSet(a: number[], b: number[]): number[] {
  const s = new Set(a);
  for (const x of b) {
    if (s.has(x)) s.delete(x);
    else s.add(x);
  }
  return [...s];
}

export function shortest(presses: number[]): number {
  const q0 = QUIET[0];
  const q1 = QUIET[1];
  const q01 = xorSet(q0, q1);
  return Math.min(presses.length, xorSet(presses, q0).length, xorSet(presses, q1).length, xorSet(presses, q01).length);
}

// Scramble from dark with K distinct presses, K in 5..9.
export function makeRack(rand: () => number): Rack {
  const k = 5 + Math.floor(rand() * 5);
  const cells = shuffle(
    Array.from({ length: CELLS }, (_, i) => i),
    rand,
  );
  const presses = cells.slice(0, k).sort((a, b) => a - b);
  return { start: applyAll(emptyBoard(), presses), presses, par: shortest(presses) };
}

export function dailyRack(seed: number): Rack {
  return makeRack(mulberry32(seed));
}

export function randomRack(): Rack {
  return makeRack(Math.random);
}

// Five lines of "o" (lit) and "." (dark), for the share text.
export function picture(board: Board): string {
  const lines: string[] = [];
  for (let r = 0; r < N; r++) {
    let line = '';
    for (let c = 0; c < N; c++) line += board[r * N + c] ? 'o' : '.';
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

export function resultLine(presses: number, par: number): string {
  return presses <= par ? `Dark in ${presses} presses, par ${par}` : `Dark. Par ${par}, you took ${presses}`;
}

// The "Copy result" text. First line is the story in one block: full at
// par, fading as the press count climbs past it. Then the starting rack
// as a picture, so the card does not spoil the solution, then the url.
export function shareLine(label: string, presses: number, par: number, start: Board): string {
  const block = blockFor(presses > 0 ? par / presses : 0);
  return `Rack lights, ${label}: ${block} ${presses} ${pressesWord(presses)}, par ${par}\n\n${picture(start)}\n\n${SITE}/play/lights/`;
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
export function move(i: number, key: string): number {
  const r = row(i);
  const c = col(i);
  switch (key) {
    case 'ArrowUp':
      return r > 0 ? i - N : i;
    case 'ArrowDown':
      return r < N - 1 ? i + N : i;
    case 'ArrowLeft':
      return c > 0 ? i - 1 : i;
    case 'ArrowRight':
      return c < N - 1 ? i + 1 : i;
    case 'Home':
      return r * N;
    case 'End':
      return r * N + N - 1;
    default:
      return i;
  }
}

// A line for the end card, from how far over par you went.
export function quip(presses: number, par: number): string {
  const over = presses - par;
  if (over <= 0) return 'Par. Now go and turn off the lights in the office as well.';
  if (over <= 2) return 'Almost par. There is always one LED.';
  if (over <= 6) return 'The rack is dark. The route you took to get there was scenic.';
  return 'The rack is dark, eventually. So is the room, and you are still pressing.';
}
