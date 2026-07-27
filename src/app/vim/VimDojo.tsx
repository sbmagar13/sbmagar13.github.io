'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createState, processKey, type VimState } from '@/lib/vim/engine';
import {
  LEVELS,
  PLAYGROUND,
  dailyHoleFor,
  rankFor,
  type VimLevel,
  type DailyHole,
} from '@/lib/vim/levels';
import Buffer from './Buffer';
import Confetti from './Confetti';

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
    // private mode — progress just won't persist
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
    group: 'verbs (operators)',
    rows: [
      ['d', 'delete'],
      ['c', 'change (delete, then insert)'],
    ],
  },
  {
    group: 'nouns (text objects)',
    rows: [
      ['iw / aw', 'inner word / a word (+space)'],
      ['i" / a"', 'inside / around quotes'],
      ['i( i{ i[', 'inside parens, braces, brackets'],
    ],
  },
  {
    group: 'motions',
    rows: [
      ['h j k l', 'left, down, up, right'],
      ['w b e', 'word forward / back / end'],
      ['0 $', 'start / end of line'],
      ['gg G', 'first / last line'],
      ['f{c} t{c}', 'find char / till before char'],
    ],
  },
  {
    group: 'adverbs & multipliers',
    rows: [
      ['3w 3dd', 'counts: do it N times'],
      ['.', 'repeat the last change'],
      ['u', 'undo'],
    ],
  },
  {
    group: 'small verbs & insert',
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
    return `Vim Dojo — ${completedCount}/${LEVELS.length} cleared\n${row}  (${parCount} at par)\nkeys ${total} · par ${parTotal}\nrank: ${rank}\n${SITE}`;
  }, [progress, completedCount, parCount, rank]);

  const copyShare = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked — show the text, user copies by hand
      window.prompt('copy your result:', shareText);
    }
  }, [shareText]);

  const isPlayground = entry.kind === 'play';
  const rightStatus =
    isPlayground || !challenge.par
      ? `${state.keystrokes} keys · sandbox`
      : `${state.keystrokes} keys · par ${challenge.par}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
      {/* sidebar */}
      <aside className="order-2 lg:order-1">
        {/* daily hole */}
        <button
          onClick={() => daily && load({ kind: 'daily' })}
          disabled={!daily}
          data-testid="daily-hole"
          className={`flex w-full items-baseline gap-2 rounded border px-3 py-2 text-left font-mono text-sm transition-colors ${
            entry.kind === 'daily'
              ? 'border-amber-300/50 bg-slate-800/80 text-amber-200'
              : 'border-slate-800 text-slate-400 hover:border-amber-300/40 hover:text-amber-300'
          }`}
        >
          <span aria-hidden>⛳</span>
          <span className="flex-1 truncate">
            daily hole{daily ? ` · ${daily.hole.title.toLowerCase()}` : ''}
          </span>
          {daily && progress[`daily:${daily.dateKey}`] !== undefined ? (
            <span className={progress[`daily:${daily.dateKey}`] <= daily.hole.par ? 'text-amber-300' : 'text-emerald-400'}>
              {progress[`daily:${daily.dateKey}`]}
            </span>
          ) : null}
        </button>

        <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.3em] text-slate-500">
          levels · {completedCount}/{LEVELS.length}
        </p>
        <ol className="mt-2 space-y-1 font-mono text-sm">
          {LEVELS.map((lvl, index) => {
            const best = progress[lvl.id];
            const current = entry.kind === 'level' && entry.index === index;
            return (
              <li key={lvl.id}>
                <button
                  onClick={() => load({ kind: 'level', index })}
                  className={`flex w-full items-baseline gap-2 rounded px-2 py-1 text-left transition-colors ${
                    current ? 'bg-slate-800/80 text-slate-100' : 'text-slate-400 hover:text-cyan-300'
                  }`}
                >
                  <span className="text-slate-600">{String(index + 1).padStart(2, '0')}</span>
                  <span className="flex-1 truncate">{lvl.title}</span>
                  {best !== undefined ? (
                    <span className={best <= lvl.par ? 'text-amber-300' : 'text-emerald-400'}>
                      {best <= lvl.par ? '⛳' : '✓'}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ol>

        <button
          onClick={() => load({ kind: 'play' })}
          className={`mt-3 flex w-full items-baseline gap-2 rounded px-2 py-1 text-left font-mono text-sm transition-colors ${
            isPlayground ? 'bg-slate-800/80 text-slate-100' : 'text-slate-400 hover:text-cyan-300'
          }`}
        >
          <span className="text-slate-600">∞</span>
          <span>playground</span>
        </button>

        {/* rank + share */}
        <div className="mt-6 rounded border border-slate-800 bg-slate-900/40 p-3 font-mono text-xs">
          <p className="text-slate-500">
            rank: <span className={allDone ? 'text-amber-300' : 'text-slate-300'}>{rank}</span>
          </p>
          <p className="mt-1 text-slate-600">⛳ {parCount} at par</p>
          {allDone ? (
            <div className="mt-3" data-testid="share-card">
              <pre className="whitespace-pre-wrap rounded border border-slate-800 bg-[#0B0E13] p-2 text-[11px] leading-relaxed text-slate-400">
                {shareText}
              </pre>
              <button
                onClick={copyShare}
                className="mt-2 w-full rounded bg-cyan-300/90 px-3 py-1.5 font-bold text-slate-950 transition-colors hover:bg-cyan-200"
              >
                {copied ? 'copied — go brag' : 'copy result'}
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      {/* main area */}
      <section className="order-1 lg:order-2">
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="font-mono text-lg font-semibold text-slate-100">
            {entry.kind === 'level'
              ? `${String(entry.index + 1).padStart(2, '0')} · ${challenge.title}`
              : entry.kind === 'daily'
                ? `⛳ daily · ${challenge.title}`
                : '∞ · playground'}
          </h2>
          <span className="font-mono text-xs text-slate-500">keys: {challenge.keys}</span>
        </header>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{challenge.instruction}</p>

        <div
          ref={bufferRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          className="group relative mt-4 cursor-text overflow-hidden rounded-lg border border-slate-800 bg-[#0E1116] outline-none focus:border-cyan-300/40"
          aria-label="Vim buffer — click to focus, then use Vim keys"
        >
          <Confetti nonce={confettiNonce} />
          <div className="pointer-events-none absolute inset-0 z-20 hidden items-center justify-center bg-slate-950/70 font-mono text-sm text-slate-300 group-focus:!hidden [@media(hover:hover)]:flex">
            click here, then speak Vim
          </div>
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
        <div className="mt-2 flex min-h-6 items-center gap-3 font-mono text-xs">
          {state.message ? <span className="text-rose-300">{state.message}</span> : null}
          <span className="ml-auto flex flex-wrap justify-end gap-1 text-slate-600">
            {keyLog.slice(-14).map((k, i) => (
              <kbd key={`${i}-${k}`} className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5">
                {k === ' ' ? '␣' : k}
              </kbd>
            ))}
          </span>
        </div>

        {/* goal */}
        {challenge.goalLines && !done ? (
          <div className="mt-4 rounded-lg border border-slate-800/80 bg-slate-900/40 p-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-purple-300/80">
              target buffer
            </p>
            <pre className="mt-2 overflow-x-auto font-mono text-sm leading-6 text-slate-400">
              {challenge.goalLines.join('\n')}
            </pre>
          </div>
        ) : null}

        {/* controls */}
        <div className="mt-4 flex flex-wrap items-center gap-3 font-mono text-xs">
          <button
            onClick={() => load(entry)}
            className="rounded border border-slate-800 px-3 py-1.5 text-slate-400 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
          >
            :restart
          </button>
          <button
            onClick={() => setShowHint((v) => !v)}
            className="rounded border border-slate-800 px-3 py-1.5 text-slate-400 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
          >
            :hint
          </button>
          <button
            onClick={() => setCheatOpen(true)}
            className="rounded border border-slate-800 px-3 py-1.5 text-slate-400 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
          >
            :keys
          </button>
          {entry.kind === 'level' && entry.index < LEVELS.length - 1 ? (
            <button
              onClick={() => load({ kind: 'level', index: entry.index + 1 })}
              className="rounded border border-slate-800 px-3 py-1.5 text-slate-400 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
            >
              :next
            </button>
          ) : null}
        </div>

        {showHint ? (
          <p className="mt-3 rounded border border-slate-800 bg-slate-900/60 p-3 font-mono text-xs leading-relaxed text-slate-400">
            {challenge.hint}
          </p>
        ) : null}

        {/* completion */}
        {done ? (
          <div className="mt-4 rounded-lg border border-cyan-300/30 bg-slate-900/70 p-5">
            <p className="font-mono text-sm text-cyan-300">
              {entry.kind === 'daily' ? 'daily hole sunk' : 'level complete'} ·{' '}
              {state.keystrokes} keys
              {challenge.par !== undefined
                ? state.keystrokes <= challenge.par
                  ? ' · ⛳ PAR — clean.'
                  : ` · par is ${challenge.par}`
                : ''}
            </p>
            {challenge.lesson ? (
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{challenge.lesson}</p>
            ) : null}
            {challenge.parSolution && state.keystrokes > (challenge.par ?? 0) ? (
              revealPar ? (
                <p className="mt-3 flex flex-wrap items-center gap-1 font-mono text-xs text-slate-400">
                  <span className="mr-1 text-slate-500">the par line:</span>
                  {challenge.parSolution.map((k, i) => (
                    <kbd
                      key={i}
                      className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-cyan-200"
                    >
                      {k === 'Escape' ? '⎋' : k}
                    </kbd>
                  ))}
                </p>
              ) : (
                <button
                  onClick={() => setRevealPar(true)}
                  className="mt-3 font-mono text-xs text-slate-500 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-cyan-300"
                >
                  reveal the par line (or :restart and golf it yourself)
                </button>
              )
            ) : null}
            <div className="mt-4 flex flex-wrap gap-3 font-mono text-xs">
              <button
                onClick={() => load(entry)}
                className="rounded border border-slate-700 px-3 py-1.5 text-slate-300 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
              >
                :again
              </button>
              {entry.kind === 'level' && entry.index < LEVELS.length - 1 ? (
                <button
                  onClick={() => load({ kind: 'level', index: entry.index + 1 })}
                  className="rounded bg-cyan-300/90 px-3 py-1.5 font-bold text-slate-950 transition-colors hover:bg-cyan-200"
                >
                  :next level
                </button>
              ) : entry.kind === 'daily' ? (
                <span className="flex items-center text-amber-300">
                  new hole tomorrow — same time, same dojo
                </span>
              ) : allDone ? (
                <span className="flex items-center text-amber-300">
                  dojo cleared ⛳ — copy your result from the sidebar
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* cheatsheet overlay */}
        {cheatOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6"
            onClick={() => setCheatOpen(false)}
          >
            <div
              className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              data-testid="cheatsheet"
            >
              <div className="flex items-baseline justify-between">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cyan-300">
                  the grammar
                </p>
                <button
                  onClick={() => setCheatOpen(false)}
                  className="font-mono text-xs text-slate-500 hover:text-cyan-300"
                >
                  :q
                </button>
              </div>
              {CHEATSHEET.map(({ group, rows }) => (
                <div key={group} className="mt-4">
                  <p className="font-mono text-xs font-bold uppercase tracking-wide text-slate-500">
                    {group}
                  </p>
                  <table className="mt-1 w-full font-mono text-sm">
                    <tbody>
                      {rows.map(([keys, desc]) => (
                        <tr key={keys}>
                          <td className="w-28 py-1 pr-4 align-top">
                            <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-cyan-200">
                              {keys}
                            </kbd>
                          </td>
                          <td className="py-1 text-slate-400">{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
              <p className="mt-4 font-mono text-xs text-slate-600">
                verb + noun = sentence. count = adverb. that&apos;s the whole language.
              </p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
