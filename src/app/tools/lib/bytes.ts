// Pure byte arithmetic: decimal units (10^3) and binary units (2^10), both
// directions, plus a transfer time. Sizes are plain numbers of bytes;
// doubles hold every integer up to 2^53, which is 8 PiB, so exact enough.

export type System = 'decimal' | 'binary';

export interface Unit {
  symbol: string;
  name: string;
  system: System;
  bytes: number;
}

export const UNITS: Unit[] = [
  { symbol: 'B', name: 'byte', system: 'decimal', bytes: 1 },
  { symbol: 'kB', name: 'kilobyte', system: 'decimal', bytes: 1e3 },
  { symbol: 'MB', name: 'megabyte', system: 'decimal', bytes: 1e6 },
  { symbol: 'GB', name: 'gigabyte', system: 'decimal', bytes: 1e9 },
  { symbol: 'TB', name: 'terabyte', system: 'decimal', bytes: 1e12 },
  { symbol: 'PB', name: 'petabyte', system: 'decimal', bytes: 1e15 },
  { symbol: 'KiB', name: 'kibibyte', system: 'binary', bytes: 2 ** 10 },
  { symbol: 'MiB', name: 'mebibyte', system: 'binary', bytes: 2 ** 20 },
  { symbol: 'GiB', name: 'gibibyte', system: 'binary', bytes: 2 ** 30 },
  { symbol: 'TiB', name: 'tebibyte', system: 'binary', bytes: 2 ** 40 },
  { symbol: 'PiB', name: 'pebibyte', system: 'binary', bytes: 2 ** 50 },
];

export const DECIMAL = UNITS.filter((u) => u.system === 'decimal' && u.bytes > 1);
export const BINARY = UNITS.filter((u) => u.system === 'binary');

export function unitBySymbol(symbol: string): Unit | null {
  return UNITS.find((u) => u.symbol === symbol) ?? null;
}

// Accepts "1 TB", "931.32GiB", "1,474,560", "64 gb", "1.5 gigabytes", "2k".
// A prefix without the i is decimal (kB is 1000 bytes); with it, binary.
// Case does not matter except that the i is what makes it binary.
const PREFIX: Record<string, { decimal: string; binary: string }> = {
  k: { decimal: 'kB', binary: 'KiB' },
  m: { decimal: 'MB', binary: 'MiB' },
  g: { decimal: 'GB', binary: 'GiB' },
  t: { decimal: 'TB', binary: 'TiB' },
  p: { decimal: 'PB', binary: 'PiB' },
};

const WORDS: Record<string, string> = {
  byte: 'B',
  kilobyte: 'kB',
  megabyte: 'MB',
  gigabyte: 'GB',
  terabyte: 'TB',
  petabyte: 'PB',
  kibibyte: 'KiB',
  mebibyte: 'MiB',
  gibibyte: 'GiB',
  tebibyte: 'TiB',
  pebibyte: 'PiB',
  gig: 'GB',
  meg: 'MB',
};

export interface Size {
  bytes: number;
  value: number;
  unit: Unit;
  // the unit as typed, for messages
  typed: string;
  // typed as KB or MB in capitals: JEDEC and Windows mean 1,024 by those,
  // so a hint is worth showing
  ambiguous: boolean;
}

export type SizeResult = { ok: true; size: Size } | { ok: false; error: string };

export function parseSize(text: string): SizeResult {
  const t = text.trim().replace(/,/g, '');
  if (!t) return { ok: false, error: 'Type a size with a unit, like 1 TB or 931 GiB. A bare number is bytes.' };
  const m = t.match(/^(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z]*)$/i);
  if (!m) return { ok: false, error: `Could not read "${t}". Try a number and a unit, like 64 GB, 1.44 MB or 512 KiB.` };
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return { ok: false, error: 'That number is too large to mean anything in bytes.' };

  const raw = m[2];
  let unit: Unit | null = null;
  let ambiguous = false;
  if (raw === '' || /^b(ytes?)?$/i.test(raw)) {
    unit = UNITS[0];
  } else {
    const lower = raw.toLowerCase();
    const word = lower.replace(/s$/, '');
    if (WORDS[word]) {
      unit = unitBySymbol(WORDS[word]);
    } else {
      const pm = lower.match(/^([kmgtp])(i?)b?$/);
      if (pm) {
        const forms = PREFIX[pm[1]];
        unit = unitBySymbol(pm[2] ? forms.binary : forms.decimal);
        // KB and MB in capitals are what Windows and JEDEC call 1024 based units
        ambiguous = !pm[2] && /^[KM]B?$/.test(raw);
      }
    }
  }
  if (!unit) {
    return { ok: false, error: `"${raw}" is not a unit here. Use B, kB, MB, GB, TB, PB, or KiB, MiB, GiB, TiB, PiB.` };
  }
  const bytes = value * unit.bytes;
  if (bytes > Number.MAX_SAFE_INTEGER * 1024) {
    return { ok: false, error: 'Past anything a file system measures. Try something under 8,000 PB.' };
  }
  return { ok: true, size: { bytes, value, unit, typed: raw || 'B', ambiguous } };
}

// The binary unit with the same exponent: kB to KiB, TB to TiB.
export function binaryTwin(unit: Unit): Unit {
  if (unit.system === 'binary') return unit;
  const idx = DECIMAL.findIndex((u) => u.symbol === unit.symbol);
  return idx < 0 ? UNITS[0] : BINARY[idx];
}

export function convert(bytes: number, unit: Unit): number {
  return bytes / unit.bytes;
}

// The largest unit in the system that gives a value of at least 1, where
// 0.9995 counts as 1 since it rounds to it: 999,997,000,000 bytes is 1 TB,
// not 1,000 GB.
export function best(bytes: number, system: System): { value: number; unit: Unit } {
  const ladder = system === 'decimal' ? DECIMAL : BINARY;
  let unit: Unit = UNITS[0];
  for (const u of ladder) if (bytes >= u.bytes * 0.9995) unit = u;
  return { value: convert(bytes, unit), unit };
}

// Enough digits to be useful, never trailing zeros: 931.32, 1.074, 1,000,
// 0.000954.
export function formatValue(n: number): string {
  if (n === 0) return '0';
  const abs = Math.abs(n);
  let digits: number;
  if (abs >= 1000) digits = 0;
  else if (abs >= 100) digits = 2;
  else if (abs >= 1) digits = 3;
  else digits = Math.min(10, Math.max(3, 2 - Math.floor(Math.log10(abs))));
  const fixed = n.toFixed(digits);
  // drop trailing zeros after the point
  const trimmed = fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
  const [whole, frac] = trimmed.split('.');
  const grouped = Number(whole).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return frac ? `${grouped}.${frac}` : grouped;
}

export function formatSize(bytes: number, system: System): string {
  const b = best(bytes, system);
  return `${formatValue(b.value)} ${b.unit.symbol}`;
}

export function formatBytes(bytes: number): string {
  if (Number.isInteger(bytes)) return bytes.toLocaleString('en-US');
  return formatValue(bytes);
}

// Seconds to move the bytes over a link of the given speed in Mbit/s,
// on paper: bits are bytes times eight, and nothing else is counted.
export function transferSeconds(bytes: number, mbitPerSecond: number): number {
  return (bytes * 8) / (mbitPerSecond * 1e6);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'forever';
  if (seconds < 0.001) return 'under a millisecond';
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 10) return `${formatValue(seconds)} s`;
  if (seconds < 180) return `${Math.round(seconds)} s`;
  const min = seconds / 60;
  if (min < 180) {
    const whole = Math.floor(min);
    const s = Math.round((min - whole) * 60);
    return s ? `${whole} min ${s} s` : `${whole} min`;
  }
  const h = seconds / 3600;
  if (h < 48) {
    const whole = Math.floor(h);
    const m = Math.round((h - whole) * 60);
    return m ? `${whole} h ${m} min` : `${whole} h`;
  }
  const d = seconds / 86400;
  if (d < 365) {
    const whole = Math.floor(d);
    const hh = Math.round((d - whole) * 24);
    return hh ? `${whole} days ${hh} h` : `${whole} days`;
  }
  const y = d / 365.25;
  return `${formatValue(y)} years`;
}

function near(bytes: number, target: number, tolerance = 0.0005): boolean {
  return Math.abs(bytes - target) <= target * tolerance;
}

// One dry line about the size, for the famous ones.
export function remark(bytes: number): string | null {
  if (bytes === 0) return 'Zero bytes. Every unit agrees, for once.';
  if (bytes === 1) return 'One byte. Eight bits, and the units are still in agreement.';
  if (near(bytes, 1e12)) return '931 GiB. The missing 69 GB is not missing; it was never there.';
  if (near(bytes, 64e9)) return 'A phone. Half of it is photos of a dog.';
  if (near(bytes, 1.44e6) || bytes === 1474560) {
    return 'A floppy. The save icon is a picture of this. Its 1.44 MB was 1440 times 1024 bytes, which is neither system, and the worst of both.';
  }
  if (near(bytes, 640 * 1024) || near(bytes, 640e3)) return '640K. Enough for anybody, said nobody, whatever the quote claims.';
  if (near(bytes, 700e6)) return 'A CD, 80 minutes of audio, which is how it was sized: a symphony had to fit.';
  if (near(bytes, 4.7e9)) return 'A DVD. 4.7 GB on the box, 4.38 GiB in the drive, and a forum argument in between.';
  if (near(bytes, 2 ** 31)) return '2 GiB. Where a signed 32 bit integer gives up, and several file systems with it.';
  if (near(bytes, 2 ** 32)) return "4 GiB. The 32 bit ceiling: FAT32's largest file, and why the USB stick would not take the movie.";
  if (near(bytes, 2 ** 30)) return 'A gibibyte: the honest name for what most people call a gig.';
  if (near(bytes, 1e9)) return 'A gigabyte, decimal. 0.93 GiB to your operating system, which may still label it GB.';
  if (near(bytes, 500e9)) return 'A laptop drive. Shown as 465 GiB, followed by a support ticket about the missing 35.';
  if (near(bytes, 256e9)) return 'A phone or a small SSD. 238 GiB once the operating system has had its share.';
  if (near(bytes, 2e12)) return '1.82 TiB. The gap grows with the prefix: 2.4 percent at kilo, 7.4 at giga, 10 at tera, 12.6 at peta.';
  if (near(bytes, 1e15)) return 'A petabyte. At this size the two systems disagree by 112 TB, and somebody will notice.';
  if (near(bytes, 2 ** 40)) return 'A tebibyte, 1.1 TB. The drive you would need to actually hold 1 TiB is sold as 1.2 TB.';
  return null;
}

// Why 1 TB shows as 931 GB: the explanation, as data so the page and
// anything else can share it.
export const WHY = {
  drive: 'The drive maker counts in decimal: 1 TB is 1,000,000,000,000 bytes, and has been since the first hard disks, which is also how the SI prefixes work everywhere else.',
  os: 'The operating system divides by 1,024 four times and gets 931.32. The correct name for that unit is GiB, but Windows writes GB, so the box says 1 TB and the computer says 931 GB and both are telling the truth in different languages.',
  macos: 'macOS switched to decimal in Snow Leopard (10.6, 2009), so a 1 TB drive shows as 1 TB there, and a 1 GiB file as 1.07 GB.',
  linux: 'Linux tools vary: ls -h and df -h count in binary and write K, M, G (ls --si and df -H switch to decimal), free -h writes Gi, and fdisk and dd print both, which is the honest option.',
};
