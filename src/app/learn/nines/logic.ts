// Pure arithmetic for "The nines". No DOM, no React; checked from node.
// Availabilities are handled as percentages at the edges (what people say)
// and as fractions in the middle (what multiplies).

export const DAY = 86_400;
export const WEEK = 7 * DAY;
export const MONTH_30 = 30 * DAY;
// The Gregorian mean year, the convention published availability tables use.
export const YEAR = 365.25 * DAY;

export interface Nine {
  pct: number;
  // How it is said in a meeting.
  words: string;
  // One dry line about what that much downtime is.
  line: string;
}

// The common targets, in order. The dial snaps to these.
export const NINES: Nine[] = [
  { pct: 90, words: 'one nine', line: 'Down one day in ten. Five weeks a year. Honest for a hobby, alarming for a bank.' },
  { pct: 99, words: 'two nines', line: 'A long lunch every week. Three and a half days a year.' },
  { pct: 99.5, words: 'two and a half nines', line: 'Fifty minutes a week. About one status meeting, which is also what it will cause.' },
  { pct: 99.9, words: 'three nines', line: 'A minute and a half a day, or one whole bad Tuesday a year.' },
  { pct: 99.95, words: 'three and a half nines', line: 'Twenty two minutes a month. One rollback, done quickly, and the month is spent.' },
  { pct: 99.99, words: 'four nines', line: 'Fifty two minutes a year. One slow rollback and it is gone.' },
  { pct: 99.999, words: 'five nines', line: 'Five minutes a year. No human is paged, awake and logged in that fast, so this is a machines-only number.' },
  { pct: 99.9999, words: 'six nines', line: 'Half a minute a year. Outside a telephone exchange, nobody who says this means it.' },
];

export const DEFAULT_NINE = 3; // 99.9

// The windows the dial reads out, in order.
export const WINDOWS: { key: string; label: string; seconds: number }[] = [
  { key: 'day', label: 'per day', seconds: DAY },
  { key: 'week', label: 'per week', seconds: WEEK },
  { key: 'month', label: 'per 30 days', seconds: MONTH_30 },
  { key: 'year', label: 'per year', seconds: YEAR },
];

// 99.9 -> 0.001. Computed on the percentage side so 99.9 gives a clean 0.1.
export function unavailability(pct: number): number {
  return (100 - pct) / 100;
}

// Seconds of allowed downtime for a target over a window.
export function downtimeSeconds(pct: number, windowSeconds: number): number {
  return unavailability(pct) * windowSeconds;
}

export interface Parts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number; // may carry a fraction, rounded to the millisecond
}

// Exact split of a duration, for the table and the checks.
export function split(totalSeconds: number): Parts {
  const t = Math.round(totalSeconds * 1000) / 1000;
  const days = Math.floor(t / DAY);
  let rest = t - days * DAY;
  const hours = Math.floor(rest / 3600);
  rest -= hours * 3600;
  const minutes = Math.floor(rest / 60);
  rest -= minutes * 60;
  const seconds = Math.round(rest * 1000) / 1000;
  return { days, hours, minutes, seconds };
}

function sig(x: number, n: number): string {
  return Number(x.toPrecision(n)).toString();
}

// A duration the way you would say it: the two biggest units that matter.
// 86.4 -> "1 min 26 s", 3155.76 -> "52 min 36 s", 31557.6 -> "8 h 46 min".
export function fmtDuration(totalSeconds: number): string {
  const s = totalSeconds;
  if (s < 1) return `${Math.round(s * 1000)} ms`;
  if (s < 60) return `${sig(s, 3)} s`;
  if (s < 3600) {
    let m = Math.floor(s / 60);
    let sec = Math.round(s - m * 60);
    if (sec === 60) {
      m += 1;
      sec = 0;
    }
    return sec ? `${m} min ${sec} s` : `${m} min`;
  }
  if (s < 3 * DAY) {
    let h = Math.floor(s / 3600);
    let m = Math.round((s - h * 3600) / 60);
    if (m === 60) {
      h += 1;
      m = 0;
    }
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  if (s < 14 * DAY) {
    let d = Math.floor(s / DAY);
    let h = Math.round((s - d * DAY) / 3600);
    if (h === 24) {
      d += 1;
      h = 0;
    }
    return h ? `${d} d ${h} h` : `${d} d`;
  }
  return `${(s / DAY).toFixed(1)} days`;
}

// Thousands separators without a locale, so server and client agree.
export function fmtInt(n: number): string {
  const r = Math.round(n);
  return r.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// A fraction as a percentage with enough decimals to show the nines.
// 0.997000299 -> "99.7003", 0.9999 -> "99.99", 0.9 -> "90". Never rounds
// across a standard target the value does not reach (98.9999 stays 98.9999).
export function fmtPct(frac: number): string {
  const pct = frac * 100;
  const unavail = 100 - pct;
  if (unavail <= 0) return '100';
  // Four significant figures of the part that is missing.
  const magnitude = Math.floor(Math.log10(unavail));
  let decimals = Math.min(6, Math.max(0, 3 - magnitude));
  let fixed = pct.toFixed(decimals);
  while (decimals < 6 && ninesWords(Number(fixed)) !== ninesWords(pct)) {
    decimals += 1;
    fixed = pct.toFixed(decimals);
  }
  if (Number(fixed) >= 100) return 'more than 99.999999';
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

// The highest standard target a value reaches, in words.
export function ninesWords(pct: number): string {
  let best: Nine | null = null;
  for (const n of NINES) if (pct + 1e-9 >= n.pct) best = n;
  return best ? best.words : 'less than one nine';
}

// Independent things that must all work: multiply.
export function serial(avails: number[]): number {
  return avails.reduce((p, a) => p * a, 1);
}

// Independent copies where one is enough: one minus all of them failing.
export function parallel(avail: number, copies: number): number {
  return 1 - Math.pow(1 - avail, Math.max(1, Math.floor(copies)));
}

export interface Link {
  id: number;
  name: string;
  pct: number;
  copies: number;
}

export const DEFAULT_CHAIN: Link[] = [
  { id: 1, name: 'DNS', pct: 99.99, copies: 1 },
  { id: 2, name: 'CDN', pct: 99.99, copies: 1 },
  { id: 3, name: 'Load balancer', pct: 99.99, copies: 1 },
  { id: 4, name: 'App', pct: 99.9, copies: 1 },
  { id: 5, name: 'Database', pct: 99.95, copies: 1 },
  { id: 6, name: 'Cache', pct: 99.9, copies: 1 },
];

export const PRESETS: { key: string; label: string; promised: number; links: Link[] }[] = [
  { key: 'stack', label: 'The usual stack', promised: 99.9, links: DEFAULT_CHAIN },
  {
    key: 'three',
    label: 'Three nines, three times',
    promised: 99.9,
    links: [
      { id: 1, name: 'Gateway', pct: 99.9, copies: 1 },
      { id: 2, name: 'Service', pct: 99.9, copies: 1 },
      { id: 3, name: 'Database', pct: 99.9, copies: 1 },
    ],
  },
  {
    key: 'pair',
    label: 'Two cheap copies',
    promised: 99.99,
    links: [{ id: 1, name: 'Replica', pct: 99, copies: 2 }],
  },
];

// One link's availability as a fraction, copies included.
export function linkAvailability(l: Link): number {
  return parallel(l.pct / 100, l.copies);
}

export function chainAvailability(links: Link[]): number {
  return serial(links.map(linkAvailability));
}

// Each link's share of the chain's expected downtime, to first order
// (the product differs from one minus the sum by a few millionths).
export function downtimeShares(links: Link[]): number[] {
  const u = links.map((l) => 1 - linkAvailability(l));
  const total = u.reduce((a, b) => a + b, 0);
  return total > 0 ? u.map((x) => x / total) : u.map(() => 0);
}

// The links that cost the most (several when tied), or none when nothing fails.
export function weakLinks(links: Link[]): number[] {
  const u = links.map((l) => 1 - linkAvailability(l));
  const worst = Math.max(0, ...u);
  if (worst <= 0) return [];
  return u.map((x, i) => (Math.abs(x - worst) <= 1e-12 ? i : -1)).filter((i) => i >= 0);
}

// The one line verdict under the chain.
export function verdict(promisedPct: number, builtFrac: number): string {
  const built = builtFrac * 100;
  const p = ninesWords(promisedPct);
  const b = ninesWords(built);
  if (built + 1e-9 < promisedPct) {
    return p === b ? `You promised ${p} and built a little less.` : `You promised ${p} and built ${b}.`;
  }
  const margin = (100 - promisedPct) / Math.max(100 - built, 1e-12);
  if (margin >= 3) return `You promised ${p} and built ${b}. On paper, with room to spare.`;
  return `You promised ${p} and built ${b}. It holds, on paper.`;
}

// Error budgets.
export interface Budget {
  fraction: number;
  seconds: number;
  requests: number;
}

export function budget(sloPct: number, windowSeconds: number, requestsPerDay: number): Budget {
  const fraction = unavailability(sloPct);
  return {
    fraction,
    seconds: fraction * windowSeconds,
    requests: fraction * requestsPerDay * (windowSeconds / DAY),
  };
}

// Share of the budget one incident burns, assuming even traffic. An
// incident of m minutes where a share f of requests fail costs m * f
// minutes of full outage. Can exceed 1.
export function burnShare(incidentMinutes: number, failingShare: number, budgetSeconds: number): number {
  if (budgetSeconds <= 0) return Infinity;
  return (incidentMinutes * 60 * failingShare) / budgetSeconds;
}
