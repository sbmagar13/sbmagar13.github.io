'use client';

// /status: the last deploy that shipped, replayed sixty times faster. One
// press reads the run's job steps from the Actions API and lays them on a
// track, each step as wide as it was long; a marker crosses the track at a
// minute a second while each segment fills and its name darkens, and a mono
// readout counts the deploy's real time up. The loop is one
// requestAnimationFrame against a start timestamp, writing transforms and
// text straight to the DOM, so React renders only the phase changes. Under
// reduced motion the finished picture is drawn at once. Nothing here
// touches the network until the button is pressed, and the steps are read
// once per run; a second press replays what was read.

import { useCallback, useEffect, useRef, useState } from 'react';
import { duration, type Deploy, type Step } from '@/lib/status';
import { loadJobs } from '@/lib/statusLive';
import shared from './status.module.css';
import styles from './replay.module.css';

// A minute of the deploy in a second of the replay.
const SPEED = 60;

// A step under this is kept in the list but given no width on the track.
const THIN_MS = 1000;

interface Segment {
  name: string;
  // Milliseconds from the first step's start to this one's, and how long it ran.
  at: number;
  ms: number;
}

interface Timeline {
  segments: Segment[];
  total: number;
}

type Phase = 'idle' | 'reading' | 'playing' | 'done' | 'failed' | 'untimed';

/** The steps that carry both timestamps, laid end to end. */
function timeline(steps: Step[]): Timeline | null {
  const segments: Segment[] = [];
  let at = 0;
  for (const s of steps) {
    if (!s.started || !s.done) continue;
    const ms = Math.max(0, Date.parse(s.done) - Date.parse(s.started));
    if (!Number.isFinite(ms)) continue;
    segments.push({ name: s.name, at, ms });
    at += ms;
  }
  if (!segments.length || at <= 0) return null;
  return { segments, total: at };
}

/** How long the replay takes, in whole seconds, never under one. */
function played(total: number): number {
  return Math.max(1, Math.round(total / 1000 / SPEED));
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export default function Replay({ run }: { run: Deploy | null }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [line, setLine] = useState<Timeline | null>(null);
  // Reduced motion: the end state, drawn at once, with no marker.
  const [still, setStill] = useState(false);
  // Counts the presses, so a press during a replay starts it over.
  const [take, setTake] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const namesRef = useRef<HTMLOListElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const raf = useRef(0);
  const alive = useRef(true);
  const readFor = useRef<number | null>(null);
  const reading = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelAnimationFrame(raf.current);
    };
  }, []);

  // The clock's words outside a replay; the loop writes them during one.
  useEffect(() => {
    const el = clockRef.current;
    if (!el) return;
    if (phase === 'reading') el.textContent = 'reading the steps';
    else if (phase === 'done' && line) el.textContent = still ? duration(line.total) : `${duration(line.total)} in ${played(line.total)} s`;
    else if (phase !== 'playing') el.textContent = '';
  }, [phase, line, still]);

  const play = useCallback((tl: Timeline) => {
    const track = trackRef.current;
    const names = namesRef.current;
    const clock = clockRef.current;
    if (!track || !names || !clock) return;
    const fills = Array.from(track.querySelectorAll<HTMLElement>('[data-fill]'));
    const items = Array.from(names.children) as HTMLElement[];
    const marker = markerRef.current;
    const t0 = performance.now();
    const tick = (t: number) => {
      // A frame's timestamp can sit a little before the start; never run backwards.
      const e = Math.max(0, Math.min(tl.total, (t - t0) * SPEED));
      clock.textContent = duration(e);
      tl.segments.forEach((s, i) => {
        const p = s.ms > 0 ? clamp((e - s.at) / s.ms) : e >= s.at ? 1 : 0;
        const fill = fills[i];
        if (fill) fill.style.transform = `scaleX(${p})`;
        const item = items[i];
        if (item) {
          if (e >= s.at) item.setAttribute('data-reached', '');
          else item.removeAttribute('data-reached');
        }
      });
      if (marker) marker.style.transform = `translateX(${(e / tl.total) * Math.max(0, track.clientWidth - 2)}px)`;
      if (e < tl.total) raf.current = requestAnimationFrame(tick);
      else if (alive.current) setPhase('done');
    };
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  }, []);

  // The track is in the DOM once the phase is playing; start the loop then,
  // and again on every press.
  useEffect(() => {
    if (phase !== 'playing' || !line) return;
    play(line);
    return () => cancelAnimationFrame(raf.current);
  }, [phase, line, take, play]);

  const press = async () => {
    if (!run || reading.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tl = line;
    if (!tl || readFor.current !== run.id) {
      reading.current = true;
      setPhase('reading');
      const jobs = await loadJobs(run.id);
      reading.current = false;
      if (!alive.current) return;
      if (!jobs) {
        setPhase('failed');
        return;
      }
      tl = timeline(jobs.steps);
      if (!tl) {
        setPhase('untimed');
        return;
      }
      readFor.current = run.id;
      setLine(tl);
    }
    setStill(reduced);
    setPhase(reduced ? 'done' : 'playing');
    setTake((k) => k + 1);
  };

  if (!run) return null;

  const done = phase === 'done';
  const showTrack = line !== null && (phase === 'playing' || done);
  const label = done ? 'Replay again' : 'Replay the last deploy';
  const status =
    phase === 'failed'
      ? 'The steps could not be read just now (the GitHub API rate limit, most likely).'
      : phase === 'untimed'
        ? 'The steps of that run carry no timings, so there is nothing to replay.'
        : done && line
          ? `Replayed ${duration(line.total)} of deploy in ${played(line.total)} s.`
          : '';

  return (
    <div className={styles.replay} data-testid="replay" data-phase={phase}>
      <div className={styles.head}>
        <button type="button" className={styles.button} onClick={press} aria-label={`${label}, sixty times faster`} data-testid="replay-button">
          {label}
        </button>
        <span ref={clockRef} className={styles.clock} data-testid="replay-clock" aria-hidden />
      </div>
      {showTrack && line ? (
        <>
          <div ref={trackRef} className={styles.track} data-testid="replay-track" data-done={done ? '' : undefined} aria-hidden>
            {line.segments.map((s, i) => (
              <span
                key={i}
                className={styles.seg}
                data-testid="replay-step"
                data-name={s.name}
                data-thin={s.ms < THIN_MS ? '' : undefined}
                style={{ flexGrow: s.ms < THIN_MS ? 0 : s.ms }}
              >
                <i className={styles.fill} data-fill="" />
              </span>
            ))}
            {still ? null : <span ref={markerRef} className={styles.marker} />}
          </div>
          <ol ref={namesRef} className={styles.names} data-done={done ? '' : undefined} aria-label="The steps, in order">
            {line.segments.map((s, i) => (
              <li key={i} className={styles.name}>
                {s.name}
                {s.ms >= THIN_MS ? <span className={styles.dur}> {duration(s.ms)}</span> : null}
              </li>
            ))}
          </ol>
        </>
      ) : null}
      {phase === 'idle' ? <p className={styles.word}>The steps of the last deploy that shipped, each as wide as it took, at a minute a second.</p> : null}
      {phase === 'failed' || phase === 'untimed' ? <p className={styles.word}>{status}</p> : null}
      <span className={shared.srOnly} role="status">
        {done ? status : ''}
      </span>
    </div>
  );
}
