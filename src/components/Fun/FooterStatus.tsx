'use client';

import { useEffect, useState } from 'react';
import { OFFLINE_LINE, kathmanduLine, uptimeLine } from './status';
import styles from './fun.module.css';

// The last line of every page: the time in Kathmandu, a guess at what is
// going on there, and how long this tab has been open. Rendered after mount
// so the server and the first paint agree. When the network goes, the line
// says so instead, and says what still works; it comes back with it.
export default function FooterStatus() {
  const [now, setNow] = useState<Date | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 15_000);
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  const line = !now ? ' ' : online ? `${kathmanduLine(now)} ${uptimeLine(performance.now())}` : OFFLINE_LINE;
  return (
    <span className={styles.status} data-online={now ? String(online) : undefined}>
      {line}
    </span>
  );
}
