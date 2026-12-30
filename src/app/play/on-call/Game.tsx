'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRaf, useReducedMotion, useStored } from '@/components/Play/hooks';
import { fmtMs, mulberry32, SITE } from '@/components/Play/lib';
import { unlockDiscovery } from '@/lib/discoveries';
import Keys from '@/components/Play/Keys';
import ShareButton from '@/components/Play/ShareButton';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import { lessonFor, meansFor } from './lessons';
import {
  NIGHT,
  ack,
  create,
  median,
  nightPhase,
  pause,
  resume,
  shiftQuip,
  start,
  tagText,
  tick,
  topSymptoms,
  type Alert,
  type State,
} from './logic';

const BEST_KEY = 'play:on-call:best';
const CAREER_KEY = 'play:on-call:career';
const SHARE_URL = `${SITE}/play/on-call/`;

interface Best {
  ms: number;
  acked: number;
  medianMs: number | null;
}

// Totals over every shift played here.
interface Career {
  shifts: number;
  acked: number;
  strikes: number;
  ms: number;
}

const NO_CAREER: Career = { shifts: 0, acked: 0, strikes: 0, ms: 0 };

const KEYS = [
  { keys: ['1', 'to', '4'], does: 'acknowledge' },
  { keys: ['Space'], does: 'start' },
  { keys: ['Esc'], does: 'pause' },
];

// Time to acknowledge, always in seconds with one decimal: "0.8 s".
function fmtAck(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

// The shift clock: "0:00", "1:42". Fixed width, so the bar never jitters.
function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Time on call over a career: fmtMs under an hour, "1 h 02 m" past it.
function fmtLong(ms: number): string {
  if (ms < 3_600_000) return fmtMs(ms);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h} h ${String(m).padStart(2, '0')} m`;
}

function times(n: number): string {
  return n === 2 ? 'twice' : `${n} times`;
}

// Two names for one animation, so a repeat of the same event runs it again.
function alt(n: number): 'a' | 'b' {
  return n % 2 ? 'a' : 'b';
}

// The longest name the night has, so the bar reserves its width once.
const NIGHT_ROOM = NIGHT.reduce((w, n) => (n.label.length > w.length ? n.label : w), '');
// How long the old name stays while the new one fades in, in ms.
const WORD_MS = 200;

export default function Game() {
  // The game lives in a ref and ticks every frame. React only re-renders
  // when something discrete happened (rev) or the shift clock moved a second.
  const stateRef = useRef<State>(create());
  const [view, setView] = useState<State>(stateRef.current);
  const [sec, setSec] = useState(0);
  const rand = useRef<() => number>(mulberry32(Date.now()));
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const resultRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const [best, setBest] = useStored<Best | null>(BEST_KEY, null);
  const bestRef = useRef<Best | null>(null);
  useEffect(() => {
    bestRef.current = best;
  }, [best]);
  const [career, setCareer] = useStored<Career>(CAREER_KEY, NO_CAREER);
  // Decided once per shift, when it ends.
  const [verdict, setVerdict] = useState<{ newBest: boolean; before: Best | null } | null>(null);
  // Counts strikes as they land, for the pager's shake and the count's pulse.
  const [shake, setShake] = useState(0);

  const commit = useCallback(
    (next: State) => {
      const prev = stateRef.current;
      if (next === prev) return;
      stateRef.current = next;
      if (next.strikes.length > prev.strikes.length) setShake((k) => k + 1);
      if (next.phase === 'over' && prev.phase !== 'over') {
        const before = bestRef.current;
        const newBest = !before || next.t > before.ms;
        if (newBest) setBest({ ms: next.t, acked: next.acked, medianMs: median(next.ackTimes) });
        setCareer((c) => ({
          shifts: c.shifts + 1,
          acked: c.acked + next.acked,
          strikes: c.strikes + next.strikes.length,
          ms: c.ms + next.t,
        }));
        if (next.t >= 120_000) unlockDiscovery('shift');
        setVerdict({ newBest, before });
      }
      if (next.rev !== prev.rev) setView(next);
    },
    [setBest, setCareer],
  );

  const begin = useCallback(() => {
    rand.current = mulberry32(Date.now());
    bars.current = [];
    setSec(0);
    setVerdict(null);
    commit(start(stateRef.current));
  }, [commit]);

  const onAck = useCallback((slot: number) => commit(ack(stateRef.current, slot)), [commit]);

  useRaf((dt) => {
    const prev = stateRef.current;
    const next = tick(prev, dt, rand.current);
    next.slots.forEach((a, i) => {
      const el = bars.current[i];
      if (el && a && a.status === 'live') {
        const left = Math.max(0, 1 - a.age / a.window);
        el.style.transform = `scaleX(${left.toFixed(4)})`;
        if (a.tag === 'firing' && left < 0.3 && el.dataset.low === undefined) el.dataset.low = '';
      }
    });
    commit(next);
    const s = Math.floor(next.t / 1000);
    if (s !== Math.floor(prev.t / 1000)) setSec(s);
  }, view.phase === 'running');

  // Keys: 1 to 4 acknowledge a slot, Space starts, Escape pauses.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const s = stateRef.current;
      if (e.key >= '1' && e.key <= '4') {
        if (s.phase !== 'running') return;
        e.preventDefault();
        commit(ack(s, Number(e.key) - 1));
        return;
      }
      if (e.key === ' ') {
        // A focused button handles its own Space.
        if (tag === 'BUTTON') return;
        if (s.phase === 'idle' || s.phase === 'over') {
          e.preventDefault();
          begin();
        } else if (s.phase === 'paused') {
          e.preventDefault();
          commit(resume(s));
        }
        return;
      }
      if (e.key === 'Escape') {
        if (s.phase === 'running') commit(pause(s));
        else if (s.phase === 'paused') commit(resume(s));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [begin, commit]);

  // A hidden tab pauses the shift rather than letting alerts pile up.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) commit(pause(stateRef.current));
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [commit]);

  // Shift over: move focus to the end card so it is read out and in view.
  const phase = view.phase;
  useEffect(() => {
    if (phase !== 'over') return;
    const el = resultRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const medianMs = median(view.ackTimes);
  const medianText = medianMs === null ? 'none yet' : fmtAck(medianMs);
  const strikes = view.strikes.length;
  const running = view.phase === 'running';

  // The night's name crosses over when it changes: the old word fades
  // where it was while the new one fades in.
  const night = nightPhase(view.t);
  const [nightGhost, setNightGhost] = useState<string | null>(null);
  const lastNight = useRef(night);
  useEffect(() => {
    const prev = lastNight.current;
    lastNight.current = night;
    if (prev === night || reduced) return;
    setNightGhost(prev);
    const id = window.setTimeout(() => setNightGhost(null), WORD_MS + 20);
    return () => window.clearTimeout(id);
  }, [night, reduced]);
  const announce = view.phase === 'over' ? `${view.last ?? ''} Shift over after ${fmtMs(view.t)}.` : (view.last ?? '');
  const shareLine = `On call: ${fmtMs(view.t)} shift, ${view.acked} acknowledged, median ${medianText}\n${SHARE_URL}`;
  const learned = view.phase === 'over' ? topSymptoms(view.ackedSymptoms, 6) : [];

  return (
    <div>
      <div className={`${shared.board} ${styles.board}`} data-won={view.phase === 'over' ? '' : undefined}>
        <div
          className={styles.pager}
          data-phase={view.phase}
          data-shake={shake > 0 && !reduced ? alt(shake) : undefined}
          inert={!running}
        >
          {view.slots.map((a, i) => (
            <Slot
              key={i}
              index={i}
              alert={a}
              onAck={onAck}
              setBar={(el) => {
                bars.current[i] = el;
              }}
            />
          ))}
        </div>

        {view.phase === 'idle' ? (
          <div className={styles.overlay}>
            <button type="button" className={shared.btnPrimary} onClick={begin}>
              Start a shift
            </button>
            <p className={styles.overlayLine}>Acknowledge what is firing. Leave the noise alone. Three strikes end the shift.</p>
          </div>
        ) : null}

        {view.phase === 'paused' ? (
          <div className={styles.overlay} role="dialog" aria-label="Paused">
            <p className={styles.overlayTitle}>Paused</p>
            <button
              type="button"
              className={shared.btnPrimary}
              onClick={() => commit(resume(stateRef.current))}
              autoFocus
            >
              Resume
            </button>
            <p className={styles.overlayLine}>The pager waits. Escape or Space resumes.</p>
          </div>
        ) : null}
      </div>

      <ul className={shared.bar} aria-label="Shift stats">
        <li>
          <span className={shared.barLabel}>Shift time</span>
          <span className={`${shared.barValue} ${running ? shared.barValueLive : ''}`}>
            {clock(view.phase === 'over' ? view.t : sec * 1000)}
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Right now</span>
          <span className={styles.barWord} data-night data-room={NIGHT_ROOM}>
            {nightGhost ? (
              <span className={styles.wordOut} aria-hidden>
                {nightGhost}
              </span>
            ) : null}
            <span key={night} className={nightGhost ? styles.wordIn : undefined}>
              {night}
            </span>
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Acknowledged</span>
          <span className={shared.barValue}>{view.acked}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Median time to ack</span>
          <span className={shared.barValue}>{medianText}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Strikes</span>
          <span
            className={`${shared.barValue} ${styles.strikes} ${strikes > 0 ? shared.barValueLive : ''}`}
            data-pulse={shake > 0 && !reduced ? alt(shake) : undefined}
          >
            {strikes} of 3
          </span>
        </li>
      </ul>

      <Keys items={KEYS} />

      <div className={shared.srOnly} aria-live="polite" aria-atomic="true">
        {announce}
      </div>

      {view.phase === 'over' ? (
        <div
          className={`${shared.result} ${styles.endCard}`}
          ref={resultRef}
          tabIndex={-1}
          role="region"
          aria-labelledby="on-call-result"
        >
          <h2 className={shared.resultTitle} id="on-call-result">
            Shift over after {fmtMs(view.t)}
          </h2>
          <p className={shared.resultBody}>
            {view.acked} acknowledged, median {medianText} to ack, longest streak {view.bestStreak} without a strike.{' '}
            {shiftQuip(view.t)}
          </p>

          <h3 className={styles.sub} id="on-call-debrief">
            Debrief
          </h3>
          <ol className={styles.debrief} aria-labelledby="on-call-debrief">
            {view.strikes.map((k, i) => (
              <li key={i} className={styles.strike}>
                <span className={styles.strikeAt}>{clock(k.at)}</span>
                <span className={styles.strikeBody}>
                  <span className={styles.strikeReason}>{k.reason}</span>
                  <span className={styles.lesson}>
                    {k.kind === 'missed' && meansFor(k.symptom) ? (
                      <span className={styles.lessonKey}>{k.symptom}. </span>
                    ) : null}
                    {lessonFor(k.kind, k.symptom)}
                  </span>
                </span>
              </li>
            ))}
          </ol>

          {learned.length > 0 ? (
            <>
              <h3 className={styles.sub} id="on-call-learned">
                What you acknowledged
              </h3>
              <dl className={styles.learned} aria-labelledby="on-call-learned">
                {learned.map((x) => (
                  <div key={x.symptom} className={styles.learnedRow}>
                    <dt className={styles.learnedDt}>
                      <span>{x.symptom}</span>
                      {x.count > 1 ? <span className={styles.learnedCount}>{times(x.count)}</span> : null}
                    </dt>
                    <dd className={styles.learnedDd}>{meansFor(x.symptom) ?? 'A real one. Acknowledge, then look.'}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}

          {verdict ? (
            <p className={styles.best}>
              {verdict.newBest ? (
                <span className={styles.bestNew}>Your longest shift so far.</span>
              ) : verdict.before ? (
                <>
                  Longest shift so far: {fmtMs(verdict.before.ms)}, {verdict.before.acked} acknowledged.
                </>
              ) : null}
            </p>
          ) : null}
          <p className={styles.career} data-career>
            {career.shifts} {career.shifts === 1 ? 'shift' : 'shifts'}, {fmtLong(career.ms)} on call, {career.acked}{' '}
            acknowledged.
          </p>
          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={begin}>
              Start another shift
            </button>
            <ShareButton text={shareLine} title="On call" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Slot({
  index,
  alert,
  onAck,
  setBar,
}: {
  index: number;
  alert: Alert | null;
  onAck: (slot: number) => void;
  setBar: (el: HTMLSpanElement | null) => void;
}) {
  const label = alert
    ? `Slot ${index + 1}: ${alert.service}, ${tagText(alert, fmtAck)}, ${alert.symptom}`
    : `Slot ${index + 1}, empty`;
  return (
    <button
      type="button"
      className={styles.slot}
      data-status={alert?.status ?? 'empty'}
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        onAck(index);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onAck(index);
        }
      }}
    >
      {alert ? (
        <span
          key={alert.id}
          className={styles.card}
          data-status={alert.status}
          data-kind={alert.tag === 'firing' ? 'real' : 'noise'}
          data-tag-kind={alert.tag}
          aria-hidden
        >
          <span className={styles.head}>
            <span className={styles.key}>{index + 1}</span>
            <span className={styles.tag} data-tag>
              {tagText(alert, fmtAck)}
            </span>
          </span>
          <span className={styles.service}>{alert.service}</span>
          <span className={styles.symptom}>{alert.symptom}</span>
          <span className={styles.track}>
            <span className={styles.fill} ref={setBar} />
          </span>
        </span>
      ) : (
        <span className={styles.emptyKey} aria-hidden>
          {index + 1}
        </span>
      )}
    </button>
  );
}
