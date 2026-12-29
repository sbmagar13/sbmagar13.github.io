// Pure cron parsing, plain English description and next-run scheduling.
// Vixie cron semantics: five fields, names for months and weekdays, 7 is
// Sunday, and when both day fields are restricted the job runs when either
// of them matches. No React, no Date.now(): callers pass the clock in.

export type FieldName = 'minute' | 'hour' | 'day of month' | 'month' | 'day of week';

export interface Item {
  from: number;
  to: number;
  step: number;
  // written as * or ?
  star: boolean;
  // exactly one value, no range, no step
  single: boolean;
}

export interface Field {
  name: FieldName;
  min: number;
  max: number;
  items: Item[];
  values: Set<number>;
  // every possible value is allowed
  all: boolean;
  // the text began with * or ?; cron's "unrestricted" flag for the day fields
  star: boolean;
  text: string;
}

export interface Cron {
  minute: Field;
  hour: Field;
  dom: Field;
  month: Field;
  dow: Field;
  // the expression after shortcut expansion, normalised whitespace
  source: string;
}

export type ParseResult = { ok: true; cron: Cron } | { ok: false; error: string };

interface Spec {
  name: FieldName;
  min: number;
  max: number;
  // distinct values after normalisation (day of week has 8 tokens, 7 days)
  count: number;
  names?: string[];
  full?: string[];
  nameBase?: number;
  normalize?: (v: number) => number;
  question?: boolean;
}

const MONTH_SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_FULL = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const DAY_SHORT = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_FULL = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const FIELD_NAMES: FieldName[] = ['minute', 'hour', 'day of month', 'month', 'day of week'];

const SPECS: Spec[] = [
  { name: 'minute', min: 0, max: 59, count: 60 },
  { name: 'hour', min: 0, max: 23, count: 24 },
  { name: 'day of month', min: 1, max: 31, count: 31, question: true },
  { name: 'month', min: 1, max: 12, count: 12, names: MONTH_SHORT, full: MONTH_FULL, nameBase: 1 },
  {
    name: 'day of week',
    min: 0,
    max: 7,
    count: 7,
    names: DAY_SHORT,
    full: DAY_FULL,
    nameBase: 0,
    normalize: (v) => v % 7,
    question: true,
  },
];

const SHORTCUTS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

class CronError extends Error {}

function fail(msg: string): never {
  throw new CronError(msg);
}

function parseValue(token: string, spec: Spec): number {
  if (/^\d+$/.test(token)) {
    const n = Number(token);
    if (n < spec.min || n > spec.max) fail(`${spec.name} ${n} is out of range (${spec.min} to ${spec.max})`);
    return n;
  }
  const lower = token.toLowerCase();
  if (spec.names && spec.full && /^[a-z]+$/.test(lower) && lower.length >= 3) {
    const idx = spec.names.indexOf(lower.slice(0, 3));
    if (idx >= 0 && (lower.length === 3 || spec.full[idx].startsWith(lower))) {
      return (spec.nameBase ?? 0) + idx;
    }
    fail(`"${token}" is not a ${spec.name} name`);
  }
  if (token === '') fail(`${spec.name} has an empty value`);
  fail(`"${token}" is not a valid ${spec.name}`);
}

function parseField(text: string, spec: Spec): Field {
  const items: Item[] = [];
  const values = new Set<number>();
  if (text === '') fail(`${spec.name} is empty`);
  if (text === '?' && !spec.question) fail(`? is only allowed in the day of month and day of week fields`);

  for (const raw of text.split(',')) {
    if (raw === '') fail(`${spec.name} has an empty list item in "${text}"`);
    const slash = raw.split('/');
    if (slash.length > 2) fail(`"${raw}" has more than one slash`);
    const [rangeText, stepText] = slash;

    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText)) fail(`step "${stepText}" in ${spec.name} is not a number`);
      step = Number(stepText);
      if (step < 1) fail(`step in ${spec.name} must be at least 1`);
    }

    let from: number;
    let to: number;
    let star = false;
    let single = false;

    if (rangeText === '*' || rangeText === '?') {
      if (rangeText === '?' && !spec.question) fail(`? is only allowed in the day of month and day of week fields`);
      star = true;
      from = spec.min;
      to = spec.max;
    } else if (rangeText.includes('-')) {
      const ends = rangeText.split('-');
      if (ends.length !== 2 || ends[0] === '' || ends[1] === '') fail(`"${rangeText}" is not a range like 1-5`);
      from = parseValue(ends[0], spec);
      to = parseValue(ends[1], spec);
      if (from > to) {
        fail(
          `range ${rangeText} in ${spec.name} runs backwards. Cron does not wrap, so write it as two items, like ${from}-${spec.max},${spec.min}-${to}`,
        );
      }
    } else {
      from = parseValue(rangeText, spec);
      if (stepText !== undefined) {
        to = spec.max;
      } else {
        to = from;
        single = true;
      }
    }

    items.push({ from, to, step, star, single });
    for (let v = from; v <= to; v += step) values.add(spec.normalize ? spec.normalize(v) : v);
  }

  return {
    name: spec.name,
    min: spec.min,
    max: spec.max,
    items,
    values,
    all: values.size === spec.count,
    star: text.startsWith('*') || text.startsWith('?'),
    text,
  };
}

export function parseCron(input: string): ParseResult {
  let text = input.trim().replace(/\s+/g, ' ');
  if (!text) {
    return {
      ok: false,
      error: 'Type a cron expression with five fields: minute, hour, day of month, month, day of week.',
    };
  }
  const lower = text.toLowerCase();
  if (lower === '@reboot') {
    return { ok: false, error: '@reboot runs once when cron starts. It has no schedule to show.' };
  }
  if (SHORTCUTS[lower]) text = SHORTCUTS[lower];

  const parts = text.split(' ');
  if (parts.length !== 5) {
    let hint = '';
    if (parts.length === 6) hint = ' Six field expressions with seconds are not supported here; drop the first field.';
    if (parts.length === 7) hint = ' Seven field expressions (Quartz) are not supported here; use the middle five.';
    return { ok: false, error: `Expected 5 fields separated by spaces, got ${parts.length}.${hint}` };
  }

  try {
    const [minute, hour, dom, month, dow] = parts.map((p, i) => parseField(p, SPECS[i]));
    return { ok: true, cron: { minute, hour, dom, month, dow, source: text } };
  } catch (e) {
    if (e instanceof CronError) return { ok: false, error: capitalize(e.message) };
    throw e;
  }
}

// ---- description ----------------------------------------------------------

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}

function monthName(v: number): string {
  return capitalize(MONTH_FULL[v - 1]);
}

function dayName(v: number): string {
  return capitalize(DAY_FULL[v % 7]);
}

type Kind = 'all' | 'everyN' | 'values';

function kind(f: Field): Kind {
  if (f.all) return 'all';
  const i = f.items[0];
  if (f.items.length === 1 && i.step > 1 && i.from === f.min && i.to === f.max) return 'everyN';
  return 'values';
}

function itemsText(f: Field, fmt: (v: number) => string): string {
  return joinList(
    f.items.map((i) => {
      if (i.single) return fmt(i.from);
      if (i.step > 1) {
        return i.star ? `every ${ordinal(i.step)}` : `every ${ordinal(i.step)} from ${fmt(i.from)} through ${fmt(i.to)}`;
      }
      return `${fmt(i.from)} through ${fmt(i.to)}`;
    }),
  );
}

// After "Every minute" or "Every N minutes".
function hourWindow(h: Field): string {
  if (kind(h) === 'everyN') return `during every ${ordinal(h.items[0].step)} hour`;
  if (h.items.length === 1) {
    const i = h.items[0];
    if (i.single) return `between ${pad2(i.from)}:00 and ${pad2(i.from)}:59`;
    if (i.step === 1) return `between ${pad2(i.from)}:00 and ${pad2(i.to)}:59`;
    return `during every ${ordinal(i.step)} hour from ${i.from} through ${i.to}`;
  }
  return `during hour ${itemsText(h, String)}`;
}

// After "At minute X".
function hourPast(h: Field): string {
  const k = kind(h);
  if (k === 'all') return 'past every hour';
  if (k === 'everyN') return `past every ${ordinal(h.items[0].step)} hour`;
  if (h.items.length === 1) {
    const i = h.items[0];
    if (i.single) return `past hour ${i.from}`;
    if (i.step === 1) return `past every hour from ${i.from} through ${i.to}`;
    return `past every ${ordinal(i.step)} hour from ${i.from} through ${i.to}`;
  }
  return `past hour ${itemsText(h, String)}`;
}

export function describe(c: Cron): string {
  const m = c.minute;
  const h = c.hour;
  const mk = kind(m);
  const hk = kind(h);

  let time: string;
  if (mk === 'all') {
    time = hk === 'all' ? 'Every minute' : `Every minute ${hourWindow(h)}`;
  } else if (mk === 'everyN') {
    time = `Every ${m.items[0].step} minutes` + (hk === 'all' ? '' : ` ${hourWindow(h)}`);
  } else if (m.items.length === 1 && m.items[0].step > 1) {
    const i = m.items[0];
    time =
      `Every ${i.step} minutes from minute ${i.from} through ${i.to}` + (hk === 'all' ? ' past every hour' : ` ${hourWindow(h)}`);
  } else {
    const singles = m.items.every((i) => i.single) && h.items.every((i) => i.single);
    if (hk !== 'all' && singles && m.values.size * h.values.size <= 4) {
      const hs = [...h.values].sort((a, b) => a - b);
      const ms = [...m.values].sort((a, b) => a - b);
      time = `At ${joinList(hs.flatMap((hh) => ms.map((mm) => `${pad2(hh)}:${pad2(mm)}`)))}`;
    } else {
      time = `At minute ${itemsText(m, String)} ${hourPast(h)}`;
    }
  }

  const { dom, month, dow } = c;
  const monthText = month.all
    ? null
    : kind(month) === 'everyN'
      ? `every ${ordinal(month.items[0].step)} month`
      : itemsText(month, monthName);

  let domText: string | null = null;
  if (!dom.all) {
    const i = dom.items[0];
    if (kind(dom) === 'everyN') domText = `every ${ordinal(i.step)} day`;
    else if (dom.items.length === 1 && i.step > 1) domText = `every ${ordinal(i.step)} day from ${i.from} through ${i.to}`;
    else domText = `day ${itemsText(dom, String)}`;
  }

  const dowText = dow.all
    ? null
    : kind(dow) === 'everyN'
      ? `every ${ordinal(dow.items[0].step)} day of the week`
      : itemsText(dow, dayName);

  let date = '';
  if (domText && dowText) {
    // Real cron: both day fields restricted means OR. If either began with
    // a star (a stepped star like */2 counts) it is AND instead.
    const either = !dom.star && !dow.star;
    date = `on ${domText} of the month ${either ? 'or' : 'when it falls'} on ${dowText}`;
    if (monthText) date += `, in ${monthText}`;
  } else if (domText) {
    date = `on ${domText} of ${monthText ?? 'the month'}`;
  } else if (dowText) {
    date = `on ${dowText}` + (monthText ? ` in ${monthText}` : '');
  } else if (monthText) {
    date = `in ${monthText}`;
  }

  return date ? `${time} ${date}` : time;
}

// ---- scheduling -------------------------------------------------------------

function dayMatches(c: Cron, t: Date): boolean {
  const domOk = c.dom.values.has(t.getDate());
  const dowOk = c.dow.values.has(t.getDay());
  // Vixie cron: (DOM_STAR || DOW_STAR) ? (dom && dow) : (dom || dow)
  return c.dom.star || c.dow.star ? domOk && dowOk : domOk || dowOk;
}

// The next `count` run times after `fromMs`, in the local time zone of the
// JS runtime, within `maxYears`. Walks the calendar, jumping to the next
// month, day, hour or minute as soon as a field fails to match.
export function nextRuns(c: Cron, fromMs: number, count = 5, maxYears = 4): Date[] {
  const out: Date[] = [];
  const start = new Date(fromMs);
  start.setSeconds(0, 0);
  let t = new Date(start.getTime() + 60_000);
  const end = fromMs + maxYears * 365.25 * 86_400_000;
  let guard = 0;

  while (out.length < count && t.getTime() <= end && guard++ < 2_000_000) {
    const y = t.getFullYear();
    const mo = t.getMonth();
    const d = t.getDate();
    const h = t.getHours();
    const mi = t.getMinutes();
    let next: Date;
    if (!c.month.values.has(mo + 1)) next = new Date(y, mo + 1, 1, 0, 0);
    else if (!dayMatches(c, t)) next = new Date(y, mo, d + 1, 0, 0);
    else if (!c.hour.values.has(h)) next = new Date(y, mo, d, h + 1, 0);
    else if (!c.minute.values.has(mi)) next = new Date(y, mo, d, h, mi + 1);
    else {
      out.push(t);
      next = new Date(y, mo, d, h, mi + 1);
    }
    // DST folds can hand back a time that did not move; always go forward.
    if (next.getTime() <= t.getTime()) next = new Date(t.getTime() + 60_000);
    t = next;
  }
  return out;
}

// One dry line about the schedule, for the ones that deserve it. Null for
// the rest; most schedules are fine and do not need commentary.
export function remark(c: Cron): string | null {
  const only = (f: Field, v: number) => !f.all && f.values.size === 1 && f.values.has(v);
  const minHour = c.hour.all ? 0 : Math.min(...c.hour.values);
  if (c.minute.all && c.hour.all && c.dom.all && c.month.all && c.dow.all) {
    return 'Every minute of every day. You almost never want every minute. The one time you do, you will know.';
  }
  if (!c.dom.star && !c.dow.star) {
    return 'Both day fields are set, so cron runs this when either one matches, not both. "Friday the 13th" fires every Friday and every 13th. Everyone learns this exactly once.';
  }
  if (only(c.minute, 0) && only(c.hour, 0)) {
    return 'Midnight, along with every other job on the machine. Consider 00:17. Nobody schedules anything at 00:17.';
  }
  if (only(c.hour, 3) && !c.minute.all) {
    return 'Three in the morning: the traditional hour for a job nobody will be awake to watch fail.';
  }
  if (only(c.dow, 5) && !c.hour.all && minHour >= 15) {
    return 'A Friday afternoon. Bold.';
  }
  if (c.minute.all && !c.hour.all) {
    return 'Every minute during those hours. Sixty runs an hour adds up faster than you think.';
  }
  return null;
}
