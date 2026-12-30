'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import Keys from '@/components/Play/Keys';
import { useRaf, useReducedMotion } from '@/components/Play/hooks';
import { BLOCKS, dayIndex, dayLabelFor, fmtMs, parseChallenge, readStore, seedForDay, writeStore } from '@/components/Play/lib';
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
  challengeBanner,
  challengeFor,
  challengeSeconds,
  challengeText,
  cronFor,
  dailySchedule,
  emptyPattern,
  isSamePattern,
  matchedRows,
  meaningOf,
  classify,
  parseHash,
  readRow,
  scheduleGrid,
  secondsPerStep,
  setStep,
  shareSchedule,
  swingOffset,
  togglesWord,
  verdict,
  versusLine,
  type Challenge,
  type Pattern,
  type Schedule,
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
  // Set once a single bar has been booked: the clock time it ends, so the
  // rAF loop can stop the transport there instead of looping.
  endAt: number | null;
}

type Tab = 'machine' | 'daily';

// What a finished day leaves behind in play:cron:<day>.
interface DailyResult {
  ms: number;
  toggles: number;
}

interface Daily {
  day: number;
  schedule: Schedule;
}

// The puzzle grid and how it is going. `result` is set once all three
// rows match (or was loaded from storage), after which toggles are free.
interface Live {
  grid: Pattern;
  toggles: number;
  startedAt: number | null;
  result: DailyResult | null;
}

const DEFAULTS = { tempo: TEMPO_DEFAULT, swing: 0, pattern: PRESETS[0].pattern };

const KEYS = [
  { keys: ['Space'], does: 'play or stop' },
  { keys: ['←', '→', '↑', '↓'], does: 'move' },
  { keys: ['Enter'], does: 'toggle a step' },
  { keys: ['1', 'to', '5'], does: 'jump to a row' },
];

// The five spellings the schedule teaches, with what each one means here.
const LEGEND: { code: string; means: string; here: string }[] = [
  { code: '*', means: 'any value', here: 'every step' },
  { code: 'a-b', means: 'a range, a to b, both included', here: '0-3 is steps 0, 1, 2 and 3' },
  { code: 'a,b,c', means: 'a list, exactly those values', here: '2,7,13 is steps 2, 7 and 13' },
  { code: '*/n', means: 'every nth value, counting from the lowest the field allows', here: '*/4 is steps 0, 4, 8 and 12' },
  { code: 'a/n', means: 'every nth value, counting from a', here: '5/5 is steps 5, 10 and 15' },
];

function freshLive(): Live {
  return { grid: emptyPattern(), toggles: 0, startedAt: null, result: null };
}

// Two names for one animation, so a repeat of the same event runs it again.
function alt(n: number): 'a' | 'b' {
  return n % 2 ? 'a' : 'b';
}

// How long the old Play label stays while the new one fades in, in ms.
const WORD_MS = 200;

function scheduleFor(day: number): Daily {
  return { day, schedule: dailySchedule(seedForDay('cron', day)) };
}

// A finished schedule as the grid shows it: every given row set, the
// clock stopped on the stored time.
function finishedLive(schedule: Schedule, result: DailyResult): Live {
  return { grid: scheduleGrid(schedule), toggles: result.toggles, startedAt: null, result };
}

export default function Game() {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<Tab>('machine');
  const [pattern, setPattern] = useState<Pattern>(DEFAULTS.pattern);
  const [tempo, setTempo] = useState(DEFAULTS.tempo);
  const [swing, setSwing] = useState(DEFAULTS.swing);
  const [playing, setPlaying] = useState(false);
  const [step, setStepIdx] = useState(-1);
  const [cursor, setCursor] = useState({ row: 0, col: 0 });
  const [hoverRow, setHoverRow] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [url, setUrl] = useState('');

  // Today's schedule depends on the visitor's calendar and on storage, so
  // it is built after mount; the server render shows the machine only.
  const [daily, setDaily] = useState<Daily | null>(null);
  // Somebody's time to beat on the schedule in `daily`, from a ?c= link.
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [stored, setStored] = useState<DailyResult | null>(null);
  const [live, setLiveState] = useState<Live>(freshLive);
  const [now, setNow] = useState(0);
  const [announce, setAnnounce] = useState('');
  // Counts the rounds finished here, for the grid's flash and the card's wait.
  const [doneFlash, setDoneFlash] = useState(0);

  // Painting fires many events before React re-renders, so the puzzle
  // state is read and written through a ref and mirrored into state.
  const liveRef = useRef(live);
  const setLive = useCallback((next: Live) => {
    liveRef.current = next;
    setLiveState(next);
  }, []);

  const grid = tab === 'daily' ? live.grid : pattern;

  // The scheduler runs outside React, so it reads the latest values here.
  const patternRef = useRef(grid);
  patternRef.current = grid;
  const tempoRef = useRef(tempo);
  tempoRef.current = tempo;
  const swingRef = useRef(swing);
  swingRef.current = swing;

  const synthRef = useRef<Synth | null>(null);
  const transport = useRef<Transport | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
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

  // Today's puzzle, and the result if it was already solved today. A
  // challenge link (?c=<day>.<seconds>) opens the schedule tab on that
  // day's puzzle instead; another day's schedule is played in memory only,
  // today's compares the stored time if there is one.
  useEffect(() => {
    const today = dayIndex();
    const c = challengeFor(parseChallenge(new URLSearchParams(window.location.search).get('c')), today);
    const next = scheduleFor(c ? c.day : today);
    const prior = readStore<DailyResult | null>(`play:cron:${today}`, null);
    setChallenge(c);
    setDaily(next);
    setStored(prior);
    if (c) setTab('daily');
    if (prior && next.day === today) setLive(finishedLive(next.schedule, prior));
  }, [setLive]);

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

  // Mirror the machine into the hash so the address bar is always the
  // share link. The puzzle grid is not a save file and stays out of it,
  // and so does a challenge query: a fragment-only replaceState keeps
  // the query in the address bar, but the copied link is the machine alone.
  useEffect(() => {
    if (!ready) return;
    const hash = buildHash({ tempo, swing, pattern });
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
    setUrl(`${window.location.origin}${window.location.pathname}${hash}`);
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

  // Loops until stopped, or with `once` plays one bar and stops itself.
  const start = useCallback(
    async (once = false) => {
      const synth = ensureSynth();
      if (!synth) return;
      await synth.resume();
      // If the browser would not start audio there is nothing to hear, so
      // leave the button on Play rather than run a silent playhead.
      if (!synth.running() || transport.current) return;
      const t: Transport = { nextStep: 0, nextTime: synth.now() + 0.05, timer: 0, queue: [], endAt: null };
      const tick = () => {
        const horizon = synth.now() + (document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
        while (t.nextTime < horizon) {
          if (once && t.nextStep >= STEPS) {
            t.endAt = t.nextTime;
            break;
          }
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
    },
    [ensureSynth],
  );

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
    if (t.endAt !== null && now >= t.endAt) stop();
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

  // The puzzle clock, ticking only while a round is open.
  const running = live.startedAt !== null && live.result === null;
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);

  // One toggle on the puzzle grid. Counts it, starts the clock on the
  // first, and on the one that completes the third row stores the result
  // and plays the bar once. That toggle is the gesture audio needs.
  const applyDaily = useCallback(
    (r: number, c: number, value: boolean) => {
      const cur = liveRef.current;
      if (!daily || cur.grid[r][c] === value) return;
      const t = Date.now();
      const next: Live = {
        grid: setStep(cur.grid, r, c, value),
        toggles: cur.result ? cur.toggles : cur.toggles + 1,
        startedAt: cur.startedAt ?? t,
        result: cur.result,
      };
      if (!cur.result) {
        const before = matchedRows(daily.schedule, cur.grid);
        const after = matchedRows(daily.schedule, next.grid);
        const count = after.filter(Boolean).length;
        if (after.every(Boolean)) {
          next.result = { ms: t - (next.startedAt ?? t), toggles: next.toggles };
          // Only today's puzzle is remembered; a round that ran past
          // midnight belongs to a day that is over.
          if (dayIndex() === daily.day) {
            writeStore(`play:cron:${daily.day}`, next.result);
            setStored(next.result);
          }
          setAnnounce(`Three schedules matched in ${fmtMs(next.result.ms)}`);
          setDoneFlash((k) => k + 1);
          patternRef.current = next.grid;
          if (!transport.current) void start(true);
        } else {
          const i = after.findIndex((m, j) => m && !before[j]);
          if (i !== -1) setAnnounce(`${ROW_LABEL[ROWS[daily.schedule.given[i].row]]} matched, ${count} of 3`);
        }
      }
      setLive(next);
    },
    [daily, setLive, start],
  );

  const apply = useCallback(
    (r: number, c: number, value: boolean) => {
      if (tab === 'daily') applyDaily(r, c, value);
      else setPattern((p) => setStep(p, r, c, value));
    },
    [tab, applyDaily],
  );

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
    setCursor({ row: r, col: c });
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

  // 1 to 5 jump to the first step of that row. Handled on the grid so it
  // works from any cell; the range inputs live outside it and keep their
  // digits.
  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const n = Number(e.key);
    if (!Number.isInteger(n) || n < 1 || n > ROWS.length) return;
    e.preventDefault();
    setCursor({ row: n - 1, col: 0 });
    focusCell(n - 1, 0);
  };

  // Assistive tech sends a click with no pointer sequence; pointer clicks
  // were already handled on pointerdown.
  const onCellClick = (e: React.MouseEvent<HTMLButtonElement>, r: number, c: number) => {
    if (e.detail !== 0) return;
    apply(r, c, !patternRef.current[r][c]);
  };

  const onTabKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const order: Tab[] = ['machine', 'daily'];
    let next: Tab | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = order[(order.indexOf(tab) + 1) % order.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = order[(order.indexOf(tab) + order.length - 1) % order.length];
    else if (e.key === 'Home') next = order[0];
    else if (e.key === 'End') next = order[order.length - 1];
    if (!next) return;
    e.preventDefault();
    setTab(next);
    tabsRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
  };

  const resetDaily = () => {
    setLive(freshLive());
    setAnnounce('Grid cleared');
  };

  // Carry the finished bar over to the machine, where the link can hold it.
  const keepDaily = () => {
    setPattern(live.grid.map((r) => r.slice()));
    setTab('machine');
  };

  // Leave a challenge of another day for today's own schedule. The query
  // goes, the hash stays; the link brings the challenge back.
  const backToToday = () => {
    const today = dayIndex();
    const next = scheduleFor(today);
    const prior = readStore<DailyResult | null>(`play:cron:${today}`, null);
    setChallenge(null);
    setDaily(next);
    setStored(prior);
    setLive(prior ? finishedLive(next.schedule, prior) : freshLive());
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    setAnnounce("Today's schedule");
  };

  const activePreset = PRESETS.findIndex((p) => isSamePattern(p.pattern, pattern));
  const inDaily = tab === 'daily';
  const schedule = daily?.schedule ?? null;
  const givenFor = (r: number) => schedule?.given.find((g) => g.row === r) ?? null;
  const matched = schedule ? matchedRows(schedule, live.grid) : [];
  const matchedCount = matched.filter(Boolean).length;
  const result = live.result;
  const elapsed = result ? result.ms : live.startedAt !== null ? Math.max(0, now - live.startedAt) : 0;
  const dayText = daily ? dayLabelFor(daily.day) : '';

  // A schedule from another day (a challenge link): played and compared,
  // never written as today's result.
  const foreign = daily !== null && daily.day !== dayIndex();
  // The challenge belongs to the schedule on the grid; the machine has none.
  const target = inDaily && challenge && daily && challenge.day === daily.day ? challenge.seconds : null;
  const versus = target !== null && result ? versusLine(result.ms, target) : null;
  const won = target !== null && result !== null && verdict(result.ms, target) === 'win';
  useEffect(() => {
    if (won) unlockDiscovery('beat-it');
  }, [won]);

  // The decoder line reads the hovered row, or the row of the focused or
  // last tapped cell.
  const readIdx = hoverRow ?? cursor.row;
  const reading = readRow(grid[readIdx]);
  const readKey = `${readIdx}:${reading.cron}`;

  // The Play button's label crosses over: the old word fades where it was
  // while the new one fades in.
  const playLabel = playing ? 'Stop' : 'Play';
  const [playGhost, setPlayGhost] = useState<string | null>(null);
  const lastPlay = useRef(playLabel);
  useEffect(() => {
    const prev = lastPlay.current;
    lastPlay.current = playLabel;
    if (prev === playLabel || reduced) return;
    setPlayGhost(prev);
    const id = window.setTimeout(() => setPlayGhost(null), WORD_MS + 20);
    return () => window.clearTimeout(id);
  }, [playLabel, reduced]);

  return (
    <div className={styles.machine}>
      <div ref={tabsRef} className={styles.tabs} role="tablist" aria-label="Cron">
        <button
          type="button"
          role="tab"
          id="cron-tab-machine"
          data-tab="machine"
          className={styles.tab}
          aria-selected={!inDaily}
          aria-controls="cron-panel"
          tabIndex={inDaily ? -1 : 0}
          onClick={() => setTab('machine')}
          onKeyDown={onTabKey}
        >
          Machine
        </button>
        <button
          type="button"
          role="tab"
          id="cron-tab-daily"
          data-tab="daily"
          className={styles.tab}
          aria-selected={inDaily}
          aria-controls="cron-panel"
          tabIndex={inDaily ? 0 : -1}
          onClick={() => setTab('daily')}
          onKeyDown={onTabKey}
        >
          Today&apos;s schedule
          {stored ? (
            <>
              <span className={styles.tabMark} aria-hidden>
                ✓
              </span>
              <span className={shared.srOnly}>, done</span>
            </>
          ) : null}
        </button>
      </div>

      <div id="cron-panel" role="tabpanel" aria-labelledby={inDaily ? 'cron-tab-daily' : 'cron-tab-machine'}>
        {inDaily ? (
          <>
            <p className={styles.head}>
              {foreign ? (
                <>
                  The schedule from <span className={styles.mono}>{dayText}</span>.
                </>
              ) : (
                <>
                  Today&apos;s schedule, <span className={styles.mono}>{dayText}</span>.
                </>
              )}{' '}
              Three rows come with a cron line. Set their steps so each row reads exactly that; the other two are
              yours.
            </p>
            {target !== null ? (
              <div className={shared.challenge} role="note" data-challenge={target}>
                <span className={shared.challengeTitle}>A challenge</span>
                <span className={shared.challengeBody}>{challengeBanner(target, !foreign, dayText)}</span>
              </div>
            ) : null}
          </>
        ) : null}

        <div className={styles.transport}>
          <button
            type="button"
            className={`${shared.btnPrimary} ${styles.play}`}
            onClick={togglePlay}
            aria-pressed={playing}
            aria-keyshortcuts="Space"
          >
            <span className={styles.playLabel}>
              {playGhost ? (
                <span className={styles.playOut} aria-hidden>
                  {playGhost}
                </span>
              ) : null}
              <span key={playLabel} className={playGhost ? styles.playIn : undefined}>
                {playLabel}
              </span>
            </span>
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
          data-won={inDaily && result ? '' : undefined}
          role="group"
          aria-label={inDaily ? "Today's schedule, five instruments by sixteen steps" : 'Step sequencer, five instruments by sixteen steps'}
          onPointerMove={onGridPointerMove}
          onPointerUp={endPaint}
          onPointerCancel={endPaint}
          onPointerLeave={() => setHoverRow(null)}
          onKeyDown={onGridKey}
          data-done={inDaily && doneFlash > 0 && !reduced ? alt(doneFlash) : undefined}
        >
          <div className={styles.beats} aria-hidden>
            <div className={styles.beatMarks}>
              {Array.from({ length: STEPS }, (_, c) => (
                <span key={c}>{c % 4 === 0 ? c : ''}</span>
              ))}
            </div>
          </div>
          {ROWS.map((id, r) => {
            const cron = cronFor(grid[r]);
            const empty = cron.startsWith('#');
            const given = inDaily ? givenFor(r) : null;
            const ok = given ? cronFor(live.grid[r]) === given.cron : false;
            const rowLabel = given
              ? `${ROW_LABEL[id]}, wants ${given.cron}, ${ok ? 'matched' : 'not yet'}`
              : inDaily && schedule
                ? `${ROW_LABEL[id]}, free`
                : ROW_LABEL[id];
            // The playhead is on one of this row's hits: the label flashes.
            // Keyed by step so a run of hits flashes on every one.
            const fires = step >= 0 && grid[r][step];
            return (
              <div
                key={id}
                className={styles.row}
                role="group"
                aria-label={rowLabel}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoverRow(r);
                }}
              >
                <div className={styles.rowHead}>
                  <span
                    key={fires ? step : 'idle'}
                    className={styles.label}
                    data-fire={fires && !reduced ? '' : undefined}
                  >
                    {ROW_LABEL[id]}
                  </span>
                  {inDaily ? (
                    <span className={styles.want}>
                      {given ? (
                        <>
                          <span
                            className={`${styles.target} ${ok ? styles.targetOk : ''}`}
                            data-target={given.cron}
                            data-row={r}
                            data-matched={ok ? 'true' : 'false'}
                          >
                            <span className={styles.mark} aria-hidden>
                              {ok ? (
                                <span key="ok" className={reduced ? undefined : styles.markIn}>
                                  ✓
                                </span>
                              ) : (
                                ''
                              )}
                            </span>
                            {given.cron}
                          </span>
                          <span className={`${styles.liveLine} ${ok ? styles.liveOk : ''}`} data-live={id}>
                            {ok ? 'matched' : cron}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className={styles.free}>{schedule ? 'free' : ''}</span>
                          <span className={styles.liveLine} data-live={id}>
                            {cron}
                          </span>
                        </>
                      )}
                    </span>
                  ) : (
                    <span className={`${styles.cron} ${empty ? styles.cronEmpty : ''}`} data-cron={id}>
                      {cron}
                    </span>
                  )}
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
                  {grid[r].map((on, c) => (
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

        <p className={styles.decoder} aria-live="polite" data-decoder>
          <span key={readKey} className={reduced ? undefined : styles.fade}>
            <span className={styles.decoderRow}>{ROW_LABEL[ROWS[readIdx]]}</span>{' '}
            <span className={styles.decoderCron}>{reading.cron}</span>
            {': '}
            {reading.meaning}
          </span>
        </p>

        {inDaily ? (
          <>
            <ul className={shared.bar}>
              <li>
                <span className={shared.barLabel}>Matched</span>
                <span className={shared.barValue}>{schedule ? `${matchedCount} of 3` : ''}</span>
              </li>
              <li>
                <span className={shared.barLabel}>Toggles</span>
                <span className={shared.barValue}>{live.toggles}</span>
              </li>
              <li>
                <span className={shared.barLabel}>Time</span>
                <span className={`${shared.barValue} ${running ? shared.barValueLive : ''}`}>{fmtMs(elapsed)}</span>
              </li>
            </ul>

            {result && schedule ? (
              <div
                className={`${shared.result} ${doneFlash > 0 && !reduced ? styles.late : ''}`}
                role="status"
                data-result
              >
                <h2 className={shared.resultTitle}>Three schedules matched</h2>
                <p className={shared.resultBody}>
                  In {fmtMs(result.ms)} and {result.toggles} {togglesWord(result.toggles)}. The three rows are a bar
                  now; Play will run it again.{' '}
                  {foreign ? "Today's schedule is a button away." : 'A new schedule arrives at midnight.'}
                </p>
                {versus ? (
                  <p className={shared.versus} data-versus>
                    {versus}
                  </p>
                ) : null}
                <p className={shared.resultMono}>
                  {schedule.given.map((g) => `${g.cron}  ${meaningOf(classify(g.steps))}`).join('\n')}
                </p>
              </div>
            ) : null}

            <div className={shared.btnRow}>
              {result ? (
                <>
                  <ShareButton text={shareSchedule(dayText, result.ms, result.toggles)} title="Cron" />
                  <ShareImage
                    slug="cron"
                    title="Cron"
                    label={dayText}
                    grid={BLOCKS.full.repeat(3)}
                    lines={[`Three schedules matched in ${fmtMs(result.ms)}`, `${result.toggles} ${togglesWord(result.toggles)}`]}
                  />
                  {daily ? (
                    <ShareButton
                      text={challengeText(daily.day, challengeSeconds(result.ms), !foreign)}
                      title="Cron"
                      label="Copy challenge link"
                      onShare={() => unlockDiscovery('challenger')}
                    />
                  ) : null}
                  <button type="button" className={shared.btn} onClick={keepDaily}>
                    Open in the machine
                  </button>
                  {foreign ? (
                    <button type="button" className={shared.btnPrimary} onClick={backToToday}>
                      Today&apos;s schedule
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  <button type="button" className={shared.btn} onClick={resetDaily} disabled={!schedule || live.toggles === 0}>
                    Reset
                  </button>
                  {foreign ? (
                    <button type="button" className={shared.btn} onClick={backToToday}>
                      Today&apos;s schedule
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </>
        ) : (
          <>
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
          </>
        )}

        <Keys items={KEYS} />

        <p className={shared.srOnly} aria-live="polite">
          {playing ? `Playing at ${tempo} beats per minute` : 'Stopped'}
        </p>
        <p className={shared.srOnly} aria-live="polite">
          {announce}
        </p>

        {inDaily ? (
          <div className={styles.legendWrap}>
            <table className={styles.legend}>
              <caption className={styles.legendCaption}>The five spellings</caption>
              <thead>
                <tr>
                  <th scope="col">Syntax</th>
                  <th scope="col">Means</th>
                  <th scope="col" className={styles.legendHere}>
                    Here
                  </th>
                </tr>
              </thead>
              <tbody>
                {LEGEND.map((l) => (
                  <tr key={l.code}>
                    <td>
                      <code className={styles.legendCode}>{l.code}</code>
                    </td>
                    <td>{l.means}</td>
                    <td className={styles.legendHere}>{l.here}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={shared.note}>
              Real cron has five fields: minute, hour, day of month, month, day of week. Only the first one is live
              here, because a bar has sixteen steps and no hours. Step values came in with Vixie cron, not POSIX, and
              a start without an end (<code className={styles.legendCode}>5/5</code>) is not accepted everywhere;{' '}
              <code className={styles.legendCode}>5-15/5</code> is the spelling fewer crons argue with.
            </p>
          </div>
        ) : (
          <p className={shared.note}>
            Sound on. Every drum is synthesized in your browser as you hear it; nothing is recorded and nothing is
            sent anywhere. The pattern lives in the address bar, so the link is the save file. Yes, each row really
            is a valid cron line. No, you should not put it in a crontab. Someone will.
          </p>
        )}
      </div>
    </div>
  );
}
