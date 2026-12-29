'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createState, processKey, type VimState } from '@/lib/vim/engine';
import {
  LEVELS,
  PLAYGROUND,
  dailyHoleFor,
  rankFor,
  type DailyHole,
} from '@/lib/vim/levels';
import Buffer from './Buffer';
import Confetti from './Confetti';
import styles from './vim.module.css';

const STORAGE_KEY = 'vim-dojo-progress';
const SITE = 'https://sagarbudhathoki.com/vim';

type Progress = Record<string, number>; // id -> best keystrokes

type Entry =
  | { kind: 'level'; index: number }
  | { kind: 'daily' }
  | { kind: 'play' };

interface ActiveChallenge {
  id: string;
  title: string;
  instruction: string;
  keys: string;
  lines: string[];
  start?: { row: number; col: number };
  goalLines?: string[];
  goalCursor?: { row: number; col: number };
  par?: number;
  hint: string;
  lesson?: string;
  parSolution?: string[];
}

function loadProgress(): Progress {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveProgress(progress: Progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // private mode: progress just won't persist
  }
}

function isComplete(state: VimState, challenge: ActiveChallenge): boolean {
  if (!challenge.goalLines && !challenge.goalCursor) return false;
  if (challenge.goalLines) {
    if (state.mode !== 'normal') return false;
    if (state.lines.join('\n') !== challenge.goalLines.join('\n')) return false;
  }
  if (challenge.goalCursor) {
    if (state.row !== challenge.goalCursor.row || state.col !== challenge.goalCursor.col)
      return false;
  }
  return true;
}

function freshState(challenge: ActiveChallenge): VimState {
  return createState(challenge.lines, challenge.start?.row ?? 0, challenge.start?.col ?? 0);
}

const CHEATSHEET: { group: string; rows: [string, string][] }[] = [
  {
    group: 'Verbs (operators)',
    rows: [
      ['d', 'delete'],
      ['c', 'change (delete, then insert)'],
    ],
  },
  {
    group: 'Nouns (text objects)',
    rows: [
      ['iw / aw', 'inner word / a word (+space)'],
      ['i" / a"', 'inside / around quotes'],
      ['i( i{ i[', 'inside parens, braces, brackets'],
    ],
  },
  {
    group: 'Motions',
    rows: [
      ['h j k l', 'left, down, up, right'],
      ['w b e', 'word forward / back / end'],
      ['0 $', 'start / end of line'],
      ['gg G', 'first / last line'],
      ['f{c} t{c}', 'find char / till before char'],
    ],
  },
  {
    group: 'Adverbs and multipliers',
    rows: [
      ['3w 3dd', 'counts: do it N times'],
      ['.', 'repeat the last change'],
      ['u', 'undo'],
    ],
  },
  {
    group: 'Small verbs and insert',
    rows: [
      ['x', 'delete char under cursor'],
      ['r{c}', 'replace char'],
      ['i a I A', 'insert: before, after, line start, line end'],
      ['o O', 'open line below / above'],
      ['D C', 'delete / change to end of line'],
      ['Esc', 'back to NORMAL'],
    ],
  },
];

// House button styles. Plain hairline buttons; the primary one is inked in.
const BTN =
  'border border-rule px-3 py-1.5 font-mono text-sm text-ink-2 transition-colors hover:border-ink hover:text-ink';
const BTN_PRIMARY =
  'border border-ink px-3 py-1.5 font-mono text-sm text-ink transition-colors hover:bg-land';
const LINKISH =
  'text-ink underline underline-offset-[3px] decoration-rule transition-colors hover:decoration-signal';
const KBD = 'border border-rule bg-land px-1.5 py-0.5 font-mono text-ink';

// Best score for a row: the number in mono, inked in signal when it made par.
function BestScore({ best, par }: { best: number | undefined; par: number }) {
  if (best === undefined) return null;
  const atPar = best <= par;
  return (
    <span
      className={`font-mono text-sm tabular-nums ${atPar ? 'text-signal' : 'text-ink-3'}`}
      title={atPar ? `${best} keys, at par` : `${best} keys, par ${par}`}
    >
      {best}
      <span className="sr-only">{atPar ? ' keys, at par' : ' keys'}</span>
    </span>
  );
}

export default function VimDojo() {
  const [entry, setEntry] = useState<Entry>({ kind: 'level', index: 0 });
  const [daily, setDaily] = useState<{ hole: DailyHole; dateKey: string } | null>(null);
  const [state, setState] = useState<VimState>(() => freshState(LEVELS[0]));
  const [done, setDone] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [revealPar, setRevealPar] = useState(false);
  const [cheatOpen, setCheatOpen] = useState(false);
  const [keyLog, setKeyLog] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress>({});
  const [confettiNonce, setConfettiNonce] = useState(0);
  const [flashRows, setFlashRows] = useState<ReadonlySet<number>>(new Set());
  const [copied, setCopied] = useState(false);
  const bufferRef = useRef<HTMLDivElement>(null);
  const prevLinesRef = useRef<string[]>(LEVELS[0].lines);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setProgress(loadProgress());
    setDaily(dailyHoleFor(new Date()));
  }, []);

  const challenge: ActiveChallenge = useMemo(() => {
    if (entry.kind === 'level') return LEVELS[entry.index];
    if (entry.kind === 'play') return PLAYGROUND as ActiveChallenge;
    if (daily) {
      return { ...daily.hole, keys: 'everything', lesson: 'Come back tomorrow for a new hole.' };
    }
    return LEVELS[0];
  }, [entry, daily]);

  const progressId =
    entry.kind === 'daily' && daily ? `daily:${daily.dateKey}` : challenge.id;

  const load = useCallback(
    (nextEntry: Entry) => {
      setEntry(nextEntry);
      const target: ActiveChallenge =
        nextEntry.kind === 'level'
          ? LEVELS[nextEntry.index]
          : nextEntry.kind === 'play'
            ? (PLAYGROUND as ActiveChallenge)
            : daily
              ? { ...daily.hole, keys: 'everything' }
              : LEVELS[0];
      const fresh = freshState(target);
      prevLinesRef.current = fresh.lines;
      setState(fresh);
      setDone(false);
      setShowHint(false);
      setRevealPar(false);
      setKeyLog([]);
      setFlashRows(new Set());
      setTimeout(() => bufferRef.current?.focus(), 0);
    },
    [daily]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key =
        event.key === 'Escape' || event.key === 'Backspace' || event.key === 'Enter'
          ? event.key
          : event.key.length === 1
            ? event.key
            : null;
      if (!key) return;
      event.preventDefault();
      if (done) return;

      setState((prev) => {
        const next = processKey(prev, key);

        // flash rows whose content changed
        const before = prevLinesRef.current;
        const changed = new Set<number>();
        for (let i = 0; i < next.lines.length; i++) {
          if (next.lines[i] !== before[i]) changed.add(i);
        }
        if (next.lines.length < before.length) changed.add(Math.min(next.row, next.lines.length - 1));
        if (changed.size) {
          setFlashRows(changed);
          if (flashTimer.current) clearTimeout(flashTimer.current);
          flashTimer.current = setTimeout(() => setFlashRows(new Set()), 480);
        }
        prevLinesRef.current = next.lines;

        setKeyLog((log) => [
          ...log.slice(-24),
          key === 'Escape' ? '⎋' : key === 'Enter' ? '⏎' : key === 'Backspace' ? '⌫' : key,
        ]);

        if (isComplete(next, challenge)) {
          setDone(true);
          setConfettiNonce((n) => n + 1);
          setProgress((old) => {
            const best = old[progressId];
            const updated = {
              ...old,
              [progressId]: best === undefined ? next.keystrokes : Math.min(best, next.keystrokes),
            };
            saveProgress(updated);
            return updated;
          });
        }
        return next;
      });
    },
    [done, challenge, progressId]
  );

  const completedCount = useMemo(
    () => LEVELS.filter((l) => progress[l.id] !== undefined).length,
    [progress]
  );
  const parCount = useMemo(
    () => LEVELS.filter((l) => progress[l.id] !== undefined && progress[l.id] <= l.par).length,
    [progress]
  );
  const allDone = completedCount === LEVELS.length;
  const rank = rankFor(completedCount, parCount);

  const shareText = useMemo(() => {
    const row = LEVELS.map((l) =>
      progress[l.id] === undefined ? '·' : progress[l.id] <= l.par ? '⛳' : '✓'
    ).join('');
    const total = LEVELS.reduce((sum, l) => sum + (progress[l.id] ?? 0), 0);
    const parTotal = LEVELS.reduce((sum, l) => sum + l.par, 0);
    return `Vim Dojo: ${completedCount}/${LEVELS.length} cleared\n${row}  (${parCount} at par)\nkeys ${total}, par ${parTotal}\nrank: ${rank}\n${SITE}`;
  }, [progress, completedCount, parCount, rank]);

  const copyShare = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked: show the text, user copies by hand
      window.prompt('copy your result:', shareText);
    }
  }, [shareText]);

  const isPlayground = entry.kind === 'play';
  const rightStatus =
    isPlayground || !challenge.par
      ? `${state.keystrokes} keys, sandbox`
      : `${state.keystrokes} keys, par ${challenge.par}`;

  const dailyBest = daily ? progress[`daily:${daily.dateKey}`] : undefined;

  const rowBase =
    'grid w-full grid-cols-[2rem_1fr_auto] items-baseline gap-x-3 border-b border-rule py-2.5 text-left transition-colors';

  return (
    <div className="grid gap-10 lg:grid-cols-[15rem_1fr] lg:gap-14">
      {/* sidebar */}
      <aside className="order-2 lg:order-1">
        <p className="flex items-baseline justify-between text-sm text-ink-3">
          <span>Levels</span>
          <span>
            {completedCount} of {LEVELS.length} cleared
          </span>
        </p>
        <ol className="mt-2 border-t border-rule">
          {LEVELS.map((lvl, index) => {
            const best = progress[lvl.id];
            const current = entry.kind === 'level' && entry.index === index;
            return (
              <li key={lvl.id}>
                <button
                  onClick={() => load({ kind: 'level', index })}
                  aria-current={current ? 'true' : undefined}
                  className={`${rowBase} ${current ? 'text-ink' : 'text-ink-2 hover:text-ink'}`}
                >
                  <span className={`tabular-nums ${current ? 'text-signal' : 'text-ink-3'}`}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={`truncate ${current ? 'font-semibold' : ''}`}>{lvl.title}</span>
                  <BestScore best={best} par={lvl.par} />
                </button>
              </li>
            );
          })}
        </ol>

        <button
          onClick={() => load({ kind: 'play' })}
          aria-current={isPlayground ? 'true' : undefined}
          className={`${rowBase} ${isPlayground ? 'text-ink' : 'text-ink-2 hover:text-ink'}`}
        >
          <span aria-hidden />
          <span className={isPlayground ? 'font-semibold' : ''}>Playground</span>
          <span />
        </button>

        {/* daily hole */}
        <button
          onClick={() => daily && load({ kind: 'daily' })}
          disabled={!daily}
          data-testid="daily-hole"
          aria-current={entry.kind === 'daily' ? 'true' : undefined}
          className={`${rowBase} ${entry.kind === 'daily' ? 'text-ink' : 'text-ink-2 hover:text-ink'} disabled:text-ink-3`}
        >
          <span aria-hidden />
          <span className="min-w-0">
            <span className={entry.kind === 'daily' ? 'font-semibold' : ''}>Daily hole</span>
            {daily ? <span className="block truncate text-sm text-ink-3">{daily.hole.title}</span> : null}
          </span>
          {daily ? <BestScore best={dailyBest} par={daily.hole.par} /> : <span />}
        </button>

        {/* rank + share */}
        <div className="mt-6 text-sm text-ink-2">
          <p>
            Rank: <span className="text-ink">{rank}</span>
          </p>
          <p className="mt-1 text-ink-3">{parCount} at par</p>
          {allDone ? (
            <div className="mt-4" data-testid="share-card">
              <pre className="whitespace-pre-wrap border border-rule bg-land p-3 font-mono text-xs leading-relaxed text-ink">
                {shareText}
              </pre>
              <button onClick={copyShare} className={`${BTN_PRIMARY} mt-2 w-full`}>
                {copied ? 'Copied, go brag' : 'Copy result'}
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      {/* main area */}
      <section className="order-1 min-w-0 lg:order-2">
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-[1.25rem] font-semibold tracking-tight text-ink">
            {entry.kind === 'level' ? (
              <>
                <span className="mr-2 font-normal tabular-nums text-ink-3">
                  {String(entry.index + 1).padStart(2, '0')}
                </span>
                {challenge.title}
              </>
            ) : entry.kind === 'daily' ? (
              <>
                <span className="mr-2 font-normal text-ink-3">Daily hole</span>
                {challenge.title}
              </>
            ) : (
              'Playground'
            )}
          </h2>
          <span className="text-sm text-ink-3">
            Keys: <span className="font-mono text-ink-2">{challenge.keys}</span>
          </span>
        </header>
        <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-ink-2">{challenge.instruction}</p>

        <div
          ref={bufferRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          className={`${styles.frame} ${styles.focusable} mt-4 cursor-text`}
          aria-label="Vim buffer. Click to focus, then use Vim keys"
        >
          <Confetti nonce={confettiNonce} />
          <div className={styles.veil}>Click here, then speak Vim</div>
          <Buffer
            state={state}
            filename={
              entry.kind === 'level'
                ? `~/dojo/level-${String(entry.index + 1).padStart(2, '0')}.txt`
                : entry.kind === 'daily'
                  ? `~/dojo/daily/${daily?.dateKey ?? 'today'}.txt`
                  : '~/dojo/playground.txt'
            }
            rightStatus={rightStatus}
            targetCursor={!done ? challenge.goalCursor ?? null : null}
            flashRows={flashRows}
            narration={state.lastExecuted}
            narrationNonce={state.execNonce}
          />
        </div>

        {/* message + key ticker */}
        <div className="mt-2 flex min-h-6 items-center gap-3 text-xs">
          {state.message ? <span className="font-mono text-signal">{state.message}</span> : null}
          <span className="ml-auto flex flex-wrap justify-end gap-1">
            {keyLog.slice(-14).map((k, i) => (
              <kbd key={`${i}-${k}`} className={`${KBD} text-ink-2`}>
                {k === ' ' ? '␣' : k}
              </kbd>
            ))}
          </span>
        </div>

        {/* goal */}
        {challenge.goalLines && !done ? (
          <div className="mt-5">
            <p className="text-sm text-ink-3">Target buffer</p>
            <pre className="mt-2 overflow-x-auto border border-rule bg-land p-4 font-mono text-sm leading-6 text-ink">
              {challenge.goalLines.join('\n')}
            </pre>
          </div>
        ) : null}

        {/* controls */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button onClick={() => load(entry)} className={BTN}>
            :restart
          </button>
          <button onClick={() => setShowHint((v) => !v)} className={BTN} aria-pressed={showHint}>
            :hint
          </button>
          <button onClick={() => setCheatOpen(true)} className={BTN}>
            :keys
          </button>
          {entry.kind === 'level' && entry.index < LEVELS.length - 1 ? (
            <button onClick={() => load({ kind: 'level', index: entry.index + 1 })} className={BTN}>
              :next
            </button>
          ) : null}
        </div>

        {showHint ? (
          <p className="mt-4 max-w-[65ch] text-[0.9375rem] leading-relaxed text-ink-2">
            <span className="text-ink-3">Hint: </span>
            {challenge.hint}
          </p>
        ) : null}

        {/* completion */}
        {done ? (
          <div className="mt-6 max-w-[65ch] border-t border-rule pt-5">
            <p className="font-semibold text-ink">
              {entry.kind === 'daily' ? 'Daily hole sunk' : 'Level complete'},{' '}
              <span className="font-mono font-normal">{state.keystrokes}</span> keys
              {challenge.par !== undefined
                ? state.keystrokes <= challenge.par
                  ? ', at par. Clean.'
                  : `, par is ${challenge.par}.`
                : '.'}
            </p>
            {challenge.lesson ? (
              <p className="mt-2 text-base leading-relaxed text-ink-2">{challenge.lesson}</p>
            ) : null}
            {challenge.parSolution && state.keystrokes > (challenge.par ?? 0) ? (
              revealPar ? (
                <p className="mt-3 flex flex-wrap items-center gap-1 text-sm text-ink-2">
                  <span className="mr-1 text-ink-3">The par line</span>
                  {challenge.parSolution.map((k, i) => (
                    <kbd key={i} className={`${KBD} text-xs`}>
                      {k === 'Escape' ? '⎋' : k}
                    </kbd>
                  ))}
                </p>
              ) : (
                <button onClick={() => setRevealPar(true)} className={`${LINKISH} mt-3 text-sm`}>
                  Reveal the par line (or :restart and golf it yourself)
                </button>
              )
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button onClick={() => load(entry)} className={BTN}>
                :again
              </button>
              {entry.kind === 'level' && entry.index < LEVELS.length - 1 ? (
                <button
                  onClick={() => load({ kind: 'level', index: entry.index + 1 })}
                  className={BTN_PRIMARY}
                >
                  :next level
                </button>
              ) : entry.kind === 'daily' ? (
                <span className="text-sm text-ink-2">New hole tomorrow, same time, same dojo.</span>
              ) : allDone ? (
                <span className="text-sm text-ink-2">
                  Dojo cleared. Copy your result below the level list.
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* cheatsheet overlay */}
        {cheatOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-paper/80 p-4 sm:p-6"
            onClick={() => setCheatOpen(false)}
          >
            <div
              className="max-h-[85vh] w-full max-w-lg overflow-y-auto border border-rule bg-paper p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
              data-testid="cheatsheet"
              role="dialog"
              aria-label="The grammar: a Vim cheatsheet"
            >
              <div className="flex items-baseline justify-between">
                <h3 className="text-[1.125rem] font-semibold tracking-tight text-ink">The grammar</h3>
                <button
                  onClick={() => setCheatOpen(false)}
                  className="font-mono text-sm text-ink-2 transition-colors hover:text-ink"
                >
                  :q
                </button>
              </div>
              {CHEATSHEET.map(({ group, rows }) => (
                <div key={group} className="mt-5">
                  <p className="text-sm text-ink-3">{group}</p>
                  <table className="mt-1 w-full border-t border-rule text-sm">
                    <tbody className="divide-y divide-rule">
                      {rows.map(([keys, desc]) => (
                        <tr key={keys}>
                          <td className="w-28 py-1.5 pr-4 align-top font-mono text-ink">{keys}</td>
                          <td className="py-1.5 text-ink-2">{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
              <p className="mt-5 text-sm text-ink-3">
                Verb + noun = sentence. Count = adverb. That&apos;s the whole language.
              </p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
