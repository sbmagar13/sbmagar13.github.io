// A sense of scale for the reveal: what else takes about as long as the
// round trip, and how far sound would get in the same time. Every duration
// here is derived from a physical constant in this file, never quoted. This
// is the leaf module: logic.ts imports from here, never the other way. No
// DOM, no React.

// Speed of light in vacuum.
export const C_KM_PER_S = 299_792;
// Light in optical fibre: c divided by a refractive index of about 1.47.
export const FIBRE_KM_PER_S = 204_000;
// Length of the equator.
export const EQUATOR_KM = 40_075;
// Half of it: the farthest apart two points on the surface can be.
export const HALF_EARTH_KM = 20_037;
// Altitude of a geostationary orbit above the surface.
export const GEO_ALTITUDE_KM = 35_786;
// Mean distance from the Earth to the Moon.
export const MOON_KM = 384_400;
// Speed of sound in air, metres per second.
export const SOUND_M_PER_S = 343;

export interface Scale {
  id: string;
  // The duration in milliseconds.
  ms: number;
  // 'count' is a repeating unit that is counted (frames, cycles); 'journey'
  // is a one off trip that is compared against.
  kind: 'count' | 'journey';
  // For a count: the singular and plural of the unit. For a journey: the
  // phrase after "is" or "times", starting with "what".
  one: string;
  many: string;
}

function count(id: string, ms: number, one: string, many: string): Scale {
  return { id, ms, kind: 'count', one, many };
}

function journey(id: string, ms: number, what: string): Scale {
  return { id, ms, kind: 'journey', one: what, many: what };
}

// In order of duration.
export const SCALES: Scale[] = [
  // 1000 / 120 = 8.33 ms
  count('frame-120', 1000 / 120, 'frame at 120 Hz', 'frames at 120 Hz'),
  // 1000 / 60 = 16.7 ms
  count('frame-60', 1000 / 60, 'frame at 60 Hz', 'frames at 60 Hz'),
  // 1000 / 50 = 20 ms
  count('mains-50', 1000 / 50, 'mains cycle at 50 Hz', 'mains cycles at 50 Hz'),
  // 40,075 km / 299,792 km/s = 133.7 ms
  journey('equator', (EQUATOR_KM / C_KM_PER_S) * 1000, 'what light needs to go once around the equator in vacuum'),
  // 2 x 20,037 km / 204,000 km/s = 196 ms
  journey(
    'fibre-far-side',
    ((2 * HALF_EARTH_KM) / FIBRE_KM_PER_S) * 1000,
    'what light in fibre needs to reach the far side of the Earth and back',
  ),
  // Ground to satellite and down again, twice over: 4 x 35,786 km / c = 477 ms
  journey(
    'geostationary',
    ((4 * GEO_ALTITUDE_KM) / C_KM_PER_S) * 1000,
    'what a round trip through a geostationary satellite takes',
  ),
  // 384,400 km / 299,792 km/s = 1,282 ms
  journey('moon', (MOON_KM / C_KM_PER_S) * 1000, 'what light needs to reach the Moon'),
];

export const GEO_MS = SCALES.find((s) => s.id === 'geostationary')!.ms;
export const MOON_MS = SCALES.find((s) => s.id === 'moon')!.ms;

// The reference closest in log space, and how many of it the duration is.
export function nearestScale(ms: number): { ref: Scale; ratio: number } {
  const m = Math.max(ms, 1e-6);
  let best = SCALES[0];
  let bestOff = Infinity;
  for (const s of SCALES) {
    const off = Math.abs(Math.log(m / s.ms));
    if (off < bestOff) {
      best = s;
      bestOff = off;
    }
  }
  return { ref: best, ratio: m / best.ms };
}

// --- words for a ratio ---------------------------------------------------------

// Named fractions for a ratio under one, with the words that go before the
// unit: "half a frame", "a third of a frame", "half of what light needs".
const FRACTIONS: [number, string][] = [
  [1 / 10, 'a tenth of'],
  [1 / 8, 'an eighth of'],
  [1 / 6, 'a sixth of'],
  [1 / 5, 'a fifth of'],
  [1 / 4, 'a quarter of'],
  [1 / 3, 'a third of'],
  [1 / 2, 'half'],
  [2 / 3, 'two thirds of'],
  [3 / 4, 'three quarters of'],
];

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export function numberWord(n: number): string {
  return n >= 0 && n < WORDS.length ? WORDS[n] : String(n);
}

// A whole count with a hedge: "about two", "a little over two", "two and a
// half", "a little under three". `n` is the count the words resolve to and
// `half` says whether they carry a half.
function countWords(r: number): { words: string; n: number; half: boolean } {
  const f = Math.floor(r);
  const frac = r - f;
  if (frac < 0.1) return { words: `about ${numberWord(f)}`, n: f, half: false };
  if (frac < 0.35) return { words: `a little over ${numberWord(f)}`, n: f, half: false };
  if (frac < 0.65) return { words: `about ${numberWord(f)} and a half`, n: f, half: true };
  if (frac < 0.9) return { words: `a little under ${numberWord(f + 1)}`, n: f + 1, half: false };
  return { words: `about ${numberWord(f + 1)}`, n: f + 1, half: false };
}

function fractionWords(r: number): string {
  if (r < FRACTIONS[0][0] * 0.9) return 'less than a tenth of';
  let best = FRACTIONS[0];
  let bestOff = Infinity;
  for (const f of FRACTIONS) {
    const off = Math.abs(Math.log(r / f[0]));
    if (off < bestOff) {
      best = f;
      bestOff = off;
    }
  }
  return `about ${best[1]}`;
}

// The phrase after "is", for a duration that is `r` times the reference.
// Past 1.35 the words come from countWords, which never says "one" without
// a half from there on, so "one times" cannot come out.
export function ratioPhrase(ref: Scale, r: number): string {
  if (ref.kind === 'count') {
    if (r < 0.8) return `${fractionWords(r)} a ${ref.one}`;
    if (r < 0.95) return `a little under one ${ref.one}`;
    if (r < 1.05) return `about one ${ref.one}`;
    if (r < 1.35) return `a little over one ${ref.one}`;
    const c = countWords(r);
    return `${c.words} ${c.n === 1 && !c.half ? ref.one : ref.many}`;
  }
  if (r < 0.8) return `${fractionWords(r)} ${ref.one}`;
  if (r < 0.95) return `a little less than ${ref.one}`;
  if (r < 1.03) return ref.one;
  if (r < 1.35) return `a little more than ${ref.one}`;
  const c = countWords(r);
  const times = c.n === 2 && !c.half ? c.words.replace('two', 'twice') : `${c.words} times`;
  return `${times} ${ref.one}`;
}

// --- the lines under the readout ------------------------------------------------

const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

// Same rule as the readout: one decimal under 10 ms, whole above.
function fmtMs(ms: number): string {
  return ms < 10 ? ms.toFixed(1) : WHOLE.format(ms);
}

// "38 ms is a little under two mains cycles at 50 Hz."
export function scaleLine(truthMs: number): string {
  if (!(truthMs > 0)) return '';
  const { ref, ratio } = nearestScale(truthMs);
  return `${fmtMs(truthMs)} ms is ${ratioPhrase(ref, ratio)}.`;
}

// How far sound in air gets in the same time, in metres.
export function soundMetres(truthMs: number): number {
  return (SOUND_M_PER_S * Math.max(0, truthMs)) / 1000;
}

export function fmtMetres(m: number): string {
  if (m < 1) return `${Math.round(m * 100)} cm`;
  if (m < 10) return `${m.toFixed(1)} m`;
  return `${Math.round(m)} m`;
}

// "In that time sound in air travels 13 m."
export function soundLine(truthMs: number): string {
  if (!(truthMs > 0)) return '';
  return `In that time sound in air travels ${fmtMetres(soundMetres(truthMs))}.`;
}
