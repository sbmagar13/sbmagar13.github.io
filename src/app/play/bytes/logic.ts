// Bytes: 2048 with storage sizes. Pure functions only.
//
// A tile's value is its size in GB, always a power of two: 1, 2, 4 ... 1024
// (1 TB), 2048 (2 TB) and on. Every tile has a stable id so the renderer
// can slide the same element from its old cell to its new one. A move
// slides each line toward one edge; two equal neighbours merge once per
// move, nearest the edge first, and the order of the rest is kept.

import { SITE, challengeUrl, dayLabelFor, mulberry32, seedForDay } from '@/components/Play/lib';

export const N = 4;
export const CELLS = N * N;
export const TB = 1024;

export type Dir = 'left' | 'right' | 'up' | 'down';

export interface Tile {
  id: number;
  r: number;
  c: number;
  // Size in GB.
  v: number;
  // Produced by a merge this move (pops), or spawned this move (fades in).
  merged?: boolean;
  fresh?: boolean;
}

export interface Board {
  tiles: Tile[];
  // The tiles that merged away this move, shown at their destination for
  // one more frame so they slide under the tile that replaced them.
  ghosts: Tile[];
  nextId: number;
}

export interface Shift {
  board: Board;
  moved: boolean;
  // The merged values this move, in GB, for the score and the announcer.
  merges: number[];
}

export const DIRS: readonly Dir[] = ['left', 'right', 'up', 'down'];

export function emptyBoard(): Board {
  return { tiles: [], ghosts: [], nextId: 1 };
}

export function tileAt(tiles: Tile[], r: number, c: number): Tile | undefined {
  return tiles.find((t) => t.r === r && t.c === c);
}

export function emptyCells(tiles: Tile[]): [number, number][] {
  const taken = new Set(tiles.map((t) => t.r * N + t.c));
  const out: [number, number][] = [];
  for (let i = 0; i < CELLS; i++) if (!taken.has(i)) out.push([Math.floor(i / N), i % N]);
  return out;
}

// A new tile: 1 GB nine times in ten, otherwise 2 GB.
export function spawnValue(rand: () => number): number {
  return rand() < 0.9 ? 1 : 2;
}

export function spawn(board: Board, rand: () => number): Board {
  const empties = emptyCells(board.tiles);
  if (empties.length === 0) return board;
  const [r, c] = empties[Math.floor(rand() * empties.length)];
  const tile: Tile = { id: board.nextId, r, c, v: spawnValue(rand), fresh: true };
  return { tiles: [...board.tiles, tile], ghosts: board.ghosts, nextId: board.nextId + 1 };
}

// The same tile without its one-move flags.
export function bare(t: Tile): Tile {
  return { id: t.id, r: t.r, c: t.c, v: t.v };
}

export function newBoard(rand: () => number): Board {
  const b = spawn(spawn(emptyBoard(), rand), rand);
  // The opening pair is just there; nothing fades in on an empty page.
  return { ...b, tiles: b.tiles.map(bare) };
}

// The cells of one line, in the order they are read when sliding toward
// the given edge: the cell nearest that edge comes first.
function line(dir: Dir, i: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let k = 0; k < N; k++) {
    switch (dir) {
      case 'left':
        cells.push([i, k]);
        break;
      case 'right':
        cells.push([i, N - 1 - k]);
        break;
      case 'up':
        cells.push([k, i]);
        break;
      case 'down':
        cells.push([N - 1 - k, i]);
        break;
    }
  }
  return cells;
}

// Slide and merge every line toward one edge. Flags from the previous move
// are dropped first so a tile only pops or fades in once.
export function shift(board: Board, dir: Dir): Shift {
  const tiles = board.tiles.map(bare);
  const next: Tile[] = [];
  const ghosts: Tile[] = [];
  const merges: number[] = [];
  let nextId = board.nextId;
  let moved = false;

  for (let i = 0; i < N; i++) {
    const cells = line(dir, i);
    const queue = cells.map(([r, c]) => tileAt(tiles, r, c)).filter((t): t is Tile => t !== undefined);
    let slot = 0;
    for (let q = 0; q < queue.length; q++) {
      const t = queue[q];
      const [r, c] = cells[slot];
      const peer = queue[q + 1];
      if (peer && peer.v === t.v) {
        // Both slide to the slot, then a new tile of twice the size stands there.
        ghosts.push({ ...t, r, c }, { ...peer, r, c });
        next.push({ id: nextId++, r, c, v: t.v * 2, merged: true });
        merges.push(t.v * 2);
        moved = true;
        q++;
      } else {
        if (t.r !== r || t.c !== c) moved = true;
        next.push({ ...t, r, c });
      }
      slot++;
    }
  }

  return { board: { tiles: next, ghosts, nextId }, moved, merges };
}

export function canMove(tiles: Tile[]): boolean {
  if (tiles.length < CELLS) return true;
  for (const t of tiles) {
    const right = tileAt(tiles, t.r, t.c + 1);
    const down = tileAt(tiles, t.r + 1, t.c);
    if ((right && right.v === t.v) || (down && down.v === t.v)) return true;
  }
  return false;
}

export function maxTile(tiles: Tile[]): number {
  return tiles.reduce((m, t) => Math.max(m, t.v), 0);
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

// The exact label on a tile: "1 GB", "512 GB", "1 TB", "16 TB".
export function fmtTile(gb: number): string {
  if (gb >= TB * TB) return `${gb / (TB * TB)} PB`;
  if (gb >= TB) return `${gb / TB} TB`;
  return `${gb} GB`;
}

// A running total as a size: "14 GB", "3.4 TB", "2 TB".
export function fmtSize(gb: number): string {
  if (gb < TB) return `${gb} GB`;
  const tb = gb / TB;
  if (tb >= 100) return `${Math.round(tb)} TB`;
  const s = tb.toFixed(1);
  return `${s.endsWith('.0') ? s.slice(0, -2) : s} TB`;
}

export function fmtMoves(n: number): string {
  return `${n} ${n === 1 ? 'move' : 'moves'}`;
}

// One full block per doubling from 1 GB to the best tile: 1 TB is ten.
export function blocks(best: number): string {
  const n = Math.max(1, Math.round(Math.log2(Math.max(1, best))));
  return '█'.repeat(n);
}

export function quip(best: number): string {
  if (best < 128) return 'A thumb drive. The year is 2009.';
  if (best < TB) return "A laptop's worth. Respectable.";
  if (best < 2 * TB) return 'A terabyte. Somebody in finance just got an alert.';
  return 'This is a storage array now. HR would like a word about your hobbies.';
}

// The "Copy result" text. A daily names its day: "Bytes, 29 Dec 2026: ...".
export function shareLine(score: number, moves: number, best: number, label?: string): string {
  const reached = best >= TB ? `${fmtTile(best)} reached` : `best tile ${fmtTile(best)}`;
  const head = label ? `Bytes, ${label}` : 'Bytes';
  return `${blocks(best)} ${fmtTile(best)}\n${head}: ${reached}, ${fmtSize(score)} merged in ${fmtMoves(moves)}\n${SITE}/play/bytes/`;
}

// What the live region says after a move.
export function announce(dir: Dir, merges: number[], score: number): string {
  const merged = merges.length ? `, merged ${merges.map(fmtTile).join(' and ')}` : '';
  return `Moved ${dir}${merged}, score ${fmtSize(score)}`;
}

// Which way a key points, or null when it is not a move key. Arrows, WASD
// and hjkl, because this site is that kind of site.
export function dirForKey(key: string): Dir | null {
  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
    case 'h':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
    case 'l':
      return 'right';
    case 'ArrowUp':
    case 'w':
    case 'W':
    case 'k':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
    case 'j':
      return 'down';
    default:
      return null;
  }
}

// Which way a swipe went, once it is long enough. Null while it is short.
export function dirForSwipe(dx: number, dy: number, threshold: number): Dir | null {
  if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

// A board from sixteen comma separated GB values, row major, 0 for empty.
// Used to seed a position in development; null for anything malformed.
export function parseBoard(s: string | null): Board | null {
  if (!s) return null;
  const parts = s.split(',').map((x) => Number(x.trim()));
  if (parts.length !== CELLS || parts.some((v) => !Number.isInteger(v) || v < 0)) return null;
  if (parts.some((v) => v > 0 && (v & (v - 1)) !== 0)) return null;
  const tiles: Tile[] = [];
  let id = 1;
  parts.forEach((v, i) => {
    if (v > 0) tiles.push({ id: id++, r: Math.floor(i / N), c: i % N, v });
  });
  return { tiles, ghosts: [], nextId: id };
}

// Row major text of the board, for checks and debugging.
export function picture(tiles: Tile[]): string {
  const rows: string[] = [];
  for (let r = 0; r < N; r++) {
    const cells: string[] = [];
    for (let c = 0; c < N; c++) cells.push(String(tileAt(tiles, r, c)?.v ?? 0));
    rows.push(cells.join(' '));
  }
  return rows.join('\n');
}

// --- the daily: a seeded stream, and what is kept of it ------------------------

export const SLUG = 'bytes';

// A random source that counts what it hands out. The daily rebuilds its
// stream from the day's seed and skips `draws` numbers to land exactly
// where a saved game left off. A spawn draws twice: the cell, then the
// size; the opening pair is two spawns.
export interface Rng {
  next: () => number;
  draws: number;
}

export function countedRng(rand: () => number, draws = 0): Rng {
  const rng: Rng = {
    draws,
    next: () => {
      rng.draws++;
      return rand();
    },
  };
  return rng;
}

export function dailyRng(day: number, draws = 0): Rng {
  const rand = mulberry32(seedForDay(SLUG, day));
  for (let i = 0; i < draws; i++) rand();
  return countedRng(rand, draws);
}

export function dailyKey(day: number): string {
  return `play:${SLUG}:${day}`;
}

// What is kept of today's board: enough to put the exact position back,
// including how far along the random stream had got.
export interface Saved {
  score: number;
  tile: number;
  moves: number;
  done: boolean;
  draws: number;
  board: { tiles: Tile[]; nextId: number };
}

export function toSaved(board: Board, score: number, moves: number, done: boolean, draws: number): Saved {
  return {
    score,
    tile: maxTile(board.tiles),
    moves,
    done,
    draws,
    board: { tiles: board.tiles.map(bare), nextId: board.nextId },
  };
}

function isCount(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0;
}

function isTile(t: unknown): t is Tile {
  if (!t || typeof t !== 'object') return false;
  const o = t as Record<string, unknown>;
  if (!isCount(o.id) || !isCount(o.r) || !isCount(o.c) || o.r >= N || o.c >= N) return false;
  return isCount(o.v) && o.v >= 1 && (o.v & (o.v - 1)) === 0;
}

// Only a well formed entry is trusted; anything else deals the day afresh.
export function isSaved(x: unknown): x is Saved {
  if (!x || typeof x !== 'object') return false;
  const s = x as Record<string, unknown>;
  if (!isCount(s.score) || !isCount(s.tile) || !isCount(s.moves) || !isCount(s.draws)) return false;
  if (typeof s.done !== 'boolean') return false;
  const b = s.board as Record<string, unknown> | undefined;
  if (!b || typeof b !== 'object' || !isCount(b.nextId) || !Array.isArray(b.tiles)) return false;
  return (b.tiles as unknown[]).every(isTile);
}

// The board from a saved entry, as it stood: no ghosts, no flags.
export function savedBoard(s: Saved): Board {
  return { tiles: s.board.tiles.map(bare), ghosts: [], nextId: s.board.nextId };
}

// --- challenge links: the same board, somebody's merged total to beat --------

export interface Challenge {
  // dayIndex of the board.
  day: number;
  // The sender's merged total in GB. Higher wins.
  score: number;
}

// Keep a parsed ?c= only if it points at a real, recent board. Future days,
// boards older than 60 days and nonsense totals fall back to today's board.
export function challengeFor(c: { day: number; score: number } | null, today: number): Challenge | null {
  if (!c) return null;
  if (!Number.isInteger(c.day) || !Number.isInteger(c.score)) return null;
  if (c.day > today || today - c.day > 60) return null;
  if (c.score < 1) return null;
  return { day: c.day, score: c.score };
}

export function challengeBanner(score: number, isToday: boolean, label: string): string {
  const which = isToday ? "today's board" : `the board from ${label}`;
  return `Someone merged ${fmtSize(score)} on ${which}. Beat it.`;
}

// "You 14.6 TB, them 12.1 TB. You win." More merged wins.
export function versusLine(you: number, them: number): string {
  const verdict = you > them ? 'You win.' : you < them ? 'They win.' : 'A tie.';
  return `You ${fmtSize(you)}, them ${fmtSize(them)}. ${verdict}`;
}

export function challengeText(day: number, score: number, isToday: boolean): string {
  const which = isToday ? "today's Bytes board" : `the Bytes board from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${fmtSize(score)} merged on ${which}. ${challengeUrl(SLUG, { c: `${day}.${score}` })}`;
}
