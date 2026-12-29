'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from '@/components/Site/Link';
import { onDiscovery, type Discovery } from '@/lib/discoveries';
import styles from './fun.module.css';

// How long a toast stays, and how long it takes to leave. The ink line along
// the bottom drains over LIFE; the exit starts EXIT before the end so the
// card has faded, not been cut, when the queue moves on.
const LIFE = 5600;
const EXIT = 220;

// A small card in the corner when a stamp is found. One at a time; a queue
// behind it, so taking the home page down and bringing it back shows both.
export default function Toast() {
  const [queue, setQueue] = useState<Discovery[]>([]);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const exitTimer = useRef<number | null>(null);
  useEffect(() => onDiscovery((d) => setQueue((q) => [...q, d])), []);

  const current = queue[0] ?? null;
  const leaving = current !== null && leavingId === current.id;

  useEffect(() => {
    if (!current) return;
    const a = window.setTimeout(() => setLeavingId(current.id), LIFE - EXIT);
    const b = window.setTimeout(() => setQueue((q) => q.slice(1)), LIFE);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
      if (exitTimer.current !== null) {
        window.clearTimeout(exitTimer.current);
        exitTimer.current = null;
      }
    };
  }, [current]);

  // Dismissed by hand: play the exit, then drop the card.
  const dismiss = () => {
    if (!current || leaving) return;
    setLeavingId(current.id);
    exitTimer.current = window.setTimeout(() => setQueue((q) => q.slice(1)), EXIT);
  };

  return (
    <div className={styles.toastHost} role="status" aria-live="polite">
      {current ? (
        <div
          key={current.id}
          className={styles.toast}
          data-leaving={leaving ? '' : undefined}
          style={{ '--life': `${LIFE}ms` } as CSSProperties}
        >
          <span className={styles.toastKicker}>Stamp</span>
          <span className={styles.toastTitle}>{current.title}</span>
          <span className={styles.toastBody}>{current.detail}</span>
          <Link href="/play#stamps" className={styles.toastLink}>
            All stamps
          </Link>
          <button type="button" className={styles.toastClose} aria-label="Dismiss" onClick={dismiss}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}
