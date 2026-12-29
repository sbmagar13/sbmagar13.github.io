// Status: eight situations a day, four codes each. Pure functions only; the
// component holds state and draws.

import { SITE, blockFor, challengeUrl, dayLabelFor, mulberry32, shuffle } from '@/components/Play/lib';
import { CODES, SITUATIONS, type Code } from './content';

export const ROUNDS = 8;
export const OPTIONS = 4;
export const SLUG = 'status';

export interface Question {
  prompt: string;
  // The right code.
  answer: number;
  // Four codes in display order, the answer among them.
  options: number[];
}

// What a finished daily leaves behind. Picks are the codes chosen, in
// question order, so the share grid can be rebuilt from them.
export interface Result {
  score: number;
  picks: number[];
}

export interface Challenge {
  day: number;
  score: number;
}

const BY_CODE = new Map(CODES.map((c) => [c.code, c]));

export function codeInfo(code: number): Code {
  const c = BY_CODE.get(code);
  if (!c) throw new Error(`unknown status code ${code}`);
  return c;
}

export function classOf(code: number): number {
  return Math.floor(code / 100);
}

// "301 Moved Permanently"
export function codeTitle(code: number): string {
  return `${code} ${codeInfo(code).name}`;
}

// Three wrong codes for a question. Same class first (a 4xx question gets
// 4xx distractors), the rest from elsewhere when the class is too small.
export function distractors(answer: number, rand: () => number, n = OPTIONS - 1): number[] {
  const same = CODES.filter((c) => c.code !== answer && classOf(c.code) === classOf(answer)).map((c) => c.code);
  const other = CODES.filter((c) => classOf(c.code) !== classOf(answer)).map((c) => c.code);
  const picked = shuffle(same, rand).slice(0, n);
  if (picked.length < n) picked.push(...shuffle(other, rand).slice(0, n - picked.length));
  return picked;
}

// Eight situations with eight distinct codes, each with its options shuffled.
export function pickQuestions(rand: () => number, rounds = ROUNDS): Question[] {
  const used = new Set<number>();
  const out: Question[] = [];
  for (const s of shuffle(SITUATIONS, rand)) {
    if (used.has(s.code)) continue;
    used.add(s.code);
    const options = shuffle([s.code, ...distractors(s.code, rand)], rand);
    out.push({ prompt: s.prompt, answer: s.code, options });
    if (out.length === rounds) break;
  }
  return out;
}

export function dailyQuestions(seed: number): Question[] {
  return pickQuestions(mulberry32(seed));
}

export function isRight(questions: Question[], picks: number[], i: number): boolean {
  return i < picks.length && picks[i] === questions[i]?.answer;
}

export function score(questions: Question[], picks: number[]): number {
  return picks.reduce((n, _, i) => n + (isRight(questions, picks, i) ? 1 : 0), 0);
}

// One block per question: full for right, none for wrong.
export function blocks(questions: Question[], picks: number[]): string {
  return picks.map((_, i) => blockFor(isRight(questions, picks, i) ? 1 : 0)).join('');
}

export function resultTitle(n: number): string {
  return `${n} out of ${ROUNDS}`;
}

export function quip(n: number): string {
  if (n >= ROUNDS) return 'Eight out of eight. You knew 418, and you are not ashamed.';
  if (n >= 6) return 'Nearly all of them. The ones you missed are the ones everyone misses.';
  if (n >= 4) return 'Half. Which is what most APIs return correctly anyway.';
  return 'The internet is mostly 200 and 404. You will be fine.';
}

// The first line of the share card, then the url.
export function shareLine(label: string, questions: Question[], picks: number[]): string {
  return `Status, ${label}: ${blocks(questions, picks)} ${score(questions, picks)}/${ROUNDS}`;
}

export function shareCard(label: string, questions: Question[], picks: number[]): string {
  return `${shareLine(label, questions, picks)}\n${SITE}/play/${SLUG}/`;
}

// --- challenge links ------------------------------------------------------

// Honour a challenge only for a day that exists and is recent.
export function challengeValid(c: Challenge | null, today: number): c is Challenge {
  return c !== null && c.day <= today && today - c.day <= 60 && c.score >= 0 && c.score <= ROUNDS;
}

export function challengeText(day: number, today: number, n: number): string {
  const when = day === today ? 'today’s Status' : `Status from ${dayLabelFor(day)}`;
  return `Bet you cannot beat ${n} out of ${ROUNDS} on ${when}. ${challengeUrl(SLUG, { c: `${day}.${n}` })}`;
}

export function challengeBanner(c: Challenge, today: number): string {
  const when = c.day === today ? 'today’s questions' : `the questions from ${dayLabelFor(c.day)}`;
  return `Someone scored ${c.score} out of ${ROUNDS} on ${when}. Beat it.`;
}

export function versus(you: number, them: number): string {
  const call = you > them ? 'You win.' : you < them ? 'They win.' : 'A tie.';
  return `You ${you}, them ${them}. ${call}`;
}

// What the live region says after a pick.
export function verdictText(right: boolean, answer: number): string {
  const title = codeTitle(answer);
  return right ? `Right. ${title}. ${codeInfo(answer).line}` : `Not that one. The answer is ${title}. ${codeInfo(answer).line}`;
}
