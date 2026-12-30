'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { blockFor, dayIndex, dayLabelFor, parseChallenge, seedForDay } from '@/components/Play/lib';
import { useReducedMotion, useStored } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import Keys from '@/components/Play/Keys';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  CELLS,
  LIST_MAX,
  N,
  RUNGS,
  type Board,
  type Challenge,
  type Rack,
  cellName,
  challengeBanner,
  challengeFor,
  challengeText,
  col,
  dailyRack,
  emptyBoard,
  fmtClock,
  isDark,
  ladderRack,
  litCount,
  move,
  namesOf,
  neighbours,
  press,
  quip,
  randomRack,
  resultLine,
  row,
  rungLabel,
  shareLine,
  shortest,
  versusLine,
  wasted,
} from './logic';

type Mode = 'daily' | 'random' | 'ladder';

interface Live {
  rack: Rack;
  board: Board;
  // Every press so far, in order.
  pressed: number[];
  // Cells a hint has pointed at and nobody has pressed yet.
  hinted: number[];
  // Hints taken on this rack. Survives a reset: the knowledge does.
  hints: number;
  startedAt: number | null;
  endedAt: number | null;
}

interface Result {
  presses: number;
  ms: number;
  par: number;
  hints?: number;
}

// The daily rack and the day it belongs to. Usually today; a challenge
// link can point at an earlier day.
interface Daily {
  rack: Rack;
  day: number;
}

const TOP = RUNGS.length - 1;

// How the last press reads on the rack: the pressed cell dips, and every
// cell it flipped follows after a short delay (ms), so the flip travels
// outward. On the solving press the delays fan out across the rack instead,
// in reading order, so the last lights go out one after another.
interface Wave {
  // Alternates so the press animation restarts on a repeated cell.
  press: 'a' | 'b';
  origin: number;
  delay: Record<number, number>;
}

const NEIGHBOUR_DELAY = 40;
const SOLVE_STAGGER = 60;

function waveFor(i: number, n: number, solved: boolean, prev: Wave | null): Wave {
  const flipped = neighbours(i, n);
  const delay: Record<number, number> = {};
  if (solved) {
    // Every cell the last press flipped was lit; they go dark left to
    // right, top to bottom.
    flipped
      .slice()
      .sort((a, b) => a - b)
      .forEach((c, k) => {
        delay[c] = k * SOLVE_STAGGER;
      });
  } else {
    for (const c of flipped) delay[c] = c === i ? 0 : NEIGHBOUR_DELAY;
  }
  return { press: prev?.press === 'a' ? 'b' : 'a', origin: i, delay };
}

function fresh(rack: Rack, hints = 0): Live {
  return { rack, board: rack.start, pressed: [], hinted: [], hints, startedAt: null, endedAt: null };
}

function rackFor(day: number): Daily {
  return { rack: dailyRack(seedForDay('lights', day)), day };
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export default function Game() {
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<Mode>('daily');
  // The daily rack depends on the visitor's calendar and the URL, so it is
  // built after mount; the server render shows a dark rack and the lights
  // come on.
  const [daily, setDaily] = useState<Daily | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [rung, setRung] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [now, setNow] = useState(0);
  const [focusIdx, setFocusIdx] = useState(Math.floor(CELLS / 2));
  const [announce, setAnnounce] = useState('');
  const todayIdx = dayIndex();
  const [stored, setStored] = useStored<Result | null>(`play:lights:${todayIdx}`, null);
  // Highest rung cleared at par, 0..5.
  const [ladderBest, setLadderBest] = useStored<number>('play:lights:ladder', 0);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const [wave, setWave] = useState<Wave | null>(null);
  // The rung a par solve has just opened, for its one-time ink in.
  const [justUnlocked, setJustUnlocked] = useState<number | null>(null);

  useEffect(() => {
    const today = dayIndex();
    const c = challengeFor(parseChallenge(new URLSearchParams(window.location.search).get('c')), today);
    const next = rackFor(c ? c.day : today);
    setChallenge(c);
    setDaily(next);
    setLive(fresh(next.rack));
  }, []);

  // A rack from another day (a challenge link): played and compared, but
  // never written as today's result.
  const foreign = daily !== null && daily.day !== todayIdx;

  // Clock, ticking only while a round is open.
  const running = live !== null && live.startedAt !== null && live.endedAt === null;
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);

  // Remember today's result so a reload shows the rack finished.
  useEffect(() => {
    if (mode !== 'daily' || foreign || !live || live.endedAt === null || live.startedAt === null || stored) return;
    const r: Result = { presses: live.pressed.length, ms: live.endedAt - live.startedAt, par: live.rack.par };
    if (live.hints > 0) r.hints = live.hints;
    setStored(r);
  }, [mode, foreign, live, stored, setStored]);

  const inDaily = mode === 'daily';
  const inLadder = mode === 'ladder';
  // The daily rack, already solved earlier today: show it dark and done.
  const finishedBefore = inDaily && !foreign && stored !== null && (live === null || live.endedAt === null);

  // Put a new rack on the wall and look at the middle of it.
  const load = (rack: Rack) => {
    setLive(fresh(rack));
    setShowSolution(false);
    setWave(null);
    setJustUnlocked(null);
    setFocusIdx(Math.floor((rack.n * rack.n) / 2));
  };

  // Clicks are flushed one at a time, so `live` is current here. Side
  // effects (the stamp, the announcement) stay out of the state updater.
  const onPress = (i: number) => {
    if (!live || live.endedAt !== null) return;
    const n = live.rack.n;
    const board = press(live.board, i, n);
    const t = Date.now();
    const pressed = [...live.pressed, i];
    const presses = pressed.length;
    const done = isDark(board);
    const lit = litCount(board);
    setLive({
      ...live,
      board,
      pressed,
      hinted: live.hinted.filter((c) => c !== i),
      startedAt: live.startedAt ?? t,
      endedAt: done ? t : null,
    });
    setWave(reduced ? null : waveFor(i, n, done, wave));
    setAnnounce(done ? `Rack dark in ${presses} presses` : `${lit} lit, ${presses} ${presses === 1 ? 'press' : 'presses'}`);
    if (done && presses <= live.rack.par) {
      if (live.hints === 0) unlockDiscovery('par');
      if (inLadder) {
        if (rung + 1 > ladderBest && rung < TOP) setJustUnlocked(rung + 1);
        setLadderBest((b) => Math.max(b, rung + 1));
      }
    }
  };

  // One more cell of a shortest solution of the board as it stands now.
  const hint = () => {
    if (!live || live.endedAt !== null || finishedBefore) return;
    const sol = shortest(live.board, live.rack.n);
    if (!sol) return;
    const next = sol.cells.find((c) => !live.hinted.includes(c));
    if (next === undefined) {
      setAnnounce('Press the ringed LEDs first');
      return;
    }
    setLive({ ...live, hinted: [...live.hinted, next], hints: live.hints + 1, startedAt: live.startedAt ?? Date.now() });
    setFocusIdx(next);
    cells.current[next]?.focus();
    setAnnounce(`Hint: ${cellName(next, live.rack.n)}`);
  };
  const hintRef = useRef(hint);
  hintRef.current = hint;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'h' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return;
      e.preventDefault();
      hintRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const n = live?.rack.n ?? N;
    const next = move(focusIdx, e.key, n);
    if (next === focusIdx && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    setFocusIdx(next);
    cells.current[next]?.focus();
  };

  // Today's own rack. In a challenge of another day `daily` holds that
  // day's rack, so this builds today's afresh.
  const todays = (): Daily => (daily && daily.day === todayIdx ? daily : rackFor(todayIdx));

  // Leaving a challenge of another day forgets it; the link brings it back.
  const leaveChallenge = (next: Daily) => {
    if (foreign) {
      setChallenge(null);
      setDaily(next);
    }
  };

  const reset = () => {
    setLive((prev) => (prev ? fresh(prev.rack, prev.hints) : prev));
    setShowSolution(false);
    setWave(null);
  };
  const newRandom = () => {
    leaveChallenge(todays());
    setMode('random');
    load(randomRack());
    setAnnounce('New random rack');
  };
  const backToToday = () => {
    const next = todays();
    leaveChallenge(next);
    setMode('daily');
    load(next.rack);
    setAnnounce("Today's rack");
  };
  const climb = (r: number) => {
    leaveChallenge(todays());
    setMode('ladder');
    setRung(r);
    load(ladderRack(r));
    setAnnounce(rungLabel(r));
  };
  const toLadder = () => climb(Math.min(ladderBest, TOP));

  const n = live?.rack.n ?? N;
  const dark = useMemo(() => emptyBoard(n), [n]);
  const board = finishedBefore ? dark : (live?.board ?? dark);
  const solved = finishedBefore || (live !== null && live.endedAt !== null);
  const result: Result | null = finishedBefore
    ? stored
    : live && live.endedAt !== null && live.startedAt !== null
      ? { presses: live.pressed.length, ms: live.endedAt - live.startedAt, par: live.rack.par, hints: live.hints }
      : null;
  const par = finishedBefore ? (stored?.par ?? 0) : (live?.rack.par ?? 0);
  const presses = finishedBefore ? (stored?.presses ?? 0) : (live?.pressed.length ?? 0);
  const hints = finishedBefore ? (stored?.hints ?? 0) : (live?.hints ?? 0);
  const elapsed = finishedBefore
    ? (stored?.ms ?? 0)
    : live && live.startedAt !== null
      ? (live.endedAt ?? now) - live.startedAt
      : 0;
  const ready = live !== null;
  const label = inDaily
    ? daily
      ? dayLabelFor(daily.day)
      : ''
    : inLadder
      ? `ladder rung ${rung + 1}, ${n} by ${n}`
      : 'random rack';
  const start = live?.rack.start ?? daily?.rack.start ?? dark;

  // A shortest solution of the start, for the rings after a solve.
  const rack = live?.rack ?? null;
  const solution = useMemo(() => (rack ? shortest(rack.start, rack.n) : null), [rack]);
  const marks = new Set<number>(solved && showSolution && solution ? solution.cells : (live?.hinted ?? []));
  // The player's own route, when it is short enough to print.
  const route = !finishedBefore && live && live.pressed.length <= LIST_MAX ? live.pressed : null;
  const cancelled = result && !finishedBefore && live ? wasted(live.pressed) : 0;

  // The challenge belongs to the daily rack; a random rack has no target.
  const target = inDaily && challenge ? challenge.score : null;
  const versus = target !== null && result ? versusLine(result.presses, target) : null;
  const won = target !== null && result !== null && result.presses < target;
  useEffect(() => {
    if (won) unlockDiscovery('beat-it');
  }, [won]);

  const cleared = result !== null && result.presses <= result.par;
  const next = inLadder
    ? cleared
      ? rung < TOP
        ? 'The next rung is a button away.'
        : 'That is the top of the ladder. A 7 by 7 rack has exactly one set of presses that works, so par meant finding it.'
      : 'Par or better moves you up. Same size, new rack, a button away.'
    : !inDaily
      ? cleared
        ? 'Another one is a button away.'
        : 'Try another.'
      : foreign
        ? "Today's rack is a button away."
        : 'A new rack arrives at midnight.';

  return (
    <div className={styles.wrap}>
      {target !== null ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>{challengeBanner(target, !foreign, label)}</span>
        </div>
      ) : null}

      <div className={styles.modes} role="group" aria-label="Mode">
        <button type="button" className={styles.mode} aria-pressed={inDaily} onClick={backToToday} disabled={!ready}>
          Today&apos;s
        </button>
        <button
          type="button"
          className={styles.mode}
          aria-pressed={mode === 'random'}
          onClick={newRandom}
          disabled={!ready}
        >
          Random
        </button>
        <button type="button" className={styles.mode} aria-pressed={inLadder} onClick={toLadder} disabled={!ready}>
          Ladder
        </button>
      </div>

      <div className={styles.headRow}>
        <p className={styles.head}>
          {inLadder ? (
            rungLabel(rung)
          ) : !inDaily ? (
            'Random rack, not kept'
          ) : foreign ? (
            <>
              The rack from <span className={styles.mono}>{label}</span>
            </>
          ) : (
            <>
              Today&apos;s rack, <span className={styles.mono}>{ready ? label : ''}</span>
            </>
          )}
        </p>
        {inLadder ? (
          <div className={styles.rungs} role="group" aria-label="Rungs">
            {RUNGS.map((r, i) => {
              const locked = i > ladderBest;
              return (
                <button
                  key={r.n}
                  type="button"
                  className={styles.rung}
                  aria-pressed={i === rung}
                  aria-label={`Rung ${i + 1}, ${r.n} by ${r.n}${locked ? ', locked' : ''}`}
                  disabled={locked}
                  data-new={!locked && i === justUnlocked ? '' : undefined}
                  onClick={() => climb(i)}
                >
                  {r.n}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div
        className={[shared.board, styles.rack, solved ? styles.settled : '', reduced ? styles.still : ''].join(' ')}
        data-won={solved ? '' : undefined}
        style={{ '--n': n } as React.CSSProperties}
        data-n={n}
      >
        <span className={styles.rail} aria-hidden>
          {Array.from({ length: n }, (_, r) => (
            <i key={r} className={styles.hole} />
          ))}
        </span>
        <div role="group" aria-label={`Rack of LEDs, ${n} rows of ${n}`} className={styles.grid} onKeyDown={onKey}>
          {board.map((lit, i) => {
            const marked = marks.has(i);
            const tail = marked ? (solved ? ', in a shortest solution' : ', hinted') : '';
            const delay = wave?.delay[i];
            return (
              <button
                key={i}
                type="button"
                ref={(el) => {
                  cells.current[i] = el;
                }}
                className={styles.cell}
                style={delay ? ({ '--d': `${delay}ms` } as React.CSSProperties) : undefined}
                tabIndex={i === focusIdx ? 0 : -1}
                aria-label={`row ${row(i, n) + 1}, column ${col(i, n) + 1}, ${lit ? 'lit' : 'dark'}${tail}`}
                data-lit={lit ? '' : undefined}
                data-mark={marked ? '' : undefined}
                data-press={wave && wave.origin === i ? wave.press : undefined}
                disabled={!ready || solved}
                onClick={() => onPress(i)}
                onFocus={() => setFocusIdx(i)}
              >
                <span className={styles.ring} />
                <span className={styles.mark} />
                <span className={styles.led} />
              </button>
            );
          })}
        </div>
        <span className={styles.rail} aria-hidden>
          {Array.from({ length: n }, (_, r) => (
            <i key={r} className={styles.hole} />
          ))}
        </span>
      </div>

      <ul className={shared.bar}>
        <li>
          <span className={shared.barLabel}>Presses</span>
          <span className={shared.barValue}>{presses}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Par</span>
          <span className={shared.barValue}>{ready || stored ? par : ''}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Time</span>
          <span className={`${shared.barValue} ${running ? shared.barValueLive : ''}`}>{fmtClock(elapsed)}</span>
        </li>
        {hints > 0 ? (
          <li>
            <span className={shared.barLabel}>Hints</span>
            <span className={shared.barValue}>{hints}</span>
          </li>
        ) : null}
      </ul>
      <p className={shared.srOnly} aria-live="polite">
        {announce}
      </p>

      {solved && result ? (
        <div className={`${shared.result} ${!finishedBefore && !reduced ? styles.late : ''}`} role="status">
          <h2 className={shared.resultTitle}>{resultLine(result.presses, result.par, result.hints ?? 0)}</h2>
          <p className={shared.resultBody}>
            {quip(result.presses, result.par, result.hints ?? 0)} Lights off in {fmtClock(result.ms)}.{' '}
            {cancelled > 0 ? `${cancelled} of your presses cancelled each other out. ` : ''}
            {next}
          </p>
          {versus ? <p className={shared.versus}>{versus}</p> : null}
          {showSolution && solution && solution.weight <= LIST_MAX ? (
            <p className={shared.resultMono}>
              {`Shortest   ${namesOf(solution.cells, n)}`}
              {route ? `\nYou pressed ${namesOf(route, n)}` : ''}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className={shared.btnRow}>
        {solved && result ? (
          <>
            <ShareButton text={shareLine(label, result.presses, result.par, start, result.hints ?? 0)} title="Rack lights" />
            {inDaily && daily ? (
              <>
                <ShareImage
                  slug="lights"
                  title="Rack lights"
                  label={label}
                  grid={blockFor(result.presses > 0 ? result.par / result.presses : 0)}
                  lines={[
                    `${result.presses} ${result.presses === 1 ? 'press' : 'presses'}, par ${result.par}`,
                    ...((result.hints ?? 0) > 0 ? [`${result.hints} ${result.hints === 1 ? 'hint' : 'hints'}`] : []),
                  ]}
                />
                <ShareButton
                  text={challengeText(daily.day, result.presses, !foreign)}
                  title="Rack lights"
                  label="Copy challenge link"
                  onShare={() => unlockDiscovery('challenger')}
                />
              </>
            ) : null}
            <button
              type="button"
              className={shared.btn}
              aria-pressed={showSolution}
              onClick={() => setShowSolution((s) => !s)}
            >
              Show a shortest solution
            </button>
            {inLadder ? (
              cleared && rung < TOP ? (
                <button type="button" className={shared.btnPrimary} onClick={() => climb(rung + 1)}>
                  Next rung
                </button>
              ) : cleared ? (
                <button type="button" className={shared.btnPrimary} onClick={() => climb(0)}>
                  Climb again
                </button>
              ) : (
                <button type="button" className={shared.btnPrimary} onClick={() => climb(rung)}>
                  Try this rung again
                </button>
              )
            ) : !inDaily ? (
              <button type="button" className={shared.btnPrimary} onClick={newRandom}>
                Another random rack
              </button>
            ) : foreign ? (
              <button type="button" className={shared.btnPrimary} onClick={backToToday}>
                Today&apos;s rack
              </button>
            ) : (
              <button type="button" className={shared.btnPrimary} onClick={newRandom}>
                New random rack
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              className={shared.btn}
              onClick={reset}
              disabled={!ready || (presses === 0 && (live?.hinted.length ?? 0) === 0)}
            >
              Reset
            </button>
            <button type="button" className={shared.btn} onClick={hint} disabled={!ready}>
              Hint
            </button>
          </>
        )}
      </div>
      <Keys
        items={[
          { keys: ['←', '→', '↑', '↓'], does: 'move' },
          { keys: ['Enter', 'or', 'Space'], does: 'press' },
          { keys: ['h'], does: 'hint' },
        ]}
      />

      <details className={styles.details}>
        <summary className={styles.summary}>How people solve it</summary>
        <div className={styles.detailsBody}>
          <p>Chasing the lights. It works on any size, and it is how most people get their first rack dark.</p>
          <ol>
            <li>
              Start at the top row. Under every lit LED, press the LED directly below it. That row goes dark and the
              row under it changes.
            </li>
            <li>Do the same for the next row, and the next, until only the bottom row has anything lit.</li>
            <li>
              Read the bottom row and press the matching LEDs in the top row. On the 5 by 5 there are seven patterns
              to know, written here left to right with <span className={styles.mono}>o</span> for lit:
              <ul className={styles.table}>
                <li>
                  <span className={styles.mono}>ooo..</span> press column 2
                </li>
                <li>
                  <span className={styles.mono}>..ooo</span> press column 4
                </li>
                <li>
                  <span className={styles.mono}>o...o</span> press columns 1 and 2
                </li>
                <li>
                  <span className={styles.mono}>.o.o.</span> press columns 1 and 4
                </li>
                <li>
                  <span className={styles.mono}>.oo.o</span> press column 1
                </li>
                <li>
                  <span className={styles.mono}>o.oo.</span> press column 5
                </li>
                <li>
                  <span className={styles.mono}>oo.oo</span> press column 3
                </li>
              </ul>
            </li>
            <li>Chase down once more. The rack goes dark, though not always in the fewest presses.</li>
          </ol>
          <p>
            Underneath, the puzzle is linear algebra over GF(2), the field with two elements. Each press is a vector of
            the LEDs it flips, and a rack is the sum of the presses that made it. Order does not matter, and pressing a
            cell twice is the same as never pressing it, so a solution is a set of cells rather than a sequence. The
            solver behind the Hint button does Gaussian elimination on that system.
          </p>
          <p>
            On the 5 by 5 there are two press sets that change nothing at all, the quiet patterns. Add either, or both,
            to a solution and you get another solution, so every solvable rack has exactly four, and par is the
            lightest of them. Only 2<sup>23</sup> of the 2<sup>25</sup> possible light patterns can be turned dark; the
            scrambler only ever makes ones that can. The 3 by 3, 6 by 6 and 7 by 7 have no quiet patterns and one
            solution each. The 4 by 4 has four quiet patterns, so sixteen solutions.
          </p>
        </div>
      </details>
    </div>
  );
}
