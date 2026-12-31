// The judgement behind /runbook: five checks a visitor's browser can run
// against this site, and the sentence each result deserves. Pure, so the
// page and the tests agree; nothing here touches the network, the DOM or
// the clock. The fetching is in the component, which hands the raw
// evidence to these functions and shows what comes back. A check that
// cannot run says so; no verdict is ever made up.

import type { Edge } from './trace';
import { fmtAge } from './trace';
import type { RunsView } from './statusLive';
import { BUDGET_MIN, INCIDENTS_URL, REPO, STATUS_BRANCH_URL, ago, percent, type Availability, type Incident } from './status';
import { GITHUB_STATUS_PAGE, INDICATOR_WORD, componentWord, type Upstream } from './upstream';

export const HOST = 'sagarbudhathoki.com';

// GitHub Pages serves apex domains from these four addresses, and the
// registrar's A records are expected to be exactly these.
export const PAGES_A: readonly string[] = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'];

// The probe runs every fifteen minutes; GitHub runs cron late at busy
// hours, so a little slack before the silence is called out.
export const PROBE_STALE_MIN = 25;

export const ACTIONS_URL = `https://github.com/${REPO}/actions`;

export type CheckId = 'dns' | 'edge' | 'deploy' | 'probe' | 'github';

export type Verdict = 'pending' | 'running' | 'ok' | 'warn' | 'fail' | 'skip';

export interface CheckResult {
  id: CheckId;
  verdict: Verdict;
  // One or two plain sentences.
  summary: string;
  // The raw facts the summary rests on, one per line, for the mono block.
  evidence: string[];
  link?: { href: string; label: string };
}

export interface Check {
  id: CheckId;
  title: string;
  question: string;
}

export const CHECKS: Check[] = [
  { id: 'dns', title: 'Is it DNS?', question: `Resolve the A records of ${HOST} over DNS over HTTPS and compare them with the four GitHub Pages addresses.` },
  { id: 'edge', title: 'Is the edge answering?', question: 'Ask this origin for its home page with one HEAD request and read what the Fastly edge says about itself.' },
  { id: 'deploy', title: 'Did the last deploy go through?', question: 'Read the deploy workflow log from the GitHub API and look at the newest run.' },
  { id: 'probe', title: 'Is the probe alive, and what does it say?', question: 'Read the probe log from the status branch: when it last ran, what it saw, and the thirty-day availability.' },
  { id: 'github', title: 'Is it GitHub?', question: "Read GitHub's own status page for the overall indicator and the components this site stands on." },
];

export const VERDICT_WORD: Record<Verdict, string> = {
  pending: 'not run',
  running: 'running',
  ok: 'ok',
  warn: 'needs a look',
  fail: 'failing',
  skip: 'could not check',
};

const result = (id: CheckId, verdict: Verdict, summary: string, evidence: string[], link?: CheckResult['link']): CheckResult =>
  link ? { id, verdict, summary, evidence, link } : { id, verdict, summary, evidence };

/** An empty result for a check that has not run, or is running. */
export function blank(id: CheckId, verdict: 'pending' | 'running' = 'pending'): CheckResult {
  return result(id, verdict, verdict === 'running' ? 'Running.' : 'Not run yet.', []);
}

// ---- dns -------------------------------------------------------------------

const RCODE: Record<number, string> = { 1: 'FORMERR', 2: 'SERVFAIL', 3: 'NXDOMAIN', 4: 'NOTIMP', 5: 'REFUSED' };

function listOf(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/**
 * The A records as a resolver returned them (type A only), the RCODE it
 * gave, and which resolver it was. A null resolver means neither could
 * be reached, which is a fact about this network, not about the site.
 */
export function judgeDns(answers: { data: string; ttl: number }[], status: number | null, resolver: string | null): CheckResult {
  if (resolver === null || status === null) {
    return result(
      'dns',
      'skip',
      'Neither Cloudflare nor Google could be reached over DNS over HTTPS, so the records could not be read from here. The resolver may be blocked on this network; the site may still be fine.',
      ['cloudflare-dns.com: no answer', 'dns.google: no answer'],
    );
  }
  const evidence = [...answers.map((a) => `A  ${a.data}  ttl ${a.ttl} s`), `answered by ${resolver}`];
  if (status === 3) {
    return result('dns', 'fail', `${HOST} does not exist, according to ${resolver}: NXDOMAIN. Nothing can load until the name does.`, [`status NXDOMAIN (3)`, ...evidence]);
  }
  if (status === 2) {
    return result('dns', 'fail', `${resolver} could not get an answer it trusts for ${HOST}: SERVFAIL. Often that is DNSSEC, a signature expired or a DS record pointing at a key that is gone.`, [`status SERVFAIL (2)`, ...evidence]);
  }
  if (status !== 0) {
    const name = RCODE[status] ?? `RCODE ${status}`;
    return result('dns', 'fail', `${resolver} answered ${name} for ${HOST}, which is not an answer the browser can use.`, [`status ${name} (${status})`, ...evidence]);
  }
  if (answers.length === 0) {
    return result('dns', 'fail', `${HOST} resolves, but it has no A records, so there is no address to connect to.`, ['status NOERROR (0)', 'no A records', `answered by ${resolver}`]);
  }
  const strays = answers.map((a) => a.data).filter((ip) => !PAGES_A.includes(ip));
  if (strays.length) {
    const unique = Array.from(new Set(strays));
    return result(
      'dns',
      'warn',
      `${unique.length === 1 ? 'One A record points' : `${unique.length} A records point`} somewhere other than GitHub Pages: ${listOf(unique)}. The site is served from 185.199.108.153 through 185.199.111.153, and a request that lands on another address gets whatever is there instead.`,
      ['status NOERROR (0)', ...evidence],
    );
  }
  return result(
    'dns',
    'ok',
    `${HOST} points at GitHub Pages: ${answers.length} A ${answers.length === 1 ? 'record' : 'records'}, every one a GitHub Pages address.`,
    ['status NOERROR (0)', ...evidence],
  );
}

// ---- edge ------------------------------------------------------------------

/**
 * The status of a HEAD for the home page, the edge as parseEdge read it
 * from the headers, and the round trip in ms. A null status means the
 * fetch threw before a status came back.
 */
export function judgeEdge(status: number | null, edge: Edge | null, ms: number | null): CheckResult {
  const trip = ms === null ? [] : [`round trip ${Math.round(ms)} ms`];
  if (status === null) {
    return result('edge', 'fail', 'No answer. The request for the home page failed before a status came back, which is the network, a block, or an origin that is not there.', ['HEAD /: no answer', ...trip]);
  }
  if (status !== 200) {
    return result('edge', 'fail', `The edge answered ${status} for the home page, not 200.`, [`HEAD /: ${status}`, ...trip, ...edgeLines(edge)]);
  }
  if (!edge || !edge.present) {
    return result(
      'edge',
      'warn',
      'The home page answered 200, but the copy did not come through the Fastly edge, which is what happens on a local build. On sagarbudhathoki.com the headers would name the cache node that served you.',
      ['HEAD /: 200', ...trip, 'no Fastly headers on the response'],
    );
  }
  const where = edge.pop ? `${edge.pop.city} (${edge.pop.code})` : 'a Fastly node it did not name';
  const cache = edge.cache === 'hit' ? `a cache hit${edge.age !== null ? `, ${fmtAge(edge.age)}` : ''}` : edge.cache === 'miss' ? 'a cache miss, so the origin was asked and answered' : edge.cache === 'pass' ? 'passed through to the origin' : 'cache state not reported';
  return result('edge', 'ok', `The edge answered 200 from ${where}, ${cache}.`, ['HEAD /: 200', ...trip, ...edgeLines(edge)]);
}

function edgeLines(edge: Edge | null): string[] {
  if (!edge || !edge.present) return ['no Fastly headers on the response'];
  const out: string[] = [];
  if (edge.pop) out.push(`served by ${edge.pop.city} (${edge.pop.code})`);
  out.push(`cache ${edge.cache}${edge.age !== null ? `, age ${edge.age} s` : ''}`);
  if (edge.edgeMs !== null) out.push(`time at the edge ${edge.edgeMs} ms`);
  if (edge.githubRegion) out.push(`github edge region ${edge.githubRegion.name}`);
  if (edge.fastlyId) out.push(`fastly request id ${edge.fastlyId}`);
  if (edge.githubId) out.push(`github request id ${edge.githubId}`);
  return out;
}

// ---- deploy ------------------------------------------------------------------

/** The deploy log as loadRuns returned it, or null when it could not be read. */
export function judgeDeploy(view: RunsView | null, now: number): CheckResult {
  if (!view) {
    return result(
      'deploy',
      'skip',
      'The deploy log could not be read from here, most likely the GitHub API rate limit, which allows sixty requests an hour without a token. The Actions page has the same log.',
      ['api.github.com: no usable answer'],
      { href: ACTIONS_URL, label: 'The Actions page' },
    );
  }
  const newest = view.runs[0] ?? null;
  if (view.active) {
    const a = view.active;
    return result(
      'deploy',
      'warn',
      `A deploy is in flight: ${a.sha.slice(0, 7)}, started ${ago(Date.parse(a.started), now)}. Until it finishes the previous version is what is served.`,
      [`in flight  ${a.sha.slice(0, 7)}  ${a.msg || 'no message'}  started ${ago(Date.parse(a.started), now)}`, ...(newest ? [runLine(newest, now)] : [])],
      { href: a.url, label: 'The run in progress' },
    );
  }
  if (!newest) {
    return result('deploy', 'skip', 'The deploy log came back empty, so there is no run to judge.', ['api.github.com: no completed runs']);
  }
  if (!newest.ok) {
    return result(
      'deploy',
      'fail',
      `The newest deploy failed: ${newest.sha.slice(0, 7)}, ${ago(Date.parse(newest.started), now)}. A failed deploy leaves the previous version up, so the site is not down because of it, but nothing new is live either.`,
      [runLine(newest, now)],
      { href: newest.url, label: 'The failed run' },
    );
  }
  return result('deploy', 'ok', `The last deploy went through: ${newest.sha.slice(0, 7)}, ${ago(Date.parse(newest.started), now)}.`, [runLine(newest, now)], {
    href: newest.url,
    label: 'The run',
  });
}

function runLine(d: { ok: boolean; sha: string; msg: string; started: string }, now: number): string {
  return `${d.ok ? 'deployed' : 'failed'}  ${d.sha.slice(0, 7)}  ${d.msg || 'no message'}  ${ago(Date.parse(d.started), now)}`;
}

// ---- probe -------------------------------------------------------------------

/**
 * The availability computed from the probe log, whether the log is
 * missing (never written) rather than unreadable, the open incident if
 * one was found, and the clock.
 */
export function judgeProbe(a: Availability | null, missing: boolean, open: Incident | null, now: number): CheckResult {
  if (missing) {
    return result('probe', 'skip', 'The probe has not written its first log yet, so there is nothing to read. The first probe runs within fifteen minutes of the deploy.', ['probes.json: 404'], {
      href: STATUS_BRANCH_URL,
      label: 'The log on the status branch',
    });
  }
  if (!a) {
    return result('probe', 'skip', 'The probe log could not be fetched just now, so this check has nothing to go on.', ['raw.githubusercontent.com: no usable answer'], {
      href: STATUS_BRANCH_URL,
      label: 'The log on the status branch',
    });
  }
  if (!a.last) {
    return result('probe', 'skip', 'The log has no probes in the last thirty days, so nothing can be said from it.', ['no points in the window'], {
      href: STATUS_BRANCH_URL,
      label: 'The log on the status branch',
    });
  }
  const [at, code, ttfb] = a.last;
  const ageMin = (now - at * 1000) / 60_000;
  const when = ago(at * 1000, now);
  const evidence = [
    `last probe ${when}`,
    `worst code ${code === 0 ? '0 (no answer)' : code}`,
    `first byte ${ttfb} ms`,
    `availability, thirty days ${percent(a.ratio)}% (${a.ok} of ${a.probes} probes up)`,
    `error budget left ${a.leftMin.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} min`,
  ];
  if (!a.up) {
    const codeWord = code === 0 ? 'no answer at all' : `a ${code}`;
    if (open) {
      return result('probe', 'fail', `The last probe said down, ${when}: ${codeWord}. Incident #${open.n} is open for it.`, evidence, { href: open.url, label: `incident #${open.n}` });
    }
    return result(
      'probe',
      'fail',
      `The last probe said down, ${when}: ${codeWord}. An incident issue should already be open; the list shows none open yet, or could not be read from here.`,
      evidence,
      { href: INCIDENTS_URL, label: 'The incident list' },
    );
  }
  if (ageMin > PROBE_STALE_MIN) {
    return result(
      'probe',
      'warn',
      `The last probe is ${when}, and one is due every fifteen minutes. GitHub runs cron late at busy hours, and switches scheduled workflows off after sixty days without a push; the fix for that is the Actions tab, or a push.`,
      evidence,
      { href: ACTIONS_URL, label: 'The Actions page' },
    );
  }
  return result('probe', 'ok', `The probe ran ${when} and saw the site up, at ${percent(a.ratio)} percent over thirty days.`, evidence);
}

// ---- github --------------------------------------------------------------------

const FASTLY_NOTE = 'Fastly, which fronts Pages, publishes no machine-readable status, so a Fastly problem shows up here as Pages.';

/** GitHub's own status, or null when it could not be read. */
export function judgeGithub(u: Upstream | null): CheckResult {
  const link = { href: GITHUB_STATUS_PAGE, label: 'githubstatus.com' };
  if (!u) {
    return result('github', 'skip', `GitHub's status page could not be read from here. ${FASTLY_NOTE}`, ['githubstatus.com: no usable answer'], link);
  }
  const evidence = [`indicator ${u.indicator}: ${u.description}`, ...(u.components.length ? u.components.map((c) => `${c.name}: ${componentWord(c.status)}`) : ['component list not available'])];
  if (u.indicator === 'major' || u.indicator === 'critical') {
    return result('github', 'fail', `GitHub reports ${INDICATOR_WORD[u.indicator]}: ${u.description}. ${FASTLY_NOTE}`, evidence, link);
  }
  if (u.degraded.length) {
    const names = listOf(u.degraded.map((c) => `${c.name} (${componentWord(c.status)})`));
    return result('github', 'warn', `GitHub reports ${INDICATOR_WORD[u.indicator]}, and ${u.degraded.length === 1 ? 'one component this site stands on is' : 'components this site stands on are'} not operational: ${names}. ${FASTLY_NOTE}`, evidence, link);
  }
  if (u.indicator !== 'none') {
    return result('github', 'warn', `GitHub reports ${INDICATOR_WORD[u.indicator]}: ${u.description}. The components this site stands on are operational. ${FASTLY_NOTE}`, evidence, link);
  }
  return result('github', 'ok', `GitHub reports all systems operational, and Pages, Actions and Packages are up. ${FASTLY_NOTE}`, evidence, link);
}

// ---- the line at the top ----------------------------------------------------------

// What each check's warn or fail means, in the words of the summary line.
const PHRASE: Record<CheckId, { warn: string; fail: string }> = {
  dns: { warn: 'DNS points somewhere else', fail: 'DNS does not resolve' },
  edge: { warn: 'the copy did not come through the edge', fail: 'the edge is not answering' },
  deploy: { warn: 'a deploy is in flight', fail: 'the last deploy failed' },
  probe: { warn: 'the probe is late', fail: 'the probe says down' },
  github: { warn: 'GitHub reports a problem', fail: 'GitHub has an incident' },
};

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];

export function overall(results: CheckResult[]): { verdict: 'ok' | 'warn' | 'fail' | 'pending'; sentence: string } {
  if (!results.length || results.every((r) => r.verdict === 'pending')) {
    return { verdict: 'pending', sentence: 'Not run yet.' };
  }
  if (results.some((r) => r.verdict === 'running' || r.verdict === 'pending')) {
    return { verdict: 'pending', sentence: 'Running the checks, in order.' };
  }
  const fails = results.filter((r) => r.verdict === 'fail');
  if (fails.length) {
    return { verdict: 'fail', sentence: `This looks like a real outage: ${listOf(fails.map((r) => PHRASE[r.id].fail))}.` };
  }
  const warns = results.filter((r) => r.verdict === 'warn');
  if (warns.length) {
    const n = COUNT[Math.min(warns.length, COUNT.length - 1)];
    return { verdict: 'warn', sentence: `${n} ${warns.length === 1 ? 'thing needs' : 'things need'} a look: ${listOf(warns.map((r) => PHRASE[r.id].warn))}.` };
  }
  const skips = results.filter((r) => r.verdict === 'skip').length;
  if (skips === results.length) {
    return { verdict: 'pending', sentence: 'Nothing could be checked from here; the network may be blocking the lookups.' };
  }
  const tail = skips ? ` ${COUNT[Math.min(skips, COUNT.length - 1)]} ${skips === 1 ? 'check' : 'checks'} could not run.` : '';
  return { verdict: 'ok', sentence: `Everything that can be checked from here checks out.${tail}` };
}
