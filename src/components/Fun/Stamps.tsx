'use client';

import { useEffect, useState } from 'react';
import { DISCOVERY_LIST, getUnlocked, onDiscovery } from '@/lib/discoveries';
import { SectionTitle } from '@/components/Site/Page';
import styles from './fun.module.css';

// The panel on /play: every stamp, found or not. Found ones show what you
// did; the rest show a hint that says how without saying everything.
export default function Stamps() {
  const [found, setFound] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setFound(getUnlocked());
    setReady(true);
    return onDiscovery(() => setFound(getUnlocked()));
  }, []);

  const n = found.length;
  const total = DISCOVERY_LIST.length;
  const count = !ready
    ? ''
    : n === 0
      ? 'None yet. The first one is usually an accident.'
      : n === total
        ? `All ${total}. You have officially been here too long, and you are welcome back.`
        : `${n} of ${total}. Your manager does not know.`;

  return (
    <section id="stamps" aria-labelledby="stamps-h">
      <SectionTitle id="stamps-h">Stamps</SectionTitle>
      <p className={styles.stampsLede}>
        Some are for playing well, some are for doing something you were not supposed to. They live in this browser
        and nowhere else. <span className={styles.stampsCount}>{count}</span>
      </p>
      <ul className={styles.stamps}>
        {DISCOVERY_LIST.map((d) => {
          const got = found.includes(d.id);
          return (
            <li key={d.id} className={styles.stamp} data-found={got ? '' : undefined}>
              <span className={styles.stampMark} aria-hidden />
              <span className={styles.stampTitle}>{d.title}</span>
              <span className={styles.stampBody}>{got ? d.detail : d.hint}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
