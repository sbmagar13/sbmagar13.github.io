// Level definitions for the /vim dojo. Every level is solvable with keys the
// engine implements (see engine.ts header). `par` is the golf target in
// keystrokes and MUST equal parSolution.length — the unit tests enforce it.

export interface VimLevel {
  id: string;
  title: string;
  instruction: string;
  keys: string; // the keys this level teaches / allows (shown to the player)
  lines: string[];
  start?: { row: number; col: number };
  goalLines?: string[];
  goalCursor?: { row: number; col: number };
  par: number;
  hint: string;
  lesson: string; // the one-sentence takeaway shown on completion
  parSolution: string[]; // exact key sequence that finishes at par
}

export const LEVELS: VimLevel[] = [
  {
    id: 'motion-hjkl',
    title: 'Walk before you run',
    instruction: 'Move the cursor onto the X. No arrow keys in this dojo.',
    keys: 'h j k l',
    lines: [
      'start here, then head',
      'down and to the right.',
      '',
      '        find the X below',
      '                 X',
    ],
    goalCursor: { row: 4, col: 17 },
    par: 21,
    hint: 'j goes down, l goes right. Press deliberately; feel the grid.',
    lesson:
      'Home row is home. And a secret for later: counts. 4j17l does this whole level in 5 keys.',
    parSolution: ['j', 'j', 'j', 'j', ...Array(17).fill('l')],
  },
  {
    id: 'motion-words',
    title: 'Think in words',
    instruction: 'Put the cursor on the first letter of "lazy".',
    keys: 'w b e',
    lines: ['the quick brown fox jumps over the lazy dog'],
    goalCursor: { row: 0, col: 35 },
    par: 7,
    hint: 'w jumps a word forward. Overshot? b goes back.',
    lesson:
      'Stop seeing characters, start seeing words. w/b/e are how Vim thinks about prose and code alike.',
    parSolution: ['w', 'w', 'w', 'w', 'w', 'w', 'w'],
  },
  {
    id: 'motion-teleport',
    title: 'Teleport',
    instruction: 'Get to the LAST character of the LAST line.',
    keys: '0 $ gg G',
    lines: [
      'first line',
      'the middle is quiet',
      'nothing happens here',
      'or here',
      'the treasure is at the end?',
    ],
    goalCursor: { row: 4, col: 26 },
    par: 2,
    hint: 'G jumps to the last line. $ jumps to the end of it.',
    lesson:
      'Big jumps first, small moves second. G$, gg0 — two keys put you anywhere a scrollbar would.',
    parSolution: ['G', '$'],
  },
  {
    id: 'edit-x',
    title: 'Surgical strike',
    instruction: 'Fix the typo: "buug" should be "bug".',
    keys: 'x + everything so far',
    lines: ['the buug is here'],
    goalLines: ['the bug is here'],
    par: 4,
    hint: 'w to the word, l to the extra u, x deletes the character under the cursor.',
    lesson:
      'x is the smallest verb: delete what is under the cursor. Motions aim, x fires.',
    parSolution: ['w', 'l', 'l', 'x'],
  },
  {
    id: 'edit-daw',
    title: 'Delete a word, properly',
    instruction: 'One "extra" is extra. Delete it, spacing intact.',
    keys: 'd + iw/aw',
    lines: ['delete the extra extra word'],
    goalLines: ['delete the extra word'],
    par: 6,
    hint: 'daw deletes "a word": the word AND its trailing space. Cursor can be anywhere in it.',
    lesson:
      'Your first sentence: d (verb) + aw (noun) = delete a word. The cursor can be ANYWHERE inside the word.',
    parSolution: ['w', 'w', 'w', 'd', 'a', 'w'],
  },
  {
    id: 'edit-ciq',
    title: 'Change inside quotes',
    instruction: 'Make the value say right instead of wrong.',
    keys: 'c + i" · Esc',
    lines: ['name = "wrong"'],
    goalLines: ['name = "right"'],
    par: 9,
    hint: 'ci" from ANYWHERE on the line — vim finds the quotes for you. Type the new value, then Esc.',
    lesson:
      'ci" works from anywhere on the line. Vim finds the quotes so your eyes never have to.',
    parSolution: ['c', 'i', '"', 'r', 'i', 'g', 'h', 't', 'Escape'],
  },
  {
    id: 'edit-cib',
    title: 'Change inside parens',
    instruction: 'The function should receive newArg.',
    keys: 'c + i( · Esc',
    lines: ['call(oldArg)'],
    goalLines: ['call(newArg)'],
    par: 11,
    hint: 'Get anywhere onto/inside the parens (w gets you to them), then ci( and type.',
    lesson:
      'Same grammar, different noun: i( is "inside parens". Learn one text object and you know them all.',
    parSolution: ['w', 'c', 'i', '(', 'n', 'e', 'w', 'A', 'r', 'g', 'Escape'],
  },
  {
    id: 'edit-count-dd',
    title: 'Counts are adverbs',
    instruction: 'Delete the three junk lines. In one command.',
    keys: 'dd + counts',
    lines: ['keep one', 'junk a', 'junk b', 'junk c', 'keep two'],
    goalLines: ['keep one', 'keep two'],
    par: 4,
    hint: 'j down once, then 3dd: "delete, three lines".',
    lesson:
      'Numbers are adverbs: 3dd is "delete, three times". You say it the way you would say "knock twice".',
    parSolution: ['j', '3', 'd', 'd'],
  },
  {
    id: 'edit-dot',
    title: 'The rubber stamp',
    instruction: 'Rename every foo to bar. The dot repeats your last change.',
    keys: 'ciw · . · j',
    lines: ['foo = 1', 'foo = 2', 'foo = 3'],
    goalLines: ['bar = 1', 'bar = 2', 'bar = 3'],
    par: 11,
    hint: 'ciw bar Esc once. Then j . and again j . — find, stamp, find, stamp.',
    lesson:
      'The dot command replays your whole last change with one key. Stop performing edits; start stamping them.',
    parSolution: ['c', 'i', 'w', 'b', 'a', 'r', 'Escape', 'j', '.', 'j', '.'],
  },
  {
    id: 'golf-config',
    title: 'Golf: fix the config',
    instruction: 'Three fixes: replicas 3, fix "latst", drop the debug line. Par is tight.',
    keys: 'everything · r · f',
    lines: ['replicas: 1', 'image: "nginx:latst"', 'debug: true'],
    goalLines: ['replicas: 3', 'image: "nginx:latest"'],
    par: 12,
    hint: '$r3 fixes the count. On line 2, fs finds the s, then insert the missing e. G dd drops the last line.',
    lesson:
      'Real editing is combos: $r3, fs, ie, Gdd. Every trick you just learned, chained. This is the whole game.',
    parSolution: ['$', 'r', '3', 'j', 'f', 's', 'i', 'e', 'Escape', 'G', 'd', 'd'],
  },
];

// Free-play buffer: no goal, translator on, all keys welcome.
export const PLAYGROUND: Omit<VimLevel, 'par' | 'parSolution'> = {
  id: 'playground',
  title: 'Playground',
  instruction:
    'No goal, no score. Break things. Watch the translator narrate every command you make.',
  keys: 'everything the dojo knows',
  lines: [
    '# playground — edit me',
    '',
    'const answer = "change me with ci\\""',
    'function rename_me(keep_this) {',
    '  return keep_this + 42',
    '}',
    '',
    'delete this whole line with dd',
    'or delete three lines with 3dd',
    'the quick brown fox jumps over the lazy dog',
  ],
  hint: 'Try: daw · ci" · 3dd · . · u — and watch the narration line.',
  lesson: '',
};

// Daily golf hole: one small challenge, rotated by date. Come back tomorrow.
export interface DailyHole {
  id: string;
  title: string;
  instruction: string;
  lines: string[];
  goalLines: string[];
  par: number;
  parSolution: string[];
  hint: string;
}

export const DAILY_HOLES: DailyHole[] = [
  {
    id: 'daily-flip-bool',
    title: 'Flip the boolean',
    instruction: 'Production says this should be true.',
    lines: ['enabled: false'],
    goalLines: ['enabled: true'],
    par: 9,
    parSolution: ['$', 'c', 'i', 'w', 't', 'r', 'u', 'e', 'Escape'],
    hint: '$ lands you on the word. ciw changes it.',
  },
  {
    id: 'daily-kill-log',
    title: 'Kill the debug log',
    instruction: 'That console.log should never have shipped.',
    lines: ['const a = compute();', 'console.log("debug", a);', 'return a;'],
    goalLines: ['const a = compute();', 'return a;'],
    par: 3,
    parSolution: ['j', 'd', 'd'],
    hint: 'One line down, one line gone.',
  },
  {
    id: 'daily-rename-fn',
    title: 'Rename the function',
    instruction: 'oldName is the wrong name. newName is the right one.',
    lines: ['function oldName() {'],
    goalLines: ['function newName() {'],
    par: 11,
    parSolution: ['w', 'c', 'w', 'n', 'e', 'w', 'N', 'a', 'm', 'e', 'Escape'],
    hint: 'w to the name, cw to change it (and meet the cw≡ce quirk).',
  },
  {
    id: 'daily-dedupe',
    title: 'Dedupe the word',
    instruction: 'One "the" too many.',
    lines: ['the the end'],
    goalLines: ['the end'],
    par: 3,
    parSolution: ['d', 'a', 'w'],
    hint: 'You are already standing on it.',
  },
  {
    id: 'daily-fix-typo',
    title: 'One letter short',
    instruction: 'wrld is missing something.',
    lines: ["say('hello wrld')"],
    goalLines: ["say('hello world')"],
    par: 5,
    parSolution: ['f', 'w', 'a', 'o', 'Escape'],
    hint: 'fw finds the w. a appends after it.',
  },
];

export function dailyHoleFor(date: Date): { hole: DailyHole; dateKey: string } {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000);
  const hole = DAILY_HOLES[dayOfYear % DAILY_HOLES.length];
  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
  return { hole, dateKey };
}

// Rank names for the share card, by ⛳ count once all 10 levels are done.
export function rankFor(completed: number, pars: number): string {
  if (completed < LEVELS.length) return `wandering (${completed}/${LEVELS.length})`;
  if (pars >= 10) return 'Golf Pro — go touch grass';
  if (pars >= 8) return 'Motion Master';
  if (pars >= 4) return 'Text Surgeon';
  return ':wq apprentice';
}
