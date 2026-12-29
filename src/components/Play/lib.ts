// Shared helpers for the toys under /play. Pure, dependency free.

// Deterministic PRNG so "today's puzzle" is the same for everyone.
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Days since 1970-01-01 in the visitor's local calendar, so the puzzle
// flips at local midnight like a newspaper.
export function dayIndex(date = new Date()): number {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor(local / 86_400_000);
}

export function dailySeed(slug: string, date = new Date()): number {
  return hashString(`${slug}:${dayIndex(date)}`);
}

export function dayLabel(date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

// "1 m 42 s", "0.8 s", "43 ms"
export function fmtMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.round((ms % 60_000) / 1000);
  return `${m} m ${s} s`;
}

// Copy a result to the clipboard, falling back to the share sheet on
// phones, then to a plain prompt. Resolves to what happened so the button
// can say so.
export async function shareText(text: string, title?: string): Promise<'copied' | 'shared' | 'failed'> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // fall through
  }
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch {
    // fall through
  }
  return 'failed';
}

export function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStore<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode, quota, or blocked: the game still works without a memory
  }
}

// --- days other than today, for challenge links -------------------------------

// The seed for a game on a given day index (see dayIndex), so a challenge
// link can open the exact puzzle somebody else played.
export function seedForDay(slug: string, day: number): number {
  return hashString(`${slug}:${day}`);
}

// Local midnight at the start of a day index.
export function dateFromDayIndex(day: number): Date {
  const utc = new Date(day * 86_400_000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

export function dayLabelFor(day: number): string {
  return dayLabel(dateFromDayIndex(day));
}

// Milliseconds until the next local midnight, when the dailies change.
export function msUntilMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
}

export const SITE = 'https://sagarbudhathoki.com';

// A challenge link: the same puzzle, somebody's score to beat. `c` is
// "<day>.<score>" for daily games; other games add their own params.
export function challengeUrl(slug: string, params: Record<string, string | number>): string {
  const q = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${SITE}/play/${slug}/${q ? `?${q}` : ''}`;
}

// Parse "<day>.<score>" from a challenge param. Null if it is not one.
export function parseChallenge(c: string | null): { day: number; score: number } | null {
  if (!c) return null;
  const m = /^(\d{1,6})\.(-?\d{1,7})$/.exec(c);
  if (!m) return null;
  const day = Number(m[1]);
  const score = Number(m[2]);
  if (!Number.isFinite(day) || !Number.isFinite(score)) return null;
  return { day, score };
}

// Share grids: one block per round, by how good it was. Plain Unicode
// blocks, not emoji, so the card reads the same everywhere.
export const BLOCKS = { full: '█', most: '▓', some: '░', none: '·' } as const;

export function blockFor(fraction: number): string {
  if (fraction >= 0.9) return BLOCKS.full;
  if (fraction >= 0.5) return BLOCKS.most;
  if (fraction > 0) return BLOCKS.some;
  return BLOCKS.none;
}
