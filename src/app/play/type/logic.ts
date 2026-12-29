// Runbook: a typing test. Pure state, a keystroke reducer, and the stats.
//
// A game is a queue of steps, each a line of text with a sentence on what
// it does. The current line is typed character by character; a wrong
// character stays on screen as a mark until it is backspaced. Typing the
// last character correctly, or pressing Enter once the line is full, moves
// to the next line. "runbook" ends after five lines, "incident" after the
// last step of its script, "sprint" when thirty seconds are up.
//
// Every keystroke is logged with the time since the previous key, so the
// end card can say which keys were slow and which were mistyped.

import { SITE, blockFor, challengeUrl, dayLabelFor, mulberry32, shuffle } from '@/components/Play/lib';
import { LINES, PROSE, SHELL, type Line } from './lines';
import { findIncident, type Incident, type Kind, type Step } from './incidents';

export type Mode = 'runbook' | 'sprint' | 'incident';
export type { Kind, Step };

export const RUNBOOK_LINES = 5;
export const SPRINT_MS = 30_000;
export const SLUG = 'type';

// A pause longer than this is a coffee, not a slow key.
const PAUSE_MS = 5000;

export interface Stroke {
  // What was typed, what the line wanted, whether they matched, and the
  // milliseconds since the previous key on the same line (0 for the first).
  ch: string;
  want: string;
  ok: boolean;
  dt: number;
}

// One completed line: the time from the previous line's end (or the first
// keystroke) to this line's last character, and the wrong keys on the way.
export interface LineResult {
  text: string;
  does: string;
  kind: Kind;
  ms: number;
  mistakes: number;
}

// What a finished daily leaves in storage.
export interface Daily {
  wpm: number;
  acc: number;
  ms: number;
  grid: string;
}

export interface IncidentBest {
  ms: number;
  wpm: number;
}

export interface State {
  mode: Mode;
  // The incident slug, in incident mode.
  incident: string | null;
  steps: Step[];
  // Lines to finish before the game ends; null for the timed sprint.
  total: number | null;
  lineIdx: number;
  // What has been typed on the current line, mistakes included.
  typed: string;
  startedAt: number | null;
  endedAt: number | null;
  // Keystrokes that matched, and those that did not.
  correct: number;
  wrong: number;
  // Characters on completed lines, counting the line break as one.
  charsDone: number;
  lineStartedAt: number | null;
  lineWrong: number;
  lineStrokes: number;
  lastKeyAt: number | null;
  done: LineResult[];
  strokes: Stroke[];
}

function asStep(line: Line, kind: Kind): Step {
  return { text: line.text, does: line.does, kind };
}

// Three one liners and two sentences, in a seeded order.
export function pickRunbook(seed: number): Step[] {
  const rand = mulberry32(seed);
  const shell = shuffle(SHELL, rand)
    .slice(0, 3)
    .map((l) => asStep(l, 'shell'));
  const prose = shuffle(PROSE, rand)
    .slice(0, 2)
    .map((l) => asStep(l, 'prose'));
  return shuffle([...shell, ...prose], rand);
}

const SHELL_TEXT = new Set(SHELL.map((l) => l.text));

export function randomSteps(rand: () => number = Math.random, count = LINES.length): Step[] {
  return shuffle(LINES, rand)
    .slice(0, count)
    .map((l) => asStep(l, SHELL_TEXT.has(l.text) ? 'shell' : 'prose'));
}

export function newGame(mode: Mode, steps: Step[], total: number | null, incident: string | null = null): State {
  return {
    mode,
    incident,
    steps,
    total,
    lineIdx: 0,
    typed: '',
    startedAt: null,
    endedAt: null,
    correct: 0,
    wrong: 0,
    charsDone: 0,
    lineStartedAt: null,
    lineWrong: 0,
    lineStrokes: 0,
    lastKeyAt: null,
    done: [],
    strokes: [],
  };
}

export function newRunbook(seed: number): State {
  return newGame('runbook', pickRunbook(seed), RUNBOOK_LINES);
}

export function newSprint(rand: () => number = Math.random): State {
  return newGame('sprint', randomSteps(rand), null);
}

export function newIncident(inc: Incident): State {
  return newGame('incident', inc.steps, inc.steps.length, inc.slug);
}

export function currentStep(s: State): Step | null {
  return s.steps[s.lineIdx] ?? null;
}

export function currentLine(s: State): string {
  return currentStep(s)?.text ?? '';
}

export function nextLine(s: State): string | null {
  return s.steps[s.lineIdx + 1]?.text ?? null;
}

export function isOver(s: State): boolean {
  return s.endedAt !== null;
}

// The most recently completed line, for the strip under the board.
export function lastDone(s: State): LineResult | null {
  return s.done[s.done.length - 1] ?? null;
}

function advance(s: State, now: number): State {
  const step = currentStep(s);
  if (!step) return s;
  const from = s.lineStartedAt ?? s.startedAt ?? now;
  const result: LineResult = {
    text: step.text,
    does: step.does,
    kind: step.kind,
    ms: Math.max(0, now - from),
    mistakes: s.lineWrong,
  };
  const lineIdx = s.lineIdx + 1;
  const over = s.total !== null && lineIdx >= s.total;
  return {
    ...s,
    lineIdx,
    typed: '',
    charsDone: s.charsDone + step.text.length + 1,
    endedAt: over ? now : s.endedAt,
    lineStartedAt: now,
    lineWrong: 0,
    lineStrokes: 0,
    done: [...s.done, result],
  };
}

// One printable character.
export function typeChar(s: State, ch: string, now: number): State {
  if (isOver(s)) return s;
  const line = currentLine(s);
  if (!line || s.typed.length >= line.length) return s;
  const want = line[s.typed.length];
  const ok = want === ch;
  const typed = s.typed + ch;
  const dt = s.lineStrokes === 0 || s.lastKeyAt === null ? 0 : Math.max(0, now - s.lastKeyAt);
  const next: State = {
    ...s,
    typed,
    startedAt: s.startedAt ?? now,
    lineStartedAt: s.lineStartedAt ?? now,
    correct: s.correct + (ok ? 1 : 0),
    wrong: s.wrong + (ok ? 0 : 1),
    lineWrong: s.lineWrong + (ok ? 0 : 1),
    lineStrokes: s.lineStrokes + 1,
    lastKeyAt: now,
    strokes: [...s.strokes, { ch, want, ok, dt }],
  };
  return typed === line ? advance(next, now) : next;
}

export function backspace(s: State, now: number): State {
  if (isOver(s) || s.typed.length === 0) return s;
  return { ...s, typed: s.typed.slice(0, -1), lastKeyAt: now };
}

// Enter moves on once the line is full, mistakes and all.
export function enter(s: State, now: number): State {
  if (isOver(s) || s.startedAt === null) return s;
  const line = currentLine(s);
  if (s.typed.length < line.length) return s;
  return advance(s, now);
}

// Reconcile a text field's new value with the typed text: the shared
// prefix stays, the rest is backspaces then new characters.
export function applyValue(s: State, value: string, now: number): State {
  let common = 0;
  while (common < value.length && common < s.typed.length && value[common] === s.typed[common]) common++;
  let next = s;
  for (let i = s.typed.length; i > common; i--) next = backspace(next, now);
  for (let i = common; i < value.length; i++) {
    const ch = value[i];
    if (ch === '\n') next = enter(next, now);
    else next = typeChar(next, ch, now);
  }
  return next;
}

export function finish(s: State, now: number): State {
  if (isOver(s)) return s;
  return { ...s, endedAt: s.startedAt === null ? null : now };
}

export function elapsedMs(s: State, now: number): number {
  if (s.startedAt === null) return 0;
  return Math.max(0, (s.endedAt ?? now) - s.startedAt);
}

export function remainingMs(s: State, now: number): number {
  return Math.max(0, SPRINT_MS - elapsedMs(s, now));
}

// Characters typed so far, including the current line.
export function charsTyped(s: State): number {
  return s.charsDone + s.typed.length;
}

// Standard words per minute: characters over five, per minute.
export function wpm(s: State, now: number): number {
  const ms = elapsedMs(s, now);
  if (ms < 1000) return 0;
  return Math.round((charsTyped(s) / 5) * (60_000 / ms));
}

export function accuracy(s: State): number {
  const total = s.correct + s.wrong;
  if (total === 0) return 100;
  return Math.round((s.correct / total) * 100);
}

export function linesDone(s: State): number {
  return s.lineIdx;
}

// "48 s", "1 m 12 s"
export function fmtSeconds(ms: number): string {
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total} s`;
  return `${Math.floor(total / 60)} m ${String(total % 60).padStart(2, '0')} s`;
}

// --- the share grid --------------------------------------------------------

// One block per line, by how clean it was: full for no mistakes, most for
// one, some for two or three, none for more.
export function lineBlock(mistakes: number): string {
  if (mistakes === 0) return blockFor(1);
  if (mistakes === 1) return blockFor(0.7);
  if (mistakes <= 3) return blockFor(0.3);
  return blockFor(0);
}

export function gridFor(done: LineResult[]): string {
  return done.map((d) => lineBlock(d.mistakes)).join('');
}

export function dailyResult(s: State, now: number): Daily {
  return { wpm: wpm(s, now), acc: accuracy(s), ms: elapsedMs(s, now), grid: gridFor(s.done) };
}

// --- share text ----------------------------------------------------------

const URL = `${SITE}/play/${SLUG}/`;

export function shareDaily(d: Daily, label: string): string {
  return `${d.grid} Runbook, ${label}: ${d.wpm} wpm, ${d.acc}% accuracy, recovered in ${fmtSeconds(d.ms)}\n${URL}`;
}

export function shareText(s: State, now: number, label: string): string {
  const w = wpm(s, now);
  const a = accuracy(s);
  if (s.mode === 'runbook') return shareDaily(dailyResult(s, now), label);
  if (s.mode === 'incident') {
    const title = findIncident(s.incident)?.title ?? 'incident';
    return `Runbook, ${title}: recovered in ${fmtSeconds(elapsedMs(s, now))} at ${w} wpm, ${a}% accuracy\n${URL}`;
  }
  const n = linesDone(s);
  return `Runbook, 30 seconds: ${w} wpm, ${a}% accuracy, ${n} ${n === 1 ? 'line' : 'lines'}\n${URL}`;
}

// --- keystroke analytics -------------------------------------------------

export interface KeyStat {
  key: string;
  // Mean milliseconds from the previous key to this one.
  mean: number;
  n: number;
}

export interface MissStat {
  // The character the line wanted, what was typed instead most often, and
  // how many times it was missed in all.
  want: string;
  got: string;
  n: number;
}

// Keys that took longest to reach, from correct strokes only, with at least
// `min` samples each. The first key of a line and long pauses are skipped.
export function slowestKeys(strokes: Stroke[], min = 3, top = 3): KeyStat[] {
  const acc = new Map<string, { sum: number; n: number }>();
  for (const s of strokes) {
    if (!s.ok || s.dt <= 0 || s.dt > PAUSE_MS) continue;
    const e = acc.get(s.ch) ?? { sum: 0, n: 0 };
    e.sum += s.dt;
    e.n += 1;
    acc.set(s.ch, e);
  }
  return [...acc]
    .filter(([, e]) => e.n >= min)
    .map(([key, e]) => ({ key, mean: e.sum / e.n, n: e.n }))
    .sort((a, b) => b.mean - a.mean || a.key.localeCompare(b.key))
    .slice(0, top);
}

export function mostMistyped(strokes: Stroke[], top = 3): MissStat[] {
  const acc = new Map<string, Map<string, number>>();
  for (const s of strokes) {
    if (s.ok) continue;
    const got = acc.get(s.want) ?? new Map<string, number>();
    got.set(s.ch, (got.get(s.ch) ?? 0) + 1);
    acc.set(s.want, got);
  }
  return [...acc]
    .map(([want, got]) => {
      let n = 0;
      let best = '';
      let bestN = 0;
      for (const [ch, c] of got) {
        n += c;
        if (c > bestN) {
          bestN = c;
          best = ch;
        }
      }
      return { want, got: best, n };
    })
    .sort((a, b) => b.n - a.n || a.want.localeCompare(b.want))
    .slice(0, top);
}

// A character as a word where the glyph alone would be invisible.
export function keyName(ch: string): string {
  if (ch === ' ') return 'space';
  return ch;
}

// --- drawing helpers ---------------------------------------------------------

export type CharState = 'pending' | 'correct' | 'wrong';

export function charStates(line: string, typed: string): CharState[] {
  const out: CharState[] = [];
  for (let i = 0; i < line.length; i++) {
    if (i >= typed.length) out.push('pending');
    else out.push(typed[i] === line[i] ? 'correct' : 'wrong');
  }
  return out;
}

// A line for the end card, from speed and accuracy.
export function wpmQuip(w: number, acc: number): string {
  if (acc < 80) return 'Fast is nothing if half of it is typos. Production noticed.';
  if (w < 30) return 'Slow and steady. The outage will wait. It says here.';
  if (w < 55) return 'Normal human speed. Incidents, unfortunately, are not normal.';
  if (w < 80) return 'Quick. The incident channel is still typing a reply.';
  if (w < 110) return 'Faster than the runbook was written.';
  return 'Either you are a stenographer or the clipboard was involved. No judgement. Some.';
}

// --- challenge links: the same runbook, somebody's speed to beat ------------

export interface Challenge {
  // dayIndex of the runbook.
  day: number;
  // The sender's words per minute on it. Higher wins.
  score: number;
}

// Keep a parsed ?c= only if it points at a real, recent runbook. Future
// days, runbooks older than 60 days and nonsense speeds fall back to today.
export function challengeFor(c: { day: number; score: number } | null, today: number): Challenge | null {
  if (!c) return null;
  if (!Number.isInteger(c.day) || !Number.isInteger(c.score)) return null;
  if (c.day > today || today - c.day > 60) return null;
  if (c.score < 1) return null;
  return { day: c.day, score: c.score };
}

export function challengeBanner(score: number, isToday: boolean, label: string): string {
  const which = isToday ? "today's runbook" : `the runbook from ${label}`;
  return `Someone typed ${which} at ${score} wpm. Beat it.`;
}

// "You 71 wpm, them 64 wpm. You win." Faster wins.
export function versusLine(you: number, them: number): string {
  const verdict = you > them ? 'You win.' : you < them ? 'They win.' : 'A tie.';
  return `You ${you} wpm, them ${them} wpm. ${verdict}`;
}

export function challengeText(day: number, score: number, isToday: boolean): string {
  const which = isToday ? "today's Runbook" : `the Runbook from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${score} wpm on ${which}. ${challengeUrl(SLUG, { c: `${day}.${score}` })}`;
}

// --- the url hash ----------------------------------------------------------

// "#incident=disk-full" names an incident so a link opens straight to it.
export function incidentFromHash(hash: string): Incident | null {
  const m = /^#incident=([a-z0-9-]{1,40})$/.exec(hash);
  return m ? findIncident(m[1]) : null;
}

export function hashFor(slug: string | null): string {
  return slug ? `#incident=${slug}` : '';
}
