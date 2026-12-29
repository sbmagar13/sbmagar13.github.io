'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import ShareButton from '@/components/Play/ShareButton';
import { useRaf } from '@/components/Play/hooks';
import { unlockDiscovery } from '@/lib/discoveries';
import {
  PRESETS,
  ROWS,
  ROW_LABEL,
  STEPS,
  SWING_MAX,
  TEMPO_DEFAULT,
  TEMPO_MAX,
  TEMPO_MIN,
  buildHash,
  cronFor,
  emptyPattern,
  isSamePattern,
  parseHash,
  secondsPerStep,
  setStep,
  swingOffset,
  type Pattern,
} from './logic';
import { createSynth, type Synth } from './synth';
import styles from './game.module.css';

// Lookahead scheduling: a coarse timer wakes up every TICK ms and books
// every note due in the next LOOKAHEAD seconds on the audio clock. The
// playhead reads the same clock from a rAF loop, so what you see is what
// you hear, not what setTimeout got round to.
const LOOKAHEAD = 0.12;
const LOOKAHEAD_HIDDEN = 1.2;
const TICK = 25;

interface Queued {
  step: number;
  time: number;
}

interface Transport {
  nextStep: number;
  nextTime: number;
  timer: number;
  queue: Queued[];
}

const DEFAULTS = { tempo: TEMPO_DEFAULT, swing: 0, pattern: PRESETS[0].pattern };

export default function Game() {
  const [pattern, setPattern] = useState<Pattern>(DEFAULTS.pattern);
  const [tempo, setTempo] = useState(DEFAULTS.tempo);
  const [swing, setSwing] = useState(DEFAULTS.swing);
  const [playing, setPlaying] = useState(false);
  const [step, setStepIdx] = useState(-1);
  const [cursor, setCursor] = useState({ row: 0, col: 0 });
  const [ready, setReady] = useState(false);
  const [url, setUrl] = useState('');

  // The scheduler runs outside React, so it reads the latest values here.
  const patternRef = useRef(pattern);
  patternRef.current = pattern;
  const tempoRef = useRef(tempo);
  tempoRef.current = tempo;
  const swingRef = useRef(swing);
  swingRef.current = swing;

  const synthRef = useRef<Synth | null>(null);
  const transport = useRef<Transport | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const paint = useRef<{ id: number; value: boolean; last: string } | null>(null);

  // Only ever called from a user gesture.
  const ensureSynth = useCallback((): Synth | null => {
    if (!synthRef.current) synthRef.current = createSynth();
    return synthRef.current;
  }, []);

  // Read a shared link once, after mount, so the server render stays plain.
  useEffect(() => {
    const s = parseHash(window.location.hash, DEFAULTS);
    setPattern(s.pattern);
    setTempo(s.tempo);
    setSwing(s.swing);
    setReady(true);
  }, []);

  // A link pasted into this tab changes only the hash, so apply it too.
  // Our own replaceState never fires this event, so there is no loop.
  useEffect(() => {
    const onHash = () => {
      const s = parseHash(window.location.hash, {
        tempo: tempoRef.current,
        swing: swingRef.current,
        pattern: patternRef.current,
      });
      setPattern(s.pattern);
      setTempo(s.tempo);
      setSwing(s.swing);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Mirror state into the hash so the address bar is always the share link.
  useEffect(() => {
    if (!ready) return;
    const hash = buildHash({ tempo, swing, pattern });
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
    setUrl(window.location.href);
  }, [ready, pattern, tempo, swing]);

  const stop = useCallback(() => {
    const t = transport.current;
    if (t) {
      window.clearInterval(t.timer);
      transport.current = null;
    }
    setPlaying(false);
    setStepIdx(-1);
  }, []);

  const start = useCallback(async () => {
    const synth = ensureSynth();
    if (!synth) return;
    await synth.resume();
    // If the browser would not start audio there is nothing to hear, so
    // leave the button on Play rather than run a silent playhead.
    if (!synth.running() || transport.current) return;
    const t: Transport = { nextStep: 0, nextTime: synth.now() + 0.05, timer: 0, queue: [] };
    const tick = () => {
      const horizon = synth.now() + (document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
      while (t.nextTime < horizon) {
        const st = t.nextStep % STEPS;
        const when = t.nextTime + swingOffset(st, tempoRef.current, swingRef.current);
        const p = patternRef.current;
        ROWS.forEach((id, r) => {
          if (p[r][st]) synth.trigger(id, when);
        });
        t.queue.push({ step: st, time: when });
        t.nextTime += secondsPerStep(tempoRef.current);
        t.nextStep += 1;
      }
    };
    tick();
    t.timer = window.setInterval(tick, TICK);
    transport.current = t;
    setPlaying(true);
  }, [ensureSynth]);

  const togglePlay = useCallback(() => {
    if (transport.current) stop();
    else void start();
  }, [start, stop]);

  // The playhead follows the audio clock.
  useRaf(() => {
    const t = transport.current;
    const synth = synthRef.current;
    if (!t || !synth) return;
    const now = synth.now();
    let cur = -1;
    while (t.queue.length && t.queue[0].time <= now) cur = t.queue.shift()!.step;
    if (cur !== -1) setStepIdx(cur);
  }, playing);

  // Space plays and stops unless a control that owns Space has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && t !== document.body && t.closest('button, textarea, select, a, [contenteditable], input:not([type="range"])')) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  useEffect(
    () => () => {
      if (transport.current) window.clearInterval(transport.current.timer);
      synthRef.current?.close();
    },
    [],
  );

  const apply = useCallback((r: number, c: number, value: boolean) => {
    setPattern((p) => setStep(p, r, c, value));
  }, []);

  // A single hit so you can hear a voice before pressing play.
  const preview = useCallback((r: number) => {
    const synth = synthRef.current;
    if (!synth || transport.current || !synth.running()) return;
    synth.trigger(ROWS[r], synth.now());
  }, []);

  const focusCell = (r: number, c: number) => {
    const el = gridRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${r}:${c}"]`);
    el?.focus();
  };

  const onCellPointerDown = (e: React.PointerEvent<HTMLButtonElement>, r: number, c: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const value = !patternRef.current[r][c];
    paint.current = { id: e.pointerId, value, last: `${r}:${c}` };
    apply(r, c, value);
    setCursor({ row: r, col: c });
    const synth = ensureSynth();
    if (synth && value) {
      if (synth.running()) preview(r);
      else void synth.resume();
    }
    try {
      gridRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // capture is a nicety; painting still works while the pointer stays over the grid
    }
  };

  const onGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = paint.current;
    if (!p || e.pointerId !== p.id) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]');
    if (!el || !el.dataset.cell || el.dataset.cell === p.last) return;
    p.last = el.dataset.cell;
    const [r, c] = el.dataset.cell.split(':').map(Number);
    apply(r, c, p.value);
  };

  const endPaint = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paint.current && e.pointerId === paint.current.id) paint.current = null;
    // On touch the browser counts the lift, not the press, as the gesture
    // that may start audio, so ask again here.
    void ensureSynth()?.resume();
  };

  const onCellKey = (e: React.KeyboardEvent<HTMLButtonElement>, r: number, c: number) => {
    let nr = r;
    let nc = c;
    switch (e.key) {
      case 'ArrowRight':
        nc = (c + 1) % STEPS;
        break;
      case 'ArrowLeft':
        nc = (c + STEPS - 1) % STEPS;
        break;
      case 'ArrowDown':
        nr = Math.min(ROWS.length - 1, r + 1);
        break;
      case 'ArrowUp':
        nr = Math.max(0, r - 1);
        break;
      case 'Home':
        nc = 0;
        break;
      case 'End':
        nc = STEPS - 1;
        break;
      case 'Enter':
      case ' ': {
        e.preventDefault();
        const value = !patternRef.current[r][c];
        apply(r, c, value);
        const synth = ensureSynth();
        if (synth && value) {
          if (synth.running()) preview(r);
          else void synth.resume();
        }
        return;
      }
      default:
        return;
    }
    e.preventDefault();
    setCursor({ row: nr, col: nc });
    focusCell(nr, nc);
  };

  // Assistive tech sends a click with no pointer sequence; pointer clicks
  // were already handled on pointerdown.
  const onCellClick = (e: React.MouseEvent<HTMLButtonElement>, r: number, c: number) => {
    if (e.detail !== 0) return;
    apply(r, c, !patternRef.current[r][c]);
  };

  const activePreset = PRESETS.findIndex((p) => isSamePattern(p.pattern, pattern));

  return (
    <div className={styles.machine}>
      <div className={styles.transport}>
        <button
          type="button"
          className={`${shared.btnPrimary} ${styles.play}`}
          onClick={togglePlay}
          aria-pressed={playing}
          aria-keyshortcuts="Space"
        >
          {playing ? 'Stop' : 'Play'}
        </button>
        <div className={styles.knob}>
          <div className={styles.knobHead}>
            <label htmlFor="cron-tempo">Tempo</label>
            <span className={styles.knobValue}>{tempo} bpm</span>
          </div>
          <input
            id="cron-tempo"
            className={styles.range}
            type="range"
            min={TEMPO_MIN}
            max={TEMPO_MAX}
            step={1}
            value={tempo}
            onChange={(e) => setTempo(Number(e.target.value))}
          />
        </div>
        <div className={styles.knob}>
          <div className={styles.knobHead}>
            <label htmlFor="cron-swing">Swing</label>
            <span className={styles.knobValue}>{swing}%</span>
          </div>
          <input
            id="cron-swing"
            className={styles.range}
            type="range"
            min={0}
            max={SWING_MAX}
            step={1}
            value={swing}
            onChange={(e) => setSwing(Number(e.target.value))}
          />
        </div>
      </div>

      <div
        ref={gridRef}
        className={`${shared.board} ${styles.grid}`}
        role="group"
        aria-label="Step sequencer, five instruments by sixteen steps"
        onPointerMove={onGridPointerMove}
        onPointerUp={endPaint}
        onPointerCancel={endPaint}
      >
        <div className={styles.beats} aria-hidden>
          <div className={styles.beatMarks}>
            {Array.from({ length: STEPS }, (_, c) => (
              <span key={c}>{c % 4 === 0 ? c : ''}</span>
            ))}
          </div>
        </div>
        {ROWS.map((id, r) => {
          const cron = cronFor(pattern[r]);
          const empty = cron.startsWith('#');
          return (
            <div key={id} className={styles.row} role="group" aria-label={ROW_LABEL[id]}>
              <div className={styles.rowHead}>
                <span className={styles.label}>{ROW_LABEL[id]}</span>
                <span className={`${styles.cron} ${empty ? styles.cronEmpty : ''}`} data-cron={id}>
                  {cron}
                </span>
              </div>
              <div className={styles.cells}>
                <div className={styles.overlay} aria-hidden>
                  {Array.from({ length: STEPS }, (_, c) => (
                    <span key={c} className={c > 0 && c % 4 === 0 ? styles.barLine : undefined} />
                  ))}
                </div>
                {step >= 0 ? (
                  <div className={styles.overlay} aria-hidden>
                    <span className={styles.playhead} style={{ gridColumn: step + 1 }} />
                  </div>
                ) : null}
                {pattern[r].map((on, c) => (
                  <button
                    key={c}
                    type="button"
                    className={styles.cell}
                    data-cell={`${r}:${c}`}
                    data-hit={on && step === c ? 'true' : undefined}
                    aria-pressed={on}
                    aria-label={`${ROW_LABEL[id]} step ${c}`}
                    tabIndex={cursor.row === r && cursor.col === c ? 0 : -1}
                    onPointerDown={(e) => onCellPointerDown(e, r, c)}
                    onKeyDown={(e) => onCellKey(e, r, c)}
                    onClick={(e) => onCellClick(e, r, c)}
                    onFocus={() => setCursor({ row: r, col: c })}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.presets}>
        <span className={styles.presetLabel}>Presets</span>
        {PRESETS.map((p, i) => (
          <button
            key={p.name}
            type="button"
            className={shared.btn}
            aria-pressed={activePreset === i}
            onClick={() => setPattern(p.pattern)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className={styles.actions}>
        <button type="button" className={shared.btn} onClick={() => setPattern(emptyPattern())}>
          Clear
        </button>
        <span className={styles.actionsSpacer} />
        <ShareButton text={url} title="Cron" label="Copy link" onShare={() => unlockDiscovery('producer')} />
      </div>

      <p className={shared.srOnly} aria-live="polite">
        {playing ? `Playing at ${tempo} beats per minute` : 'Stopped'}
      </p>

      <p className={shared.note}>
        Sound on. Every drum is synthesized in your browser as you hear it; nothing is recorded and nothing is sent
        anywhere. The pattern lives in the address bar, so the link is the save file. Yes, each row really is a valid
        cron line. No, you should not put it in a crontab. Someone will.
      </p>
    </div>
  );
}
