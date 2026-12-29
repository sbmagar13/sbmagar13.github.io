// Bisect: a bug appeared somewhere in a range of commits. Commit 1 is known
// good, commit n is known bad, and every test of a commit says good, bad, or
// (for a few commits that do not build) nothing at all. Find the first bad
// commit in as few tests as you can. Pure functions only.
//
// The unknown range is (good, bad): every commit strictly between the last
// known good and the first known bad. Testing c moves one boundary to c. A
// skipped commit moves neither, but still counts. The search is over when
// bad - good === 1, and bad is the culprit.

import { BLOCKS, blockFor, clamp, mulberry32, SITE } from '@/components/Play/lib';

export const MIN_N = 120;
export const MAX_N = 400;

export interface Commit {
  n: number;
  hash: string;
  message: string;
}

export interface Range {
  // Commits 1..n. 1 is known good, n is known bad.
  n: number;
  // The first bad commit, in 2..n.
  culprit: number;
  // Tests a binary search needs over the n - 1 candidates.
  par: number;
  // commits[i] is commit i + 1.
  commits: Commit[];
  // Flavour for the end card.
  when: string;
  // Commits that do not build, sorted. Never 1, n, the culprit or the one
  // before it, so there is always a buildable commit left to test.
  skips: number[];
}

export type Verdict = 'good' | 'bad' | 'skip';

export interface Test {
  no: number;
  commit: number;
  hash: string;
  message: string;
  verdict: Verdict;
  // How well this test split the range it was made on: 1 at the midpoint,
  // close to 0 next to a boundary, 0 for a skip.
  split: number;
  // Commits still untested between the boundaries after this test.
  left: number;
}

export interface Search {
  good: number;
  bad: number;
  tests: Test[];
}

// Dry, realistic, and none of them look like they could break anything.
export const MESSAGES: string[] = [
  'Fix typo in README',
  'Bump deps',
  'WIP',
  'Revert revert',
  'Add logging',
  'Fix flaky test by deleting it',
  'Refactor, no functional change',
  'Minor change (Friday, 17:58)',
  'Update timezone handling',
  'Rename variable',
  'It works on my machine',
  'Remove console.log',
  'Add console.log',
  'Fix lint',
  'Fix lint, again',
  'Formatting',
  'Address review comments',
  'Address more review comments',
  'Merge branch main into feature/retry-logic',
  'Add retry with backoff',
  'Increase timeout to 30s',
  'Increase timeout to 60s',
  'Temporarily disable cache',
  'TODO: remove before merge',
  'Update snapshot tests',
  'Hotfix',
  'Hotfix for the hotfix',
  'Fix off by one',
  'Fix the other off by one',
  'Pin node version',
  'Unpin node version',
  'Add feature flag',
  'Remove feature flag (unused)',
  'Make the linter happy',
  'Update CHANGELOG',
  'Fix build',
  'Fix build for real this time',
  'Add null check',
  'Handle edge case',
  'Handle the edge case of the edge case',
  'Extract helper',
  'Inline helper',
  'Small cleanup',
  'Tidy',
  'Copy edits',
  'Fix date parsing',
  'Migrate config to yaml',
  'Migrate config back to json',
  'Squash me',
  'Oops',
  'Final',
  'Final final',
  'Add tests',
  'Skip failing test, will fix later',
  'Upgrade to v2 client',
  'Use the new api',
  'Remove dead code',
  'Restore dead code (it was not dead)',
  'Update docs',
  'Bump version',
  'Use UTC everywhere',
  'Cache DNS lookups',
  'Add health check endpoint',
  'Quiet a warning',
  'Fix memory leak (maybe)',
  'Improve error message',
  'Retry on 503',
  'Do not retry on 503',
  'Ship it',
  'Trust me',
  'Add comment explaining the comment',
  'Delete .DS_Store',
  'Delete .DS_Store again',
  'Lower log level to debug',
  'Raise log level to warn',
  'Rename master to main',
  'Fix CI',
  'Fix CI (for real)',
  'Update copyright year',
  'Patch bump',
];

// What the culprit says it did. The thing that broke production is always a
// one line nothing.
export const CULPRITS: string[] = [
  'Bump dependency, no functional change',
  'Remove unused import',
  'Fix typo in config',
  'Update timezone handling, trivial',
  'Rename a variable',
  'Whitespace',
  'Update README',
  'Reorder imports',
  'Fix indentation',
  'Clean up comments',
  'Tweak default timeout',
  'Minor',
];

const AGO = ['two days ago', 'three days ago', 'four days ago', 'five days ago', 'last Friday'];

function pickOne<T>(list: T[], rand: () => number): T {
  return list[Math.floor(rand() * list.length)];
}

function hash7(rand: () => number): string {
  let h = '';
  for (let i = 0; i < 7; i++) h += Math.floor(rand() * 16).toString(16);
  return h;
}

export function par(n: number): number {
  return Math.ceil(Math.log2(n - 1));
}

// A range from a PRNG. n is never a power of two, so par is 7, 8 or 9.
export function makeRange(rand: () => number): Range {
  let n = MIN_N + Math.floor(rand() * (MAX_N - MIN_N + 1));
  if ((n & (n - 1)) === 0) n += 1;
  const culprit = 2 + Math.floor(rand() * (n - 1));
  const commits: Commit[] = [];
  for (let i = 1; i <= n; i++) {
    const message = i === culprit ? pickOne(CULPRITS, rand) : pickOne(MESSAGES, rand);
    commits.push({ n: i, hash: hash7(rand), message });
  }
  const ago = pickOne(AGO, rand);
  const hh = 9 + Math.floor(rand() * 10);
  const mm = Math.floor(rand() * 60);
  const when = `${ago}, ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  // The skips are drawn last so ranges from before they existed keep their
  // culprit and commits.
  const skips: number[] = [];
  const count = Math.floor(rand() * 4);
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < 8; tries++) {
      const c = 2 + Math.floor(rand() * (n - 2));
      if (c === culprit || c === culprit - 1 || skips.includes(c)) continue;
      skips.push(c);
      break;
    }
  }
  skips.sort((a, b) => a - b);
  return { n, culprit, par: par(n), commits, when, skips };
}

export function rangeFromSeed(seed: number): Range {
  return makeRange(mulberry32(seed));
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 4294967296);
}

export function start(range: Range): Search {
  return { good: 1, bad: range.n, tests: [] };
}

// The search already over, for a stored day whose moves were not kept.
export function collapsed(range: Range): Search {
  return { good: range.culprit - 1, bad: range.culprit, tests: [] };
}

// Untested commits strictly between the boundaries.
export function left(s: Search): number {
  return Math.max(0, s.bad - s.good - 1);
}

export function isDone(s: Search): boolean {
  return s.bad - s.good <= 1;
}

// The first and last commit still worth testing.
export function lo(s: Search): number {
  return s.good + 1;
}

export function hi(s: Search): number {
  return s.bad - 1;
}

export function clampPick(s: Search, c: number): number {
  return clamp(Math.round(c), lo(s), Math.max(lo(s), hi(s)));
}

// How well c splits the candidates good+1..bad: 1 for a midpoint pick (either
// of the two middle commits when the count is odd), near 0 beside a boundary.
export function splitScore(good: number, bad: number, c: number): number {
  const range = bad - good;
  if (range <= 2) return 1;
  const mid = (good + bad) / 2;
  const dev = Math.max(0, Math.abs(c - mid) - (range % 2 === 1 ? 0.5 : 0));
  return clamp(1 - dev / (range / 2), 0, 1);
}

export function isSkip(range: Range, c: number): boolean {
  return range.skips.includes(c);
}

export function verdictFor(range: Range, c: number): Verdict {
  if (isSkip(range, c)) return 'skip';
  return c >= range.culprit ? 'bad' : 'good';
}

// Run a test on commit c. Commits outside the unknown range are ignored. A
// commit that does not build is logged as a skip and moves neither boundary.
export function test(range: Range, s: Search, c: number): Search {
  if (isDone(s) || c <= s.good || c >= s.bad) return s;
  const verdict = verdictFor(range, c);
  const commit = range.commits[c - 1];
  const good = verdict === 'good' ? c : s.good;
  const bad = verdict === 'bad' ? c : s.bad;
  const t: Test = {
    no: s.tests.length + 1,
    commit: c,
    hash: commit.hash,
    message: commit.message,
    verdict,
    split: verdict === 'skip' ? 0 : splitScore(s.good, s.bad, c),
    left: Math.max(0, bad - good - 1),
  };
  return { good, bad, tests: [...s.tests, t] };
}

export function replay(range: Range, picks: number[]): Search {
  return picks.reduce((s, c) => test(range, s, c), start(range));
}

// The pick a textbook binary search makes next: the middle candidate (the
// lower one when there are two), or the nearest one that builds.
export function idealPick(range: Range, s: Search): number {
  const a = lo(s);
  const b = hi(s);
  const mid = Math.floor((a + b) / 2);
  if (!isSkip(range, mid)) return mid;
  for (let d = 1; d <= b - a; d++) {
    if (mid + d <= b && !isSkip(range, mid + d)) return mid + d;
    if (mid - d >= a && !isSkip(range, mid - d)) return mid - d;
  }
  return mid;
}

// Every pick of that search, start to finish.
export function ideal(range: Range): number[] {
  const picks: number[] = [];
  let s = start(range);
  while (!isDone(s) && picks.length < 64) {
    const c = idealPick(range, s);
    const next = test(range, s, c);
    if (next === s) break;
    picks.push(c);
    s = next;
  }
  return picks;
}

// Git's progress line after a verdict, for `left` commits still untested
// between the boundaries. Steps is the worst case for a binary search over
// them and the boundary.
export function statusLine(left: number): string {
  const steps = left <= 0 ? 0 : Math.ceil(Math.log2(left + 1));
  const revs = `${left} revision${left === 1 ? '' : 's'}`;
  return `Bisecting: ${revs} left to test after this (roughly ${steps} step${steps === 1 ? '' : 's'})`;
}

// What git prints once the range is down to one commit.
export function firstBadLine(range: Range): string {
  return `${range.commits[range.culprit - 1].hash} is the first bad commit`;
}

// One block per test, by how well it split the range. A skip split nothing.
export function grid(s: Search): string {
  return s.tests.map((t) => (t.verdict === 'skip' ? BLOCKS.none : blockFor(t.split))).join('');
}

// Where a key moves the pick. null means no pick yet.
export function moveKey(s: Search, pick: number | null, key: string, shift: boolean): number | null {
  const step = shift ? 10 : 1;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return clampPick(s, pick === null ? lo(s) : pick + step);
    case 'ArrowLeft':
    case 'ArrowDown':
      return clampPick(s, pick === null ? hi(s) : pick - step);
    case 'PageUp':
      return clampPick(s, (pick ?? lo(s)) + 50);
    case 'PageDown':
      return clampPick(s, (pick ?? hi(s)) - 50);
    case 'Home':
      return lo(s);
    case 'End':
      return hi(s);
    default:
      return pick;
  }
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function titleLine(tests: number, parValue: number): string {
  return `Found it in ${plural(tests, 'test')}, par ${parValue}`;
}

export function culpritLine(range: Range): string {
  const c = range.commits[range.culprit - 1];
  return `Commit ${c.n}, ${c.hash}: "${c.message}". Author: you, ${range.when}.`;
}

export const DIFFSTAT = ' 1 file changed, 1 insertion(+), 1 deletion(-)';

export function quip(tests: number, parValue: number): string {
  const over = tests - parValue;
  if (over <= 0) return 'Textbook. Somewhere a senior engineer nodded once.';
  if (over <= 2) return 'Close. Binary search forgives one hunch.';
  return 'You found it the way most people do: eventually.';
}

// "Bisect, 29 Dec 2026: ██▓█░███ 8 tests, par 8 (312 commits)"
export function shareLine(label: string, s: Search, range: Range): string {
  return `Bisect, ${label}: ${grid(s)} ${plural(s.tests.length, 'test')}, par ${range.par} (${range.n} commits)\n${SITE}/play/bisect/`;
}

// Lower is better.
export function versusLine(you: number, them: number): string {
  const call = you < them ? 'You win.' : you > them ? 'They win.' : 'A tie.';
  return `You ${you}, them ${them}. ${call}`;
}

// A log entry as plain text, for screen readers and tests: the command the
// player effectively ran, then the commit it was run on.
export function logLine(t: Test): string {
  const what = `${t.hash} "${t.message}"`;
  if (t.verdict === 'skip') return `git bisect skip: commit ${t.commit} does not build, ${what}`;
  return `git bisect ${t.verdict}: commit ${t.commit} ${what}`;
}

// Positions along a track of `width` px holding n commits.
export function xLeft(c: number, n: number, width: number): number {
  return ((c - 1) / n) * width;
}

export function xCentre(c: number, n: number, width: number): number {
  return ((c - 0.5) / n) * width;
}

export function commitAt(x: number, n: number, width: number): number {
  if (width <= 0) return 1;
  return clamp(Math.floor((x / width) * n) + 1, 1, n);
}

// Lay the two boundary labels out under the track so they hug their edges
// but never overlap each other or leave the track. Returns left offsets.
export function placeLabels(
  width: number,
  xGood: number,
  xBad: number,
  wGood: number,
  wBad: number,
  gap: number,
): { good: number; bad: number } {
  if (width <= 0) return { good: 0, bad: 0 };
  let good = clamp(xGood - wGood - gap / 2, 0, Math.max(0, width - wGood));
  let bad = clamp(xBad + gap / 2, 0, Math.max(0, width - wBad));
  if (bad < good + wGood + gap) {
    bad = Math.min(Math.max(0, width - wBad), good + wGood + gap);
    if (bad < good + wGood + gap) good = Math.max(0, bad - gap - wGood);
  }
  return { good, bad };
}
