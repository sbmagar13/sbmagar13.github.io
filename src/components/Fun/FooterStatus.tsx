'use client';

import { useEffect, useState } from 'react';
import { kathmanduLine, uptimeLine } from './status';
import styles from './fun.module.css';

// The last line of every page: the time in Kathmandu, a guess at what is
// going on there, and how long this tab has been open. Rendered after mount
// so the server and the first paint agree.
export default function FooterStatus() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className={styles.status}>{now ? `${kathmanduLine(now)} ${uptimeLine(performance.now())}` : ' '}</span>
  );
}
