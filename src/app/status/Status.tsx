'use client';

// /status: the numbers, live. The deploy log comes from the GitHub Actions
// API in the visitor's browser (a public repository, no token, cached for
// five minutes in sessionStorage so a reload does not spend the rate
// limit); the probe log comes from the status branch. Until either
// arrives, the snapshot taken at build time is what shows, and the page
// says which it is.

import { useEffect, useMemo, useState } from 'react';
import Link from '@/components/Site/Link';
import CountUp from '@/components/Site/CountUp';
import { unlockDiscovery } from '@/lib/discoveries';
import {
  BAND_WORD,
  BUDGET_MIN,
  PROBES_URL,
  RUNS_URL,
  SLO,
  STATUS_BRANCH_URL,
  WINDOW_DAYS,
  WORKFLOW_URL,
  ago,
  availability,
  dora,
  duration,
  durationMs,
  leadMs,
  parseProbes,
  parseRuns,
  type Availability,
  type Deploy,
  type Dora,
  type ProbeLog,
} from '@/lib/status';
import styles from './status.module.css';

export interface ProbeSummary {
  interval: number;
  at: number;
  code: number;
  ttfb: number;
  total: number;
  probes: number;
  ok: number;
}

export interface Snapshot {
  deploys: Deploy[];
  probe: ProbeSummary | null;
  generatedAt: string;
}

const RUNS_KEY = 'site:status-runs';
const RUNS_TTL = 5 * 60 * 1000;
const SHOWN = 12;

const UTC = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
});
const DAY_UTC = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

async function loadRuns(): Promise<Deploy[] | null> {
  try {
    const cached = window.sessionStorage.getItem(RUNS_KEY);
    if (cached) {
      const { at, runs } = JSON.parse(cached) as { at: number; runs: Deploy[] };
      if (Date.now() - at < RUNS_TTL && Array.isArray(runs)) return runs;
    }
  } catch {
    // storage is optional
  }
  try {
    const res = await fetch(RUNS_URL, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const runs = parseRuns(await res.json());
    if (!runs.length) return null;
    try {
      window.sessionStorage.setItem(RUNS_KEY, JSON.stringify({ at: Date.now(), runs }));
    } catch {
      // storage is optional
    }
    return runs;
  } catch {
    return null;
  }
}

async function loadProbes(): Promise<ProbeLog | null | 'missing'> {
  try {
    const res = await fetch(PROBES_URL, { cache: 'no-store' });
    if (res.status === 404) return 'missing';
    if (!res.ok) return null;
    return parseProbes(await res.json());
  } catch {
    return null;
  }
}

function Tile({
  k,
  value,
  note,
  band,
  testId,
}: {
  k: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  band?: keyof typeof BAND_WORD;
  testId?: string;
}) {
  return (
    <li className={styles.tile} data-testid={testId}>
      <span className={styles.tileKey}>{k}</span>
      <span className={styles.tileValue}>{value}</span>
      {band ? (
        <span className={styles.band} data-band={band}>
          {BAND_WORD[band]}
        </span>
      ) : null}
      {note ? <span className={styles.tileNote}>{note}</span> : null}
    </li>
  );
}

function Strip({ a }: { a: Availability }) {
  const failDays = a.days.filter((d) => d.ok < d.probes).length;
  const label = a.probes
    ? `Thirty days, one column a day. ${failDays === 0 ? 'No day had a failed probe.' : `${failDays} ${failDays === 1 ? 'day' : 'days'} had a failed probe.`}`
    : 'Thirty days, one column a day, no probes yet.';
  return (
    <div className={styles.strip} role="img" aria-label={label} data-testid="status-strip">
      {a.days.map((d, i) => {
        const ratio = d.probes ? d.ok / d.probes : 0;
        return (
          <span
            key={d.day}
            className={styles.day}
            data-empty={d.probes === 0 ? '' : undefined}
            data-fail={d.probes && d.ok < d.probes ? '' : undefined}
            data-today={i === a.days.length - 1 ? '' : undefined}
            title={
              d.probes
                ? `${DAY_UTC.format(d.day)}: ${d.ok} of ${d.probes} probes up`
                : `${DAY_UTC.format(d.day)}: no probes`
            }
          >
            <span className={styles.dayBar} style={{ transform: `scaleY(${ratio})` }} />
          </span>
        );
      })}
    </div>
  );
}

function Spark({ a }: { a: Availability }) {
  const pts = a.recent.filter((p) => p[1] === 200 && p[2] > 0);
  if (pts.length < 2) return null;
  const ys = pts.map((p) => p[2]);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const W = 600;
  const H = 56;
  const d = pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * W;
      const y = max === min ? H / 2 : H - 4 - ((p[2] - min) / (max - min)) * (H - 8);
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <figure className={styles.spark}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className={styles.sparkSvg}
        role="img"
        aria-label={`First byte of the home page over the last 24 hours, from ${min} to ${max} milliseconds`}
      >
        <path d={d} className={styles.sparkLine} />
      </svg>
      <figcaption className={styles.sparkCaption}>
        <span>first byte, last 24 h</span>
        <span>
          {min} to {max} ms
        </span>
      </figcaption>
    </figure>
  );
}

export default function Status({ snapshot }: { snapshot: Snapshot }) {
  // The same clock on the server and on the first client render, so the
  // markup agrees; the real clock after mount, and every half minute.
  const [now, setNow] = useState(() => Date.parse(snapshot.generatedAt));
  const [runs, setRuns] = useState<Deploy[]>(snapshot.deploys);
  const [runsLive, setRunsLive] = useState<boolean | null>(null);
  const [log, setLog] = useState<ProbeLog | null>(null);
  const [probeState, setProbeState] = useState<'snapshot' | 'live' | 'missing' | 'failed'>('snapshot');

  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let on = true;
    void loadRuns().then((r) => {
      if (!on) return;
      if (r) setRuns(r);
      setRunsLive(Boolean(r));
    });
    void loadProbes().then((p) => {
      if (!on) return;
      if (p === 'missing') setProbeState('missing');
      else if (p) {
        setLog(p);
        setProbeState('live');
      } else setProbeState('failed');
    });
    const stamp = window.setTimeout(() => unlockDiscovery('slo'), 2500);
    return () => {
      on = false;
      window.clearTimeout(stamp);
    };
  }, []);

  const a = useMemo(() => availability(log, now), [log, now]);
  const d: Dora = useMemo(() => dora(runs, now), [runs, now]);
  const shown = runs.slice(0, SHOWN);

  // Before the log arrives, the snapshot's last row stands in for it.
  const probe = snapshot.probe;
  const haveProbes = log ? a.probes > 0 : Boolean(probe);
  const ratio = log ? a.ratio : probe ? probe.ok / probe.probes : 1;
  const leftMin = log ? a.leftMin : probe ? Math.max(0, BUDGET_MIN - ((probe.probes - probe.ok) * probe.interval) / 60) : BUDGET_MIN;
  const lastAt = log ? (a.last ? a.last[0] * 1000 : null) : probe ? probe.at * 1000 : null;
  const lastTtfb = log ? a.last?.[2] : probe?.ttfb;
  const lastTotal = log ? a.last?.[3] : probe?.total;
  const up = log ? a.up : probe ? probe.code === 200 : true;
  const mounted = runsLive !== null;

  return (
    <div className={styles.status}>
      <section className={styles.section} aria-labelledby="avail-h">
        <h2 id="avail-h" className={styles.h2}>
          Availability
        </h2>
        <ul className={styles.tiles} data-cascade="">
          <Tile
            k="Now"
            testId="status-now"
            value={
              haveProbes ? (
                <span className={styles.state} data-up={up ? '' : undefined}>
                  <span className={styles.dot} aria-hidden />
                  {up ? 'Up' : 'Down'}
                </span>
              ) : (
                'No probe yet'
              )
            }
            note={
              haveProbes && lastAt
                ? mounted
                  ? `checked ${ago(lastAt, now)}`
                  : `checked ${UTC.format(lastAt)} UTC`
                : 'the first probe runs within fifteen minutes of the deploy'
            }
          />
          <Tile
            k={`Availability, ${WINDOW_DAYS} days`}
            testId="status-availability"
            value={
              haveProbes ? (
                <>
                  <CountUp value={ratio * 100} decimals={ratio >= 1 ? 0 : ratio >= 0.9995 ? 3 : 2} />%
                </>
              ) : (
                'no data'
              )
            }
            note={
              log
                ? `${a.ok} of ${a.probes} probes up over ${a.daysMeasured} ${a.daysMeasured === 1 ? 'day' : 'days'} measured`
                : probe
                  ? `${probe.ok} of ${probe.probes} probes up, as of the last build`
                  : `the objective is ${(SLO * 100).toFixed(1)} percent`
            }
          />
          <Tile
            k="Error budget left"
            testId="status-budget"
            value={
              <>
                <CountUp value={leftMin} decimals={1} /> min
              </>
            }
            note={
              <>
                of {BUDGET_MIN.toFixed(1)} min, the {((1 - SLO) * 100).toFixed(1)} percent of thirty days the SLO allows
                <span className={styles.budget} aria-hidden>
                  <span className={styles.budgetBar} style={{ transform: `scaleX(${Math.max(0, Math.min(1, leftMin / BUDGET_MIN))})` }} />
                </span>
              </>
            }
          />
          <Tile
            k="Last probe"
            testId="status-last"
            value={haveProbes && lastTtfb ? `${lastTtfb} ms` : 'no data'}
            note={haveProbes && lastTotal ? `to the first byte of the home page, ${lastTotal} ms for the whole of it` : 'first byte of the home page, from the runner'}
          />
        </ul>
        <Strip a={a} />
        <Spark a={a} />
        <p className={styles.foot} data-testid="status-source">
          {probeState === 'live'
            ? 'Live from the probe log.'
            : probeState === 'missing'
              ? 'The probe has not written its first log yet.'
              : probeState === 'failed'
                ? 'The probe log could not be fetched just now; this is the snapshot from the last build.'
                : 'Snapshot from the last build until the live log arrives.'}{' '}
          The probe runs every fifteen minutes from{' '}
          <a href={WORKFLOW_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            a GitHub Actions workflow
          </a>{' '}
          and writes to{' '}
          <a href={STATUS_BRANCH_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            a branch of the repository
          </a>
          .
        </p>
      </section>

      <section className={styles.section} aria-labelledby="dora-h">
        <h2 id="dora-h" className={styles.h2}>
          Delivery
        </h2>
        <ul className={styles.tiles} data-cascade="">
          <Tile
            k="Deployment frequency"
            testId="dora-frequency"
            band={d.bands.frequency}
            value={d.perDay >= 1 ? `${d.perDay.toFixed(1)} a day` : d.perDay * 7 >= 1 ? `${(d.perDay * 7).toFixed(1)} a week` : `${(d.perDay * 30).toFixed(1)} a month`}
            note={`${d.deploys - d.failures} deploys over the last ${d.days} ${d.days === 1 ? 'day' : 'days'}`}
          />
          <Tile
            k="Lead time for changes"
            testId="dora-lead"
            band={d.bands.lead}
            value={d.leadMs === null ? 'no data' : duration(d.leadMs)}
            note="median, from the commit to the page being live"
          />
          <Tile
            k="Change failure rate"
            testId="dora-fail"
            band={d.bands.fail}
            value={`${(d.failRate * 100).toFixed(1)}%`}
            note={`${d.failures} of ${d.deploys} deploys failed`}
          />
          <Tile
            k="Time to restore"
            testId="dora-restore"
            band={d.bands.restore}
            value={d.failures === 0 ? 'nothing to restore' : d.restoreMs === null ? 'no data' : duration(d.restoreMs)}
            note="median, from a failed deploy to the next good one"
          />
        </ul>
        <p className={styles.foot}>
          The four measures and the bands are the ones the 2023 State of DevOps report draws, over the last ninety
          days, quiet weeks included. A one-person static site has an easy time with them; the point is that they
          are measured, not claimed. A failed deploy here leaves the old version up, so time to restore is the
          pipeline recovering, not the site.{' '}
          {runsLive === false ? 'The deploy log could not be fetched just now; this is the snapshot from the last build.' : runsLive ? 'Live from the deploy log.' : null}
        </p>
      </section>

      <section className={styles.section} aria-labelledby="deploys-h">
        <h2 id="deploys-h" className={styles.h2}>
          Deploys
        </h2>
        <ol className={styles.runs} data-cascade="" data-testid="status-runs">
          {shown.map((r) => {
            const dur = durationMs(r);
            const lead = leadMs(r);
            return (
              <li key={r.id} className={styles.run} data-ok={r.ok ? '' : undefined}>
                <span className={styles.runWhen}>
                  <time dateTime={r.started}>{UTC.format(Date.parse(r.started))} UTC</time>
                  {mounted ? <span className={styles.runAgo}>{ago(Date.parse(r.started), now)}</span> : null}
                </span>
                <a href={r.url} className={styles.runSha} target="_blank" rel="noopener noreferrer">
                  {r.sha.slice(0, 7)}
                </a>
                <span className={styles.runMsg}>{r.msg || 'no message'}</span>
                <span className={styles.runDur}>
                  {dur === null ? 'duration not recorded' : `${duration(dur)}${lead !== null && lead > dur ? `, live ${duration(lead)} after the commit` : ''}`}
                </span>
                <span className={styles.runResult}>{r.ok ? 'deployed' : 'failed'}</span>
              </li>
            );
          })}
        </ol>
        {shown.length === 0 ? <p className={styles.foot}>No deploys in the log.</p> : null}
      </section>

      <section className={styles.section} aria-labelledby="how-h">
        <h2 id="how-h" className={styles.h2}>
          How it is measured
        </h2>
        <div className={styles.prose}>
          <p>
            Up means the home page, the play hub and the search index all answered 200 within twenty seconds, after
            one retry, from a GitHub-hosted runner. A failed probe burns the whole fifteen minutes, because the probe
            cannot know when inside them the page came back. GitHub runs cron late at busy hours, and the gaps are
            part of the record. Scheduled workflows are switched off after sixty days without a push to the
            repository, which would show here as silence, not as uptime.
          </p>
          <p>
            This is the view from one place. The round trips on the{' '}
            <Link href="/" className={styles.link}>
              home page
            </Link>{' '}
            are the view from yours. The arithmetic behind the nines is on{' '}
            <Link href="/learn/nines" className={styles.link}>
              the nines
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
