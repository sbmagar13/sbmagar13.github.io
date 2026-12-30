'use client';

// Bisect: state and drawing. The search itself lives in logic.ts.

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  challengeUrl,
  dayIndex,
  dayLabel,
  dayLabelFor,
  parseChallenge,
  readStore,
  seedForDay,
  writeStore,
} from '@/components/Play/lib';
import { useReducedMotion, useWidth } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import Keys from '@/components/Play/Keys';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  DIFFSTAT,
  type Range,
  type Search,
  type Test,
  clampPick,
  collapsed,
  commitAt,
  culpritLine,
  firstBadLine,
  grid,
  hi,
  ideal,
  isDone,
  isSkip,
  left,
  lo,
  logLine,
  moveKey,
  placeLabels,
  plural,
  quip,
  randomSeed,
  rangeFromSeed,
  replay,
  shareLine,
  start,
  statusLine,
  test,
  titleLine,
  versusLine,
  xCentre,
  xLeft,
} from './logic';

const SLUG = 'bisect';
const TEST_MS = 500;
const TEST_MS_REDUCED = 120;
// The ideal search replay: one pick every DEMO_MS, then a pause on the
// answer before the track goes back to the player's own result.
const DEMO_MS = 600;
const DEMO_HOLD_MS = 1400;
// Mono at 0.75rem: IBM Plex Mono advances 0.6em per character.
const CH = 0.6 * 12;
const LABEL_GAP = 10;
const TICK_EVERY = 50;
// A commit that does not build is a hatched tick this wide, in px.
const SKIP_W = 7;

interface Round {
  range: Range;
  // The day index this range belongs to; null for a random range, not kept.
  day: number | null;
  // Somebody else's test count to beat, from a challenge link.
  target: number | null;
}

interface Stored {
  tests: number;
  par: number;
  n: number;
  picks?: number[];
}

interface Demo {
  picks: number[];
  // Picks applied so far; picks[step] is the one under test, if any.
  step: number;
}

const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];

const KEYS = [
  { keys: ['←', '→'], does: 'move the pick' },
  { keys: ['Shift'], does: 'by ten' },
  { keys: ['Home', 'End'], does: 'ends of the range' },
  { keys: ['0', 'to', '9'], does: 'type a commit' },
  { keys: ['Enter'], does: 'test it' },
];

export default function Game() {
  const reduced = useReducedMotion();
  const [today, setToday] = useState(0);
  const [round, setRound] = useState<Round | null>(null);
  const [search, setSearch] = useState<Search | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  // The commit under test while the fake test suite runs.
  const [running, setRunning] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [justFound, setJustFound] = useState(false);
  // Bumped when a test came back as a skip: the marker shakes, since nothing moved.
  const [shake, setShake] = useState(0);
  const [stored, setStored] = useState<Stored | null>(null);
  const [announce, setAnnounce] = useState('');
  const [demo, setDemo] = useState<Demo | null>(null);
  const [trackRef, width] = useWidth<HTMLDivElement>();
  const timer = useRef(0);
  const typed = useRef('');
  const typedTimer = useRef(0);
  const hatchId = `hatch${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // Today's range depends on the visitor's calendar, and a challenge link
  // may ask for another day, so the round is chosen after mount.
  useEffect(() => {
    const day = dayIndex();
    setToday(day);
    const saved = readStore<Stored | null>(`play:${SLUG}:${day}`, null);
    setStored(saved);
    const c = parseChallenge(new URLSearchParams(window.location.search).get('c'));
    if (c && c.day <= day && c.day >= day - 60) {
      const range = rangeFromSeed(seedForDay(SLUG, c.day));
      setRound({ range, day: c.day, target: c.score });
      setSearch(c.day === day && saved ? restore(range, saved) : start(range));
    } else {
      const range = rangeFromSeed(seedForDay(SLUG, day));
      setRound({ range, day, target: null });
      setSearch(saved ? restore(range, saved) : start(range));
    }
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(typedTimer.current);
    },
    [],
  );

  // The replay steps itself: one pick per tick, a hold on the answer, then
  // back to the player's state.
  useEffect(() => {
    if (!demo) return;
    const end = demo.step >= demo.picks.length;
    const id = window.setTimeout(
      () => setDemo(end ? null : { ...demo, step: demo.step + 1 }),
      end ? DEMO_HOLD_MS : DEMO_MS,
    );
    return () => window.clearTimeout(id);
  }, [demo]);

  const ready = round !== null && search !== null;
  const done = search !== null && isDone(search);
  const busy = running !== null;

  const switchRound = useCallback((next: Round, nextSearch: Search) => {
    window.clearTimeout(timer.current);
    setRunning(null);
    setJustFound(false);
    setShake(0);
    setPick(null);
    setDemo(null);
    setRound(next);
    setSearch(nextSearch);
  }, []);

  const anotherRange = () => {
    const range = rangeFromSeed(randomSeed());
    switchRound({ range, day: null, target: null }, start(range));
    setAnnounce(`A random range of ${range.n} commits. Not kept.`);
  };

  const backToToday = () => {
    const range = rangeFromSeed(seedForDay(SLUG, today));
    switchRound({ range, day: today, target: null }, stored ? restore(range, stored) : start(range));
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    setAnnounce("Today's range.");
  };

  const replayIdeal = () => {
    if (!round || !search) return;
    if (demo) {
      setDemo(null);
      setAnnounce('Back to your search.');
      return;
    }
    const picks = ideal(round.range);
    // Reduced motion: no stepping, straight to the answer, then back.
    setDemo({ picks, step: reduced ? picks.length : 0 });
    setAnnounce(`Replaying the ideal search: ${picks.join(', ')}.`);
  };

  const pickAt = (clientX: number): number | null => {
    const el = trackRef.current;
    if (!el || !round || !search) return null;
    const r = el.getBoundingClientRect();
    return clampPick(search, commitAt(clientX - r.left, round.range.n, r.width));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!ready || done || busy) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const c = pickAt(e.clientX);
    if (c !== null) setPick(c);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const c = pickAt(e.clientX);
    if (c !== null) setPick(c);
  };

  const onPointerUp = () => setDragging(false);

  const runTest = useCallback(() => {
    if (!round || !search || pick === null || busy || isDone(search)) return;
    const c = clampPick(search, pick);
    const next = test(round.range, search, c);
    const delay = reduced ? TEST_MS_REDUCED : TEST_MS;
    setRunning(c);
    typed.current = '';
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setRunning(null);
      setSearch(next);
      const t = next.tests[next.tests.length - 1];
      if (isDone(next)) {
        setPick(null);
        setJustFound(true);
        const tests = next.tests.length;
        const par = round.range.par;
        setAnnounce(
          `${logLine(t)}. ${firstBadLine(round.range)}. Found it in ${plural(tests, 'test')}, par ${par}. ${culpritLine(round.range)}`,
        );
        if (tests <= par) unlockDiscovery('bisected');
        if (round.target !== null && tests < round.target) unlockDiscovery('beat-it');
        if (round.day === today && !stored) {
          const result: Stored = { tests, par, n: round.range.n, picks: next.tests.map((x) => x.commit) };
          writeStore(`play:${SLUG}:${today}`, result);
          setStored(result);
        }
      } else {
        setPick(clampPick(next, c));
        if (t.verdict === 'skip') setShake((k) => k + 1);
        setAnnounce(
          `${logLine(t)}. ${plural(left(next), 'commit')} left, between ${next.good} and ${next.bad}.`,
        );
      }
    }, delay);
  }, [round, search, pick, busy, reduced, today, stored]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!ready || !search || done || busy) return;
    if (MOVE_KEYS.includes(e.key)) {
      e.preventDefault();
      typed.current = '';
      setPick(moveKey(search, pick, e.key, e.shiftKey));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      runTest();
      return;
    }
    if (/^\d$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      typed.current = (typed.current + e.key).slice(-3);
      setPick(clampPick(search, Number(typed.current)));
      window.clearTimeout(typedTimer.current);
      typedTimer.current = window.setTimeout(() => {
        typed.current = '';
      }, 1200);
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      typed.current = typed.current.slice(0, -1);
      if (typed.current) setPick(clampPick(search, Number(typed.current)));
      return;
    }
    if (e.key === 'Escape') {
      typed.current = '';
      setPick(null);
    }
  };

  // What the track shows: the player's search, or the ideal one mid replay.
  const view = demo && round ? replay(round.range, demo.picks.slice(0, demo.step)) : search;

  // Geometry, in px, from the measured track.
  const n = round?.range.n ?? 1;
  const good = view?.good ?? 1;
  const bad = view?.bad ?? n;
  const xGood = (good / n) * width;
  const xBad = xLeft(bad, n, width);
  const goodText = `good ${good}`;
  const badText = `bad ${bad}`;
  const viewLeft = left(view ?? { good: 1, bad: n, tests: [] });
  const midText = `${plural(viewLeft, 'commit')} left`;
  const wGood = CH * goodText.length;
  const wBad = CH * badText.length;
  const wMid = CH * midText.length;
  const labels = placeLabels(width, xGood, xBad, wGood, wBad, LABEL_GAP);
  const midLeft = Math.min(Math.max(0, (xGood + xBad) / 2 - wMid / 2), Math.max(0, width - wMid));
  const showMid =
    width > 0 &&
    viewLeft > 0 &&
    midLeft >= labels.good + wGood + LABEL_GAP &&
    midLeft + wMid <= labels.bad - LABEL_GAP;
  const ticks: number[] = [];
  for (let t = TICK_EVERY; t < n; t += TICK_EVERY) ticks.push(t);
  const skips = round?.range.skips ?? [];

  const tests = search?.tests.length ?? 0;
  const par = round?.range.par ?? 0;
  const shown = demo ? (demo.step < demo.picks.length ? demo.picks[demo.step] : null) : done ? null : pick;
  const idealPicks = done && round ? ideal(round.range) : [];

  const head = !round
    ? ''
    : round.day === null
      ? 'Random range, not kept'
      : round.day === today
        ? "Today's range, "
        : `Range from ${dayLabelFor(round.day)}`;

  const label = round && round.day !== null ? dayLabelFor(round.day) : 'random range';
  const shareDay = round && round.day !== null ? round.day : today;
  const challengeText =
    round && round.day !== null
      ? `Bet you cannot beat ${tests} on ${round.day === today ? "today's Bisect" : `Bisect from ${dayLabelFor(round.day)}`}. ${challengeUrl(SLUG, { c: `${shareDay}.${tests}` })}`
      : '';

  return (
    <div className={[styles.wrap, reduced ? styles.still : ''].join(' ')}>
      <p className={styles.head}>
        {head}
        {round && round.day === today ? <span className={styles.mono}>{dayLabel()}</span> : null}
      </p>

      {round && round.target !== null ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>
            Someone found it in {plural(round.target, 'test')} on{' '}
            {round.day === today ? "today's range" : `the range from ${dayLabelFor(round.day ?? today)}`}. Beat it.
          </span>
        </div>
      ) : null}

      <div className={styles.pickRow} aria-hidden>
        {demo ? (
          <>
            <span className={styles.pickWord}>{shown === null ? 'Binary search found it' : 'Binary search tests'}</span>
            <span className={[styles.pickNum, styles.pickNumLive].join(' ')}>{shown ?? round?.range.culprit}</span>
          </>
        ) : (
          <>
            {shown === null ? (
              <span className={styles.pickWord}>
                {!ready ? '' : done ? 'Found it' : busy ? 'Commit' : 'Pick a commit on the track'}
              </span>
            ) : (
              <span className={styles.pickWord}>Commit</span>
            )}
            <span className={[styles.pickNum, busy ? styles.pickNumLive : ''].join(' ')}>
              {done ? round?.range.culprit : shown === null ? (busy ? running : '') : shown}
            </span>
          </>
        )}
      </div>

      {skips.length > 0 ? (
        <svg className={styles.defs} width="0" height="0" aria-hidden focusable="false">
          <defs>
            <pattern id={hatchId} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="currentColor" strokeWidth="1.2" />
            </pattern>
          </defs>
        </svg>
      ) : null}

      <div
        className={[
          styles.trackWrap,
          dragging ? styles.dragging : '',
          justFound ? styles.found : '',
          demo ? styles.replaying : '',
        ].join(' ')}
      >
        <div
          ref={trackRef}
          className={[shared.board, styles.track].join(' ')}
          data-won={done ? '' : undefined}
          role="slider"
          tabIndex={0}
          aria-label="Commit range. Pick a commit to test."
          aria-valuemin={search ? lo(search) : 1}
          aria-valuemax={search ? Math.max(lo(search), hi(search)) : 1}
          aria-valuenow={pick ?? (search ? lo(search) : 1)}
          aria-valuetext={
            done
              ? `Found it: commit ${round?.range.culprit}`
              : pick === null
                ? `No commit picked. Good up to ${good}, bad from ${bad}.`
                : `Commit ${pick}${round && isSkip(round.range, pick) ? ', does not build' : ''}. Good up to ${good}, bad from ${bad}.`
          }
          aria-disabled={done || !ready}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          {ticks.map((t) => (
            <i key={t} className={styles.tick} style={{ left: `${(t / n) * 100}%` }} aria-hidden />
          ))}
          <div className={styles.goodFill} style={{ transform: `scaleX(${good / n})` }} />
          <div className={styles.badFill} style={{ transform: `scaleX(${(n - bad + 1) / n})` }} />
          {width > 0 && skips.length > 0 ? (
            <svg className={styles.skips} aria-hidden focusable="false">
              {skips.map((c) => (
                <rect
                  key={c}
                  className={[styles.skip, c > good && c < bad ? '' : styles.skipOut].join(' ')}
                  x={xCentre(c, n, width) - SKIP_W / 2}
                  y="0"
                  width={SKIP_W}
                  height="100%"
                  fill={`url(#${hatchId})`}
                />
              ))}
            </svg>
          ) : null}
          {width > 0 ? (
            <div className={styles.edge} style={{ transform: `translateX(${xBad}px)` }}>
              <i className={styles.edgeLine} />
            </div>
          ) : null}
          {width > 0 && shown !== null ? (
            <div
              className={[styles.marker, dragging ? '' : styles.markerGlide].join(' ')}
              style={{ transform: `translateX(${xCentre(shown, n, width)}px)` }}
            >
              {/* The body shakes on a skip (keyed so a second skip shakes again);
                  the knob presses while the test runs. */}
              <div
                key={shake}
                className={[styles.markerBody, shake > 0 ? styles.markerShake : ''].join(' ')}
                onAnimationEnd={(e) => {
                  if (e.target === e.currentTarget) setShake(0);
                }}
              >
                <i className={[styles.knob, busy ? styles.knobPress : ''].join(' ')} />
              </div>
            </div>
          ) : null}
        </div>
        <div className={styles.labels} aria-hidden>
          {width > 0 && ready ? (
            <>
              <span className={[styles.label, styles.labelGood].join(' ')} style={{ transform: `translateX(${labels.good}px)` }}>
                {goodText}
              </span>
              <span
                className={[styles.label, styles.labelMid, showMid ? '' : styles.hidden].join(' ')}
                style={{ transform: `translateX(${midLeft}px)` }}
              >
                {midText}
              </span>
              <span className={[styles.label, styles.labelBad].join(' ')} style={{ transform: `translateX(${labels.bad}px)` }}>
                {badText}
              </span>
            </>
          ) : null}
        </div>
        {skips.length > 0 ? (
          <p className={styles.legend}>
            <svg className={styles.swatch} viewBox="0 0 12 12" aria-hidden focusable="false">
              <rect x="0.5" y="0.5" width="11" height="11" fill={`url(#${hatchId})`} stroke="currentColor" strokeWidth="1" />
            </svg>
            <span>does not build:</span>
            <span className={styles.legendNums}>{skips.join(', ')}</span>
          </p>
        ) : null}
      </div>

      {!done ? (
        <>
          <div className={shared.btnRow}>
            <button
              type="button"
              className={[shared.btnPrimary, styles.testBtn].join(' ')}
              onClick={runTest}
              disabled={!ready || pick === null}
              aria-busy={busy}
            >
              {busy ? (
                <>
                  Running tests
                  <span className={styles.dots} aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                </>
              ) : (
                'Test this commit'
              )}
            </button>
            <button type="button" className={shared.btn} onClick={anotherRange} disabled={!ready || busy}>
              Another range
            </button>
            {round && round.day !== today ? (
              <button type="button" className={shared.btn} onClick={backToToday} disabled={busy}>
                Today&apos;s range
              </button>
            ) : null}
          </div>
          <Keys items={KEYS} />
        </>
      ) : null}

      <ul className={shared.bar}>
        <li>
          <span className={shared.barLabel}>Tests</span>
          <span className={[shared.barValue, busy || demo ? shared.barValueLive : ''].join(' ')}>
            {view?.tests.length ?? 0}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Par</span>
          <span className={shared.barValue}>{ready ? par : ''}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Commits left</span>
          <span className={shared.barValue}>{view ? left(view) : ''}</span>
        </li>
      </ul>
      <p className={shared.srOnly} aria-live="polite">
        {announce}
      </p>

      {done && round && search ? (
        <div className={shared.result} role="status">
          <h2 className={shared.resultTitle}>{titleLine(tests, par)}</h2>
          <p className={shared.resultBody}>{culpritLine(round.range)}</p>
          <p className={shared.resultMono}>{DIFFSTAT}</p>
          <p className={shared.resultBody}>
            {quip(tests, par)}
            {round.day === today ? ' A new range arrives at midnight.' : ''}
          </p>
          {round.target !== null ? <p className={shared.versus}>{versusLine(tests, round.target)}</p> : null}
          <p className={shared.resultBody}>
            Binary search would have tested <span className={styles.idealPicks}>{idealPicks.join(', ')}</span>.
          </p>
          <div className={styles.replayRow}>
            <button type="button" className={shared.btn} onClick={replayIdeal} aria-pressed={demo !== null}>
              {demo ? 'Stop the replay' : 'Replay the ideal search'}
            </button>
          </div>
        </div>
      ) : null}

      {done && round && search ? (
        <div className={shared.btnRow}>
          <ShareButton text={shareLine(label, search, round.range)} title="Bisect" />
          {round.day !== null ? (
            <>
              <ShareImage
                slug="bisect"
                title="Bisect"
                label={label}
                grid={grid(search)}
                lines={[`${plural(tests, 'test')}, par ${par}`, `${round.range.n} commits`]}
              />
              <ShareButton
                text={challengeText}
                title="Bisect"
                label="Copy challenge link"
                onShare={() => unlockDiscovery('challenger')}
              />
            </>
          ) : null}
          <button type="button" className={shared.btnPrimary} onClick={anotherRange}>
            Another range
          </button>
          {round.day !== today ? (
            <button type="button" className={shared.btn} onClick={backToToday}>
              Today&apos;s range
            </button>
          ) : null}
        </div>
      ) : null}

      {ready && round && search ? (
        <section className={styles.log} aria-label="Session log">
          <div className={styles.entry}>
            <span className={styles.line}>
              <span className={styles.prompt}>$ </span>git bisect start
            </span>
            <span className={styles.line}>
              <span className={styles.prompt}>$ </span>git bisect{' '}
              <span className={styles.verb} data-bad="">
                bad
              </span>
              <span className={styles.annot}>HEAD, commit {n}</span>
            </span>
            <span className={styles.line}>
              <span className={styles.prompt}>$ </span>git bisect good{' '}
              <span className={styles.logHash}>{round.range.commits[0].hash}</span>
              <span className={styles.annot}>commit 1</span>
            </span>
            <span className={styles.status}>{statusLine(n - 2)}</span>
          </div>
          {search.tests.length > 0 ? (
            <ol className={styles.entries}>
              {search.tests.map((t) => (
                <li key={t.no} className={styles.entry}>
                  <span className={styles.line}>
                    <span className={styles.prompt}>$ </span>git bisect{' '}
                    <span
                      className={styles.verb}
                      data-bad={t.verdict === 'bad' ? '' : undefined}
                      data-skip={t.verdict === 'skip' ? '' : undefined}
                    >
                      {t.verdict}
                    </span>
                  </span>
                  <span className={styles.detail}>
                    <span className={styles.logNo}>#{t.no}</span>
                    <span className={styles.logCommit}>
                      <span className={styles.logCommitWord}>commit </span>
                      {t.commit}
                    </span>
                    {t.verdict === 'skip' ? <span className={styles.logNote}>does not build</span> : null}
                    <span className={styles.logHash}>{t.hash}</span>
                    <span className={styles.logMsg}>&quot;{t.message}&quot;</span>
                  </span>
                  <span className={[styles.status, t.left === 0 ? styles.statusFinal : ''].join(' ')}>
                    {statusFor(round.range, t)}
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
        </section>
      ) : null}

      <p className={shared.note}>
        This is <span className={styles.code}>git bisect</span>: tell git one bad commit and one good one with{' '}
        <span className={styles.code}>git bisect start</span>, <span className={styles.code}>git bisect bad</span> and{' '}
        <span className={styles.code}>git bisect good v1.2</span>, and it checks out the middle of the range for you.
        Answer good or bad each time and it names the culprit in about log2(n) steps. A commit that will not build
        gets <span className={styles.code}>git bisect skip</span>, which tells git nothing and costs you a round. Hand
        it a script with <span className={styles.code}>git bisect run</span> and go for coffee;{' '}
        <span className={styles.code}>git bisect reset</span> puts you back where you started.
      </p>
    </div>
  );
}

// The line git prints after a verdict: progress, or the answer.
function statusFor(range: Range, t: Test): string {
  return t.left === 0 ? firstBadLine(range) : statusLine(t.left);
}

// Rebuild a finished day from what was stored. Older entries without the
// picks, or whose picks no longer reach the end, show the collapsed track.
function restore(range: Range, saved: Stored): Search {
  if (!saved.picks || saved.picks.length === 0) return collapsed(range);
  const s = replay(range, saved.picks);
  return isDone(s) ? s : collapsed(range);
}
