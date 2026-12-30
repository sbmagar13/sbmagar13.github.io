'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { unlockDiscovery } from '@/lib/discoveries';
import { fmtDuration } from './sim';
import { requestRestore, useOutage } from './store';
import styles from './system.module.css';

// Wraps the rest of the home page. While the model is down, the page below
// the fold behaves like a site that is down: the content gives way to a
// plain status notice until service is restored. The content stays in the
// document (hidden, not removed), so nothing is lost and crawlers see it.
export default function Outage({ children }: { children: ReactNode }) {
  const o = useOutage();
  const [, setNow] = useState(0);
  useEffect(() => {
    if (!o.down) return;
    const id = setInterval(() => setNow((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [o.down]);

  // Two stamps: one for taking it down, one for being there when it came back.
  const wasDown = useRef(false);
  useEffect(() => {
    if (o.down && !wasDown.current) {
      wasDown.current = true;
      unlockDiscovery('outage');
    } else if (!o.down && wasDown.current) {
      wasDown.current = false;
      unlockDiscovery('restored');
    }
  }, [o.down]);

  // The lights: the whole page dims while the model is down, with a flicker
  // on the way down and on the way back (the rules live in globals.css).
  const seen = useRef(false);
  useEffect(() => {
    const root = document.documentElement;
    if (o.down) root.dataset.blackout = '';
    else delete root.dataset.blackout;
    // No flicker for the state the page loaded in.
    if (!seen.current) {
      seen.current = true;
      if (!o.down) return;
    }
    root.dataset.flicker = '';
    const t = window.setTimeout(() => delete root.dataset.flicker, 950);
    return () => {
      window.clearTimeout(t);
      delete root.dataset.flicker;
    };
  }, [o.down]);

  useEffect(
    () => () => {
      delete document.documentElement.dataset.blackout;
    },
    [],
  );

  return (
    <>
      {o.down ? (
        <section className={styles.outage} role="status" aria-live="polite">
          <p className={styles.outageCode}>503</p>
          <h2 className={styles.outageTitle}>Service unavailable.</h2>
          <p className={styles.outageBody}>
            The rest of this page is served by the system above, and you took it down. Well done,
            genuinely. Incident {o.incident} has been open for {fmtDuration(o.sinceMs)}. It will
            come back on its own when the failover lands, or sooner if you{' '}
            <button type="button" className={styles.outageRestore} onClick={requestRestore}>
              restore everything
            </button>
            .
          </p>
        </section>
      ) : null}
      <div hidden={o.down} aria-hidden={o.down ? true : undefined}>
        {children}
      </div>
    </>
  );
}
