'use client';

import { useEffect, useState } from 'react';
import { FACTS, factForDay } from '@/data/facts';
import { dayIndex } from '@/components/Play/lib';
import shared from '@/components/Play/play.module.css';
import styles from './fact.module.css';

// One true thing a day, the same for everyone, with a button for one more.
// Picked after mount so the server render has nothing to disagree with.
export default function Fact({ title = 'A true thing for today' }: { title?: string }) {
  const [idx, setIdx] = useState<number | null>(null);
  // Today's by default; the palette deep links to one with #fact-12.
  useEffect(() => {
    const pick = () => {
      const m = /^#fact-(\d{1,3})$/.exec(window.location.hash);
      const n = m ? Number(m[1]) : NaN;
      setIdx(Number.isInteger(n) && n >= 0 && n < FACTS.length ? n : dayIndex() % FACTS.length);
    };
    pick();
    window.addEventListener('hashchange', pick);
    return () => window.removeEventListener('hashchange', pick);
  }, []);
  const f = idx === null ? null : factForDay(idx);
  return (
    <aside id="fact" className={styles.fact} aria-labelledby="fact-h" aria-live="polite">
      <p className={styles.kicker} id="fact-h">
        {title}
      </p>
      {f ? (
        <>
          <p className={styles.body}>{f.fact}</p>
          <p className={styles.note}>{f.note}</p>
          <p className={styles.source}>
            Source: {f.source}.
            <button
              type="button"
              className={styles.more}
              onClick={() => setIdx((i) => ((i ?? 0) + 1) % FACTS.length)}
            >
              Another one
            </button>
          </p>
        </>
      ) : (
        <p className={styles.body}>&nbsp;</p>
      )}
      <span className={shared.srOnly}>{FACTS.length} facts in the bank.</span>
    </aside>
  );
}
