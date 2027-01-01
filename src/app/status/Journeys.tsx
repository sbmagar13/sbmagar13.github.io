'use client';

// The Journeys section of /status. Every hour and after every deploy, a
// real browser on a GitHub-hosted runner does six things a visitor does
// on the live site, and the outcome of each is kept on the `journeys`
// branch. The newest walk as the build saw it is what the server renders;
// the live log replaces it once it arrives, and the page says which it
// is. The parent owns the clock and the mounted flag, so the words here
// agree with the rest of the page.

import { useEffect, useState } from 'react';
import { ago } from '@/lib/status';
import {
  JOURNEYS_BRANCH_URL,
  JOURNEYS_WORKFLOW_URL,
  journeyHistory,
  latestJourneys,
  medianMs,
  passRate,
  type JourneyLog,
  type JourneyRun,
} from '@/lib/journeys';
import { loadJourneys } from '@/lib/journeysLive';
import shared from './status.module.css';
import styles from './journeys.module.css';

const HISTORY = 24;

const UTC = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
});

function fmtMs(ms: number | null): string {
  if (ms === null) return 'no data';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

function fmtRate(passed: number, total: number): string {
  if (!total) return 'no data';
  const pct = (passed / total) * 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
}

// One small cell per walk, oldest first; a failed walk reads in the
// signal colour, the way a failed probe does on the thirty-day strip.
function Strip({ id, history }: { id: string; history: boolean[] }) {
  const passed = history.filter(Boolean).length;
  return (
    <span className={styles.strip} role="img" aria-label={`last ${history.length} runs, ${passed} passed`} data-testid={`journeys-strip-${id}`}>
      {history.map((ok, i) => (
        <span key={i} className={styles.cell} data-ok={ok ? '' : undefined} />
      ))}
    </span>
  );
}

export default function Journeys({ snapshot, now, mounted }: { snapshot: JourneyRun | null; now: number; mounted: boolean }) {
  const [log, setLog] = useState<JourneyLog | null>(null);
  const [state, setState] = useState<'snapshot' | 'live' | 'missing' | 'failed'>('snapshot');

  useEffect(() => {
    let on = true;
    void loadJourneys().then((j) => {
      if (!on) return;
      if (j === 'missing') setState('missing');
      else if (j) {
        setLog(j);
        setState('live');
      } else setState('failed');
    });
    return () => {
      on = false;
    };
  }, []);

  // The live log once it is here, else a log of one: the build's snapshot.
  const view: JourneyLog | null = log ?? (snapshot ? { v: 1, runs: [snapshot] } : null);
  const newest = latestJourneys(view);
  const rate = passRate(view, HISTORY);
  const median = medianMs(view, undefined, HISTORY);
  const walks = Math.min(HISTORY, view?.runs.length ?? 0);

  return (
    <section className={shared.section} aria-labelledby="journeys-h">
      <h2 id="journeys-h" className={shared.h2}>
        Journeys
      </h2>
      {newest ? (
        <>
          <ul className={shared.tiles} data-cascade="">
            <li className={shared.tile} data-testid="journeys-passing">
              <span className={shared.tileKey}>Passing</span>
              <span className={shared.tileValue}>
                {newest.passed} of {newest.total}
              </span>
              <span className={shared.tileNote}>
                last walk {mounted ? ago(Date.parse(newest.at), now) : `${UTC.format(Date.parse(newest.at))} UTC`}
                {newest.sha ? `, against ${newest.sha.slice(0, 7)}` : ''}
              </span>
            </li>
            <li className={shared.tile} data-testid="journeys-rate">
              <span className={shared.tileKey}>Pass rate, last {HISTORY} walks</span>
              <span className={shared.tileValue}>{fmtRate(rate.passed, rate.total)}</span>
              <span className={shared.tileNote}>
                {rate.total
                  ? `${rate.passed} of ${rate.total} journeys, over ${walks} ${walks === 1 ? 'walk' : 'walks'}`
                  : 'nothing walked yet'}
              </span>
            </li>
            <li className={shared.tile} data-testid="journeys-median">
              <span className={shared.tileKey}>Median journey</span>
              <span className={shared.tileValue}>{fmtMs(median)}</span>
              <span className={shared.tileNote}>from the first request to the thing done, passing walks only</span>
            </li>
          </ul>
          <ol className={`${shared.runs} ${styles.list}`} data-cascade="" data-testid="journeys-list">
            {newest.journeys.map((j) => (
              <li key={j.id} className={`${shared.run} ${styles.row}`} data-ok={j.ok ? '' : undefined} data-retried={j.retried ? '' : undefined}>
                <span className={`${shared.runMsg} ${styles.title}`}>
                  {j.title}
                  {!j.ok && j.error ? <code className={styles.error}>{j.error}</code> : null}
                </span>
                <span className={`${shared.runDur} ${styles.dur}`}>{fmtMs(j.ms)}</span>
                <Strip id={j.id} history={journeyHistory(view, j.id, HISTORY)} />
                <span className={`${shared.runResult} ${styles.result}`}>{j.ok ? (j.retried ? 'passed on retry' : 'passed') : 'failed'}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className={shared.foot} data-testid="journeys-list" data-empty="">
          {state === 'missing'
            ? 'No walk on record yet.'
            : state === 'failed'
              ? 'The journeys log could not be fetched just now, and the last build had no walk to keep.'
              : 'Waiting for the journeys log.'}
        </p>
      )}
      <p className={shared.foot} data-testid="journeys-source">
        {state === 'live'
          ? 'Live from the journeys log.'
          : state === 'missing'
            ? 'Not walked yet. The first walk runs after the next deploy.'
            : state === 'failed'
              ? 'The journeys log could not be fetched just now; this is the snapshot from the last build.'
              : 'Snapshot from the last build until the live log arrives.'}{' '}
        A journey is a real browser on a GitHub-hosted runner doing the thing a visitor does, every hour and after
        every deploy: taking the home model down and bringing it back, searching, asking, playing, reading this page,
        using the terminal. A page can answer 200 and still not work, which is what these catch. The walks run from{' '}
        <a href={JOURNEYS_WORKFLOW_URL} className={shared.link} target="_blank" rel="noopener noreferrer">
          a GitHub Actions workflow
        </a>{' '}
        and keep their results on{' '}
        <a href={JOURNEYS_BRANCH_URL} className={shared.link} target="_blank" rel="noopener noreferrer">
          a branch of the repository
        </a>
        . A failed journey opens an issue labelled journey, and the first walk where every journey passes closes it.
        {newest?.issue ? (
          <>
            {' '}
            One is open now:{' '}
            <a href={newest.issue.url} className={shared.link} target="_blank" rel="noopener noreferrer" data-testid="journeys-issue">
              #{newest.issue.n}
            </a>
            .
          </>
        ) : null}
      </p>
    </section>
  );
}
