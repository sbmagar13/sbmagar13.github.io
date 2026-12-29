// Pure logic for Cron, the drum machine. No DOM, no audio: the grid is a
// 5 x 16 boolean matrix, and everything here is a function of that.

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

// The cron expression for one row. The first field is the step (0 to 15);
// the other four are left as "*" because a bar has no hours or weekdays.
//   all on     -> "* * * * *"
//   all off    -> "# no schedule"
//   regular    -> "*/4 * * * *"  or  "2/4 * * * *"  (start k, every n)
//   stride 1   -> "12-15 * * * *" (a run to the end of the bar)
//   otherwise  -> "0,3,7,12 * * * *"
export function cronFor(row: boolean[]): string {
  const on: number[] = [];
  row.forEach((v, i) => {
    if (v) on.push(i);
  });
  if (on.length === STEPS) return '* * * * *';
  if (on.length === 0) return '# no schedule';
  if (on.length >= 2) {
    const k = on[0];
    const n = on[1] - on[0];
    const regular = on.every((s, i) => s === k + i * n) && k + on.length * n >= STEPS;
    if (regular) {
      if (n === 1) return `${k}-${STEPS - 1} * * * *`;
      return k === 0 ? `*/${n} * * * *` : `${k}/${n} * * * *`;
    }
  }
  return `${on.join(',')} * * * *`;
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
