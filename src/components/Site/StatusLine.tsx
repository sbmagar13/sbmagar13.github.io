'use client';

// One quiet line under the hero: whether the site is up, the availability
// over thirty days, the error budget left, and the way to /status. The
// server renders it from the build-time snapshot; after the page has
// settled, the probe log is fetched (small, from the repository's status
// branch) and the line is corrected. Nothing here blocks the first paint.

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import { BUDGET_MIN, PROBES_URL, availability, duration, durationMs, parseProbes, percent, type Deploy } from '@/lib/status';
import styles from '@/app/home.module.css';

export interface StatusLineProps {
  probe: { probes: number; ok: number; code: number; interval: number } | null;
  lastDeploy: Deploy | null;
}

interface Line {
  up: boolean;
  ratio: number;
  leftMin: number;
}

function fromSnapshot(p: StatusLineProps['probe']): Line | null {
  if (!p || !p.probes) return null;
  return {
    up: p.code === 200,
    ratio: p.ok / p.probes,
    leftMin: Math.max(0, BUDGET_MIN - ((p.probes - p.ok) * p.interval) / 60),
  };
}

export default function StatusLine({ probe, lastDeploy }: StatusLineProps) {
  const [line, setLine] = useState<Line | null>(() => fromSnapshot(probe));

  useEffect(() => {
    let on = true;
    const go = async () => {
      try {
        const res = await fetch(PROBES_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const log = parseProbes(await res.json());
        const a = availability(log, Date.now());
        if (on && a.probes) setLine({ up: a.up, ratio: a.ratio, leftMin: a.leftMin });
      } catch {
        // the snapshot stands
      }
    };
    // After the page has settled, with a ceiling: WebKit never reports idle
    // while the model keeps animating, so the callback must fire anyway.
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const t = w.requestIdleCallback ? w.requestIdleCallback(() => void go(), { timeout: 2500 }) : window.setTimeout(() => void go(), 1500);
    return () => {
      on = false;
      if (!w.requestIdleCallback) window.clearTimeout(t);
    };
  }, []);

  const dur = lastDeploy ? durationMs(lastDeploy) : null;

  return (
    <p className={styles.statusLine} data-testid="status-line">
      {line ? (
        <>
          <span className={styles.statusDot} data-up={line.up ? '' : undefined} aria-hidden />
          {line.up ? 'Up.' : 'Down.'} {percent(line.ratio)}% over thirty days,{' '}
          {line.leftMin >= BUDGET_MIN ? 'error budget untouched' : `${line.leftMin.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} min of error budget left`}.
        </>
      ) : dur !== null ? (
        <>The last deploy took {duration(dur)}, commit to live.</>
      ) : (
        <>This site has an SLO.</>
      )}{' '}
      <Link href="/status" className={styles.inlineLink}>
        Status
      </Link>
      .
    </p>
  );
}
