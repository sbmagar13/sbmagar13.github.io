'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRaf, useReducedMotion, useStored, useWidth } from '@/components/Play/hooks';
import { dayIndex, dayLabelFor, parseChallenge, seedForDay } from '@/components/Play/lib';
import { unlockDiscovery } from '@/lib/discoveries';
import Keys from '@/components/Play/Keys';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  DURATION_MS,
  MU,
  NOTE,
  SAMPLE_MS,
  SAMPLES,
  SLO_MS,
  type Challenge,
  type Curve,
  type Sim,
  type View,
  addWorker,
  advice,
  challengeBanner,
  challengeFor,
  challengeText,
  clock,
  createSim,
  curveFor,
  fmtInt,
  gridOf,
  hindsight,
  hindsightLine,
  metPercent,
  pause,
  quip,
  rateAt,
  removeWorker,
  resultTitle,
  resume,
  shareLine,
  snapshot,
  start,
  tick,
  versusLine,
} from './logic';

type Mode = 'daily' | 'practice';

// What a finished day keeps.
interface Stored {
  met: number;
  credits: number;
  grid: string;
}

interface Round {
  mode: Mode;
  // dayIndex of the traffic; today's for practice, where it only labels.
  day: number;
  curve: Curve;
  // Seed for the arrivals and service times, separate from the curve's.
  seed: number;
}

interface Result {
  met: number;
  credits: number;
  grid: string;
}

const KEYS = [
  { keys: ['+', 'or', '↑'], does: 'add a worker' },
  { keys: ['-', 'or', '↓'], does: 'remove one' },
  { keys: ['Space'], does: 'start' },
  { keys: ['Esc'], does: 'pause' },
];

// React re-renders the numbers this often while the sim runs every frame.
const VIEW_MS = 100;
const TIP_MS = 1000;

const ADD_KEYS = new Set(['+', '=', 'ArrowUp', 'ArrowRight']);
const REMOVE_KEYS = new Set(['-', '_', 'ArrowDown', 'ArrowLeft']);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function dailyRound(day: number): Round {
  const seed = seedForDay('queue', day);
  return { mode: 'daily', day, curve: curveFor(seed), seed: (seed ^ 0x9e3779b9) >>> 0 };
}

function practiceRound(day: number): Round {
  const seed = Math.floor(Math.random() * 0x100000000) >>> 0;
  return { mode: 'practice', day, curve: curveFor(seed), seed: (seed ^ 0x9e3779b9) >>> 0 };
}

export default function Game() {
  const reduced = useReducedMotion();
  const [boardRef, w] = useWidth<HTMLDivElement>();
  const todayIdx = dayIndex();
  const [stored, setStored] = useStored<Stored | null>(`play:queue:${todayIdx}`, null);
  const [round, setRound] = useState<Round | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  // The sim lives in a ref and ticks every frame; `view` is what React saw last.
  const simRef = useRef<Sim | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [tip, setTip] = useState('');
  const [announce, setAnnounce] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);
  const acc = useRef({ view: 0, tip: 0 });
  const overHandled = useRef(false);
  const roundRef = useRef<Round | null>(null);
  const storedRef = useRef<Stored | null>(null);
  const challengeRef = useRef<Challenge | null>(null);
  useEffect(() => {
    storedRef.current = stored;
  }, [stored]);
  useEffect(() => {
    challengeRef.current = challenge;
  }, [challenge]);

  const load = useCallback((r: Round) => {
    const sim = createSim(r.curve, r.seed);
    simRef.current = sim;
    roundRef.current = r;
    overHandled.current = false;
    acc.current = { view: 0, tip: 0 };
    setRound(r);
    const v = snapshot(sim);
    setView(v);
    setTip(advice(v, r.curve));
  }, []);

  // The day and the challenge depend on the visitor's calendar and the URL,
  // so the round is built after mount.
  useEffect(() => {
    const today = dayIndex();
    const c = challengeFor(parseChallenge(new URLSearchParams(window.location.search).get('c')), today);
    setChallenge(c);
    load(dailyRound(c ? c.day : today));
  }, [load]);

  const inDaily = round?.mode === 'daily';
  // Traffic from another day (a challenge link): played and compared, never kept.
  const foreign = round !== null && round.mode === 'daily' && round.day !== todayIdx;
  // Today's traffic, already played earlier: the end card comes from storage.
  const finishedBefore = inDaily && !foreign && stored !== null && view !== null && view.phase === 'idle';
  const finishedRef = useRef(false);
  finishedRef.current = finishedBefore;

  const refresh = useCallback(() => {
    const sim = simRef.current;
    if (sim) setView(snapshot(sim));
  }, []);

  const onOver = useCallback(
    (v: View) => {
      if (overHandled.current) return;
      overHandled.current = true;
      const r = roundRef.current;
      if (!r) return;
      const met = metPercent(v.sloMs);
      const credits = Math.round(v.credits);
      const grid = gridOf(v.blocks);
      if (r.mode === 'daily' && r.day === dayIndex() && !storedRef.current) setStored({ met, credits, grid });
      const c = challengeRef.current;
      if (c && r.mode === 'daily' && c.day === r.day && met > c.score) unlockDiscovery('beat-it');
      setAnnounce(`Minute over. ${resultTitle(met, credits)}.`);
    },
    [setStored],
  );

  useRaf((dt) => {
    const sim = simRef.current;
    const r = roundRef.current;
    if (!sim || !r) return;
    const rev = sim.rev;
    tick(sim, dt);
    const a = acc.current;
    a.view += dt;
    a.tip += dt;
    const over = sim.phase === 'over';
    if (over || sim.rev !== rev || a.view >= VIEW_MS) {
      a.view = 0;
      const v = snapshot(sim);
      setView(v);
      if (over) {
        setTip('');
        onOver(v);
      } else if (a.tip >= TIP_MS) {
        a.tip = 0;
        setTip(advice(v, r.curve));
      }
    }
  }, view?.phase === 'running');

  const add = useCallback(() => {
    const sim = simRef.current;
    if (!sim || finishedRef.current || sim.phase === 'paused' || sim.phase === 'over') return;
    if (addWorker(sim)) {
      const v = snapshot(sim);
      setView(v);
      setAnnounce(`${v.serving + v.warming} workers, ${v.warming} warming`);
    }
  }, []);

  const remove = useCallback(() => {
    const sim = simRef.current;
    if (!sim || finishedRef.current || sim.phase === 'paused' || sim.phase === 'over') return;
    if (removeWorker(sim)) {
      const v = snapshot(sim);
      setView(v);
      setAnnounce(`${v.serving + v.warming} workers, ${v.warming} warming`);
    }
  }, []);

  const begin = useCallback(() => {
    const sim = simRef.current;
    const r = roundRef.current;
    if (!sim || !r || finishedRef.current || sim.phase !== 'idle') return;
    start(sim);
    acc.current = { view: 0, tip: 0 };
    const v = snapshot(sim);
    setView(v);
    setTip(advice(v, r.curve));
    setAnnounce(`Started with ${v.serving} workers serving.`);
  }, []);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (sim.phase === 'running') {
      pause(sim);
      setAnnounce('Paused');
    } else if (sim.phase === 'paused') {
      resume(sim);
      setAnnounce('Resumed');
    } else return;
    refresh();
  }, [refresh]);

  // Keys: + and the up or right arrow add, - and the down or left arrow
  // remove, Space starts or resumes, Escape pauses.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const sim = simRef.current;
      if (!sim) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (ADD_KEYS.has(e.key)) {
        e.preventDefault();
        add();
        return;
      }
      if (REMOVE_KEYS.has(e.key)) {
        e.preventDefault();
        remove();
        return;
      }
      if (e.key === ' ') {
        // A focused button handles its own Space.
        if (tag === 'BUTTON') return;
        if (sim.phase === 'idle') {
          e.preventDefault();
          begin();
        } else if (sim.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }
      if (e.key === 'Escape' && (sim.phase === 'running' || sim.phase === 'paused')) togglePause();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [add, remove, begin, togglePause]);

  // A hidden tab pauses the minute rather than letting the queue pile up.
  useEffect(() => {
    const onVis = () => {
      const sim = simRef.current;
      if (document.hidden && sim && sim.phase === 'running') {
        pause(sim);
        refresh();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [refresh]);

  // Minute over: move focus to the end card so it is read out and in view.
  const phase = view?.phase ?? 'idle';
  useEffect(() => {
    if (phase !== 'over') return;
    const el = resultRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const todays = () => {
    const r = roundRef.current;
    return r && r.mode === 'daily' && r.day === todayIdx ? r : dailyRound(todayIdx);
  };
  const backToToday = () => {
    if (foreign) setChallenge(null);
    load(todays());
    setAnnounce("Today's traffic");
  };
  const practice = () => {
    if (foreign) setChallenge(null);
    load(practiceRound(todayIdx));
    setAnnounce('Practice traffic');
  };

  const hind = useMemo(() => (round ? hindsight(round.curve) : null), [round]);
  const ready = round !== null && view !== null;
  const running = phase === 'running';
  const over = phase === 'over';
  const label = round ? (inDaily ? dayLabelFor(round.day) : 'practice') : '';

  const result: Result | null = finishedBefore
    ? stored
    : over && view
      ? { met: metPercent(view.sloMs), credits: Math.round(view.credits), grid: gridOf(view.blocks) }
      : null;
  const target = inDaily && challenge && round && challenge.day === round.day ? challenge.score : null;
  const versus = target !== null && result ? versusLine(result.met, target) : null;

  const total = view ? view.serving + view.warming : 0;
  const pct = view && Number.isFinite(view.rho) ? Math.round(view.rho * 100) : null;
  const canEdit = ready && !finishedBefore && (phase === 'idle' || running);
  const next = !inDaily
    ? 'Another practice run is a button away.'
    : foreign
      ? "Today's traffic is a button away."
      : 'A new day of traffic arrives at midnight.';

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
          aria-pressed={round?.mode === 'practice'}
          onClick={practice}
          disabled={!ready}
        >
          Practice
        </button>
      </div>

      <p className={styles.head}>
        {!inDaily ? (
          'Practice traffic, not kept'
        ) : foreign ? (
          <>
            The traffic from <span className={styles.mono}>{label}</span>
          </>
        ) : (
          <>
            Today&apos;s traffic, <span className={styles.mono}>{ready ? label : ''}</span>
          </>
        )}
      </p>

      <div className={`${shared.board} ${styles.board}`} ref={boardRef} data-won={over ? '' : undefined}>
        {round && view && w > 0 ? (
          <Board w={w} curve={round.curve} view={view} need={over || finishedBefore ? (hind?.need ?? null) : null} />
        ) : null}

        {ready && phase === 'idle' && !finishedBefore ? (
          <div className={styles.overlay}>
            <button type="button" className={shared.btnPrimary} onClick={begin}>
              Start the minute
            </button>
            <p className={styles.overlayLine}>
              The line is the traffic. Keep the p95 wait under {SLO_MS} ms for as much of it as you can, for as few
              credits as you can.
            </p>
          </div>
        ) : null}

        {phase === 'paused' ? (
          <div className={styles.overlay} role="dialog" aria-label="Paused">
            <p className={styles.overlayTitle}>Paused</p>
            <button type="button" className={shared.btnPrimary} onClick={togglePause} autoFocus>
              Resume
            </button>
            <p className={styles.overlayLine}>The traffic waits. Escape or Space resumes.</p>
          </div>
        ) : null}
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={`${shared.btn} ${styles.big}`}
          onClick={remove}
          disabled={!canEdit || total === 0}
          aria-label="Remove a worker"
        >
          −
        </button>
        <span className={styles.count} aria-hidden>
          {total} {total === 1 ? 'worker' : 'workers'}
          <span className={styles.countSub}>{view && view.warming > 0 ? `${view.warming} warming` : ' '}</span>
        </span>
        <button
          type="button"
          className={`${shared.btn} ${styles.big}`}
          onClick={add}
          disabled={!canEdit}
          aria-label="Add a worker"
        >
          +
        </button>
        <span className={styles.spacer} />
        {running ? (
          <button type="button" className={shared.btn} onClick={togglePause}>
            Pause
          </button>
        ) : null}
      </div>

      <ul className={shared.bar} aria-label="Live numbers">
        <li>
          <span className={shared.barLabel}>Time</span>
          <span className={`${shared.barValue} ${running ? shared.barValueLive : ''}`}>
            {clock(finishedBefore ? DURATION_MS : (view?.t ?? 0))}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Arrivals</span>
          <span className={shared.barValue} data-bar="rate">
            {view ? `${Math.round(view.rate)} /s` : ''}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Workers</span>
          <span className={shared.barValue} data-bar="workers">
            {view ? (view.warming > 0 ? `${view.serving} + ${view.warming} warming` : `${view.serving}`) : ''}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Utilisation</span>
          <span className={`${shared.barValue} ${pct !== null && pct >= 100 ? shared.barValueLive : ''}`} data-bar="util">
            {pct === null ? (view ? 'no workers' : '') : `${Math.min(999, pct)}%`}
          </span>
          <span className={styles.util} aria-hidden>
            <span
              className={styles.utilFill}
              data-hot={pct !== null && pct >= 80 ? '' : undefined}
              style={{ transform: `scaleX(${pct === null ? (view ? 1 : 0) : Math.min(1, pct / 100)})` }}
            />
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Queue</span>
          <span className={shared.barValue} data-bar="queue">
            {view ? view.queue : ''}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>p95 wait</span>
          <span className={`${shared.barValue} ${view && view.p95 > SLO_MS ? shared.barValueLive : ''}`} data-bar="p95">
            {view ? `${Math.round(view.p95)} ms` : ''}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Credits</span>
          <span className={shared.barValue} data-bar="credits">
            {finishedBefore && stored ? fmtInt(stored.credits) : view ? fmtInt(view.credits) : ''}
          </span>
        </li>
      </ul>

      <p className={styles.tip} data-tip>
        {finishedBefore ? 'Today is done. The dashed line is the path hindsight would have taken.' : tip}
      </p>

      <Keys items={KEYS} />

      <div className={shared.srOnly} aria-live="polite" aria-atomic="true">
        {announce}
      </div>

      {result && hind ? (
        <div
          className={`${shared.result} ${styles.endCard}`}
          ref={resultRef}
          tabIndex={-1}
          role="region"
          aria-labelledby="queue-result"
        >
          <h2 className={shared.resultTitle} id="queue-result">
            {resultTitle(result.met, result.credits)}
          </h2>
          <p className={shared.resultBody}>
            {quip(result.met, result.credits, hind.credits)} {next}
          </p>
          <p className={shared.resultMono} data-grid>
            {result.grid} one block per five seconds
          </p>
          {versus ? <p className={shared.versus}>{versus}</p> : null}
          <p className={shared.resultBody}>{hindsightLine(hind, result.credits)}</p>
          <p className={styles.theory}>{NOTE}</p>
          <div className={shared.btnRow}>
            <ShareButton text={shareLine(label, result.grid, result.met, result.credits)} title="Queue" />
            {inDaily && round ? (
              <>
                <ShareImage
                  slug="queue"
                  title="Queue"
                  label={label}
                  grid={result.grid}
                  lines={[`SLO met ${result.met} percent of the minute`, `${fmtInt(result.credits)} credits`]}
                />
                <ShareButton
                  text={challengeText(round.day, result.met, !foreign)}
                  title="Queue"
                  label="Copy challenge link"
                  onShare={() => unlockDiscovery('challenger')}
                />
              </>
            ) : null}
            {foreign ? (
              <button type="button" className={shared.btnPrimary} onClick={backToToday}>
                Today&apos;s traffic
              </button>
            ) : (
              <button type="button" className={shared.btnPrimary} onClick={practice}>
                {inDaily ? 'Practice' : 'Another practice run'}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// --- the board -------------------------------------------------------------------

const PAD_L = 38;
const PAD_R = 10;
const PAD_T = 12;
const CHART_H = 104;
const GAP = 16;
const WAIT_H = 40;
const PAD_B = 10;
const H = PAD_T + CHART_H + GAP + WAIT_H + PAD_B;
const RATE_TOP = 420;
const WAIT_TOP = 2000;

function Board({ w, curve, view, need }: { w: number; curve: Curve; view: View; need: number[] | null }) {
  const x = (ms: number) => PAD_L + (ms / DURATION_MS) * (w - PAD_L - PAD_R);
  const yRate = (r: number) => PAD_T + CHART_H - (Math.min(RATE_TOP, r) / RATE_TOP) * CHART_H;
  const waitTop = PAD_T + CHART_H + GAP;
  const yWait = (ms: number) => waitTop + WAIT_H - (Math.min(WAIT_TOP, ms) / WAIT_TOP) * WAIT_H;

  const curvePath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const ms = i * SAMPLE_MS;
      pts.push(`${i === 0 ? 'M' : 'L'}${x(ms).toFixed(1)} ${yRate(rateAt(curve, ms / 1000)).toFixed(1)}`);
    }
    return pts.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curve, w]);

  // Capacity so far, as a step, plus the columns where arrivals ran over it.
  let capPath = '';
  let overPath = '';
  const caps = view.caps;
  if (caps.length > 0) {
    const parts: string[] = [`M${x(0).toFixed(1)} ${yRate(caps[0] * MU).toFixed(1)}`];
    for (let i = 1; i < caps.length; i++) {
      parts.push(`H${x(i * SAMPLE_MS).toFixed(1)} V${yRate(caps[i] * MU).toFixed(1)}`);
    }
    parts.push(`H${x(view.t).toFixed(1)}`);
    capPath = parts.join(' ');
    const cols: string[] = [];
    for (let i = 0; i < caps.length; i++) {
      const r = rateAt(curve, (i * SAMPLE_MS) / 1000);
      const cap = caps[i] * MU;
      if (r > cap) {
        const cx = x(i * SAMPLE_MS + SAMPLE_MS / 2).toFixed(1);
        cols.push(`M${cx} ${yRate(cap).toFixed(1)} V${yRate(r).toFixed(1)}`);
      }
    }
    overPath = cols.join(' ');
  }
  const colW = Math.max(1, x(SAMPLE_MS) - x(0));

  let hindPath = '';
  if (need) {
    const parts: string[] = [`M${x(0).toFixed(1)} ${yRate(need[0] * MU).toFixed(1)}`];
    for (let i = 1; i < need.length; i++) {
      parts.push(`H${x(i * SAMPLE_MS).toFixed(1)} V${yRate(need[i] * MU).toFixed(1)}`);
    }
    hindPath = parts.join(' ');
  }

  let waitPath = '';
  if (view.p95s.length > 1) {
    waitPath = view.p95s.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i * SAMPLE_MS).toFixed(1)} ${yWait(p).toFixed(1)}`).join(' ');
  }

  const live = view.phase === 'running' || view.phase === 'paused';
  const capNow = view.serving * MU;

  return (
    <svg className={styles.svg} width={w} height={H} role="img" aria-label="Traffic for the minute, your capacity under it, and the p95 wait below">
      {[100, 200, 300, 400].map((r) => (
        <g key={r}>
          <line className={styles.gridline} x1={PAD_L} x2={w - PAD_R} y1={yRate(r)} y2={yRate(r)} />
          {r % 200 === 0 ? (
            <text className={styles.label} x={PAD_L - 6} y={yRate(r) + 3} textAnchor="end">
              {r}
            </text>
          ) : null}
        </g>
      ))}
      {[10, 20, 30, 40, 50].map((s) => (
        <line key={s} className={styles.gridline} x1={x(s * 1000)} x2={x(s * 1000)} y1={PAD_T} y2={PAD_T + CHART_H} />
      ))}
      {overPath ? <path className={styles.over} d={overPath} strokeWidth={colW} /> : null}
      <path className={styles.curve} d={curvePath} />
      {hindPath ? <path className={styles.hind} d={hindPath} /> : null}
      {capPath ? <path className={styles.cap} d={capPath} /> : null}
      {live || view.phase === 'idle' ? (
        <line className={styles.capNext} x1={x(view.t)} x2={w - PAD_R} y1={yRate(capNow)} y2={yRate(capNow)} />
      ) : null}

      <line className={styles.gridline} x1={PAD_L} x2={w - PAD_R} y1={waitTop + WAIT_H} y2={waitTop + WAIT_H} />
      <line className={styles.slo} x1={PAD_L} x2={w - PAD_R} y1={yWait(SLO_MS)} y2={yWait(SLO_MS)} />
      <text className={styles.label} x={PAD_L - 6} y={yWait(SLO_MS) + 3} textAnchor="end">
        SLO
      </text>
      <text className={styles.label} x={PAD_L - 6} y={waitTop + 3} textAnchor="end">
        p95
      </text>
      {waitPath ? <path className={styles.wait} d={waitPath} /> : null}

      {live ? <line className={styles.playhead} x1={x(view.t)} x2={x(view.t)} y1={PAD_T - 4} y2={H - PAD_B + 4} /> : null}
    </svg>
  );
}
