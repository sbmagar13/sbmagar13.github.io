'use client';

// Attract mode: the engine plays itself on a loop (the ciw, j, . rename
// workflow from the blog series) with the translator narrating each command.
// Pauses when the tab is hidden; renders the final state statically when the
// visitor prefers reduced motion.

import { useEffect, useRef, useState } from 'react';
import { createState, processKey, type VimState } from '@/lib/vim/engine';
import Buffer from './Buffer';
import styles from './vim.module.css';

const DEMO_LINES = ['foo = 1', 'foo = 2', 'foo = 3'];
const SCRIPT: { key: string; wait: number }[] = [
  { key: 'c', wait: 900 },
  { key: 'i', wait: 260 },
  { key: 'w', wait: 260 },
  { key: 'b', wait: 380 },
  { key: 'a', wait: 200 },
  { key: 'r', wait: 200 },
  { key: 'Escape', wait: 650 },
  { key: 'j', wait: 700 },
  { key: '.', wait: 900 },
  { key: 'j', wait: 700 },
  { key: '.', wait: 1000 },
];
const LOOP_PAUSE = 2400;

export default function DemoReel() {
  const [state, setState] = useState<VimState>(() => createState(DEMO_LINES));
  const [reduced, setReduced] = useState(false);
  const stepRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      // show the punchline, not the film
      let final = createState(DEMO_LINES);
      for (const { key } of SCRIPT) final = processKey(final, key);
      setState(final);
      setReduced(true);
      return;
    }

    const schedule = (delay: number) => {
      timerRef.current = setTimeout(run, delay);
    };
    const run = () => {
      if (document.hidden) {
        schedule(1000);
        return;
      }
      const step = stepRef.current;
      if (step >= SCRIPT.length) {
        stepRef.current = 0;
        setState(createState(DEMO_LINES));
        schedule(LOOP_PAUSE);
        return;
      }
      const { key, wait } = SCRIPT[step];
      setState((prev) => processKey(prev, key));
      stepRef.current = step + 1;
      schedule(wait);
    };
    schedule(1200);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div
      data-testid="demo-reel"
      className={styles.frame}
      aria-label="Demo: Vim renaming three variables with the dot command"
    >
      <div className={styles.reelHead}>
        {reduced ? null : <span className={styles.liveDot} aria-hidden />}
        {reduced ? 'Demo (static)' : 'Live demo, the dot command'}
      </div>
      <Buffer
        state={state}
        filename="~/demo/rename.txt"
        rightStatus="watch the translator"
        minRows={4}
        narration={state.lastExecuted}
        narrationNonce={state.execNonce}
        compact
      />
    </div>
  );
}
