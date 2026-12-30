'use client';

// The mechanism of the outage, replayed. Not a measurement: the story has
// two numbers, minute zero and minute nineteen, and this draws the
// mechanism between them, stage by stage: a blocking KEYS scan, callers
// queueing behind it, threads held until the pool is empty, the platform
// not answering, checkout timeouts bounding the wait, the program after.
// The stage follows the timeline rows as they scroll past, or the buttons,
// or a replay that walks through all five.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import styles from './post.module.css';

interface Stage {
  label: string;
  caption: string;
}

export const STAGES: Stage[] = [
  { label: 'Minute 0', caption: 'KEYS scans the whole keyspace. Every caller behind it waits.' },
  { label: 'Cascade', caption: 'Waiting callers hold Tomcat and JDBC threads. New requests find none left.' },
  { label: 'Outage', caption: 'No threads, no answers. The whole platform, not one endpoint.' },
  { label: 'Minute 19', caption: 'Checkout timeouts bound the wait. A slow dependency fails one request now, not the whole pool.' },
  { label: 'Afterwards', caption: '68 tasks across 11 epics and 7 sprints, so it cannot happen again.' },
];

const COLS = 8;
const ROWS = 6;
const THREADS = COLS * ROWS;
// Threads held, callers queued and whether KEYS is scanning, per stage. The
// shape of the mechanism, not counts from the incident.
const HELD = [5, 31, THREADS, 9, 5];
const QUEUE = [1, 7, 12, 2, 1];
const SCAN = [true, true, true, false, false];
const HOLD_MS = 3000;
const STEP_MS = 1500;

export default function Replay() {
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const hold = useRef(0);
  const timer = useRef(0);

  // The timeline rows below drive the stage as they pass the middle of the
  // viewport, unless a button or the replay has just taken over.
  useEffect(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>('li[data-stage]'));
    if (!rows.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (performance.now() < hold.current) return;
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!hit) return;
        const n = Number((hit.target as HTMLElement).dataset.stage);
        if (Number.isFinite(n)) setStage(n);
      },
      // The band sits below the sticky panel, where the row being read is.
      { rootMargin: '-40% 0px -40% 0px', threshold: [0, 0.5, 1] },
    );
    rows.forEach((r) => io.observe(r));
    return () => io.disconnect();
  }, []);

  const pick = (n: number) => {
    window.clearTimeout(timer.current);
    setPlaying(false);
    hold.current = performance.now() + HOLD_MS;
    setStage(n);
  };

  const replay = () => {
    window.clearTimeout(timer.current);
    setPlaying(true);
    hold.current = performance.now() + STEP_MS * STAGES.length + HOLD_MS;
    setStage(0);
    let n = 0;
    const step = () => {
      n += 1;
      if (n >= STAGES.length) {
        setPlaying(false);
        return;
      }
      setStage(n);
      timer.current = window.setTimeout(step, STEP_MS);
    };
    timer.current = window.setTimeout(step, STEP_MS);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const held = HELD[stage];
  const queue = QUEUE[stage];
  const down = stage === 2;
  const fixed = stage >= 3;

  return (
    <div className={styles.replay} data-stage={stage} aria-label="The mechanism, replayed">
      <svg viewBox="0 0 640 196" className={styles.replaySvg} aria-hidden>
        {/* callers queueing behind the scan */}
        {Array.from({ length: 12 }, (_, i) => (
          <circle
            key={i}
            cx={100 - i * 8}
            cy={100}
            r={3}
            className={styles.q}
            data-on={i < queue ? '' : undefined}
            style={{ '--i': i } as CSSProperties}
          />
        ))}
        {/* Redis */}
        <rect x="118" y="68" width="112" height="64" rx="3" className={styles.box} />
        <text x="130" y="88" className={styles.boxName}>
          Redis
        </text>
        <text x="130" y="104" className={styles.boxSub}>
          KEYS *
        </text>
        <rect x="130" y="113" width="88" height="5" rx="1" className={styles.scanTrack} />
        <rect x="130" y="113" width="88" height="5" rx="1" className={styles.scan} data-on={SCAN[stage] ? '' : undefined} />
        {/* wire to the pool */}
        <line x1="230" y1="100" x2="296" y2="100" className={styles.wire} data-down={down ? '' : undefined} />
        {/* the thread pool */}
        <rect x="296" y="36" width="212" height="128" rx="3" className={styles.box} />
        <text x="308" y="54" className={styles.boxName}>
          Tomcat / JDBC pool
        </text>
        {Array.from({ length: THREADS }, (_, i) => {
          const c = i % COLS;
          const r = Math.floor(i / COLS);
          return (
            <rect
              key={i}
              x={308 + c * 24}
              y={62 + r * 16}
              width="18"
              height="11"
              rx="1.5"
              className={styles.cell}
              data-held={i < held ? '' : undefined}
              style={{ '--i': i } as CSSProperties}
            />
          );
        })}
        {/* wire to the platform */}
        <line x1="508" y1="100" x2="548" y2="100" className={styles.wire} data-down={down ? '' : undefined} />
        {/* the platform's answer */}
        <rect x="548" y="68" width="76" height="64" rx="3" className={styles.box} data-down={down ? '' : undefined} />
        <text x="560" y="88" className={styles.boxName}>
          Platform
        </text>
        <text x="560" y="114" className={styles.answer} data-down={down ? '' : undefined}>
          {down ? '503' : '200'}
        </text>
        {/* the span, minute zero to minute nineteen */}
        <line x1="20" y1="178" x2="620" y2="178" className={styles.span} />
        <rect
          x="20"
          y="175"
          height="6"
          className={styles.spanFill}
          data-state={stage === 0 ? 'none' : stage === 1 ? 'open' : down ? 'full' : 'done'}
          width={stage === 0 ? 0 : stage === 1 ? 210 : 600}
        />
        <line x1="20" y1="170" x2="20" y2="186" className={styles.spanEnd} />
        <line x1="620" y1="170" x2="620" y2="186" className={styles.spanEnd} data-on={fixed ? '' : undefined} />
        <text x="20" y="194" className={styles.spanLabel}>
          minute 0
        </text>
        <text x="620" y="194" textAnchor="end" className={styles.spanLabel}>
          minute 19
        </text>
      </svg>

      <p className={styles.replayCaption} aria-live="polite">
        <span className={styles.replayStage}>{STAGES[stage].label}.</span> {STAGES[stage].caption}
      </p>

      <div className={styles.replayRow}>
        <div className={styles.replayStages} role="group" aria-label="Stage">
          {STAGES.map((s, i) => (
            <button
              key={s.label}
              type="button"
              className={styles.stageBtn}
              aria-pressed={i === stage}
              onClick={() => pick(i)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button type="button" className={styles.replayBtn} onClick={replay} disabled={playing}>
          {playing ? 'Replaying' : 'Replay'}
        </button>
      </div>
      <p className={styles.replayNote}>
        A model of the mechanism, drawn from the postmortem. The only measured numbers are the two
        on the line.
      </p>
    </div>
  );
}
