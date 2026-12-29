'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { dailySeed } from '@/components/Play/lib';
import { useRaf, useReducedMotion, useStored } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  type Mode,
  type State,
  RUNBOOK_LINES,
  accuracy,
  applyValue,
  charStates,
  currentLine,
  elapsedMs,
  enter,
  finish,
  fmtSeconds,
  isOver,
  linesDone,
  newGame,
  nextLine,
  pickRunbook,
  randomLines,
  remainingMs,
  shareLine,
  typeChar,
  wpm,
  wpmQuip,
} from './logic';

function build(mode: Mode): State {
  return mode === 'runbook' ? newGame('runbook', pickRunbook(dailySeed('type'))) : newGame('sprint', randomLines());
}

export default function Game() {
  const reduced = useReducedMotion();
  // The daily pick depends on the visitor's calendar, so it is built after
  // mount; the server render shows an empty board.
  const [state, setState] = useState<State | null>(null);
  const [now, setNow] = useState(0);
  const [focused, setFocused] = useState(false);
  const [best, setBest] = useStored<number>('play:type:best', 0);
  const [newBest, setNewBest] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const lastTick = useRef(0);
  const focusNext = useRef(false);

  const start = useCallback((mode: Mode, focus = false) => {
    setState(build(mode));
    setNow(0);
    setNewBest(false);
    focusNext.current = focus;
  }, []);

  useEffect(() => {
    start('runbook');
  }, [start]);

  useEffect(() => {
    if (focusNext.current) {
      focusNext.current = false;
      input.current?.focus();
    }
  });

  // Clock. Ten updates a second is plenty for a number in a bar.
  const running = state !== null && state.startedAt !== null && state.endedAt === null;
  useRaf((_, t) => {
    if (t - lastTick.current < 100) return;
    lastTick.current = t;
    const n = Date.now();
    setNow(n);
    if (state && state.mode === 'sprint' && remainingMs(state, n) <= 0) {
      setState((s) => (s ? finish(s, n) : s));
    }
  }, running);

  // Best words per minute, kept in the browser.
  const endedAt = state?.endedAt ?? null;
  useEffect(() => {
    if (!state || endedAt === null) return;
    const w = wpm(state, endedAt);
    if (w >= 80 && accuracy(state) >= 90) unlockDiscovery('fast-fingers');
    if (w > best) {
      setBest(w);
      setNewBest(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endedAt]);


  const mode: Mode = state?.mode ?? 'runbook';
  const over = state !== null && isOver(state);
  const line = state ? currentLine(state) : '';
  // After the last line of a runbook there is nothing left to type; keep
  // the last line on the board, fully typed, so the board does not empty.
  const shownLine = state && over && !line ? (state.lines[state.lineIdx - 1] ?? '') : line;
  const shownTyped = state && over && !line ? shownLine : (state?.typed ?? '');
  const states = charStates(shownLine, shownTyped);
  const preview = state && !over ? nextLine(state) : null;
  const t = over ? (state?.endedAt ?? now) : now;
  const liveWpm = state ? wpm(state, t) : 0;
  const acc = state ? accuracy(state) : 100;
  const elapsed = state ? elapsedMs(state, t) : 0;
  const remaining = state ? remainingMs(state, t) : 30_000;

  // On a desktop, just start typing: the first key counts and focuses the
  // field. Caught in the capture phase so the site's vim keys, which listen
  // on the window, do not see it. Once the field has focus they ignore it.
  const ready = state !== null;
  useEffect(() => {
    if (over || !ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const printable = e.key.length === 1;
      if (!printable && e.key !== 'Backspace') return;
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.tagName === 'BUTTON' ||
          el.tagName === 'A' ||
          el.isContentEditable)
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      input.current?.focus();
      if (printable) {
        const n = Date.now();
        setState((s) => (s ? typeChar(s, e.key, n) : s));
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [over, ready]);

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    const n = Date.now();
    setState((s) => (s ? applyValue(s, v, n) : s));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const n = Date.now();
      setState((s) => (s ? enter(s, n) : s));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      start(mode, true);
    }
  };

  const metaLeft = !state
    ? ''
    : over
      ? mode === 'runbook'
        ? 'Runbook complete'
        : 'Time'
      : mode === 'runbook'
        ? `Line ${Math.min(state.lineIdx + 1, RUNBOOK_LINES)} of ${RUNBOOK_LINES}`
        : `${linesDone(state)} ${linesDone(state) === 1 ? 'line' : 'lines'} done`;
  const metaRight = over ? '' : focused ? <span className={styles.keysOnly}>Esc restarts</span> : 'Click or tap here, then type';

  const announce = !state
    ? ''
    : over
      ? `Finished. ${liveWpm} words per minute, ${acc} percent accuracy.`
      : mode === 'runbook'
        ? `Line ${state.lineIdx + 1} of ${RUNBOOK_LINES}: ${line}`
        : `Next: ${line}`;

  return (
    <div>
      <div className={styles.modes} role="group" aria-label="Mode">
        <button
          type="button"
          className={styles.mode}
          aria-pressed={mode === 'runbook'}
          onClick={() => start('runbook', true)}
        >
          One runbook
        </button>
        <button
          type="button"
          className={styles.mode}
          aria-pressed={mode === 'sprint'}
          onClick={() => start('sprint', true)}
        >
          30 seconds
        </button>
      </div>

      <div
        className={[shared.board, styles.board, focused ? '' : styles.idle, reduced ? styles.still : ''].join(' ')}
        onClick={() => input.current?.focus()}
        onMouseDown={(e) => e.preventDefault()}
      >
        <input
          ref={input}
          className={styles.input}
          type="text"
          value={state?.typed ?? ''}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={!state || over}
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
        <p className={styles.line} aria-hidden>
          {shownLine.split('').map((ch, i) => (
            <span key={i}>
              {i === shownTyped.length && !over ? <span className={styles.caret} /> : null}
              <span className={`${styles.ch} ${states[i] === 'correct' ? styles.ok : states[i] === 'wrong' ? styles.bad : ''}`}>
                {ch}
              </span>
            </span>
          ))}
          {shownTyped.length >= shownLine.length && !over && shownLine ? <span className={styles.caret} /> : null}
        </p>
        <p className={styles.next} aria-hidden>
          {preview ?? ''}
        </p>
      </div>

      <ul className={shared.bar}>
        <li>
          <span className={shared.barLabel}>Words per minute</span>
          <span className={`${shared.barValue} ${running ? shared.barValueLive : ''}`}>{liveWpm}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Accuracy</span>
          <span className={shared.barValue}>{acc}%</span>
        </li>
        <li>
          <span className={shared.barLabel}>{mode === 'runbook' ? 'Elapsed' : 'Left'}</span>
          <span className={shared.barValue}>{fmtSeconds(mode === 'runbook' ? elapsed : remaining)}</span>
        </li>
      </ul>
      <p className={shared.srOnly} aria-live="polite">
        {announce}
      </p>

      {state && over ? (
        <div className={shared.result} role="status">
          <h2 className={shared.resultTitle}>
            {liveWpm} wpm, {acc}% accuracy
          </h2>
          <p className={shared.resultBody}>
            {mode === 'runbook'
              ? `Time to recovery: ${fmtSeconds(elapsed)}.`
              : `${linesDone(state)} ${linesDone(state) === 1 ? 'line' : 'lines'} in 30 seconds.`}{' '}
            {newBest ? 'A new best.' : best > 0 ? `Your best is ${best} wpm.` : ''}
            {acc < 90 ? ' A wrong flag costs more than a slow one; ease off a little.' : ''}
          </p>
          <p className={shared.resultBody}>{wpmQuip(liveWpm, acc)}</p>
        </div>
      ) : null}

      <div className={shared.btnRow}>
        {state && over ? (
          <>
            <button type="button" className={shared.btnPrimary} onClick={() => start(mode, true)}>
              Run it again
            </button>
            <ShareButton text={shareLine(state, state.endedAt ?? now)} title="Runbook" />
          </>
        ) : (
          <button type="button" className={shared.btn} onClick={() => start(mode, true)} disabled={!state}>
            Restart
          </button>
        )}
      </div>
    </div>
  );
}
