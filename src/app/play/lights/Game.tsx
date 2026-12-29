'use client';

import { useEffect, useRef, useState } from 'react';
import { dayIndex, dayLabelFor, parseChallenge, seedForDay } from '@/components/Play/lib';
import { useReducedMotion, useStored } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  CELLS,
  N,
  type Board,
  type Challenge,
  type Rack,
  challengeBanner,
  challengeFor,
  challengeText,
  col,
  dailyRack,
  emptyBoard,
  fmtClock,
  isDark,
  litCount,
  move,
  press,
  quip,
  randomRack,
  resultLine,
  row,
  shareLine,
  versusLine,
} from './logic';

type Mode = 'daily' | 'random';

interface Live {
  rack: Rack;
  board: Board;
  presses: number;
  startedAt: number | null;
  endedAt: number | null;
}

interface Result {
  presses: number;
  ms: number;
  par: number;
}

// The daily rack and the day it belongs to. Usually today; a challenge
// link can point at an earlier day.
interface Daily {
  rack: Rack;
  day: number;
}

const DARK = emptyBoard();

function fresh(rack: Rack): Live {
  return { rack, board: rack.start, presses: 0, startedAt: null, endedAt: null };
}

function rackFor(day: number): Daily {
  return { rack: dailyRack(seedForDay('lights', day)), day };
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
  const [now, setNow] = useState(0);
  const [focusIdx, setFocusIdx] = useState(Math.floor(CELLS / 2));
  const [announce, setAnnounce] = useState('');
  const todayIdx = dayIndex();
  const [stored, setStored] = useStored<Result | null>(`play:lights:${todayIdx}`, null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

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
    setStored({ presses: live.presses, ms: live.endedAt - live.startedAt, par: live.rack.par });
  }, [mode, foreign, live, stored, setStored]);

  // Clicks are flushed one at a time, so `live` is current here. Side
  // effects (the stamp, the announcement) stay out of the state updater.
  const onPress = (i: number) => {
    if (!live || live.endedAt !== null) return;
    const board = press(live.board, i);
    const t = Date.now();
    const presses = live.presses + 1;
    const done = isDark(board);
    const lit = litCount(board);
    setLive({ ...live, board, presses, startedAt: live.startedAt ?? t, endedAt: done ? t : null });
    setAnnounce(done ? `Rack dark in ${presses} presses` : `${lit} lit, ${presses} ${presses === 1 ? 'press' : 'presses'}`);
    if (done && presses <= live.rack.par) unlockDiscovery('par');
  };

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = move(focusIdx, e.key);
    if (next === focusIdx && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    setFocusIdx(next);
    cells.current[next]?.focus();
  };

  // Today's own rack. In a challenge of another day `daily` holds that
  // day's rack, so this builds today's afresh.
  const todays = (): Daily => (daily && daily.day === todayIdx ? daily : rackFor(todayIdx));

  const reset = () => setLive((prev) => (prev ? fresh(prev.rack) : prev));
  // Leaving a challenge of another day forgets it; the link brings it back.
  const newRandom = () => {
    if (foreign) {
      setChallenge(null);
      setDaily(todays());
    }
    setMode('random');
    setLive(fresh(randomRack()));
    setAnnounce('New random rack');
  };
  const backToToday = () => {
    const next = todays();
    if (foreign) {
      setChallenge(null);
      setDaily(next);
    }
    setMode('daily');
    setLive(fresh(next.rack));
    setAnnounce("Today's rack");
  };

  const inDaily = mode === 'daily';
  // The daily rack, already solved earlier today: show it dark and done.
  const finishedBefore = inDaily && !foreign && stored !== null && (live === null || live.endedAt === null);
  const board = finishedBefore ? DARK : (live?.board ?? DARK);
  const solved = finishedBefore || (live !== null && live.endedAt !== null);
  const result: Result | null = finishedBefore
    ? stored
    : live && live.endedAt !== null && live.startedAt !== null
      ? { presses: live.presses, ms: live.endedAt - live.startedAt, par: live.rack.par }
      : null;
  const par = finishedBefore ? (stored?.par ?? 0) : (live?.rack.par ?? 0);
  const presses = finishedBefore ? (stored?.presses ?? 0) : (live?.presses ?? 0);
  const elapsed = finishedBefore
    ? (stored?.ms ?? 0)
    : live && live.startedAt !== null
      ? (live.endedAt ?? now) - live.startedAt
      : 0;
  const ready = live !== null;
  const label = inDaily ? (daily ? dayLabelFor(daily.day) : '') : 'random rack';
  const start = live?.rack.start ?? daily?.rack.start ?? DARK;

  // The challenge belongs to the daily rack; a random rack has no target.
  const target = inDaily && challenge ? challenge.score : null;
  const versus = target !== null && result ? versusLine(result.presses, target) : null;
  const won = target !== null && result !== null && result.presses < target;
  useEffect(() => {
    if (won) unlockDiscovery('beat-it');
  }, [won]);

  const next = !inDaily
    ? result && result.presses <= result.par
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

      <p className={styles.head}>
        {!inDaily ? (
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

      <div
        className={[shared.board, styles.rack, solved ? styles.settled : '', reduced ? styles.still : ''].join(' ')}
      >
        <span className={styles.rail} aria-hidden>
          {Array.from({ length: N }, (_, r) => (
            <i key={r} className={styles.hole} />
          ))}
        </span>
        <div role="group" aria-label="Rack of LEDs, 5 rows of 5" className={styles.grid} onKeyDown={onKey}>
          {board.map((lit, i) => (
            <button
              key={i}
              type="button"
              ref={(el) => {
                cells.current[i] = el;
              }}
              className={styles.cell}
              tabIndex={i === focusIdx ? 0 : -1}
              aria-label={`row ${row(i) + 1}, column ${col(i) + 1}, ${lit ? 'lit' : 'dark'}`}
              data-lit={lit ? '' : undefined}
              disabled={!ready || solved}
              onClick={() => onPress(i)}
              onFocus={() => setFocusIdx(i)}
            >
              <span className={styles.ring} />
              <span className={styles.led} />
            </button>
          ))}
        </div>
        <span className={styles.rail} aria-hidden>
          {Array.from({ length: N }, (_, r) => (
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
      </ul>
      <p className={shared.srOnly} aria-live="polite">
        {announce}
      </p>

      {solved && result ? (
        <div className={shared.result} role="status">
          <h2 className={shared.resultTitle}>{resultLine(result.presses, result.par)}</h2>
          <p className={shared.resultBody}>
            {quip(result.presses, result.par)}{' '}
            {result.presses <= result.par
              ? `Lights off in ${fmtClock(result.ms)}. ${next}`
              : `Lights off in ${fmtClock(result.ms)}. Every press flips five, so a stray press costs two. ${next}`}
          </p>
          {versus ? <p className={shared.versus}>{versus}</p> : null}
        </div>
      ) : null}

      <div className={shared.btnRow}>
        {solved && result ? (
          <>
            <ShareButton text={shareLine(label, result.presses, result.par, start)} title="Rack lights" />
            {inDaily && daily ? (
              <ShareButton
                text={challengeText(daily.day, result.presses, !foreign)}
                title="Rack lights"
                label="Copy challenge link"
                onShare={() => unlockDiscovery('challenger')}
              />
            ) : null}
            {foreign ? (
              <button type="button" className={shared.btnPrimary} onClick={backToToday}>
                Today&apos;s rack
              </button>
            ) : null}
            <button type="button" className={foreign ? shared.btn : shared.btnPrimary} onClick={newRandom}>
              {inDaily ? 'New random rack' : 'Another random rack'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={shared.btn} onClick={reset} disabled={!ready || presses === 0}>
              Reset
            </button>
            <button type="button" className={shared.btn} onClick={newRandom} disabled={!ready}>
              New random rack
            </button>
          </>
        )}
        {!inDaily ? (
          <button type="button" className={shared.btn} onClick={backToToday}>
            Today&apos;s rack
          </button>
        ) : null}
      </div>
    </div>
  );
}
