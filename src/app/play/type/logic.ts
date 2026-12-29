// Runbook: a typing test. Pure state, a keystroke reducer, and the stats.
//
// A game is a queue of lines. The current line is typed character by
// character; a wrong character stays on screen as a mark until it is
// backspaced. Typing the last character correctly, or pressing Enter once
// the line is full, moves to the next line. "runbook" ends after five
// lines; "sprint" ends when thirty seconds are up.

import { mulberry32, shuffle } from '../../../components/Play/lib';
import { LINES, PROSE, SHELL } from './lines';

export type Mode = 'runbook' | 'sprint';

export const RUNBOOK_LINES = 5;
export const SPRINT_MS = 30_000;

export interface State {
  mode: Mode;
  lines: string[];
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
}

// Three one liners and two sentences, in a seeded order.
export function pickRunbook(seed: number): string[] {
  const rand = mulberry32(seed);
  const shell = shuffle(SHELL, rand).slice(0, 3);
  const prose = shuffle(PROSE, rand).slice(0, 2);
  return shuffle([...shell, ...prose], rand);
}

export function randomLines(rand: () => number = Math.random, count = LINES.length): string[] {
  return shuffle(LINES, rand).slice(0, count);
}

export function newGame(mode: Mode, lines: string[]): State {
  return { mode, lines, lineIdx: 0, typed: '', startedAt: null, endedAt: null, correct: 0, wrong: 0, charsDone: 0 };
}

export function currentLine(s: State): string {
  return s.lines[s.lineIdx] ?? '';
}

export function nextLine(s: State): string | null {
  return s.lines[s.lineIdx + 1] ?? null;
}

export function isOver(s: State): boolean {
  return s.endedAt !== null;
}

function advance(s: State, now: number): State {
  const line = currentLine(s);
  const lineIdx = s.lineIdx + 1;
  const charsDone = s.charsDone + line.length + 1;
  const over = s.mode === 'runbook' && lineIdx >= RUNBOOK_LINES;
  return { ...s, lineIdx, typed: '', charsDone, endedAt: over ? now : s.endedAt };
}

// One printable character.
export function typeChar(s: State, ch: string, now: number): State {
  if (isOver(s)) return s;
  const line = currentLine(s);
  if (!line || s.typed.length >= line.length) return s;
  const ok = line[s.typed.length] === ch;
  const typed = s.typed + ch;
  const next: State = {
    ...s,
    typed,
    startedAt: s.startedAt ?? now,
    correct: s.correct + (ok ? 1 : 0),
    wrong: s.wrong + (ok ? 0 : 1),
  };
  return typed === line ? advance(next, now) : next;
}

export function backspace(s: State): State {
  if (isOver(s) || s.typed.length === 0) return s;
  return { ...s, typed: s.typed.slice(0, -1) };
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
  for (let i = s.typed.length; i > common; i--) next = backspace(next);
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

export function shareLine(s: State, now: number): string {
  const w = wpm(s, now);
  const a = accuracy(s);
  if (s.mode === 'runbook') {
    return `Runbook: ${w} wpm, ${a}% accuracy, recovered in ${fmtSeconds(elapsedMs(s, now))}, sagarbudhathoki.com/play/type`;
  }
  return `Runbook, 30 seconds: ${w} wpm, ${a}% accuracy, ${linesDone(s)} lines, sagarbudhathoki.com/play/type`;
}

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
