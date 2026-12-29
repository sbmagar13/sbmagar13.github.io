// Pure timestamp parsing and relative phrases. Callers pass the clock in.

export type Unit = 'seconds' | 'milliseconds' | 'microseconds' | 'nanoseconds' | 'iso' | 'now';

export type InstantResult = { ok: true; ms: number; unit: Unit } | { ok: false; error: string };

// JS Date range: +-8.64e15 ms.
const MAX_MS = 8.64e15;

export function parseInstant(text: string, nowMs: number): InstantResult {
  const t = text.trim();
  if (!t) return { ok: false, error: 'Type a Unix timestamp or an ISO date, or press Now.' };
  if (t.toLowerCase() === 'now') return { ok: true, ms: nowMs, unit: 'now' };

  const num = t.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (num) {
    const sign = num[1] === '-' ? -1 : 1;
    const whole = num[2];
    const frac = num[3];
    const magnitude = Number(whole);
    let ms: number;
    let unit: Unit;
    if (frac !== undefined) {
      ms = sign * Number(`${whole}.${frac}`) * 1000;
      unit = 'seconds';
    } else if (magnitude < 1e11) {
      ms = sign * magnitude * 1000;
      unit = 'seconds';
    } else if (magnitude < 1e14) {
      ms = sign * magnitude;
      unit = 'milliseconds';
    } else if (magnitude < 1e17) {
      ms = sign * Math.floor(magnitude / 1000);
      unit = 'microseconds';
    } else {
      ms = sign * Math.floor(Number(whole.slice(0, -6)));
      unit = 'nanoseconds';
    }
    if (!Number.isFinite(ms) || Math.abs(ms) > MAX_MS) {
      return { ok: false, error: 'That number is outside the range a date can represent.' };
    }
    return { ok: true, ms: Math.round(ms), unit };
  }

  const parsed = Date.parse(t);
  if (Number.isNaN(parsed)) {
    return {
      ok: false,
      error: 'Could not read that as a date. Try Unix seconds, milliseconds, or an ISO date like 2026-12-28T10:00:00Z.',
    };
  }
  return { ok: true, ms: parsed, unit: 'iso' };
}

export const UNIT_LABEL: Record<Unit, string> = {
  seconds: 'Unix seconds',
  milliseconds: 'Unix milliseconds',
  microseconds: 'Unix microseconds',
  nanoseconds: 'Unix nanoseconds',
  iso: 'a date string',
  now: 'now',
};

// "5 h", "3 days", "40 s", "12 min", "2 months", "3 years"
export function duration(diffMs: number): string {
  const s = Math.round(Math.abs(diffMs) / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.round(s / 3600);
  if (h < 48) return `${h} h`;
  const d = Math.round(s / 86400);
  if (d < 60) return `${d} days`;
  const mo = Math.round(d / 30.44);
  if (mo < 24) return `${mo} months`;
  const y = Math.round(d / 365.25);
  return y === 1 ? '1 year' : `${y} years`;
}

// "3 days ago", "in 5 h", "now"
export function relative(ms: number, nowMs: number): string {
  const diff = ms - nowMs;
  if (Math.abs(diff) < 1000) return 'now';
  return diff < 0 ? `${duration(diff)} ago` : `in ${duration(diff)}`;
}

export function timeZoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';
  } catch {
    return 'local time';
  }
}

export function formatLocal(ms: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'long' }).format(new Date(ms));
}

// "14 Nov 2023, 23:13:20" style, in the visitor's locale.
export function formatMedium(ms: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(ms));
}

// "Mon 29 Dec 2026, 14:35" style, in the visitor's locale.
export function formatShort(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

// One dry line about the instant, for the famous ones.
export function remark(ms: number, nowMs: number): string | null {
  const s = Math.floor(ms / 1000);
  if (ms === 0) return 'The Unix epoch. Where time begins, as far as computers are concerned.';
  if (s === 2147483647) return 'The last second a signed 32-bit clock can hold: 19 January 2038. Set a reminder, on a 64-bit device.';
  if (s === 1000000000) return 'The billionth second. People threw parties. It was a Sunday.';
  if (s === 1234567890) return '1234567890. People threw parties for this one too. It fell on a Friday the 13th, which felt right.';
  if (s === 946684800) return 'Y2K. Nothing happened, because a lot of people worked weekends for two years.';
  if (Math.abs(ms - nowMs) < 60_000) return 'Now, give or take. Your device’s clock had the final say.';
  if (ms < 0) return 'Before the epoch. Negative time, which Unix handles better than most of us.';
  if (ms > Date.UTC(2100, 0, 1)) return 'Far enough ahead to be someone else’s problem.';
  if (ms > 2147483647000 && ms < Date.UTC(2040, 0, 1)) return 'Past the 2038 limit. Your 32-bit systems disagree about what day this is.';
  return null;
}
