// Every row on the cheat sheet, built from the data modules the site already
// has: exit codes and signals, ports, HTTP status codes, the nines, the
// latency ladder, cron, chmod and bytes. Nothing numeric is retyped from a
// reference; where a module has no entry (the @reboot shortcut, what a mode
// is usually used for, which weekday number is Sunday, Kathmandu's offset)
// the fact is typed here with its source named beside it. Pure: no DOM, no
// React, so node can check it.

import { SIGNALS, describeExit, signalByNumber } from '@/app/tools/lib/exit';
import { PORTS, RANGES } from '@/app/tools/lib/ports';
import { CODES } from '@/app/play/status/content';
import { NINES, WINDOWS, downtimeSeconds, fmtDuration, serial } from '@/app/learn/nines/logic';
import { RUNGS, FIBRE_KM_PER_S } from '@/app/learn/latency/content';
import { fmtNs, fibreRoundTripMs } from '@/app/learn/latency/logic';
import { PERM, SPECIAL, toOctal, toSymbolic, describe as describeMode } from '@/app/tools/lib/chmod';
import { parseCron, describe as describeCron } from '@/app/tools/lib/cron';
import { unitBySymbol, formatBytes, formatSize } from '@/app/tools/lib/bytes';

export interface Row {
  // The key: a code, a number, a path. Always mono.
  k: string;
  // The value: words, or mono when the card says so.
  v: string;
  // A quieter second line under the value.
  sub?: string;
}

export interface Card {
  id: string;
  title: string;
  // One line under the rows: the rule of thumb, or the one dry remark.
  note?: string;
  rows: Row[];
  // Optional column headings, two of them.
  columns?: [string, string];
  // Values are measured or coded, so set them in mono too.
  mono?: boolean;
}

function must<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new Error(`cheat sheet: missing ${what}`);
  return x;
}

// "kill -9. Cannot be caught." -> "kill -9"
function firstSentence(text: string): string {
  const m = text.match(/^.*?[.?](?=\s|$)/);
  return (m ? m[0] : text).replace(/\.$/, '');
}

// ---- 1. exit codes ---------------------------------------------------------------

const EXIT_CODES = [0, 1, 2, 126, 127, 128, 130, 134, 137, 139, 143, 255];

function exitCodes(): Card {
  const rows = EXIT_CODES.map((n) => {
    const info = describeExit(n);
    let v = info.title;
    if (n > 128 && info.signal && !v.includes(info.signal.name)) {
      v += ` (${info.signal.name}, ${info.signal.num})`;
    }
    return { k: String(n), v };
  });
  const oom = must(describeExit(137).signal, 'signal for 137');
  return {
    id: 'exit',
    title: 'Exit codes',
    rows,
    note: `Above 128 is 128 plus the signal number. 137 is 128 + ${oom.num}, ${oom.name}, which in Kubernetes usually means OOMKilled.`,
  };
}

// ---- 2. signals ------------------------------------------------------------------

const SIGNAL_NUMS = [1, 2, 3, 6, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20];

function signals(): Card {
  const rows = SIGNAL_NUMS.map((n) => {
    const s = must(signalByNumber(n), `signal ${n}`);
    return {
      k: `${s.num} ${s.name}`,
      v: s.uncatchable ? `${s.action}, uncatchable` : s.action,
      sub: firstSentence(s.sent),
    };
  });
  const term = must(SIGNALS.find((s) => s.name === 'SIGTERM'), 'SIGTERM');
  const kill = must(SIGNALS.find((s) => s.name === 'SIGKILL'), 'SIGKILL');
  return {
    id: 'signals',
    title: 'Signals',
    rows,
    note: `kill sends ${term.num} unless told otherwise. ${kill.num} is for when ${term.num} was ignored, and nothing gets to clean up.`,
  };
}

// ---- 3. ports --------------------------------------------------------------------

const PORT_NUMS = [
  22, 25, 53, 80, 123, 143, 161, 389, 443, 445, 465, 514, 587, 636, 853, 873, 993, 1433, 1521, 2049, 2379, 3000, 3306,
  3389, 5432, 5672, 6379, 6443, 8080, 8443, 9090, 9092, 9100, 9200, 10250, 11211, 27017, 51820,
];

function ports(): Card {
  const rows = PORT_NUMS.flatMap((n) => {
    const p = PORTS.find((x) => x.port === n && x.end === undefined);
    if (!p) return [];
    const row: Row = { k: String(n), v: p.name.split(',')[0].trim() };
    if (p.transport !== 'tcp') row.sub = p.transport;
    return [row];
  });
  const [wellKnown, registered, dynamic] = RANGES;
  // The Linux ephemeral range lives in the module's own words; read it from there.
  const linux = dynamic.description.match(/Linux actually uses (\d+) to (\d+)/);
  const ranges =
    `${wellKnown.from} to ${wellKnown.to} well known (root to bind), ` +
    `${registered.from} to ${registered.to} registered, ` +
    `${dynamic.from} to ${dynamic.to} dynamic`;
  return {
    id: 'ports',
    title: 'Ports',
    rows,
    note: linux ? `${ranges}; Linux hands out ${linux[1]} to ${linux[2]}.` : `${ranges}.`,
  };
}

// ---- 4. HTTP status --------------------------------------------------------------

const HTTP_CODES = [
  100, 101, 200, 201, 202, 204, 206, 301, 302, 304, 307, 308, 400, 401, 403, 404, 405, 408, 409, 410, 413, 418, 422,
  429, 451, 500, 501, 502, 503, 504,
];

function httpStatus(): Card {
  const rows = HTTP_CODES.flatMap((n) => {
    const c = CODES.find((x) => x.code === n);
    return c ? [{ k: String(c.code), v: c.name }] : [];
  });
  return {
    id: 'http',
    title: 'HTTP status',
    rows,
    note: '1xx hold on, 2xx fine, 3xx elsewhere, 4xx your fault, 5xx mine.',
  };
}

// ---- 5. the nines ----------------------------------------------------------------

function nines(): Card {
  const year = must(WINDOWS.find((w) => w.key === 'year'), 'year window');
  const month = must(WINDOWS.find((w) => w.key === 'month'), 'month window');
  const day = must(WINDOWS.find((w) => w.key === 'day'), 'day window');
  const rows = NINES.map((n) => ({
    k: `${n.pct}%`,
    v: fmtDuration(downtimeSeconds(n.pct, year.seconds)),
    sub:
      `${month.label} ${fmtDuration(downtimeSeconds(n.pct, month.seconds))}, ` +
      `${day.label} ${fmtDuration(downtimeSeconds(n.pct, day.seconds))}`,
  }));
  const three = must(NINES.find((n) => n.words === 'three nines'), 'three nines');
  const a = three.pct / 100;
  return {
    id: 'nines',
    title: 'The nines',
    columns: ['Availability', 'Downtime per year'],
    rows,
    mono: true,
    // One decimal is the honest precision here: 0.999^3 is 0.997003, which
    // nobody quotes past 99.7.
    note: `In series they multiply: three ${three.pct}% dependencies give ${(serial([a, a, a]) * 100).toFixed(1)}%.`,
  };
}

// ---- 6. latency ladder -----------------------------------------------------------

function latency(): Card {
  const rows = RUNGS.map((r) => ({ k: fmtNs(r.ns), v: r.table }));
  const km = 100;
  const perHundred = Math.round(fibreRoundTripMs(km));
  return {
    id: 'latency',
    title: 'Latency ladder',
    rows,
    note:
      `Light in fibre covers about ${FIBRE_KM_PER_S.toLocaleString('en-US')} km a second, ` +
      `so a round trip costs about ${perHundred} ms per ${km} km.`,
  };
}

// ---- 7. cron ---------------------------------------------------------------------

const CRON_EXAMPLES = ['*/5 * * * *', '0 * * * *', '0 3 * * *', '0 9 * * 1-5', '0 0 1 * *'];

function cronEnglish(expr: string): string {
  const r = parseCron(expr);
  if (!r.ok) throw new Error(`cheat sheet: cron "${expr}": ${r.error}`);
  return describeCron(r.cron);
}

function cron(): Card {
  const stars = parseCron('* * * * *');
  if (!stars.ok) throw new Error('cheat sheet: cron * * * * * did not parse');
  const c = stars.cron;
  const fields = [c.minute, c.hour, c.dom, c.month, c.dow];
  // Which weekday number is Sunday: Vixie cron, man 5 crontab ("0 or 7 is Sunday").
  const sunday = 'Sunday is 0 or 7';
  const diagram: Row = {
    k: '* * * * *',
    v: fields.map((f) => f.name).join(', '),
    sub: fields.map((f) => `${f.name} ${f.min} to ${f.max}`).join(', ') + ` (${sunday})`,
  };
  const examples = CRON_EXAMPLES.map((e) => ({ k: e, v: cronEnglish(e) }));
  // The cron module declines @reboot on purpose (no schedule to show); the
  // meaning is from man 5 crontab: run once, at cron's startup.
  const reboot: Row = { k: '@reboot', v: 'Once, when cron starts' };
  return {
    id: 'cron',
    title: 'Cron',
    rows: [diagram, ...examples, reboot],
    // Kathmandu's offset: IANA tz database, Asia/Kathmandu, +05:45 since 1986.
    note: "Kathmandu is UTC+5:45. Cron does not care; your server's TZ does.",
  };
}

// ---- 8. chmod --------------------------------------------------------------------

// What each mode is usually used for. Convention, not a standard; the words
// are the author's, the modes are what sshd, umask 022 and /tmp settle on.
const MODE_USES: [number, string][] = [
  [0o600, 'private keys, secrets'],
  [0o644, 'ordinary files'],
  [0o700, 'private directories'],
  [0o755, 'scripts, directories'],
  [0o775, 'group shared directories'],
  [0o777, 'everyone, everything'],
];

function chmod(): Card {
  const bits: Row[] = [
    { k: `r ${PERM.others.read}`, v: 'read' },
    { k: `w ${PERM.others.write}`, v: 'write' },
    { k: `x ${PERM.others.exec}`, v: 'run (and enter, for a directory)' },
  ];
  const modes = MODE_USES.map(([m, use]) => ({ k: `${toOctal(m)} ${toSymbolic(m)}`, v: use }));
  // describe() ends with the special bit's own clause; keep that clause.
  const tail = (mode: number) => must(describeMode(mode).split('; ').pop(), 'special bit clause');
  const specials: Row[] = [
    { k: toOctal(SPECIAL.setuid), v: tail(SPECIAL.setuid) },
    { k: toOctal(SPECIAL.setgid), v: tail(SPECIAL.setgid) },
    { k: toOctal(SPECIAL.sticky), v: tail(SPECIAL.sticky) },
  ];
  const all = Object.values(PERM).reduce((acc, p) => acc | p.read | p.write | p.exec, 0);
  return {
    id: 'chmod',
    title: 'chmod',
    rows: [...bits, ...modes, ...specials],
    note: `/tmp is ${toOctal(SPECIAL.sticky | all)}: everyone writes, only the owner deletes.`,
  };
}

// ---- 9. bytes --------------------------------------------------------------------

const BYTE_PAIRS: [string, string][] = [
  ['kB', 'KiB'],
  ['MB', 'MiB'],
  ['GB', 'GiB'],
  ['TB', 'TiB'],
];

// One decimal below ten, whole numbers from ten: 2.4, 10.
function pct(x: number): string {
  const r = Math.round(x * 10) / 10;
  return r < 10 ? r.toFixed(1) : String(Math.round(r));
}

function bytes(): Card {
  const pairs = BYTE_PAIRS.map(([d, b]) => [must(unitBySymbol(d), d), must(unitBySymbol(b), b)] as const);
  const rows: Row[] = pairs.map(([d, b]) => ({
    k: `${d.symbol} 10^${Math.round(Math.log10(d.bytes))}`,
    v: `${b.symbol} 2^${Math.round(Math.log2(b.bytes))}`,
    sub: `${formatBytes(d.bytes)} and ${formatBytes(b.bytes)} bytes`,
  }));
  const tb = must(unitBySymbol('TB'), 'TB');
  const gib = must(unitBySymbol('GiB'), 'GiB');
  rows.push({ k: `1 ${tb.symbol}`, v: formatSize(tb.bytes, 'binary') });
  rows.push({ k: `1 ${gib.symbol}`, v: formatSize(gib.bytes, 'decimal') });
  const [kilo, , , tera] = pairs;
  const gap = ([d, b]: (typeof pairs)[number]) => pct((b.bytes / d.bytes - 1) * 100);
  return {
    id: 'bytes',
    title: 'Bytes',
    columns: ['Decimal, SI', 'Binary, IEC'],
    rows,
    mono: true,
    note: `The gap grows with the prefix: ${gap(kilo)}% at kilo, ${gap(tera)}% at tera.`,
  };
}

export const CARDS: Card[] = [exitCodes(), signals(), ports(), httpStatus(), nines(), latency(), cron(), chmod(), bytes()];
