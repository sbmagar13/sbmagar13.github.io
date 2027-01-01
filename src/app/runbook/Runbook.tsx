'use client';

// /runbook: five checks that run in the visitor's browser, in order, and
// the prose that follows them. The server renders every row as not run;
// nothing here reads the clock, the network or the window during render.
// Each check fetches its evidence in a handler and hands it to the pure
// judge in src/lib/runbook.ts, which writes the sentence.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import { unlockDiscovery } from '@/lib/discoveries';
import { RESOLVERS, parseResponse } from '@/app/tools/lib/dig';
import { parseEdge } from '@/lib/trace';
import { availability } from '@/lib/status';
import { loadIncidents, loadProbes, loadRuns } from '@/lib/statusLive';
import { loadUpstream } from '@/lib/upstream';
import {
  CHECKS,
  HOST,
  VERDICT_WORD,
  blank,
  judgeDeploy,
  judgeDns,
  judgeEdge,
  judgeGithub,
  judgeProbe,
  overall,
  type CheckId,
  type CheckResult,
} from '@/lib/runbook';
import styles from './runbook.module.css';

type Results = Record<CheckId, CheckResult>;

const EMPTY: Results = {
  dns: blank('dns'),
  edge: blank('edge'),
  deploy: blank('deploy'),
  probe: blank('probe'),
  github: blank('github'),
};

// ---- the fetching, one function a check ---------------------------------------

async function askResolver(r: (typeof RESOLVERS)[number]) {
  try {
    const res = await fetch(r.url(HOST, 'A'), { headers: { Accept: 'application/dns-json' }, cache: 'no-store' });
    if (!res.ok) return null;
    const parsed = parseResponse(await res.json());
    if (!parsed) return null;
    return {
      resolver: r.name,
      status: parsed.status,
      answers: parsed.answers.filter((a) => a.type === 1).map((a) => ({ data: a.data, ttl: a.ttl })),
    };
  } catch {
    return null;
  }
}

// Cloudflare first, then Google when Cloudflare fails or has no answer.
// A resolver that answered without records still counts if the other one
// cannot be reached at all.
async function runDns(): Promise<CheckResult> {
  let first: Awaited<ReturnType<typeof askResolver>> = null;
  for (const r of RESOLVERS) {
    const got = await askResolver(r);
    if (!got) continue;
    if (got.answers.length) return judgeDns(got.answers, got.status, got.resolver);
    first ??= got;
  }
  return first ? judgeDns(first.answers, first.status, first.resolver) : judgeDns([], null, null);
}

// HEAD: no body, and the site's service worker only handles GET, so this
// goes to the network and the edge's headers come back untouched.
async function runEdge(): Promise<CheckResult> {
  const t0 = performance.now();
  try {
    const res = await fetch('/', { method: 'HEAD', cache: 'no-store' });
    const ms = performance.now() - t0;
    return judgeEdge(res.status, parseEdge((name) => res.headers.get(name)), ms);
  } catch {
    return judgeEdge(null, null, null);
  }
}

async function runDeploy(): Promise<CheckResult> {
  return judgeDeploy(await loadRuns(), Date.now());
}

async function runProbe(): Promise<CheckResult> {
  const now = Date.now();
  const log = await loadProbes();
  if (log === 'missing') return judgeProbe(null, true, null, now);
  if (!log) return judgeProbe(null, false, null, now);
  const a = availability(log, now);
  let open = null;
  if (!a.up) {
    const list = await loadIncidents();
    open = list?.find((i) => !i.closed) ?? null;
  }
  return judgeProbe(a, false, open, now);
}

async function runGithub(): Promise<CheckResult> {
  return judgeGithub(await loadUpstream());
}

const RUN: Record<CheckId, () => Promise<CheckResult>> = {
  dns: runDns,
  edge: runEdge,
  deploy: runDeploy,
  probe: runProbe,
  github: runGithub,
};

// ---- pieces ---------------------------------------------------------------------

function Pill({ verdict }: { verdict: CheckResult['verdict'] }) {
  return (
    <span className={styles.pill} data-verdict={verdict} data-testid="runbook-pill">
      {verdict === 'running' ? <span className={styles.pillDot} aria-hidden /> : null}
      {VERDICT_WORD[verdict]}
    </span>
  );
}

function Row({ id, title, question, r, busy, onRun }: { id: CheckId; title: string; question: string; r: CheckResult; busy: boolean; onRun: () => void }) {
  return (
    <li className={styles.row} data-testid={`runbook-check-${id}`} data-verdict={r.verdict}>
      <div className={styles.rowHead}>
        <h3 className={styles.rowTitle} id={`check-${id}`}>
          {title}
        </h3>
        <Pill verdict={r.verdict} />
        <button type="button" className={styles.run} onClick={onRun} disabled={busy} aria-label={`Run the ${title} check`}>
          {r.verdict === 'running' ? 'Running' : r.verdict === 'pending' ? 'Run' : 'Run again'}
        </button>
      </div>
      <p className={styles.question}>{question}</p>
      <div className={styles.body}>
        <p className={styles.summary}>
          {r.summary}
          {r.link ? (
            <>
              {' '}
              <a href={r.link.href} className={styles.link} target="_blank" rel="noopener noreferrer">
                {r.link.label}
              </a>
              .
            </>
          ) : null}
        </p>
        {r.evidence.length ? (
          <ul className={styles.evidence} aria-label={`Evidence for ${title}`}>
            {r.evidence.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

function Commands({ lines }: { lines: string[] }) {
  return (
    <pre className={styles.pre} tabIndex={0}>
      <code className={styles.code}>{lines.join('\n')}</code>
    </pre>
  );
}

// ---- the component ----------------------------------------------------------------

export default function Runbook() {
  const [results, setResults] = useState<Results>(EMPTY);
  const [all, setAll] = useState(false);
  const alive = useRef(true);
  const inflight = useRef<Set<CheckId>>(new Set());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const runOne = useCallback(async (id: CheckId) => {
    if (inflight.current.has(id)) return;
    inflight.current.add(id);
    setResults((s) => ({ ...s, [id]: blank(id, 'running') }));
    const r = await RUN[id]();
    inflight.current.delete(id);
    if (!alive.current) return;
    setResults((s) => ({ ...s, [id]: r }));
  }, []);

  // In order, one after another, so the page reads as the story it tells.
  const runAll = useCallback(async () => {
    if (all) return;
    setAll(true);
    for (const c of CHECKS) {
      if (!alive.current) return;
      await runOne(c.id);
    }
    if (!alive.current) return;
    setAll(false);
    unlockDiscovery('runbook');
  }, [all, runOne]);

  // /runbook/?run=1 (the palette's "Run the runbook checks") starts the
  // run once after mount, then drops the query so a reload does not run
  // it again. Read from the window in an effect, never during render.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current) return;
    let params: URLSearchParams;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      return;
    }
    if (params.get('run') !== '1') return;
    autoRan.current = true;
    params.delete('run');
    const rest = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
    void runAll();
  }, [runAll]);

  const line = overall(CHECKS.map((c) => results[c.id]));

  return (
    <div className={styles.runbook}>
      <section className={styles.section} aria-labelledby="checks-h">
        <div className={styles.top}>
          <h2 id="checks-h" className={styles.h2}>
            The checks
          </h2>
          <button type="button" className={styles.runAll} onClick={() => void runAll()} disabled={all} aria-label="Run all checks">
            {all ? 'Running' : 'Run all'}
          </button>
        </div>
        <p className={styles.line} data-testid="runbook-summary" data-verdict={line.verdict} aria-live="polite">
          {line.sentence}
        </p>
        <ol className={styles.checks} data-testid="runbook-checks">
          {CHECKS.map((c) => (
            <Row key={c.id} id={c.id} title={c.title} question={c.question} r={results[c.id]} busy={all || results[c.id].verdict === 'running'} onRun={() => void runOne(c.id)} />
          ))}
        </ol>
        <p className={styles.foot}>
          Everything above is read from public places with no token: two DNS resolvers, this origin, the GitHub
          API, the status branch of the repository, and GitHub&apos;s status page. Nothing about you is sent
          anywhere. The GitHub API allows sixty requests an hour per address without a token, so a busy network
          can make the deploy check say it could not read the log; that is the API, not the site.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="todo-h">
        <h2 id="todo-h" className={styles.h2}>
          What to do
        </h2>
        <div className={styles.prose}>
          <h3 className={styles.h3}>The deploy failed</h3>
          <p>
            Open the run from the deploy log on{' '}
            <Link href="/status/" className={styles.link}>
              the status page
            </Link>{' '}
            and read the step that failed; the log says which command, and usually why. Rerun it from the terminal
            or with the button on the Actions page. A failed deploy leaves the previous version up, so the site
            itself is not down because of it.
          </p>
          <Commands lines={['gh run rerun <run-id>']} />

          <h3 className={styles.h3}>A deploy went through but broke the site</h3>
          <p>
            Roll back by reverting on main, which is itself a new deploy and goes through the same checks. If the
            revert will not apply cleanly, dispatch the deploy workflow from a branch at the last good commit
            instead. The image tags on{' '}
            <Link href="/run/" className={styles.link}>
              the run page
            </Link>{' '}
            are every version that ever shipped, so the last good sha is on record.
          </p>
          <Commands lines={['git revert <sha> && git push origin main']} />
          <Commands lines={['git branch rollback <good-sha> && git push origin rollback', 'gh workflow run deploy.yml --ref rollback']} />

          <h3 className={styles.h3}>The site rolled itself back</h3>
          <p>
            When two probes in a row fail within an hour of a deploy from main, the probe does the rollback above
            on its own: it points the rollback branch at the previous good commit, dispatches the deploy workflow
            there, and comments on the incident. The deploy log on the status page then reads rolled back, and
            version.json names the older commit. Main still points at the bad commit; fix it there and push, which
            deploys over the rollback. If the failure was not the deploy, the rollback did no harm, and pushing
            main again restores it.
          </p>

          <h3 className={styles.h3}>Deploys are frozen</h3>
          <p>
            When the thirty-day error budget is spent, the deploy workflow refuses a push to main and the run
            fails at the error budget step, by design: the budget is the amount of unreliability the SLO allows,
            and when it is gone, features wait. The window recovers as failed probes age out of it. A fix that
            has to ship anyway says so in its commit message, and rollbacks are never gated.
          </p>
          <Commands lines={['git commit -m "Fix the thing [budget]" && git push origin main']} />

          <h3 className={styles.h3}>The probe is silent</h3>
          <p>
            GitHub switches scheduled workflows off after sixty days without a push to the repository. Re-enable it
            from the Actions tab, or push anything; or run it by hand, which also writes a fresh row to the log.
          </p>
          <Commands lines={['gh workflow run probe.yml']} />

          <h3 className={styles.h3}>The probe says down but the site loads for you</h3>
          <p>
            The probe runs from a GitHub-hosted runner in the United States, and its view is one view. Compare it
            with yours on{' '}
            <Link href="/trace/" className={styles.link}>
              the trace
            </Link>
            , which names the cache node that served you and says whether the origin answered. If the next probe
            passes, the incident issue closes itself with the duration, and the write-up afterwards decides whether
            it was the runner&apos;s network or the site.
          </p>

          <h3 className={styles.h3}>DNS is wrong</h3>
          <p>
            The apex needs the four A records above at the registrar, and www needs a CNAME to sbmagar13.github.io.
            Confirm from a terminal, and remember that TTLs mean the fix takes up to the old TTL to land everywhere.
          </p>
          <Commands lines={['dig +short sagarbudhathoki.com', 'dig +short www.sagarbudhathoki.com CNAME']} />

          <h3 className={styles.h3}>GitHub or Fastly is down</h3>
          <p>
            Nothing to do but wait, and say so. The two status pages are{' '}
            <a href="https://www.githubstatus.com/" className={styles.link} target="_blank" rel="noopener noreferrer">
              githubstatus.com
            </a>{' '}
            and{' '}
            <a href="https://www.fastlystatus.com/" className={styles.link} target="_blank" rel="noopener noreferrer">
              fastlystatus.com
            </a>
            . Fastly publishes no machine-readable status, so the check above cannot ask it; a Fastly problem shows
            up as Pages.
          </p>

          <h3 className={styles.h3}>It is you</h3>
          <p>
            <Link href="/trace/" className={styles.link}>
              The trace
            </Link>{' '}
            shows which cache node served you and whether the origin answered. A different network, or a phone off
            wifi, is the quickest second opinion.
          </p>
        </div>
        <p className={styles.foot}>
          The on-call for this site is Sagar, at{' '}
          <a href="mailto:sagar@sagarbudhathoki.com" className={styles.link}>
            sagar@sagarbudhathoki.com
          </a>
          , and the incident list is on{' '}
          <Link href="/status/" className={styles.link}>
            the status page
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
