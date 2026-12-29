// Pure game logic for Ping: picking the day's pairs, the physics, scoring,
// the log slider, the share card, challenge links and the streak. No DOM,
// no React.

import { distanceKm, type LatLon } from '@/components/Atlas/geo';
import { blockFor, challengeUrl, dayLabelFor, parseChallenge, shuffle, SITE } from '@/components/Play/lib';
import { CITIES, type City } from './cities';
import { FIBRE_KM_PER_S, GEO_MS, HALF_EARTH_KM, MOON_MS, numberWord } from './scale';

// The physical constants live in scale.ts; the fibre speed is re-exported
// here because it is part of this game's rules.
export { FIBRE_KM_PER_S };

export const ROUNDS = 5;
export const MIN_PAIR_KM = 300;
export const MS_MIN = 1;
export const MS_MAX = 400;
// Slider positions along the log scale; one arrow press is about 2 percent.
export const SLIDER_STEPS = 300;
export const GUESS_START = 20;
export const STOCKHOLM: LatLon = { lat: 59.33, lon: 18.07 };

export interface Place extends LatLon {
  name: string;
  sub: string;
  kind: 'city' | 'you' | 'region';
}

export interface Round {
  from: Place;
  to: Place;
  km: number;
  // Round trip in milliseconds, unrounded.
  truth: number;
  // The sixth round is measured, not computed.
  measured: boolean;
}

export interface RoundResult {
  from: string;
  to: string;
  km: number;
  truth: number;
  guess: number;
  score: number;
  measured: boolean;
}

export interface Finished {
  results: RoundResult[];
  total: number;
  max: number;
  skipped: boolean;
}

export interface Streak {
  last: number;
  count: number;
}

// A challenge link: somebody's total on the pairs of a given day.
export interface Challenge {
  day: number;
  score: number;
}

// Challenge links older than this are ignored; the pairs are still
// reproducible, but nobody is waiting for the answer any more.
export const CHALLENGE_MAX_AGE_DAYS = 60;

// --- physics and scoring ------------------------------------------------------

export function truthMs(km: number): number {
  return ((2 * km) / FIBRE_KM_PER_S) * 1000;
}

// 100 at the exact answer, 0 at four times too high or too low, linear in
// the log between. Being out by a factor of two scores 50.
export function scoreRound(guess: number, truth: number): number {
  if (!(guess > 0) || !(truth > 0)) return 0;
  const off = Math.abs(Math.log(guess / truth)) / Math.log(4);
  return Math.round(100 * Math.max(0, 1 - off));
}

export function verdict(score: number): string {
  if (score === 100) return 'Exactly right';
  if (score >= 90) return 'Within a hair';
  if (score >= 70) return 'Close';
  if (score >= 40) return 'Right ballpark';
  if (score > 0) return 'Off by a continent';
  return 'Off by more than a continent';
}

// Time to the first byte over HTTPS on a fresh connection: the TCP
// handshake, the TLS 1.3 handshake, then the request itself, one round
// trip each. Nothing cached, no 0-RTT.
export function firstByteMs(truth: number): number {
  return 3 * truth;
}

// The hop as a share of the farthest two points on Earth can be, 0 to 100.
export function reachPercent(km: number): number {
  return Math.min(100, Math.max(0, (100 * km) / HALF_EARTH_KM));
}

export function fmtPercent(p: number): string {
  const whole = Math.round(p);
  return whole < 1 ? 'under 1 percent' : `${whole} percent`;
}

// --- picking pairs --------------------------------------------------------------

export type Band = 'near' | 'mid' | 'far';

export function band(km: number): Band {
  if (km < 2500) return 'near';
  if (km < 8000) return 'mid';
  return 'far';
}

export function cityPlace(c: City): Place {
  return { name: c.name, sub: c.country, lat: c.lat, lon: c.lon, kind: 'city' };
}

export function makeRound(from: Place, to: Place): Round {
  const km = distanceKm(from, to);
  return { from, to, km, truth: truthMs(km), measured: false };
}

// Disjoint pairs from a shuffled list, each at least MIN_PAIR_KM apart, then
// a selection that spreads across short, medium and long hops so a day is
// never five trips across Europe.
export function pickPairs(rand: () => number, count = ROUNDS, cities: City[] = CITIES): [City, City][] {
  const order = shuffle(cities, rand);
  const used = new Set<number>();
  const candidates: [City, City][] = [];
  for (let i = 0; i < order.length; i++) {
    if (used.has(i)) continue;
    for (let j = i + 1; j < order.length; j++) {
      if (used.has(j)) continue;
      if (distanceKm(order[i], order[j]) >= MIN_PAIR_KM) {
        used.add(i);
        used.add(j);
        candidates.push([order[i], order[j]]);
        break;
      }
    }
  }
  const wanted = shuffle<Band>(['near', 'mid', 'far', 'far', 'mid', 'near', 'far', 'mid'], rand).slice(0, count);
  const taken = new Set<number>();
  const picked: [City, City][] = [];
  for (const b of wanted) {
    let idx = candidates.findIndex((p, k) => !taken.has(k) && band(distanceKm(p[0], p[1])) === b);
    if (idx < 0) idx = candidates.findIndex((_, k) => !taken.has(k));
    if (idx < 0) break;
    taken.add(idx);
    picked.push(candidates[idx]);
  }
  return picked;
}

export function dailyRounds(rand: () => number): Round[] {
  return pickPairs(rand).map(([a, b]) => makeRound(cityPlace(a), cityPlace(b)));
}

// One random pair for practice. May repeat cities across rounds; that is fine.
// With `want` set, only pairs in that band: short hops under 2,500 km, long
// hops of 8,000 km and more.
export function practiceRound(rand: () => number, cities: City[] = CITIES, want: Band | null = null): Round {
  for (let tries = 0; tries < 200; tries++) {
    const a = cities[Math.floor(rand() * cities.length)];
    const b = cities[Math.floor(rand() * cities.length)];
    if (a === b) continue;
    const km = distanceKm(a, b);
    if (km < MIN_PAIR_KM) continue;
    if (want && band(km) !== want) continue;
    return makeRound(cityPlace(a), cityPlace(b));
  }
  return makeRound(cityPlace(cities[0]), cityPlace(cities[1]));
}

export function measuredRound(you: Place, ms: number): Round {
  const to: Place = { name: 'Stockholm', sub: 'eu-north-1', lat: STOCKHOLM.lat, lon: STOCKHOLM.lon, kind: 'region' };
  return { from: you, to, km: distanceKm(you, to), truth: ms, measured: true };
}

// --- the log slider -------------------------------------------------------------

// Guesses under 10 ms carry one decimal, everything else is whole ms.
export function roundGuess(ms: number): number {
  const c = Math.min(MS_MAX, Math.max(MS_MIN, ms));
  return c < 10 ? Math.round(c * 10) / 10 : Math.round(c);
}

export function msToSlider(ms: number): number {
  const c = Math.min(MS_MAX, Math.max(MS_MIN, ms));
  return Math.round((SLIDER_STEPS * Math.log(c / MS_MIN)) / Math.log(MS_MAX / MS_MIN));
}

export function sliderToMs(v: number): number {
  const t = Math.min(SLIDER_STEPS, Math.max(0, v)) / SLIDER_STEPS;
  return roundGuess(MS_MIN * Math.pow(MS_MAX / MS_MIN, t));
}

// Fine nudge: a tenth below 10 ms, a whole millisecond above.
export function nudge(ms: number, dir: 1 | -1): number {
  const step = ms < 10 || (ms === 10 && dir < 0) ? 0.1 : 1;
  return roundGuess(ms + dir * step);
}

// Coarse nudge: one slider step, about 2 percent.
export function nudgeCoarse(ms: number, dir: 1 | -1): number {
  const next = sliderToMs(msToSlider(ms) + dir);
  return next === ms ? nudge(ms, dir) : next;
}

// Where a value sits along the scale, as a percentage.
export function scalePercent(ms: number): number {
  return (100 * Math.log(ms / MS_MIN)) / Math.log(MS_MAX / MS_MIN);
}

// --- formatting -------------------------------------------------------------------

const KM = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function fmtKm(km: number): string {
  return `${KM.format(km)} km`;
}

export function fmtGuess(ms: number): string {
  return ms < 10 ? ms.toFixed(1) : String(Math.round(ms));
}

export function fmtTruth(ms: number): string {
  return ms < 10 ? ms.toFixed(1) : String(Math.round(ms));
}

export function resultLine(r: RoundResult): string {
  const from = r.measured ? 'You' : r.from;
  return `${String(r.score).padStart(3, ' ')} / 100  ${from} to ${r.to}, ${fmtKm(r.km)}, ${fmtTruth(r.truth)} ms`;
}

// One block per round, by how good it was: the story without the answers.
export function shareGrid(fin: Finished): string {
  return fin.results.map((r) => blockFor(r.score / 100)).join('');
}

export function shareCard(fin: Finished, dateLabel: string): string {
  const lines = fin.results.map(resultLine);
  if (fin.skipped) lines.push('Round 6 skipped, no measurement');
  return [`Ping, ${dateLabel}: ${shareGrid(fin)} ${fin.total}/${fin.max}`, ...lines, `${SITE}/play/ping/`].join(
    '\n',
  );
}

// --- challenge links ----------------------------------------------------------------

// The challenge in a `?c=` param, or null when there is none worth honouring:
// malformed, from the future, older than the window, or a total that no game
// could produce.
export function challengeFrom(raw: string | null, today: number): Challenge | null {
  const c = parseChallenge(raw);
  if (!c) return null;
  if (c.day > today || today - c.day > CHALLENGE_MAX_AGE_DAYS) return null;
  if (c.score < 0 || c.score > (ROUNDS + 1) * 100) return null;
  return c;
}

export function challengeBanner(c: Challenge, today: number): string {
  const what = c.day === today ? "today's pairs" : `the pairs from ${dayLabelFor(c.day)}`;
  return `Someone scored ${c.score} on ${what}. Beat it.`;
}

export function versusLine(you: number, them: number): string {
  const call = you > them ? 'You win.' : you < them ? 'They win.' : 'A tie.';
  return `You ${you}, them ${them}. ${call}`;
}

// The text behind "Copy challenge link".
export function challengeText(total: number, day: number, today: number): string {
  const what = day === today ? "today's Ping" : `Ping from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${total} on ${what}. ${challengeUrl('ping', { c: `${day}.${total}` })}`;
}

// --- the streak -------------------------------------------------------------------

export function nextStreak(prev: Streak | null, today: number): Streak {
  if (!prev) return { last: today, count: 1 };
  if (prev.last === today) return prev;
  if (prev.last === today - 1) return { last: today, count: prev.count + 1 };
  return { last: today, count: 1 };
}

export function finish(results: RoundResult[], skipped: boolean): Finished {
  const total = results.reduce((s, r) => s + r.score, 0);
  const max = results.length * 100;
  return { results, total, max, skipped };
}

// --- the jokes -----------------------------------------------------------------

// A line for the end card, from the day's total.
export function totalQuip(total: number, max: number): string {
  if (max <= 0) return '';
  const k = total / max;
  if (k >= 0.9) return 'You could route packets by hand.';
  if (k >= 0.75) return 'Solid. The speed of light is not news to you.';
  if (k >= 0.5) return 'Respectable. Most people guess as if the internet ran on hope.';
  if (k >= 0.25) return 'Light is faster than you think. Most things are, except your ISP.';
  return 'Everything took longer than you thought. You have clearly worked in operations.';
}

// One paragraph for the end card from the day's city rounds: the longest and
// shortest hop, and the five round trips added up against a geostationary
// hop, or against light to the Moon once the sum is past the satellite. The
// measured round is left out; it is not physics. Copes with any number of
// rounds, so an old or skipped result still reads.
export function daySummary(results: RoundResult[]): string {
  const hops = results.filter((r) => !r.measured && r.km > 0 && r.truth > 0);
  if (hops.length === 0) return '';
  const hop = (r: RoundResult) => `${r.from} to ${r.to}, ${fmtKm(r.km)} and ${fmtTruth(r.truth)} ms`;
  const sum = hops.reduce((s, r) => s + r.truth, 0);
  const sumMs = fmtTruth(sum);
  const geo = Math.round(GEO_MS);
  const moon = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(MOON_MS));
  const against =
    sum < GEO_MS
      ? `less than one geostationary satellite hop (${geo} ms)`
      : sum < MOON_MS
        ? `more than one geostationary satellite hop (${geo} ms), less than light to the Moon one way (${moon} ms)`
        : `more than light to the Moon one way (${moon} ms)`;
  if (hops.length === 1) {
    return `The one hop was ${hop(hops[0])}. That round trip is ${against}.`;
  }
  const longest = hops.reduce((a, b) => (b.km > a.km ? b : a));
  const shortest = hops.reduce((a, b) => (b.km < a.km ? b : a));
  const n = numberWord(hops.length);
  return `The longest hop was ${hop(longest)}; the shortest ${hop(shortest)}. Those ${n} round trips add up to ${sumMs} ms, ${against}.`;
}

// For the measured round: how far the real internet fell short of physics.
export function measuredNote(km: number, ms: number): string {
  const floor = truthMs(km);
  if (!(floor > 0) || !(ms > 0)) return '';
  const ratio = ms / floor;
  const f = fmtTruth(floor);
  if (ratio < 1.05) {
    return `Light in fibre needs ${f} ms for this trip, and your packets did it in about that. Either you live next to the data centre or your clock is lying.`;
  }
  if (ratio < 2) {
    return `Light in fibre needs ${f} ms for this trip. Your packets took ${ratio.toFixed(1)} times that, which is about as good as the real internet gets.`;
  }
  if (ratio < 4) {
    return `Light in fibre needs ${f} ms for this trip. Your packets took ${ratio.toFixed(1)} times that: cables follow coastlines, and every router wants a word.`;
  }
  return `Light in fibre needs ${f} ms for this trip. Your packets took ${Math.round(ratio)} times that. Somewhere between you and Stockholm a router is reconsidering its life choices.`;
}
