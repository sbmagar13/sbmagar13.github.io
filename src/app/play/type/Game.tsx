'use client';

// Runbook: a typing test made of real shell. Three modes share one board:
// today's five line runbook (kept, one result a day), a thirty second
// sprint, and six scripted incidents with a timeline at the end. Once a
// command is typed, the board says what it does. A challenge link, ?c=,
// opens a day's runbook with somebody's speed to beat; another day's is
// played in memory only. The reducer, the stats and the share text live in
// logic.ts; this file is state and drawing.

import { useCallback, useEffect, useRef, useState } from 'react';
import { dayIndex, dayLabelFor, fmtMs, parseChallenge, readStore, seedForDay, writeStore } from '@/components/Play/lib';
import { useRaf, useReducedMotion, useStored } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import Keys, { type KeyHint } from '@/components/Play/Keys';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import { INCIDENTS, findIncident, type Incident } from './incidents';
import {
  type Challenge,
  type Daily,
  type IncidentBest,
  type LineResult,
  type Mode,
  type State,
  type Stroke,
  RUNBOOK_LINES,
  SLUG,
  accuracy,
  applyValue,
  challengeBanner,
  challengeFor,
  challengeText,
  charStates,
  currentLine,
  dailyResult,
  elapsedMs,
  enter,
  finish,
  fmtSeconds,
  hashFor,
  incidentFromHash,
  isOver,
  keyName,
  lastDone,
  linesDone,
  mostMistyped,
  newIncident,
  newRunbook,
  newSprint,
  nextLine,
  remainingMs,
  shareDaily,
  shareText,
  slowestKeys,
  typeChar,
  versusLine,
  wpm,
  wpmQuip,
} from './logic';

const BEST_KEY = (slug: string) => `play:${SLUG}:incident:${slug}`;

function readBests(): Record<string, IncidentBest> {
  const out: Record<string, IncidentBest> = {};
  for (const inc of INCIDENTS) {
    const b = readStore<IncidentBest | null>(BEST_KEY(inc.slug), null);
    if (b && typeof b.ms === 'number' && typeof b.wpm === 'number') out[inc.slug] = b;
  }
  return out;
}

function setHash(slug: string | null) {
  const want = hashFor(slug);
  if (window.location.hash === want) return;
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${want}`);
}

// Drop ?c= from the address, keeping the hash and the rest of the query.
function stripChallenge() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('c')) return;
  params.delete('c');
  const q = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`);
}

const KEYS_PLAY: KeyHint[] = [
  { keys: ['Esc'], does: 'restart' },
  { keys: ['Enter'], does: 'next line, once it is full' },
  { keys: ['Backspace'], does: 'fix a mistake' },
];

const KEYS_PICK: KeyHint[] = [{ keys: ['1', 'to', '6'], does: 'pick an incident' }];

export default function Game() {
  const reduced = useReducedMotion();
  // Today's runbook depends on the visitor's calendar, the incident on the
  // url hash, and the kept results on storage: all read after mount, so the
  // server render is an empty board.
  const [today, setToday] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('runbook');
  const [slug, setSlug] = useState<string | null>(null);
  // From ?c=: a day's runbook and somebody's speed on it. Null when none.
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [game, setGame] = useState<State | null>(null);
  const [now, setNow] = useState(0);
  const [focused, setFocused] = useState(false);
  const [replay, setReplay] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const [best, setBest] = useStored<number>(`play:${SLUG}:best`, 0);
  const [bests, setBests] = useState<Record<string, IncidentBest>>({});
  const [stored, setStored] = useStored<Daily | null>(
    today === null ? `play:${SLUG}:pending` : `play:${SLUG}:${today}`,
    null,
  );
  const input = useRef<HTMLInputElement>(null);
  const lastTick = useRef(0);
  const focusNext = useRef(false);
  // The incident card just chosen: it inks in for a beat before the board.
  const [chosen, setChosen] = useState<string | null>(null);
  const pickTimer = useRef(0);
  // The line just finished, sliding out while the next one fades in.
  const [exiting, setExiting] = useState<{ key: number; text: string } | null>(null);
  const prevDone = useRef(0);

  useEffect(() => {
    const t = dayIndex();
    const c = challengeFor(parseChallenge(new URLSearchParams(window.location.search).get('c')), t);
    const inc = incidentFromHash(window.location.hash);
    setToday(t);
    setBests(readBests());
    if (inc) {
      // The hash names an incident, so that opens. A challenge for today
      // waits for the runbook; one for another day has no board to live
      // on, so it goes.
      const keep = c && c.day === t ? c : null;
      if (c && !keep) stripChallenge();
      setChallenge(keep);
      setMode('incident');
      setSlug(inc.slug);
      setGame(newIncident(inc));
    } else {
      setChallenge(c);
      setGame(newRunbook(seedForDay(SLUG, c ? c.day : t)));
    }
  }, []);
  // Ready in the same commit as the kept result loads, so a finished day
  // never flashes its first line.
  useEffect(() => {
    if (today !== null) setReady(true);
  }, [today]);

  // The day whose runbook is on the board: today, unless a challenge link
  // points at an earlier one. That runbook is played and compared, never
  // written as today's result.
  const runDay = challenge ? challenge.day : today;
  const foreign = challenge !== null && today !== null && challenge.day !== today;

  const start = useCallback(
    (m: Mode, s: string | null, focus = false, day: number | null = runDay) => {
      setMode(m);
      setSlug(s);
      setNow(0);
      setNewBest(false);
      if (m === 'runbook') setGame(day === null ? null : newRunbook(seedForDay(SLUG, day)));
      else if (m === 'sprint') setGame(newSprint());
      else {
        const inc = findIncident(s);
        setGame(inc ? newIncident(inc) : null);
      }
      setHash(m === 'incident' ? s : null);
      focusNext.current = focus && !(m === 'incident' && !s);
    },
    [runDay],
  );

  // Another day's runbook lives only while it is on the board. Leaving it
  // forgets the challenge and drops ?c= from the address; the link brings
  // it back. A challenge for today stays through a sprint or an incident.
  const leaveChallenge = useCallback(() => {
    if (!foreign) return;
    setChallenge(null);
    stripChallenge();
  }, [foreign]);

  const backToToday = useCallback(() => {
    leaveChallenge();
    setReplay(false);
    start('runbook', null, true, today);
  }, [leaveChallenge, start, today]);

  // A link pasted into this tab changes only the hash, so follow it too.
  // Our own replaceState never fires this event.
  useEffect(() => {
    const onHash = () => {
      const inc = incidentFromHash(window.location.hash);
      if (!inc) return;
      leaveChallenge();
      start('incident', inc.slug, true);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [start, leaveChallenge]);

  useEffect(() => {
    if (focusNext.current) {
      focusNext.current = false;
      input.current?.focus({ preventScroll: true });
    }
  });

  // Clock. Ten updates a second is plenty for a number in a bar.
  const running = game !== null && game.startedAt !== null && game.endedAt === null;
  useRaf((_, t) => {
    if (t - lastTick.current < 100) return;
    lastTick.current = t;
    const n = Date.now();
    setNow(n);
    if (game && game.mode === 'sprint' && remainingMs(game, n) <= 0) {
      setGame((s) => (s ? finish(s, n) : s));
    }
  }, running);

  // The end of a run: stamps, the sprint best, today's kept result, and
  // the per incident best. Each written once. Another day's runbook, from
  // a challenge link, is not kept.
  const endedAt = game?.endedAt ?? null;
  useEffect(() => {
    if (!game || endedAt === null) return;
    const w = wpm(game, endedAt);
    const a = accuracy(game);
    const ms = elapsedMs(game, endedAt);
    if (w >= 80 && a >= 90) unlockDiscovery('fast-fingers');
    if (game.mode === 'sprint' && w > best) {
      setBest(w);
      setNewBest(true);
    }
    if (game.mode === 'runbook' && !foreign && today !== null && stored === null) {
      setStored(dailyResult(game, endedAt));
    }
    if (game.mode === 'incident' && game.incident) {
      const prev = bests[game.incident];
      if (!prev || ms < prev.ms) {
        const b: IncidentBest = { ms, wpm: w };
        writeStore(BEST_KEY(game.incident), b);
        setBests((x) => ({ ...x, [game.incident as string]: b }));
        setNewBest(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endedAt]);

  // ---- what is on screen ---------------------------------------------------

  const picker = mode === 'incident' && slug === null;
  // Today's kept result stands in for the board only while the game is
  // untouched; a run that just finished keeps its own end card.
  const fresh = game !== null && game.startedAt === null;
  const dailyKept = mode === 'runbook' && !foreign && ready && stored !== null && !replay && fresh;
  const over = game !== null && isOver(game);
  const live = game !== null && !over && !picker && !dailyKept;
  const line = game ? currentLine(game) : '';
  // After the last line there is nothing left to type; keep it on the
  // board, fully typed, so the board does not empty.
  const shownLine = game && over && !line ? (game.steps[game.lineIdx - 1]?.text ?? '') : line;
  const shownTyped = game && over && !line ? shownLine : (game?.typed ?? '');
  const states = charStates(shownLine, shownTyped);
  const preview = game && !over ? nextLine(game) : null;
  const t = over ? (game?.endedAt ?? now) : now;
  const liveWpm = game ? wpm(game, t) : 0;
  const acc = game ? accuracy(game) : 100;
  const elapsed = game ? elapsedMs(game, t) : 0;
  const remaining = game ? remainingMs(game, t) : 30_000;
  const total = game?.total ?? RUNBOOK_LINES;
  const label = runDay !== null ? dayLabelFor(runDay) : '';
  const incident: Incident | null = findIncident(slug);
  // What the last line did, shown while the next one is typed.
  const teach = game && !over ? lastDone(game) : null;

  const restart = useCallback(() => {
    if (picker) return;
    if (mode === 'runbook' && !foreign && stored !== null) setReplay(true);
    start(mode, slug, true);
  }, [picker, start, mode, slug, stored, foreign]);

  const pick = useCallback(
    (s: string) => {
      if (reduced) {
        start('incident', s, true);
        return;
      }
      setChosen(s);
      window.clearTimeout(pickTimer.current);
      pickTimer.current = window.setTimeout(() => {
        setChosen(null);
        start('incident', s, true);
      }, 150);
    },
    [start, reduced],
  );
  useEffect(() => () => window.clearTimeout(pickTimer.current), []);

  // A line was completed: keep its text for the slide out. Not on the last
  // line, which stays on the board under the end card.
  const doneCount = game?.done.length ?? 0;
  useEffect(() => {
    if (game && doneCount > prevDone.current && !isOver(game)) {
      setExiting({ key: doneCount, text: game.done[doneCount - 1].text });
    }
    prevDone.current = doneCount;
  }, [game, doneCount]);

  // On a desktop, just start typing: the first key counts and focuses the
  // field. Caught in the capture phase so the site's vim keys, which listen
  // on the window, do not see it. The field handles its own keys. In the
  // picker, 1 to 6 choose. Esc restarts from anywhere on the page.
  const act = useRef<{
    ready: boolean;
    live: boolean;
    picker: boolean;
    restart: () => void;
    pick: (s: string) => void;
    type: (ch: string, n: number) => void;
  }>({ ready: false, live: false, picker: false, restart: () => undefined, pick: () => undefined, type: () => undefined });
  act.current = {
    ready,
    live,
    picker,
    restart,
    pick,
    type: (ch: string, n: number) => setGame((s) => (s ? typeChar(s, ch, n) : s)),
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el === input.current) return;
      if (
        el &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      )
        return;
      const a = act.current;
      if (!a.ready) return;
      if (e.key === 'Escape') {
        if (a.picker) return;
        e.preventDefault();
        e.stopPropagation();
        a.restart();
        return;
      }
      if (a.picker) {
        if (/^[1-6]$/.test(e.key)) {
          const inc = INCIDENTS[Number(e.key) - 1];
          if (inc) {
            e.preventDefault();
            e.stopPropagation();
            a.pick(inc.slug);
          }
        }
        return;
      }
      if (!a.live) return;
      if (el && (el.tagName === 'BUTTON' || el.tagName === 'A')) return;
      const printable = e.key.length === 1;
      if (!printable && e.key !== 'Backspace') return;
      e.preventDefault();
      e.stopPropagation();
      input.current?.focus({ preventScroll: true });
      if (printable) a.type(e.key, Date.now());
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    const n = Date.now();
    setGame((s) => (s ? applyValue(s, v, n) : s));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const n = Date.now();
      setGame((s) => (s ? enter(s, n) : s));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      restart();
    }
  };

  const metaLeft = !game
    ? ''
    : over
      ? mode === 'sprint'
        ? 'Time'
        : mode === 'incident'
          ? 'Recovered'
          : 'Runbook complete'
      : mode === 'sprint'
        ? `${linesDone(game)} ${linesDone(game) === 1 ? 'line' : 'lines'} done`
        : `${mode === 'incident' ? 'Step' : 'Line'} ${Math.min(game.lineIdx + 1, total)} of ${total}`;
  const metaRight = over ? (
    ''
  ) : focused ? (
    <span className={styles.keysOnly}>Esc restarts</span>
  ) : (
    'Click or tap here, then type'
  );

  const announce = !game
    ? ''
    : over
      ? `Finished. ${liveWpm} words per minute, ${acc} percent accuracy, ${fmtSeconds(elapsed)}.`
      : `${teach ? `${teach.does} ` : ''}${mode === 'sprint' ? 'Next' : `${mode === 'incident' ? 'Step' : 'Line'} ${game.lineIdx + 1} of ${total}`}: ${line}`;

  const headLine =
    mode === 'runbook' && foreign ? (
      <>
        The runbook from <span className={styles.mono}>{label}</span>
      </>
    ) : mode === 'runbook' ? (
      <>
        Today&rsquo;s runbook, <span className={styles.mono}>{ready ? label : ''}</span>
        {replay ? ', typed again, not kept' : ''}
      </>
    ) : mode === 'sprint' ? (
      <>Thirty seconds, as many lines as you can. Not kept, except the best.</>
    ) : incident ? (
      <>
        <strong className={styles.headTitle}>{incident.title}.</strong> {incident.situation}
      </>
    ) : (
      <>Six incidents, scripted. Pick one; the clock runs from your first key to the last step.</>
    );

  const shareNow = game && over ? shareText(game, game.endedAt ?? now, label) : '';

  // The challenge belongs to the runbook; a sprint or an incident has no
  // target. The speed on the card is the kept result, or the run that just
  // ended; faster wins.
  const target = mode === 'runbook' && challenge ? challenge.score : null;
  const yours = dailyKept && stored ? stored.wpm : mode === 'runbook' && over ? liveWpm : null;
  const versus = target !== null && yours !== null ? versusLine(yours, target) : null;
  const won = target !== null && yours !== null && yours > target;
  useEffect(() => {
    if (won) unlockDiscovery('beat-it');
  }, [won]);
  const challengeLink =
    yours !== null && yours >= 1 && runDay !== null ? challengeText(runDay, yours, !foreign) : null;

  return (
    <div className={[styles.wrap, reduced ? styles.still : ''].join(' ')}>
      {target !== null ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>{challengeBanner(target, !foreign, label)}</span>
        </div>
      ) : null}

      <div className={styles.modes} role="group" aria-label="Mode">
        <button
          type="button"
          className={styles.mode}
          aria-pressed={mode === 'runbook'}
          disabled={!ready}
          onClick={backToToday}
        >
          Today&rsquo;s runbook
        </button>
        <button
          type="button"
          className={styles.mode}
          aria-pressed={mode === 'sprint'}
          disabled={!ready}
          onClick={() => {
            leaveChallenge();
            start('sprint', null, true);
          }}
        >
          30 seconds
        </button>
        <button
          type="button"
          className={styles.mode}
          aria-pressed={mode === 'incident'}
          disabled={!ready}
          onClick={() => {
            leaveChallenge();
            start('incident', null);
          }}
        >
          Incident
        </button>
      </div>

      <p className={styles.head}>{ready ? headLine : ' '}</p>

      {picker ? (
        <ol className={styles.picker} aria-label="Incidents">
          {INCIDENTS.map((inc, i) => {
            const b = bests[inc.slug];
            return (
              <li key={inc.slug}>
                <button
                  type="button"
                  className={`${styles.pick} ${chosen === inc.slug ? styles.pickChosen : ''}`}
                  onClick={() => pick(inc.slug)}
                >
                  <span className={styles.pickKey} aria-hidden>
                    {i + 1}
                  </span>
                  <span className={styles.pickBody}>
                    <span className={styles.pickTitle}>{inc.title}</span>
                    <span className={styles.pickSit}>{inc.situation}</span>
                  </span>
                  <span className={styles.pickMeta}>
                    {inc.steps.length} steps{b ? `, best ${fmtSeconds(b.ms)}` : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {!picker && !dailyKept ? (
        <>
          <div
            className={[shared.board, styles.board, focused ? '' : styles.idle].join(' ')}
            data-won={over ? '' : undefined}
            onClick={() => input.current?.focus()}
            onMouseDown={(e) => e.preventDefault()}
          >
            <input
              ref={input}
              className={styles.input}
              type="text"
              value={game?.typed ?? ''}
              onChange={onChange}
              onKeyDown={onKeyDown}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              disabled={!live}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              enterKeyHint="next"
              aria-label={line ? `Type this line: ${line}` : 'Type the line shown'}
            />
            <p className={styles.meta} aria-hidden>
              <span>{metaLeft}</span>
              <span>{metaRight}</span>
            </p>
            {/* The line is keyed so a new one fades in; the finished one
                slides out on top, out of the flow, so nothing shifts. The
                last line keeps its key, since it stays on the board. */}
            <div className={styles.lineWrap}>
              <p
                key={game ? Math.min(game.lineIdx, game.total === null ? Infinity : game.total - 1) : 0}
                className={`${styles.line} ${styles.lineIn}`}
                aria-hidden
                data-line
              >
                {shownLine.split('').map((ch, i) => (
                  <span key={i}>
                    {i === shownTyped.length && !over ? <span className={styles.caret} /> : null}
                    <span
                      className={`${styles.ch} ${states[i] === 'correct' ? styles.ok : states[i] === 'wrong' ? styles.bad : ''}`}
                    >
                      {ch}
                    </span>
                  </span>
                ))}
                {shownTyped.length >= shownLine.length && !over && shownLine ? <span className={styles.caret} /> : null}
              </p>
              {exiting && !reduced ? (
                <p
                  key={`out-${exiting.key}`}
                  className={`${styles.line} ${styles.lineOut}`}
                  aria-hidden
                  onAnimationEnd={() => setExiting(null)}
                >
                  {exiting.text}
                </p>
              ) : null}
            </div>
            <p className={styles.next} aria-hidden>
              {preview ?? ''}
            </p>
          </div>

          {/* What the last line did, while the next one is typed. */}
          <div className={styles.teach} aria-hidden>
            {teach && game ? (
              <p key={game.done.length} className={styles.teachIn}>
                <span className={teach.kind === 'shell' ? styles.teachCmd : styles.teachSaid}>{teach.text}</span>
                <span className={styles.teachDoes}>{teach.does}</span>
              </p>
            ) : null}
          </div>

          <ul className={shared.bar}>
            <li>
              <span className={shared.barLabel}>Words per minute</span>
              {/* Keyed on the lines done, so the value flashes once per completed line. */}
              <span
                key={doneCount}
                className={[
                  shared.barValue,
                  running ? shared.barValueLive : '',
                  running && doneCount > 0 ? styles.wpmFlash : '',
                ].join(' ')}
              >
                {liveWpm}
              </span>
            </li>
            <li>
              <span className={shared.barLabel}>Accuracy</span>
              <span className={shared.barValue}>{acc}%</span>
            </li>
            <li>
              <span className={shared.barLabel}>{mode === 'sprint' ? 'Left' : 'Elapsed'}</span>
              <span className={shared.barValue}>{fmtSeconds(mode === 'sprint' ? remaining : elapsed)}</span>
            </li>
          </ul>
        </>
      ) : null}

      <p className={shared.srOnly} aria-live="polite">
        {announce}
      </p>

      {/* Today's runbook, already done: the kept result and the lines. */}
      {dailyKept && stored && game ? (
        <section className={shared.result} aria-live="polite">
          <h2 className={shared.resultTitle}>
            {stored.wpm} wpm, {stored.acc}% accuracy
          </h2>
          <p className={shared.resultBody}>
            Today&rsquo;s runbook is done. Time to recovery: {fmtSeconds(stored.ms)}. A new one arrives at midnight.
          </p>
          {versus ? <p className={shared.versus}>{versus}</p> : null}
          <p className={shared.resultMono} data-share>
            {shareDaily(stored, label).split('\n')[0]}
          </p>
          <div className={shared.btnRow}>
            <ShareButton text={shareDaily(stored, label)} title="Runbook" />
            <ShareImage
              slug="type"
              title="Runbook"
              label={label}
              grid={stored.grid}
              lines={[`${stored.wpm} wpm, ${stored.acc}% accuracy`, `Recovered in ${fmtSeconds(stored.ms)}`]}
            />
            {challengeLink ? (
              <ShareButton
                text={challengeLink}
                title="Runbook"
                label="Copy challenge link"
                onShare={() => unlockDiscovery('challenger')}
              />
            ) : null}
            <button type="button" className={shared.btn} onClick={restart}>
              Type it again, not kept
            </button>
          </div>
          <Keys items={KEYS_PLAY} />
          <Steps title="Today's lines" steps={game.steps.map((s) => ({ ...s, ms: -1, mistakes: 0 }))} />
        </section>
      ) : null}

      {/* The end card for a run that just finished. */}
      {game && over && !dailyKept ? (
        <section className={shared.result} role="status" data-end>
          {mode === 'incident' ? (
            <>
              <h2 className={shared.resultTitle}>Time to recovery: {fmtSeconds(elapsed)}</h2>
              <p className={shared.resultBody}>
                {incident?.title ?? 'Incident'}, {game.done.length} steps at {liveWpm} wpm, {acc}% accuracy.{' '}
                {newBest
                  ? 'Your best on this one.'
                  : slug && bests[slug]
                    ? `Your best on this one is ${fmtSeconds(bests[slug].ms)}.`
                    : ''}
              </p>
            </>
          ) : (
            <>
              <h2 className={shared.resultTitle}>
                {liveWpm} wpm, {acc}% accuracy
              </h2>
              <p className={shared.resultBody}>
                {mode === 'runbook'
                  ? `Time to recovery: ${fmtSeconds(elapsed)}.`
                  : `${linesDone(game)} ${linesDone(game) === 1 ? 'line' : 'lines'} in 30 seconds.`}{' '}
                {mode === 'sprint' ? (newBest ? 'A new best.' : best > 0 ? `Your best is ${best} wpm.` : '') : ''}
                {mode === 'runbook' && foreign ? "Not today's, so not kept. Today's runbook is a button away." : ''}
                {mode === 'runbook' && !foreign && replay && stored
                  ? `Today's kept result stays at ${stored.wpm} wpm.`
                  : ''}
                {mode === 'runbook' && !foreign && !replay ? 'A new runbook arrives at midnight.' : ''}
                {acc < 90 ? ' A wrong flag costs more than a slow one; ease off a little.' : ''}
              </p>
              <p className={shared.resultBody}>{wpmQuip(liveWpm, acc)}</p>
              {versus ? <p className={shared.versus}>{versus}</p> : null}
            </>
          )}
          {mode === 'runbook' ? (
            <p className={shared.resultMono} data-share>
              {shareNow.split('\n')[0]}
            </p>
          ) : null}

          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={restart}>
              Run it again
            </button>
            {mode === 'incident' ? (
              <button type="button" className={shared.btn} onClick={() => start('incident', null)}>
                Pick another
              </button>
            ) : null}
            {foreign ? (
              <button type="button" className={shared.btn} onClick={backToToday}>
                Today&rsquo;s runbook
              </button>
            ) : null}
            <ShareButton text={shareNow} title="Runbook" />
            {mode === 'runbook' ? (
              <ShareImage
                slug="type"
                title="Runbook"
                label={label}
                grid={dailyResult(game, game.endedAt ?? now).grid}
                lines={[`${liveWpm} wpm, ${acc}% accuracy`, `Recovered in ${fmtSeconds(elapsed)}`]}
              />
            ) : null}
            {challengeLink ? (
              <ShareButton
                text={challengeLink}
                title="Runbook"
                label="Copy challenge link"
                onShare={() => unlockDiscovery('challenger')}
              />
            ) : null}
          </div>
          <Keys items={KEYS_PLAY} />

          <Analytics strokes={game.strokes} />
          <Steps title={mode === 'incident' ? 'Timeline' : 'What you typed'} steps={game.done} />
        </section>
      ) : null}

      {!over && !dailyKept ? (
        <>
          <div className={shared.btnRow}>
            {picker ? null : (
              <button type="button" className={shared.btn} onClick={restart} disabled={!game}>
                Restart
              </button>
            )}
            {foreign ? (
              <button type="button" className={shared.btn} onClick={backToToday}>
                Today&rsquo;s runbook
              </button>
            ) : null}
          </div>
          <Keys items={picker ? KEYS_PICK : KEYS_PLAY} />
        </>
      ) : null}

      <p className={shared.note}>
        Words per minute counts five characters as a word, the usual convention. Time to recovery runs from your first
        key to the last character of the last line.
      </p>
    </div>
  );
}

// The lines of a run, each with its time and what it does. A negative time
// means there is none to show (today's lines, listed from a kept result).
function Steps({ title, steps }: { title: string; steps: LineResult[] }) {
  if (steps.length === 0) return null;
  return (
    <section className={styles.steps} aria-label={title}>
      <h3 className={styles.stepsTitle}>{title}</h3>
      <ol className={styles.stepList}>
        {steps.map((s, i) => (
          <li key={i} className={styles.step}>
            <div className={styles.stepHead}>
              <span className={styles.stepNum} aria-hidden>
                {i + 1}
              </span>
              <span className={s.kind === 'shell' ? styles.stepShell : styles.stepProse}>{s.text}</span>
              {s.ms >= 0 ? (
                <span className={styles.stepTime}>
                  {fmtMs(s.ms)}
                  {s.mistakes > 0 ? (
                    <span className={styles.stepMiss}>
                      {' '}
                      {s.mistakes} wrong
                    </span>
                  ) : null}
                </span>
              ) : null}
            </div>
            <p className={styles.stepDoes}>{s.does}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Slowest keys and most mistyped characters, from the keystroke log. Only
// the sections with something in them.
function Analytics({ strokes }: { strokes: Stroke[] }) {
  const slow = slowestKeys(strokes);
  const miss = mostMistyped(strokes);
  if (slow.length === 0 && miss.length === 0) return null;
  return (
    <div className={styles.stats}>
      {slow.length > 0 ? (
        <table className={styles.table}>
          <caption className={styles.caption}>Slowest keys</caption>
          <tbody>
            {slow.map((k) => (
              <tr key={k.key}>
                <th scope="row">
                  <kbd className={shared.kbd}>{keyName(k.key)}</kbd>
                </th>
                <td className={styles.num}>{Math.round(k.mean)} ms</td>
                <td className={styles.dim}>
                  {k.n} {k.n === 1 ? 'press' : 'presses'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {miss.length > 0 ? (
        <table className={styles.table}>
          <caption className={styles.caption}>Most mistyped</caption>
          <tbody>
            {miss.map((m) => (
              <tr key={m.want}>
                <th scope="row">
                  <kbd className={shared.kbd}>{keyName(m.want)}</kbd>
                </th>
                <td className={styles.dim}>
                  typed <kbd className={shared.kbd}>{keyName(m.got)}</kbd>
                </td>
                <td className={styles.num}>
                  {m.n} {m.n === 1 ? 'time' : 'times'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
