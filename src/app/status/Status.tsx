'use client';

// /status: the numbers, live. The deploy log and the incident list come
// from the GitHub API in the visitor's browser (a public repository, no
// token, cached for five minutes in sessionStorage so a reload does not
// spend the rate limit); the probe log comes from the status branch. Until
// either arrives, the snapshot taken at build time is what shows, and the
// page says which it is. While a deploy is running, its steps are read
// every twenty seconds and drawn as they complete.

import { useEffect, useMemo, useState } from 'react';
import Link from '@/components/Site/Link';
import CountUp from '@/components/Site/CountUp';
import { unlockDiscovery } from '@/lib/discoveries';
import {
  BAND_WORD,
  BUDGET_MIN,
  INCIDENTS_URL,
  SLO,
  STATUS_BRANCH_URL,
  WINDOW_DAYS,
  WORKFLOW_URL,
  ago,
  availability,
  dora,
  duration,
  durationMs,
  incidentMs,
  leadMs,
  percent,
  QUALITY_BRANCH_URL,
  QUALITY_WORKFLOW_URL,
  axeTotal,
  latestQuality,
  scoreBand,
  type ActiveRun,
  type Availability,
  type Deploy,
  type Dora,
  type Incident,
  type LighthouseScore,
  type ProbeLog,
  type QualityLog,
  type QualityRun,
  type Step,
} from '@/lib/status';
import { loadIncidents, loadJobs, loadProbes, loadQuality, loadRuns } from '@/lib/statusLive';
import type { JourneyRun } from '@/lib/journeys';
import Journeys from './Journeys';
import ShareStatus, { type ShareData } from './ShareStatus';
import Replay from './Replay';
import { GITHUB_STATUS_PAGE, INDICATOR_WORD, componentWord, loadUpstream, type Upstream } from '@/lib/upstream';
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

// The newest quality run as the build saw it (scripts/fetch-github.mjs).
export interface QualitySummary {
  sha: string | null;
  at: string;
  lighthouse: Record<string, Partial<LighthouseScore>>;
  axe: QualityRun['axe'];
  issue?: QualityRun['issue'];
  runs: number;
}

export interface Snapshot {
  deploys: Deploy[];
  incidents: Incident[];
  probe: ProbeSummary | null;
  quality: QualitySummary | null;
  // The newest walk of the user journeys, or null before the first.
  journeys: JourneyRun | null;
  generatedAt: string;
}

const PAGE_NAME: Record<string, string> = {
  '/': 'Home',
  '/work/': 'Work',
  '/play/': 'Play',
  '/learn/': 'Learn',
  '/status/': 'Status',
  '/trace/': 'Trace',
};

const BAND_LABEL = { good: 'good', ok: 'needs work', poor: 'poor', none: 'no score' } as const;

function Score({ v }: { v: number | null }) {
  const band = scoreBand(v);
  return (
    <span className={styles.score} data-band={band}>
      {v === null ? 'none' : v}
    </span>
  );
}

function fmtMs(ms: number | null): string {
  if (ms === null) return 'none';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

// Home performance across the kept runs, oldest first.
function Trend({ runs }: { runs: QualityRun[] }) {
  const pts = runs.map((r) => r.lighthouse['/']?.perf ?? null).filter((x): x is number => x !== null);
  if (pts.length < 2) return null;
  const W = 600;
  const H = 56;
  const d = pts
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * W).toFixed(1)} ${(H - 4 - (Math.max(0, v - 50) / 50) * (H - 8)).toFixed(1)}`)
    .join(' ');
  return (
    <figure className={styles.spark}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className={styles.sparkSvg}
        role="img"
        aria-label={`Home page performance over the last ${pts.length} deploys, from ${Math.min(...pts)} to ${Math.max(...pts)}`}
      >
        <path d={d} className={styles.sparkLine} />
      </svg>
      <figcaption className={styles.sparkCaption}>
        <span>home performance, last {pts.length} deploys</span>
        <span>
          {Math.min(...pts)} to {Math.max(...pts)}
        </span>
      </figcaption>
    </figure>
  );
}

const SHOWN = 12;
const STEP_POLL_MS = 20_000;
const STEP_RETRY_MS = 60_000;
// The run flips to completed a few seconds after its last job does.
const SETTLE_MS = 4_000;

const UTC = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
});
const DAY_UTC = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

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

const DAY_MS = 24 * 60 * 60 * 1000;

// The thirty-day strip, and a way to scrub it: point at a day, or move
// along it with the arrow keys, and the availability tiles roll back to
// what they said at the end of that day. Release, or Escape, and they
// return to now.
function Strip({
  a,
  scrubbable,
  scrubIndex,
  onScrub,
}: {
  a: Availability;
  scrubbable: boolean;
  scrubIndex: number | null;
  onScrub: (i: number | null) => void;
}) {
  const failDays = a.days.filter((d) => d.ok < d.probes).length;
  const label = a.probes
    ? `Thirty days, one column a day. ${failDays === 0 ? 'No day had a failed probe.' : `${failDays} ${failDays === 1 ? 'day' : 'days'} had a failed probe.`}${scrubbable ? ' Use the arrow keys to read the numbers as of an earlier day.' : ''}`
    : 'Thirty days, one column a day, no probes yet.';
  const onKey = (e: React.KeyboardEvent) => {
    if (!scrubbable) return;
    const last = a.days.length - 1;
    const cur = scrubIndex ?? last;
    if (e.key === 'ArrowLeft') onScrub(Math.max(0, cur - 1));
    else if (e.key === 'ArrowRight') onScrub(cur + 1 >= last ? null : cur + 1);
    else if (e.key === 'Home') onScrub(0);
    else if (e.key === 'End' || e.key === 'Escape') onScrub(null);
    else return;
    e.preventDefault();
  };
  return (
    <div
      className={styles.strip}
      role={scrubbable ? 'group' : 'img'}
      aria-label={label}
      data-testid="status-strip"
      data-scrubbing={scrubIndex !== null ? '' : undefined}
      tabIndex={scrubbable ? 0 : undefined}
      onKeyDown={onKey}
      onPointerLeave={() => scrubbable && onScrub(null)}
      onBlur={() => scrubbable && onScrub(null)}
    >
      {a.days.map((d, i) => {
        const ratio = d.probes ? d.ok / d.probes : 0;
        return (
          <span
            key={d.day}
            className={styles.day}
            data-empty={d.probes === 0 ? '' : undefined}
            data-fail={d.probes && d.ok < d.probes ? '' : undefined}
            data-today={i === a.days.length - 1 ? '' : undefined}
            data-scrub={scrubIndex === i ? '' : undefined}
            onPointerEnter={() => scrubbable && onScrub(i === a.days.length - 1 ? null : i)}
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

const STEP_WORD: Record<Step['state'], string> = {
  done: 'done',
  running: 'running',
  queued: 'waiting',
  failed: 'failed',
  skipped: 'skipped',
};

function Deploying({
  run,
  steps,
  watch,
  now,
}: {
  run: ActiveRun;
  steps: Step[];
  watch: 'watching' | 'blocked' | null;
  now: number;
}) {
  const done = steps.filter((s) => s.state === 'done' || s.state === 'skipped').length;
  return (
    <div className={styles.deploying} data-testid="status-deploying" aria-live="polite">
      <p className={styles.deployingHead}>
        <span className={styles.state} data-up="">
          <span className={styles.dot} aria-hidden />
          Deploying now
        </span>
        <a href={run.url} className={styles.runSha} target="_blank" rel="noopener noreferrer">
          {run.sha.slice(0, 7)}
        </a>
        <span className={styles.runMsg}>{run.msg || 'no message'}</span>
        <span className={styles.runDur}>
          {run.status === 'queued' ? 'queued' : `started ${ago(Date.parse(run.started), now)}`}
          {steps.length ? `, step ${Math.min(steps.length, done + 1)} of ${steps.length}` : ''}
        </span>
      </p>
      {steps.length ? (
        <ol className={styles.steps} data-testid="status-steps">
          {steps.map((s, i) => {
            const ms = s.started && s.done ? Date.parse(s.done) - Date.parse(s.started) : null;
            return (
              <li key={`${s.job}-${i}`} className={styles.step} data-state={s.state}>
                <span className={styles.stepName}>{s.name}</span>
                <span className={styles.stepNote}>
                  {s.state === 'done' && ms !== null && ms >= 1000 ? duration(ms) : STEP_WORD[s.state]}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <p className={styles.foot}>
        {watch === 'blocked'
          ? 'The steps could not be read just now (the API rate limit, most likely); the deploy is still running.'
          : watch === 'watching'
            ? 'The steps are read from the Actions API every twenty seconds, until the run finishes.'
            : 'Reading the steps from the Actions API.'}
      </p>
    </div>
  );
}

export default function Status({ snapshot }: { snapshot: Snapshot }) {
  // The same clock on the server and on the first client render, so the
  // markup agrees; the real clock after mount, and every half minute.
  const [now, setNow] = useState(() => Date.parse(snapshot.generatedAt));
  const [runs, setRuns] = useState<Deploy[]>(snapshot.deploys);
  const [runsLive, setRunsLive] = useState<boolean | null>(null);
  const [active, setActive] = useState<ActiveRun | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [watch, setWatch] = useState<'watching' | 'blocked' | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>(snapshot.incidents);
  const [incidentsLive, setIncidentsLive] = useState<boolean | null>(null);
  const [log, setLog] = useState<ProbeLog | null>(null);
  const [probeState, setProbeState] = useState<'snapshot' | 'live' | 'missing' | 'failed'>('snapshot');
  const [quality, setQuality] = useState<QualityLog | null>(null);
  const [qualityState, setQualityState] = useState<'snapshot' | 'live' | 'missing' | 'failed'>('snapshot');
  const [upstream, setUpstream] = useState<Upstream | null | 'failed'>(null);

  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let on = true;
    void loadRuns().then((view) => {
      if (!on) return;
      if (view) {
        if (view.runs.length) setRuns(view.runs);
        setActive(view.active);
      }
      setRunsLive(Boolean(view));
    });
    void loadIncidents().then((list) => {
      if (!on) return;
      if (list) setIncidents(list);
      setIncidentsLive(Boolean(list));
    });
    void loadProbes().then((p) => {
      if (!on) return;
      if (p === 'missing') setProbeState('missing');
      else if (p) {
        setLog(p);
        setProbeState('live');
      } else setProbeState('failed');
    });
    void loadQuality().then((q) => {
      if (!on) return;
      if (q === 'missing') setQualityState('missing');
      else if (q) {
        setQuality(q);
        setQualityState('live');
      } else setQualityState('failed');
    });
    void loadUpstream().then((u) => {
      if (on) setUpstream(u ?? 'failed');
    });
    const stamp = window.setTimeout(() => unlockDiscovery('slo'), 2500);
    return () => {
      on = false;
      window.clearTimeout(stamp);
    };
  }, []);

  // A deploy in flight: read its steps until the run finishes, then read
  // the log again so the new row appears and the tiles move.
  useEffect(() => {
    if (!active) return;
    const run = active;
    let on = true;
    let timer = 0;
    const tick = async () => {
      const r = await loadJobs(run.id);
      if (!on) return;
      if (!r) {
        setWatch('blocked');
        timer = window.setTimeout(tick, STEP_RETRY_MS);
        return;
      }
      setWatch('watching');
      setSteps(r.steps);
      if (r.finished) {
        timer = window.setTimeout(async () => {
          const view = await loadRuns(true);
          if (!on) return;
          if (view) {
            if (view.runs.length) setRuns(view.runs);
            setActive(view.active);
            if (!view.active) setSteps([]);
          } else {
            setActive(null);
            setSteps([]);
          }
          void loadIncidents(true).then((list) => {
            if (on && list) setIncidents(list);
          });
        }, SETTLE_MS);
        return;
      }
      timer = window.setTimeout(tick, STEP_POLL_MS);
    };
    void tick();
    return () => {
      on = false;
      window.clearTimeout(timer);
    };
  }, [active]);

  const a = useMemo(() => availability(log, now), [log, now]);
  // Scrubbing the strip: the index of the day under the pointer (or the
  // keyboard), and the numbers as they stood at the end of that day.
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const scrubDay = scrubIndex !== null ? a.days[scrubIndex] ?? null : null;
  const scrubAt = scrubDay ? Math.min(now, scrubDay.day + DAY_MS - 1) : null;
  const aView = useMemo(() => (scrubAt !== null ? availability(log, scrubAt) : a), [log, scrubAt, a]);
  const d: Dora = useMemo(() => dora(runs, now), [runs, now]);
  const shown = runs.slice(0, SHOWN);
  const openIncident = incidents.find((i) => !i.closed) ?? null;

  // Being here while it is down is its own stamp.
  useEffect(() => {
    if (log && !a.up) unlockDiscovery('witness');
  }, [log, a.up]);

  // Before the log arrives, the snapshot's last row stands in for it.
  const probe = snapshot.probe;
  const haveProbes = log ? a.probes > 0 : Boolean(probe);
  const ratio = log ? aView.ratio : probe ? probe.ok / probe.probes : 1;
  const leftMin = log ? aView.leftMin : probe ? Math.max(0, BUDGET_MIN - ((probe.probes - probe.ok) * probe.interval) / 60) : BUDGET_MIN;
  const lastAt = log ? (a.last ? a.last[0] * 1000 : null) : probe ? probe.at * 1000 : null;
  const lastTtfb = log ? a.last?.[2] : probe?.ttfb;
  const lastTotal = log ? a.last?.[3] : probe?.total;
  const up = log ? a.up : probe ? probe.code === 200 : true;
  const mounted = runsLive !== null;

  // The newest measurement: the live log once it is here, else the build snapshot.
  const live = latestQuality(quality);
  const lastGood = runs.find((r) => r.ok) ?? null;
  const shareData: ShareData = {
    up: haveProbes ? up : null,
    ratio: haveProbes ? a.ratio : null,
    leftMin: a.leftMin,
    budgetMin: BUDGET_MIN,
    lastSha: lastGood ? lastGood.sha.slice(0, 7) : null,
    lastMsg: lastGood ? lastGood.msg : null,
    frequency: d.perDay >= 1 ? `${d.perDay.toFixed(1)} a day` : d.perDay * 7 >= 1 ? `${(d.perDay * 7).toFixed(1)} a week` : `${(d.perDay * 30).toFixed(1)} a month`,
    lead: d.leadMs === null ? null : duration(d.leadMs),
    failRate: `${(d.failRate * 100).toFixed(1)}%`,
    restore: d.failures === 0 ? 'nothing to restore' : d.restoreMs === null ? null : duration(d.restoreMs),
    bands: { frequency: BAND_WORD[d.bands.frequency], lead: BAND_WORD[d.bands.lead], fail: BAND_WORD[d.bands.fail], restore: BAND_WORD[d.bands.restore] },
    journeys: snapshot.journeys ? { passed: snapshot.journeys.passed, total: snapshot.journeys.total } : null,
    quality: null,
    at: now,
  };
  const qsnap = snapshot.quality;
  const qRun: { sha: string | null; at: string; lighthouse: Record<string, Partial<LighthouseScore>>; axe: QualityRun['axe']; issue?: QualityRun['issue'] } | null = live ?? qsnap;
  const qPages = qRun ? Object.keys(qRun.lighthouse).filter((p) => p in PAGE_NAME) : [];
  const lowest = (k: 'a11y' | 'bp' | 'seo') => {
    const xs = qPages.map((p) => qRun?.lighthouse[p]?.[k] ?? null).filter((x): x is number => x !== null);
    return xs.length ? Math.min(...xs) : null;
  };
  const axeN = qRun ? axeTotal(qRun.axe) : null;
  shareData.quality = qRun ? { perf: qRun.lighthouse['/']?.perf ?? null, axe: axeN } : null;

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
              haveProbes && lastAt ? (
                <>
                  {mounted ? `checked ${ago(lastAt, now)}` : `checked ${UTC.format(lastAt)} UTC`}
                  {!up && openIncident ? (
                    <>
                      ,{' '}
                      <a href={openIncident.url} className={styles.link} target="_blank" rel="noopener noreferrer">
                        incident #{openIncident.n}
                      </a>{' '}
                      open
                    </>
                  ) : null}
                </>
              ) : (
                'the first probe runs within fifteen minutes of the deploy'
              )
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
                ? scrubDay
                  ? `as of ${DAY_UTC.format(scrubDay.day)}: ${aView.ok} of ${aView.probes} probes up over the thirty days before`
                  : `${a.ok} of ${a.probes} probes up over ${a.daysMeasured} ${a.daysMeasured === 1 ? 'day' : 'days'} measured`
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
        <Strip a={a} scrubbable={Boolean(log && a.probes)} scrubIndex={scrubIndex} onScrub={setScrubIndex} />
        <p className={styles.scrub} data-testid="status-scrub" aria-live="polite">
          {scrubDay
            ? `As of ${DAY_UTC.format(scrubDay.day)}: ${scrubDay.probes ? `${scrubDay.ok} of ${scrubDay.probes} probes up that day, ` : 'no probes that day, '}${percent(aView.ratio)}% over the thirty days before, ${aView.leftMin.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} min of budget left. Release to return to now.`
            : log && a.probes
              ? 'Point at a day, or use the arrow keys, to read the numbers as they stood then.'
              : ''}
        </p>
        <Spark a={a} />
        <ShareStatus data={shareData} />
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
        <p className={styles.foot} data-testid="status-upstream" data-state={upstream === null ? 'pending' : upstream === 'failed' ? 'failed' : upstream.indicator}>
          {upstream === null
            ? 'Asking GitHub about itself.'
            : upstream === 'failed'
              ? 'GitHub\u2019s own status page could not be read just now.'
              : upstream.indicator === 'none'
                ? `GitHub, which this site stands on, reports ${INDICATOR_WORD.none}`
                : `GitHub, which this site stands on, reports ${INDICATOR_WORD[upstream.indicator]}: ${upstream.description}`}
          {upstream && upstream !== 'failed' && upstream.components.length
            ? ` (${upstream.components.map((c) => `${c.name} ${componentWord(c.status)}`).join(', ')})`
            : ''}
          {upstream && upstream !== 'failed' ? '. ' : ' '}
          Fastly, in front of Pages, publishes no machine-readable status, so a Fastly problem would show here as Pages.{' '}
          <a href={GITHUB_STATUS_PAGE} className={styles.link} target="_blank" rel="noopener noreferrer">
            githubstatus.com
          </a>
          .
        </p>
      </section>

      <section className={styles.section} aria-labelledby="incidents-h">
        <h2 id="incidents-h" className={styles.h2}>
          Incidents
        </h2>
        {incidents.length ? (
          <ol className={styles.runs} data-cascade="" data-testid="status-incidents">
            {incidents.map((i) => {
              const ms = incidentMs(i, now);
              return (
                <li key={i.n} className={styles.run} data-ok={i.closed ? '' : undefined} data-open={i.closed ? undefined : ''}>
                  <span className={styles.runWhen}>
                    <time dateTime={i.opened}>{UTC.format(Date.parse(i.opened))} UTC</time>
                    {mounted ? <span className={styles.runAgo}>{ago(Date.parse(i.opened), now)}</span> : null}
                  </span>
                  <a href={i.url} className={styles.runSha} target="_blank" rel="noopener noreferrer">
                    #{i.n}
                  </a>
                  <span className={styles.runMsg}>{i.title}</span>
                  <span className={styles.runDur}>{i.closed ? duration(ms) : mounted ? `${duration(ms)} so far` : 'still open'}</span>
                  <span className={styles.runResult}>{i.closed ? 'closed' : 'open'}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className={styles.foot} data-testid="status-incidents" data-empty="">
            None on record. The list is empty until a probe fails, and it fills itself in when one does.
          </p>
        )}
        <p className={styles.foot}>
          When a probe fails, the workflow opens an issue with the time, the codes, the deploy that preceded it and
          the budget it cost, and the next passing probe closes it with the duration. What happened and why is
          written by hand afterwards, in the same issue.{' '}
          {incidentsLive === false
            ? 'The list could not be fetched just now; this is the snapshot from the last build.'
            : incidentsLive
              ? 'Live from the issue tracker.'
              : null}{' '}
          <a href={INCIDENTS_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            The list on GitHub
          </a>
          .
        </p>
      </section>

      <Journeys snapshot={snapshot.journeys} now={now} mounted={mounted} />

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
        {active ? <Deploying run={active} steps={steps} watch={watch} now={now} /> : null}
        <Replay run={lastGood} />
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
                <span className={styles.runResult}>{r.branch === 'rollback' ? 'rolled back' : r.ok ? 'deployed' : 'failed'}</span>
              </li>
            );
          })}
        </ol>
        {shown.length === 0 ? <p className={styles.foot}>No deploys in the log.</p> : null}
        <p className={styles.foot} data-testid="status-policy">
          Two rules run in the pipeline. When the thirty-day error budget is spent, a push to main does not ship
          until the window recovers, unless the commit says [budget]; the deploy log shows the refusal as a
          failed run. And when two probes in a row fail within an hour of a deploy, the probe puts the previous
          commit back on its own and says so in the incident; such a deploy reads as rolled back above. Rollbacks
          are never gated.
        </p>
        <p className={styles.foot}>
          Every deploy also builds a container image tagged with the same commit sha;{' '}
          <Link href="/run" className={styles.link}>
            run it
          </Link>{' '}
          and the whole site comes up on your machine.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="quality-h">
        <h2 id="quality-h" className={styles.h2}>
          Quality
        </h2>
        {qRun ? (
          <>
            <ul className={styles.tiles} data-cascade="" data-testid="status-quality">
              <Tile
                k="Performance, home"
                testId="quality-perf"
                value={<Score v={qRun.lighthouse['/']?.perf ?? null} />}
                band={undefined}
                note={`Lighthouse, mobile profile: ${BAND_LABEL[scoreBand(qRun.lighthouse['/']?.perf ?? null)]}`}
              />
              <Tile
                k="Accessibility, lowest page"
                testId="quality-a11y"
                value={<Score v={lowest('a11y')} />}
                note={`Lighthouse, across ${qPages.length} ${qPages.length === 1 ? 'page' : 'pages'}`}
              />
              <Tile
                k="Best practices, lowest page"
                testId="quality-bp"
                value={<Score v={lowest('bp')} />}
                note={`SEO lowest ${lowest('seo') ?? 'none'}`}
              />
              <Tile
                k="axe violations"
                testId="quality-axe"
                value={axeN === null ? 'not run' : axeN}
                note={
                  qRun.axe
                    ? `across ${qRun.axe.pages} ${qRun.axe.pages === 1 ? 'page' : 'pages'} of the sitemap${qRun.axe.failed ? `, ${qRun.axe.failed} could not be checked` : ''}${axeN ? `: ${qRun.axe.violations.critical} critical, ${qRun.axe.violations.serious} serious, ${qRun.axe.violations.moderate} moderate, ${qRun.axe.violations.minor} minor` : ''}`
                    : 'the axe pass did not run'
                }
              />
            </ul>
            <table className={styles.scores} data-testid="quality-table">
              <caption className={styles.srOnly}>Lighthouse scores per page from the last measurement</caption>
              <thead>
                <tr>
                  <th scope="col">Page</th>
                  <th scope="col">Perf</th>
                  <th scope="col">A11y</th>
                  <th scope="col">Best</th>
                  <th scope="col">SEO</th>
                  <th scope="col">LCP</th>
                  <th scope="col">CLS</th>
                </tr>
              </thead>
              <tbody>
                {qPages.map((p) => {
                  const r = qRun.lighthouse[p] ?? {};
                  return (
                    <tr key={p}>
                      <th scope="row">
                        <Link href={p === '/' ? '/' : p.replace(/\/$/, '')} className={styles.link}>
                          {PAGE_NAME[p]}
                        </Link>
                      </th>
                      <td>
                        <Score v={r.perf ?? null} />
                      </td>
                      <td>
                        <Score v={r.a11y ?? null} />
                      </td>
                      <td>
                        <Score v={r.bp ?? null} />
                      </td>
                      <td>
                        <Score v={r.seo ?? null} />
                      </td>
                      <td>{fmtMs(r.lcp ?? null)}</td>
                      <td>{r.cls === null || r.cls === undefined ? 'none' : r.cls.toFixed(3)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {quality ? <Trend runs={quality.runs} /> : null}
            {qRun.axe && qRun.axe.items.length ? (
              <ul className={styles.axeList} data-testid="quality-axe-items">
                {qRun.axe.items.slice(0, 8).map((i, n) => (
                  <li key={`${i.path}-${i.id}-${n}`}>
                    <span className={styles.axeImpact}>{i.impact}</span> {i.id} on {i.path}, {i.nodes} {i.nodes === 1 ? 'element' : 'elements'}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <p className={styles.foot} data-testid="status-quality" data-empty="">
            {qualityState === 'missing'
              ? 'Not measured yet. The first measurement runs after the next deploy.'
              : qualityState === 'failed'
                ? 'The quality log could not be fetched just now, and the last build had no measurement to keep.'
                : 'Waiting for the quality log.'}
          </p>
        )}
        <p className={styles.foot} data-testid="quality-source">
          {qRun
            ? `Measured ${mounted ? ago(Date.parse(qRun.at), now) : `${UTC.format(Date.parse(qRun.at))} UTC`}${qRun.sha ? `, against the live site at ${qRun.sha.slice(0, 7)}` : ''}${qualityState === 'live' ? ', live from the quality log' : qualityState === 'failed' ? ', from the last build (the log could not be fetched just now)' : ', from the last build until the log arrives'}. `
            : ''}
          After every deploy,{' '}
          <a href={QUALITY_WORKFLOW_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            a second workflow
          </a>{' '}
          waits for the new version to be live, runs Lighthouse on six pages and axe on every page in the sitemap
          against it, and keeps the result on{' '}
          <a href={QUALITY_BRANCH_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            a branch of the repository
          </a>
          . Lighthouse scores here are its mobile profile with throttling, which is why they sit under a desktop run;
          axe runs with reduced motion, so it grades the pages at rest rather than half way through a fade.
          A bad score stays on this page like a bad probe does, and files itself: accessibility under 100, a critical
          or serious axe finding, or performance under 70 opens an issue labelled quality, and the first clean run
          closes it.{' '}
          {qRun?.issue ? (
            <>
              One is open now:{' '}
              <a href={qRun.issue.url} className={styles.link} target="_blank" rel="noopener noreferrer" data-testid="quality-issue">
                #{qRun.issue.n}
              </a>
              .
            </>
          ) : null}
        </p>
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
            are the view from yours, and{' '}
            <Link href="/trace" className={styles.link}>
              the trace
            </Link>{' '}
            shows which cache node served you and whether the origin was asked. The arithmetic behind the nines is
            on{' '}
            <Link href="/learn/nines" className={styles.link}>
              the nines
            </Link>
            . When the numbers here are bad,{' '}
            <Link href="/runbook" className={styles.link}>
              the runbook
            </Link>{' '}
            runs the five checks from your browser and says what to do.
          </p>
        </div>
      </section>
    </div>
  );
}
