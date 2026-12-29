'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { onDiscovery, type Discovery } from '@/lib/discoveries';
import styles from './fun.module.css';

// A small card in the corner when a stamp is found. One at a time; a queue
// behind it, so taking the home page down and bringing it back shows both.
export default function Toast() {
  const [queue, setQueue] = useState<Discovery[]>([]);
  useEffect(() => onDiscovery((d) => setQueue((q) => [...q, d])), []);

  const current = queue[0] ?? null;
  useEffect(() => {
    if (!current) return;
    const id = window.setTimeout(() => setQueue((q) => q.slice(1)), 5600);
    return () => window.clearTimeout(id);
  }, [current]);

  return (
    <div className={styles.toastHost} role="status" aria-live="polite">
      {current ? (
        <div key={current.id} className={styles.toast}>
          <span className={styles.toastKicker}>Stamp</span>
          <span className={styles.toastTitle}>{current.title}</span>
          <span className={styles.toastBody}>{current.detail}</span>
          <Link href="/play#stamps" className={styles.toastLink}>
            All stamps
          </Link>
          <button
            type="button"
            className={styles.toastClose}
            aria-label="Dismiss"
            onClick={() => setQueue((q) => q.slice(1))}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}
