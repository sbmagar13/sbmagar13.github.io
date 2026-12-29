'use client';

// Ping: five pairs of cities a day, guess the round trip for light in fibre,
// then one more round measured from the visitor's own browser to Stockholm.
// A challenge link (?c=<day>.<score>) opens that day's pairs with a target.
// All the arithmetic lives in logic.ts; this file is state and rendering.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLatency, useVisitor } from '@/components/Site/visitor';
import { unlockDiscovery } from '@/lib/discoveries';
import { dayIndex, dayLabelFor, mulberry32, seedForDay } from '@/components/Play/lib';
import { useReducedMotion, useStored } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import Keys from '@/components/Play/Keys';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import PingMap from './PingMap';
import {
  GUESS_START,
  MS_MAX,
  MS_MIN,
  ROUNDS,
  SLIDER_STEPS,
  challengeBanner,
  challengeFrom,
  challengeText,
  dailyRounds,
  daySummary,
  finish,
  firstByteMs,
  fmtGuess,
  fmtKm,
  fmtPercent,
  fmtTruth,
  measuredNote,
  measuredRound,
  msToSlider,
  nextStreak,
  nudge,
  nudgeCoarse,
  practiceRound,
  reachPercent,
  scalePercent,
  scoreRound,
  shareCard,
  shareGrid,
  sliderToMs,
  totalQuip,
  verdict,
  versusLine,
  type Band,
  type Challenge,
  type Finished,
  type Place,
  type Round,
  type RoundResult,
  type Streak,
} from './logic';
import { scaleLine, soundLine } from './scale';

const MOBILE_QUERY = '(max-width: 639px)';
const TICKS = [1, 10, 100, 400];
const KEYS = [
  { keys: ['←', '→'], does: 'nudge' },
  { keys: ['-', '+'], does: 'one millisecond' },
  { keys: ['Enter'], does: 'lock in, then next' },
];
// The practice filter: short hops are under 2,500 km, long hops 8,000 km and more.
const HOP_FILTERS: { band: Band | null; label: string }[] = [
  { band: 'near', label: 'Short hops' },
  { band: 'far', label: 'Long hops' },
  { band: null, label: 'Any' },
];

interface PlayState {
  idx: number;
  phase: 'guess' | 'reveal';
  guess: number;
  results: RoundResult[];
}

const FRESH: PlayState = { idx: 0, phase: 'guess', guess: GUESS_START, results: [] };

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

// Eases a number up from zero once, when the target first arrives.
function useCountUp(target: number | null, reduced: boolean): number | null {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    if (target === null) {
      setValue(null);
      return;
    }
    if (reduced) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 700;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - (1 - k) ** 3;
      setValue(k >= 1 ? target : target * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  return value;
}

export default function Game() {
  const mobile = useMediaQuery(MOBILE_QUERY);
  const reduced = useReducedMotion();
  const visitor = useVisitor();
  const { pings } = useLatency();
  const ping = pings['eu-north-1'];

  // Today's pairs come from the visitor's calendar, so they are picked after
  // mount; the server render is an empty board of the same size. A challenge
  // link swaps in the pairs of the day it names, with a score to beat.
  const [day, setDay] = useState<number | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [stored, setStored] = useStored<Finished | null>(day === null ? 'play:ping:pending' : `play:ping:${day}`, null);
  const [streak, setStreak] = useStored<Streak | null>('play:ping:streak', null);
  // A challenge of another day is played in memory only: today's key and the
  // streak stay untouched.
  const [challengeResult, setChallengeResult] = useState<Finished | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const today = dayIndex();
    const c = challengeFrom(new URLSearchParams(window.location.search).get('c'), today);
    setDay(today);
    setChallenge(c);
    setRounds(dailyRounds(mulberry32(seedForDay('ping', c ? c.day : today))));
  }, []);
  useEffect(() => {
    if (day !== null) setReady(true);
  }, [day]);

  // The day whose pairs are on the board, and whether that is not today.
  const puzzleDay = challenge && day !== null && challenge.day !== day ? challenge.day : day;
  const otherDay = puzzleDay !== day;

  const [play, setPlay] = useState<PlayState>(FRESH);
  const [practice, setPractice] = useState(false);
  const [practiceRounds, setPracticeRounds] = useState<Round[]>([]);
  const practiceRand = useRef<() => number>(() => Math.random());
  // Which hops practice deals: in memory only, forgotten on reload.
  const [hops, setHops] = useState<Band | null>(null);

  const you: Place | null = useMemo(
    () => (visitor ? { name: 'you', sub: visitor.label, lat: visitor.pos.lat, lon: visitor.pos.lon, kind: 'you' } : null),
    [visitor],
  );
  const round6: Round | null = useMemo(
    () => (you && ping.status === 'ok' && ping.ms !== null ? measuredRound(you, ping.ms) : null),
    [you, ping.status, ping.ms],
  );

  const result = otherDay ? challengeResult : stored;
  const showingEnd = ready && !practice && result !== null;
  const lastDaily = play.idx === ROUNDS;
  const round: Round | null = practice ? (practiceRounds[play.idx] ?? null) : lastDaily ? round6 : (rounds[play.idx] ?? null);
  // Round six while the measurement is still running: show the map, hold the slider.
  const waiting = !practice && lastDaily && round === null && ping.status !== 'blocked';
  const waitingPlace: Place | null = waiting && you ? you : null;

  const setGuess = useCallback((ms: number) => setPlay((p) => (p.phase === 'guess' ? { ...p, guess: ms } : p)), []);

  const finishGame = useCallback(
    (results: RoundResult[], skipped: boolean) => {
      if (day === null) return;
      const fin = finish(results, skipped);
      if (otherDay) {
        setChallengeResult(fin);
      } else {
        setStored(fin);
        const next = nextStreak(streak, day);
        setStreak(next);
        if (next.count >= 3) unlockDiscovery('ping-streak');
      }
      if (results.some((r) => r.score === 100)) unlockDiscovery('ping-perfect');
      setPlay(FRESH);
    },
    [day, otherDay, streak, setStored, setStreak],
  );

  // Beating the target earns a stamp, also when today's stored result already
  // beats a challenge that arrives afterwards.
  useEffect(() => {
    if (challenge && result && result.total > challenge.score) unlockDiscovery('beat-it');
  }, [challenge, result]);

  const touched = useRef(false);

  // Leave a challenge of another day for today's own pairs.
  const playToday = useCallback(() => {
    if (day === null) return;
    touched.current = false;
    setChallenge(null);
    setChallengeResult(null);
    setRounds(dailyRounds(mulberry32(seedForDay('ping', day))));
    setPractice(false);
    setPlay(FRESH);
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      // the address keeps its param; the board has already moved on
    }
  }, [day]);

  const lockIn = useCallback(() => {
    if (!round) return;
    touched.current = true;
    setPlay((p) => {
      if (p.phase !== 'guess') return p;
      const r: RoundResult = {
        from: round.from.name,
        to: round.to.name,
        km: round.km,
        truth: round.truth,
        guess: p.guess,
        score: scoreRound(p.guess, round.truth),
        measured: round.measured,
      };
      return { ...p, phase: 'reveal', results: [...p.results, r] };
    });
  }, [round]);

  const next = useCallback(() => {
    if (play.phase !== 'reveal') return;
    touched.current = true;
    if (practice) {
      const r = practiceRound(practiceRand.current, undefined, hops);
      setPracticeRounds((rs) => [...rs, r]);
      setPlay((p) => ({ ...p, idx: p.idx + 1, phase: 'guess', guess: GUESS_START }));
      return;
    }
    if (play.idx < ROUNDS - 1) {
      setPlay((p) => ({ ...p, idx: p.idx + 1, phase: 'guess', guess: GUESS_START }));
    } else if (play.idx === ROUNDS - 1) {
      if (ping.status === 'blocked') finishGame(play.results, true);
      else setPlay((p) => ({ ...p, idx: ROUNDS, phase: 'guess', guess: GUESS_START }));
    } else {
      finishGame(play.results, false);
    }
  }, [play, practice, hops, ping.status, finishGame]);

  // If the measurement turns out blocked while round six is waiting, skip it.
  useEffect(() => {
    if (!practice && lastDaily && play.phase === 'guess' && ping.status === 'blocked') finishGame(play.results, true);
  }, [practice, lastDaily, play.phase, play.results, ping.status, finishGame]);

  const startPractice = useCallback(() => {
    practiceRand.current = mulberry32((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
    setPracticeRounds([practiceRound(practiceRand.current, undefined, hops)]);
    setPlay(FRESH);
    setPractice(true);
  }, [hops]);

  const stopPractice = useCallback(() => {
    setPractice(false);
    setPlay(FRESH);
  }, []);

  // Changing the filter mid guess swaps the pair on the board for one that
  // fits; after a reveal it applies from the next pair.
  const chooseHops = useCallback(
    (b: Band | null) => {
      setHops(b);
      if (!practice || play.phase !== 'guess') return;
      const r = practiceRound(practiceRand.current, undefined, b);
      const at = play.idx;
      setPracticeRounds((rs) => rs.map((x, i) => (i === at ? r : x)));
      setPlay((p) => ({ ...p, guess: GUESS_START }));
    },
    [practice, play.phase, play.idx],
  );

  // Keys: Enter locks in or moves on, arrows nudge coarsely when the slider
  // is not focused (it handles its own arrows), - and + nudge by one ms.
  const actions = useRef({ lockIn, next, setGuess, phase: play.phase, guess: play.guess, live: !!round && !showingEnd });
  actions.current = { lockIn, next, setGuess, phase: play.phase, guess: play.guess, live: !!round && !showingEnd };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      const isRange = tag === 'INPUT' && (t as HTMLInputElement).type === 'range';
      if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !isRange) || t?.isContentEditable) return;
      const a = actions.current;
      if (!a.live) return;
      if (e.key === 'Enter') {
        if (tag === 'BUTTON' || tag === 'A') return;
        if (a.phase === 'guess') a.lockIn();
        else a.next();
        e.preventDefault();
        return;
      }
      if (a.phase !== 'guess') return;
      if (e.key === '+' || e.key === '=') {
        a.setGuess(nudge(a.guess, 1));
        e.preventDefault();
      } else if (e.key === '-' || e.key === '_') {
        a.setGuess(nudge(a.guess, -1));
        e.preventDefault();
      } else if (!isRange && (e.key === 'ArrowRight' || e.key === 'ArrowUp')) {
        a.setGuess(nudgeCoarse(a.guess, 1));
        e.preventDefault();
      } else if (!isRange && (e.key === 'ArrowLeft' || e.key === 'ArrowDown')) {
        a.setGuess(nudgeCoarse(a.guess, -1));
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Focus follows the action once the player has started: the slider on a
  // new pair, the Next button on a reveal.
  const rangeRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!touched.current || showingEnd) return;
    if (play.phase === 'guess') rangeRef.current?.focus({ preventScroll: true });
    else nextRef.current?.focus({ preventScroll: true });
  }, [play.phase, play.idx, showingEnd, round]);

  const revealed = play.phase === 'reveal';
  const last = revealed ? play.results[play.results.length - 1] : null;
  const counted = useCountUp(last ? last.truth : null, reduced);
  // The reach bar fills in step with the number counting up (and at once
  // under reduced motion, since the count does too).
  const progress = last && counted !== null && last.truth > 0 ? Math.min(1, counted / last.truth) : 0;
  const runningTotal = play.results.reduce((s, r) => s + r.score, 0);

  // The score in the head flashes once each time it goes up. A counter, so
  // a second rise remounts the number and flashes again; a reset to zero
  // for a new game does not.
  const prevTotal = useRef(0);
  const [scoreFlash, setScoreFlash] = useState(0);
  useEffect(() => {
    if (runningTotal > prevTotal.current) setScoreFlash((k) => k + 1);
    prevTotal.current = runningTotal;
  }, [runningTotal]);

  // ---- end card ------------------------------------------------------------

  if (showingEnd && result && day !== null && puzzleDay !== null) {
    const share = shareCard(result, dayLabelFor(puzzleDay));
    const link = challengeText(result.total, puzzleDay, day);
    const summary = daySummary(result.results);
    const streakLine = otherDay
      ? stored
        ? 'Today’s pairs are done too.'
        : 'Today’s five pairs are still waiting.'
      : streak && streak.count > 1
        ? `Day ${streak.count} in a row.`
        : 'Come back tomorrow for five new pairs.';
    return (
      <div className={styles.game}>
        <section className={shared.result} aria-live="polite">
          <h2 className={shared.resultTitle}>
            {result.total} out of {result.max} {otherDay ? `on the pairs from ${dayLabelFor(puzzleDay)}` : 'today'}
          </h2>
          <p className={shared.resultBody}>
            {totalQuip(result.total, result.max)}{' '}
            {result.skipped
              ? 'Round 6 skipped: your browser could not measure a round trip to Stockholm, probably a content blocker. '
              : ''}
            <span className={styles.streak}>{streakLine}</span>
          </p>
          {summary ? (
            <p className={shared.resultBody} data-summary>
              {summary}
            </p>
          ) : null}
          {challenge ? <p className={shared.versus}>{versusLine(result.total, challenge.score)}</p> : null}
          <p className={styles.share} data-share>
            {share.split('\n').map((line, i) => (
              <span key={i} className={styles.shareLine}>
                {line}
              </span>
            ))}
          </p>
          <div className={shared.btnRow}>
            <ShareButton text={share} title="Ping" />
            <ShareImage
              slug="ping"
              title="Ping"
              label={dayLabelFor(puzzleDay)}
              grid={shareGrid(result)}
              lines={[`${result.total} out of ${result.max}`]}
            />
            <ShareButton
              text={link}
              title="Ping"
              label="Copy challenge link"
              onShare={() => unlockDiscovery('challenger')}
            />
            {otherDay ? (
              <button type="button" className={shared.btn} onClick={playToday}>
                Play today&rsquo;s pairs
              </button>
            ) : null}
            <button type="button" className={shared.btn} onClick={startPractice}>
              Practice
            </button>
          </div>
        </section>
        <Note />
      </div>
    );
  }

  // ---- a round ----------------------------------------------------------------

  const headRound = practice
    ? `Practice, pair ${play.idx + 1}`
    : lastDaily
      ? 'Round 6 of 6, from you'
      : `Round ${play.idx + 1} of ${ROUNDS}`;
  const question = lastDaily
    ? 'Your browser to Stockholm, measured a moment ago. How many milliseconds?'
    : 'Light in glass, there and back. How many milliseconds?';
  const routeText = round
    ? round.measured
      ? `You to Stockholm (${round.from.sub}, by your clock)`
      : `${round.from.name}, ${round.from.sub} to ${round.to.name}, ${round.to.sub}`
    : waitingPlace
      ? `You to Stockholm (${waitingPlace.sub}, by your clock)`
      : '';
  const nextLabel = practice ? 'Next pair' : lastDaily || (play.idx === ROUNDS - 1 && ping.status === 'blocked') ? 'See the total' : 'Next';
  const live = round
    ? revealed && last
      ? `The answer is ${fmtTruth(last.truth)} ms. You said ${fmtGuess(last.guess)} ms. ${last.score} out of 100.`
      : `${headRound}. ${routeText}.`
    : waiting
      ? 'Measuring your round trip to Stockholm.'
      : '';

  return (
    <div className={styles.game}>
      {challenge && day !== null && !practice ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>{challengeBanner(challenge, day)}</span>
        </div>
      ) : null}
      <div className={styles.head}>
        <span className={styles.headRound}>{ready ? headRound : 'Loading today’s pairs'}</span>
        {practice ? (
          <button type="button" className={styles.headLink} onClick={stopPractice}>
            {otherDay ? 'Back to the result' : 'Back to today’s result'}
          </button>
        ) : (
          <span className={styles.headScore}>
            Score{' '}
            <b key={scoreFlash} className={scoreFlash > 0 ? styles.scoreUp : ''}>
              {runningTotal}
            </b>
          </span>
        )}
      </div>
      {practice ? (
        <div className={styles.filters} role="group" aria-label="Hop length">
          <span className={styles.filtersLabel}>Hops</span>
          {HOP_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={styles.filter}
              aria-pressed={hops === f.band}
              onClick={() => chooseHops(f.band)}
            >
              {f.label}
            </button>
          ))}
        </div>
      ) : null}

      {round ? (
        <PingMap from={round.from} to={round.to} revealed={revealed} mobile={mobile} />
      ) : waitingPlace ? (
        <PingMap from={waitingPlace} to={measuredRound(waitingPlace, 1).to} revealed={false} mobile={mobile} />
      ) : (
        <div className={`${styles.map} ${mobile ? styles.mapMobile : ''}`} aria-hidden />
      )}

      <p className={shared.srOnly} aria-live="polite">
        {live}
      </p>

      <div className={styles.panel}>
        {revealed && last && round ? (
          <>
            <p className={styles.route}>
              {round.measured ? 'You to Stockholm' : `${round.from.name} to ${round.to.name}`}, {fmtKm(last.km)}
            </p>
            <p className={styles.verdict}>{verdict(last.score)}</p>
            <div className={styles.readoutRow} aria-hidden>
              <span className={styles.readout}>
                {/* Keyed on the round so the press plays on every Lock in. */}
                <span key={play.idx} className={`${styles.big} ${styles.bigLive} ${styles.bigPress}`}>
                  {fmtTruth(counted ?? 0)}
                </span>
                <span className={styles.unit}>ms</span>
              </span>
            </div>
            {/* The rest arrives in reading order, one beat apart. */}
            {!last.measured ? (
              <p className={`${styles.scale} ${styles.enter} ${styles.enter1}`} data-scale>
                {scaleLine(last.truth)} <span className={`${styles.fade} ${styles.enter2}`}>{soundLine(last.truth)}</span>
              </p>
            ) : null}
            <ul className={`${shared.bar} ${styles.enter} ${styles.enter3}`} aria-hidden>
              <li>
                <span className={shared.barLabel}>You said</span>
                <span className={shared.barValue}>{fmtGuess(last.guess)} ms</span>
              </li>
              <li>
                <span className={shared.barLabel}>Distance</span>
                <span className={shared.barValue}>{fmtKm(last.km)}</span>
              </li>
              <li>
                <span className={shared.barLabel}>Score</span>
                <span className={shared.barValue}>{last.score} / 100</span>
              </li>
            </ul>
            <div className={`${styles.reach} ${styles.enter} ${styles.enter4}`} data-reach>
              <div className={styles.reachTrack} aria-hidden>
                <span className={styles.reachFill} style={{ width: `${reachPercent(last.km) * progress}%` }} />
              </div>
              <span className={styles.reachText}>
                {fmtPercent(reachPercent(last.km))} of the way to the far side of the Earth
              </span>
            </div>
            {last.measured ? (
              <p className={`${shared.note} ${styles.enter} ${styles.enter5}`}>{measuredNote(last.km, last.truth)}</p>
            ) : (
              <p className={`${styles.request} ${styles.enter} ${styles.enter5}`} data-request>
                Over HTTPS on this path, the first byte needs at least three round trips: TCP handshake, TLS 1.3
                handshake, then the request. That is at least{' '}
                <span className={styles.requestValue}>{fmtTruth(firstByteMs(last.truth))} ms</span> before anything
                arrives, with the server right there in {last.to}.
              </p>
            )}
            <div className={shared.btnRow}>
              <button type="button" ref={nextRef} className={shared.btnPrimary} onClick={next}>
                {nextLabel}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.route}>{routeText || ' '}</p>
            <p className={styles.question}>{ready ? question : ' '}</p>
            <div className={styles.readoutRow}>
              <label htmlFor="ping-guess" className={styles.sliderLabel}>
                Your guess, in milliseconds
              </label>
              <output htmlFor="ping-guess" className={styles.readout} aria-hidden>
                <span className={styles.big}>{fmtGuess(play.guess)}</span>
                <span className={styles.unit}>ms</span>
              </output>
            </div>
            <div className={styles.sliderRow}>
              <button
                type="button"
                className={styles.nudge}
                onClick={() => setGuess(nudge(play.guess, -1))}
                disabled={!round || play.guess <= MS_MIN}
                aria-label="One millisecond less"
              >
                -
              </button>
              <div className={styles.track}>
                <input
                  id="ping-guess"
                  ref={rangeRef}
                  type="range"
                  className={styles.range}
                  min={0}
                  max={SLIDER_STEPS}
                  step={1}
                  value={msToSlider(play.guess)}
                  onChange={(e) => setGuess(sliderToMs(Number(e.target.value)))}
                  onKeyDown={(e) => {
                    // The native arrow step is a slider position, which below
                    // about 25 ms is less than the rounding and goes nowhere.
                    // Nudge the way the body keys do instead.
                    if (e.metaKey || e.ctrlKey || e.altKey) return;
                    const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
                    if (dir === 0) return;
                    setGuess(nudgeCoarse(play.guess, dir));
                    e.preventDefault();
                  }}
                  disabled={!round}
                  aria-valuemin={MS_MIN}
                  aria-valuemax={MS_MAX}
                  aria-valuenow={play.guess}
                  aria-valuetext={`${fmtGuess(play.guess)} ms`}
                />
                <div className={styles.ticks} aria-hidden>
                  {TICKS.map((t, i) => (
                    <span
                      key={t}
                      className={`${styles.tick} ${i === 0 ? styles.tickFirst : i === TICKS.length - 1 ? styles.tickLast : ''}`}
                      style={{ left: `${scalePercent(t)}%` }}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className={styles.nudge}
                onClick={() => setGuess(nudge(play.guess, 1))}
                disabled={!round || play.guess >= MS_MAX}
                aria-label="One millisecond more"
              >
                +
              </button>
            </div>
            <Keys items={KEYS} />
            {waiting ? <p className={styles.waiting}>Measuring your round trip to Stockholm, hold on.</p> : null}
            <div className={shared.btnRow}>
              <button type="button" className={shared.btnPrimary} onClick={lockIn} disabled={!round}>
                Lock in
              </button>
            </div>
          </>
        )}
      </div>

      <Note />
    </div>
  );
}

function Note() {
  return (
    <p className={shared.note}>
      The answer is the round trip for light in optical fibre along the great circle: 2 &times; distance &divide;
      204,000 km/s. Fibre has a refractive index of about 1.47, so light in it runs at roughly 204,000 km/s, two
      thirds of its speed in vacuum. Real packets usually take 1.5 to 2.5 times longer, because cables follow
      coasts and pass through routers.
    </p>
  );
}
