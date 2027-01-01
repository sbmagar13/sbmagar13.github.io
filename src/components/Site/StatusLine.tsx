'use client';

// One quiet line under the hero: whether the site is up, the availability
// over thirty days, the error budget left, and the way to /status. The
// server renders it from the build-time snapshot; after the page has
// settled, the probe log is fetched (small, from the repository's status
// branch) and the line is corrected. When the log says down, the incident
// list is read too, so the line can name the issue that is already open.
// Nothing here blocks the first paint.

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import { BUDGET_MIN, ago, availability, duration, durationMs, percent, type Deploy, type Incident } from '@/lib/status';
import { loadIncidents, loadProbes } from '@/lib/statusLive';
import { loadJourneys } from '@/lib/journeysLive';
import { latestJourneys } from '@/lib/journeys';
import styles from '@/app/home.module.css';

export interface StatusLineProps {
  probe: { probes: number; ok: number; code: number; interval: number } | null;
  lastDeploy: Deploy | null;
}

interface Line {
  up: boolean;
  ratio: number;
  leftMin: number;
  incident: Incident | null;
  // The last walk of the journeys: when, and how many of them passed.
  walk: { at: number; passed: number; total: number } | null;
}

function fromSnapshot(p: StatusLineProps['probe']): Line | null {
  if (!p || !p.probes) return null;
  return {
    up: p.code === 200,
    ratio: p.ok / p.probes,
    leftMin: Math.max(0, BUDGET_MIN - ((p.probes - p.ok) * p.interval) / 60),
    incident: null,
    walk: null,
  };
}

export default function StatusLine({ probe, lastDeploy }: StatusLineProps) {
  const [line, setLine] = useState<Line | null>(() => fromSnapshot(probe));

  useEffect(() => {
    let on = true;
    const go = async () => {
      const log = await loadProbes();
      if (!on || !log || log === 'missing') return;
      const a = availability(log, Date.now());
      if (!a.probes) return;
      let incident: Incident | null = null;
      if (!a.up) {
        const list = await loadIncidents();
        if (!on) return;
        incident = list?.find((i) => !i.closed) ?? null;
      }
      // The journeys log is on the same host as the probe log: no rate limit.
      let walk: Line['walk'] = null;
      try {
        const j = await loadJourneys();
        const last = j && j !== 'missing' ? latestJourneys(j) : null;
        if (last) walk = { at: Date.parse(last.at), passed: last.passed, total: last.total };
      } catch {
        // the line stands without it
      }
      if (!on) return;
      setLine({ up: a.up, ratio: a.ratio, leftMin: a.leftMin, incident, walk });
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
          {line.up ? 'Up.' : 'Down.'}{' '}
          {!line.up && line.incident ? (
            <>
              Incident{' '}
              <a href={line.incident.url} className={styles.inlineLink} target="_blank" rel="noopener noreferrer">
                #{line.incident.n}
              </a>{' '}
              is open, {duration(Date.now() - Date.parse(line.incident.opened))} so far.
            </>
          ) : (
            <>
              {percent(line.ratio)}% over thirty days,{' '}
              {line.leftMin >= BUDGET_MIN ? 'error budget untouched' : `${line.leftMin.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} min of error budget left`}.
              {line.walk ? (
                <span data-testid="status-walk">
                  {' '}
                  A real browser walked this site {ago(line.walk.at, Date.now())},{' '}
                  {line.walk.passed === line.walk.total ? 'and everything worked' : `${line.walk.passed} of ${line.walk.total} journeys worked`}.
                </span>
              ) : null}
            </>
          )}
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
