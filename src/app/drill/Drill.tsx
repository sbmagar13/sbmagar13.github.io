'use client';

// The drill page: the clock, the five steps with where to do them, and the
// time at the end. State comes from local storage after mount (so the
// server render and the first client render agree) and follows changes as
// the watcher marks steps from other rooms.

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import Odometer from '@/components/Site/Odometer';
import {
  DRILL_STEPS,
  STEP_COUNT,
  bestMs,
  elapsedMs,
  fmtClock,
  isFinished,
  isRunning,
  onDrillChange,
  readDrill,
  resetDrill,
  startDrill,
  type DrillState,
} from '@/lib/drill';
import styles from './drill.module.css';

export default function Drill() {
  const [state, setState] = useState<DrillState>({ startedAt: null, done: {}, finishedAt: null });
  const [best, setBest] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setState(readDrill());
    setBest(bestMs());
    setReady(true);
    return onDrillChange(() => {
      setState(readDrill());
      setBest(bestMs());
    });
  }, []);

  const running = isRunning(state);
  const finished = isFinished(state);

  // The clock ticks once a second while a drill runs.
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  const elapsed = elapsedMs(state, now);
  const doneCount = Object.keys(state.done).length;
  const nextStep = DRILL_STEPS.find((s) => state.done[s.id] === undefined) ?? null;

  const start = () => {
    startDrill();
    setNow(Date.now());
  };
  const again = () => {
    resetDrill();
    startDrill();
    setNow(Date.now());
  };

  return (
    <div className={styles.drill}>
      <div className={styles.clockRow} aria-live="polite">
        {!ready ? (
          <p className={styles.clockNote}>&nbsp;</p>
        ) : finished ? (
          <>
            <p className={styles.clockBig}>
              <span className={styles.clockLabel}>MTTR</span>
              <span className={styles.clockValue} data-testid="drill-time">
                <Odometer text={fmtClock(elapsed)} />
              </span>
            </p>
            <p className={styles.clockNote}>
              Incident closed.{' '}
              {best !== null && best < elapsed ? `Your best is ${fmtClock(best)}.` : 'That is your best so far.'}{' '}
              The real one took 19 minutes, with a production platform on the other end.
            </p>
            <div className={styles.actions}>
              <button type="button" className={styles.start} onClick={again} data-magnet="">
                Run it again
              </button>
            </div>
          </>
        ) : running ? (
          <>
            <p className={styles.clockBig}>
              <span className={styles.clockLabel}>On the clock</span>
              <span className={styles.clockValue} data-testid="drill-time">
                <Odometer text={fmtClock(elapsed)} />
              </span>
            </p>
            <p className={styles.clockNote}>
              {doneCount} of {STEP_COUNT} steps done.{' '}
              {nextStep ? (
                <>
                  Next: {nextStep.title.toLowerCase()}, in {nextStep.where}.{' '}
                  <Link href={nextStep.href} className={styles.inline}>
                    {nextStep.go}
                  </Link>
                  .
                </>
              ) : null}
            </p>
            <div className={styles.actions}>
              <button type="button" className={styles.quiet} onClick={() => resetDrill()}>
                Abandon the drill
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.clockNote}>
              Nothing is on fire yet. Press start, and the five steps below open up, in any order.{' '}
              {best !== null ? `Your best time is ${fmtClock(best)}.` : ''}
            </p>
            <div className={styles.actions}>
              <button type="button" className={styles.start} onClick={start} data-testid="drill-start" data-magnet="">
                Start the clock
              </button>
            </div>
          </>
        )}
      </div>

      <ol className={styles.steps} aria-label="Steps" data-cascade="">
        {DRILL_STEPS.map((s, i) => {
          const at = state.done[s.id];
          const done = at !== undefined && state.startedAt !== null;
          return (
            <li key={s.id} className={styles.step} data-done={done ? '' : undefined} data-step={s.id}>
              <span className={styles.num} aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className={styles.stepBody}>
                <h2 className={styles.stepTitle}>{s.title}</h2>
                <p className={styles.stepDetail}>{s.detail}</p>
                {done ? (
                  <p className={styles.stepStatus}>
                    Done at {fmtClock(at - (state.startedAt ?? at))} on the clock.
                  </p>
                ) : (
                  <p className={styles.stepStatus}>
                    <span className={styles.stepWhere}>In {s.where}.</span>{' '}
                    <Link href={s.href} className={styles.go} data-disabled={ready && !running ? '' : undefined}>
                      {s.go}
                    </Link>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <p className={styles.foot}>
        Each step completes on its own when the real thing happens: the model restored, a name resolved, a
        board solved, a page read, a write-up opened. A card in the corner says so. The clock lives in this
        browser and nowhere else.
      </p>
    </div>
  );
}
