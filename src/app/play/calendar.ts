// Pure helpers for the "Your year" calendar on the play hub. No imports and
// no DOM, so `node src/app/play/calendar.ts` can exercise them. Days are day
// indexes (days since 1970-01-01 in the visitor's local calendar, see
// dayIndex in components/Play/lib.ts); the component does the storage scan
// and hands the keys in.

export const WEEKS = 52;

export interface Cell {
  day: number;
  count: number;
}

export interface MonthLabel {
  // Zero based week column the month starts in.
  col: number;
  label: string;
}

export interface YearData {
  // Monday of the week 51 weeks back through today, in date order, which
  // is also column major order for a Monday to Sunday grid.
  cells: Cell[];
  months: MonthLabel[];
  played: number;
  longest: number;
  current: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Day 0 was a Thursday. Monday is 0, Sunday 6.
export function weekdayOf(day: number): number {
  return (((day + 3) % 7) + 7) % 7;
}

// Calendar parts of a day index. The index was made from local calendar
// fields through Date.UTC, so the UTC getters hand them back untouched.
export function partsOf(day: number): { year: number; month: number; date: number } {
  const t = new Date(day * 86_400_000);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth(), date: t.getUTCDate() };
}

// "29 Dec 2026", the same shape as dayLabel in components/Play/lib.ts.
export function labelOf(day: number): string {
  const p = partsOf(day);
  return `${p.date} ${MONTHS[p.month]} ${p.year}`;
}

// One key per daily per day, play:<slug>:<day>. A key whose value says the
// board is not finished still counts: the day was played.
export function countByDay(keys: Iterable<string>, slugs: string[]): Map<number, number> {
  const re = new RegExp(`^play:(${slugs.join('|')}):(\\d+)$`);
  const out = new Map<number, number>();
  for (const k of keys) {
    const m = re.exec(k);
    if (!m) continue;
    const day = Number(m[2]);
    out.set(day, (out.get(day) ?? 0) + 1);
  }
  return out;
}

// A run is consecutive days with at least one daily. The current run is
// the one ending today, or ending yesterday if today has not been played
// yet: it is not broken until midnight.
export function runs(counts: Map<number, number>, today: number): { longest: number; current: number } {
  const days = Array.from(counts.keys())
    .filter((d) => (counts.get(d) ?? 0) > 0)
    .sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let prev = Number.NaN;
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    prev = d;
    if (run > longest) longest = run;
  }
  let current = 0;
  let d = counts.has(today) ? today : counts.has(today - 1) ? today - 1 : Number.NaN;
  while (counts.has(d)) {
    current++;
    d--;
  }
  return { longest, current };
}

export function buildYear(counts: Map<number, number>, today: number): YearData {
  const first = today - weekdayOf(today) - (WEEKS - 1) * 7;
  const cells: Cell[] = [];
  const months: MonthLabel[] = [];
  for (let day = first; day <= today; day++) {
    cells.push({ day, count: counts.get(day) ?? 0 });
    if (partsOf(day).date === 1) months.push({ col: Math.floor((day - first) / 7), label: MONTHS[partsOf(day).month] });
  }
  const { longest, current } = runs(counts, today);
  return { cells, months, played: counts.size, longest, current };
}

// 0 nothing, 1 a light wash, 2 a stronger one, 3 full accent.
export function levelOf(count: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  return 3;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function summaryOf(y: YearData): string {
  return `${plural(y.played, 'day')} played, longest run ${plural(y.longest, 'day')}, this run ${plural(y.current, 'day')}`;
}
