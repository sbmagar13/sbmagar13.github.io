// The model behind /system: the twelve parts of this site's own production
// system, each with a state read from the same places /status reads, and
// the one sentence the whole picture deserves. Pure: the component does the
// fetching and hands the facts here, so the diagram, the list under it and
// a test can never disagree. Nothing in this file touches the network, the
// DOM or the clock. A note is a fact that was read, or says that it could
// not be read; it is never a guess.

import type { Edge } from './trace';
import type { RunsView } from './statusLive';
import {
  REPO,
  ago,
  availability,
  axeTotal,
  duration,
  durationMs,
  incidentMs,
  latestQuality,
  percent,
  type Deploy,
  type Incident,
  type ProbeLog,
  type QualityLog,
} from './status';
import { INDICATOR_WORD, componentWord, type Upstream } from './upstream';

export type NodeId =
  | 'you'
  | 'edge'
  | 'pages'
  | 'main'
  | 'deploy'
  | 'image'
  | 'probe'
  | 'status-branch'
  | 'incidents'
  | 'quality'
  | 'github'
  | 'status-page';

export type NodeState = 'pending' | 'ok' | 'busy' | 'warn' | 'down' | 'unknown';

export type LaneId = 'request' | 'delivery' | 'watching' | 'ground';

// Which story an edge belongs to; the request flows always, the deploy
// flows only while a deploy is running, the watching flows are drawn still.
export type Flow = 'request' | 'deploy' | 'watch';

export interface SystemNode {
  id: NodeId;
  lane: LaneId;
  title: string;
  state: NodeState;
  // One line: the fact that was read, or that it could not be.
  note: string;
  href: string;
  // True for a page on GitHub, false for a page on this site.
  external: boolean;
  linkLabel: string;
}

export interface Lane {
  id: LaneId;
  title: string;
  nodes: NodeId[];
}

export const LANES: Lane[] = [
  { id: 'request', title: 'The request', nodes: ['you', 'edge', 'pages'] },
  { id: 'delivery', title: 'The delivery', nodes: ['main', 'deploy', 'image', 'quality'] },
  { id: 'watching', title: 'The watching', nodes: ['probe', 'status-branch', 'incidents', 'status-page'] },
  { id: 'ground', title: 'What it stands on', nodes: ['github'] },
];

export interface SystemEdge {
  from: NodeId;
  to: NodeId;
  flow: Flow;
  label?: string;
}

export const EDGES: SystemEdge[] = [
  { from: 'you', to: 'edge', flow: 'request' },
  { from: 'edge', to: 'pages', flow: 'request' },
  { from: 'main', to: 'deploy', flow: 'deploy' },
  { from: 'deploy', to: 'pages', flow: 'deploy', label: 'gh-pages branch' },
  { from: 'deploy', to: 'image', flow: 'deploy' },
  { from: 'deploy', to: 'quality', flow: 'deploy', label: 'after every deploy' },
  { from: 'quality', to: 'status-page', flow: 'watch' },
  { from: 'probe', to: 'status-branch', flow: 'watch' },
  { from: 'status-branch', to: 'status-page', flow: 'watch' },
  { from: 'probe', to: 'incidents', flow: 'watch', label: 'opens one when a probe fails' },
  { from: 'status-branch', to: 'you', flow: 'watch', label: 'the home page reads it' },
];

export const STATE_WORD: Record<NodeState, string> = {
  pending: 'reading',
  ok: 'ok',
  busy: 'deploying',
  warn: 'needs a look',
  down: 'down',
  unknown: 'not read',
};

export const TITLES: Record<NodeId, string> = {
  you: 'You',
  edge: 'Fastly edge',
  pages: 'GitHub Pages',
  main: 'main branch',
  deploy: 'Deploy workflow',
  image: 'Container image',
  probe: 'Probe workflow',
  'status-branch': 'status branch',
  incidents: 'Incident issues',
  quality: 'Quality workflow',
  github: 'GitHub',
  'status-page': 'Status page',
};

const GH = `https://github.com/${REPO}`;

export const LINKS: Record<NodeId, { href: string; external: boolean; label: string }> = {
  you: { href: '/trace', external: false, label: 'trace your request' },
  edge: { href: '/trace', external: false, label: 'the trace' },
  pages: { href: `${GH}/tree/gh-pages`, external: true, label: 'the gh-pages branch' },
  main: { href: GH, external: true, label: 'the repository' },
  deploy: { href: `${GH}/actions/workflows/deploy.yml`, external: true, label: 'the deploy workflow' },
  image: { href: '/run', external: false, label: 'run it' },
  probe: { href: `${GH}/actions/workflows/probe.yml`, external: true, label: 'the probe workflow' },
  'status-branch': { href: `${GH}/tree/status`, external: true, label: 'the status branch' },
  incidents: { href: `${GH}/issues?q=label%3Aincident`, external: true, label: 'the incident issues' },
  quality: { href: `${GH}/actions/workflows/quality.yml`, external: true, label: 'the quality workflow' },
  github: { href: 'https://www.githubstatus.com/', external: true, label: 'githubstatus.com' },
  'status-page': { href: '/status', external: false, label: 'the status page' },
};

export const IMAGE = 'ghcr.io/sbmagar13/sagarbudhathoki.com';

// The probe runs every fifteen minutes; GitHub runs cron late at busy
// hours, so a little slack before the silence is called out.
export const PROBE_STALE_MIN = 25;

// ---- the input --------------------------------------------------------------

// A source the component has asked: undefined before the answer, null when
// it could not be read, the value otherwise.
export type Fetched<T> = T | null | undefined;

// The one HEAD request for the home page: a null status means the fetch
// threw before an answer came back.
export interface EdgeResult {
  status: number | null;
  edge: Edge | null;
}

// The last probe as the build saw it (scripts/fetch-github.mjs).
export interface SnapshotProbe {
  interval: number;
  at: number;
  code: number;
  ttfb: number;
  total: number;
  probes: number;
  ok: number;
}

// What the server renders from, and what shows until the live answers
// arrive.
export interface SystemSnapshot {
  deploys: Deploy[];
  probe: SnapshotProbe | null;
  build: { sha?: string } | null;
  generatedAt: string;
}

export interface Visitor {
  label: string;
  zone: string;
  known: boolean;
  // Whether a service worker controls the page.
  worker: boolean;
}

export interface SystemInput {
  now: number;
  snapshot: SystemSnapshot;
  // null before mount.
  visitor: Visitor | null;
  edge: EdgeResult | undefined;
  runs: Fetched<RunsView>;
  probe: Fetched<ProbeLog | 'missing'>;
  incidents: Fetched<Incident[]>;
  quality: Fetched<QualityLog | 'missing'>;
  upstream: Fetched<Upstream>;
}

// ---- the nodes ----------------------------------------------------------------

const LANE_OF: Record<NodeId, LaneId> = LANES.reduce(
  (acc, lane) => {
    for (const id of lane.nodes) acc[id] = lane.id;
    return acc;
  },
  {} as Record<NodeId, LaneId>,
);

function mk(id: NodeId, state: NodeState, note: string): SystemNode {
  const link = LINKS[id];
  return { id, lane: LANE_OF[id], title: TITLES[id], state, note, href: link.href, external: link.external, linkLabel: link.label };
}

const API_NOTE = '(the GitHub API, most likely its rate limit)';

function codeWord(code: number): string {
  return code === 0 ? 'no answer' : `a ${code}`;
}

function youNode(i: SystemInput): SystemNode {
  const v = i.visitor;
  if (!v) return mk('you', 'pending', 'waiting for the browser');
  const where = v.known ? `${v.label} by your clock` : `${v.zone} by your clock`;
  return mk('you', 'ok', `${where}, ${v.worker ? 'the service worker is in control' : 'no service worker in control'}`);
}

function edgeNode(i: SystemInput): SystemNode {
  const e = i.edge;
  if (e === undefined) return mk('edge', 'pending', 'asking with one HEAD request');
  if (e.status === null) return mk('edge', 'down', 'no answer to a HEAD for the home page');
  if (e.status !== 200) return mk('edge', 'down', `answered ${e.status} for the home page, not 200`);
  if (!e.edge || !e.edge.present) return mk('edge', 'warn', 'not through the edge, a local copy');
  const where = e.edge.pop ? `${e.edge.pop.city} (${e.edge.pop.code})` : 'a node it did not name';
  const cache =
    e.edge.cache === 'hit' ? 'a cache hit' : e.edge.cache === 'miss' ? 'a cache miss' : e.edge.cache === 'pass' ? 'passed to the origin' : 'cache state not said';
  return mk('edge', 'ok', `${where}, ${cache}`);
}

function pagesNode(i: SystemInput): SystemNode {
  const e = i.edge;
  if (e === undefined) return mk('pages', 'pending', 'waiting for the edge');
  if (e.status !== 200) return mk('pages', 'unknown', 'not reached, the edge did not answer 200');
  if (!e.edge || !e.edge.present) return mk('pages', 'ok', 'answered 200, a local copy stands in for it');
  const r = e.edge.githubRegion;
  if (!r) return mk('pages', 'ok', 'answered 200, no edge region named');
  return mk('pages', 'ok', r.known ? `answered 200 from ${r.city} (${r.name})` : `answered 200, region ${r.name}`);
}

function mainNode(i: SystemInput): SystemNode {
  const r = i.runs;
  if (r === undefined || r === null) {
    const s = i.snapshot;
    const sha = s.build?.sha ?? s.deploys[0]?.sha ?? null;
    if (!sha) return r === null ? mk('main', 'unknown', `the deploy log could not be read ${API_NOTE}`) : mk('main', 'pending', 'reading the deploy log');
    const msg = s.deploys.find((d) => d.sha === sha)?.msg ?? '';
    return mk('main', 'ok', `${sha.slice(0, 7)}${msg ? ` ${msg}` : ''}, as of the last build`);
  }
  const head = r.active ?? r.runs[0];
  if (!head) return mk('main', 'unknown', 'the deploy log has no run to name a commit from');
  return mk('main', 'ok', `${head.sha.slice(0, 7)} ${head.msg || 'no message'}`);
}

function deployWords(d: Deploy, now: number, tail: string): SystemNode {
  const when = ago(Date.parse(d.started), now);
  if (!d.ok) return mk('deploy', 'down', `last deploy failed ${when}${tail}`);
  const ms = durationMs(d);
  return mk('deploy', 'ok', `last deploy ${when}, ${ms === null ? 'duration not recorded' : duration(ms)}${tail}`);
}

function deployNode(i: SystemInput): SystemNode {
  const r = i.runs;
  if (r === null) return mk('deploy', 'unknown', `the deploy log could not be read ${API_NOTE}`);
  if (r === undefined) {
    const d = i.snapshot.deploys[0];
    if (!d) return mk('deploy', 'pending', 'reading the deploy log');
    return deployWords(d, i.now, ', as of the last build');
  }
  if (r.active) {
    const a = r.active;
    return mk('deploy', 'busy', `deploying ${a.sha.slice(0, 7)}, ${a.status === 'queued' ? 'queued' : `started ${ago(Date.parse(a.started), i.now)}`}`);
  }
  const d = r.runs[0];
  if (!d) return mk('deploy', 'unknown', 'the deploy log has no finished run');
  return deployWords(d, i.now, '');
}

function imageNode(i: SystemInput): SystemNode {
  const live = i.runs ?? null;
  const sha = live?.runs.find((d) => d.ok)?.sha ?? i.snapshot.build?.sha ?? i.snapshot.deploys.find((d) => d.ok)?.sha ?? null;
  if (!sha) return mk('image', 'unknown', 'no successful deploy on record, so no tag to name');
  return mk('image', 'ok', `${IMAGE}:${sha.slice(0, 7)}`);
}

function probeNode(i: SystemInput): SystemNode {
  const p = i.probe;
  if (p === null) return mk('probe', 'unknown', 'the probe log could not be read just now');
  if (p === 'missing') return mk('probe', 'unknown', 'the probe log could not be read, probes.json answered 404');
  if (p === undefined) {
    const s = i.snapshot.probe;
    if (!s) return mk('probe', 'pending', 'reading the probe log');
    const when = ago(s.at * 1000, i.now);
    return s.code === 200
      ? mk('probe', 'ok', `last probe ${when}, up, ${s.ttfb} ms, as of the last build`)
      : mk('probe', 'down', `last probe ${when}, down, ${codeWord(s.code)}, as of the last build`);
  }
  const a = availability(p, i.now);
  if (!a.last) return mk('probe', 'unknown', 'the probe log has no probes in the last thirty days');
  const [at, code, ttfb] = a.last;
  const when = ago(at * 1000, i.now);
  if (!a.up) return mk('probe', 'down', `last probe ${when}, down, ${codeWord(code)}`);
  if ((i.now - at * 1000) / 60_000 > PROBE_STALE_MIN) return mk('probe', 'warn', `last probe ${when}, the cron may be late`);
  return mk('probe', 'ok', `last probe ${when}, up, ${ttfb} ms`);
}

function branchNode(i: SystemInput): SystemNode {
  const p = i.probe;
  if (p === null) return mk('status-branch', 'unknown', 'the status branch could not be read just now');
  if (p === 'missing') return mk('status-branch', 'unknown', 'the status branch could not be read, probes.json answered 404');
  if (p === undefined) {
    const s = i.snapshot.probe;
    if (!s) return mk('status-branch', 'pending', 'reading the status branch');
    return mk('status-branch', 'ok', `${s.probes} probes in the window, ${percent(s.probes ? s.ok / s.probes : 1)}% over thirty days, as of the last build`);
  }
  const a = availability(p, i.now);
  if (!a.last) return mk('status-branch', 'unknown', 'the log on the branch has no probes in the last thirty days');
  const stale = (i.now - a.last[0] * 1000) / 60_000 > PROBE_STALE_MIN;
  return mk('status-branch', stale ? 'warn' : 'ok', `${a.probes} probes in the window, ${percent(a.ratio)}% over thirty days${stale ? ', nothing written lately' : ''}`);
}

function incidentsNode(i: SystemInput): SystemNode {
  const l = i.incidents;
  if (l === undefined) return mk('incidents', 'pending', 'reading the issue list');
  if (l === null) return mk('incidents', 'unknown', `the issue list could not be read ${API_NOTE}`);
  const open = l.find((x) => !x.closed);
  if (open) return mk('incidents', 'down', `#${open.n} open, ${duration(incidentMs(open, i.now))} so far`);
  return mk('incidents', 'ok', l.length ? `none open, ${l.length} on record` : 'none open, none on record');
}

function qualityNode(i: SystemInput): SystemNode {
  const q = i.quality;
  if (q === undefined) return mk('quality', 'pending', 'reading the quality log');
  if (q === null) return mk('quality', 'unknown', 'the quality log could not be read just now');
  if (q === 'missing') return mk('quality', 'unknown', 'the quality log could not be read, not measured yet');
  const run = latestQuality(q);
  if (!run) return mk('quality', 'unknown', 'the quality log has no run yet');
  const serious = run.axe ? run.axe.violations.critical + run.axe.violations.serious : 0;
  const scores = Object.values(run.lighthouse);
  const a11yAll = scores.length > 0 && scores.every((s) => s.a11y === 100);
  const total = axeTotal(run.axe);
  const perf = run.lighthouse['/']?.perf ?? null;
  const axe = run.axe ? `axe ${total} ${total === 1 ? 'finding' : 'findings'} across ${run.axe.pages} ${run.axe.pages === 1 ? 'page' : 'pages'}` : 'axe did not run';
  // The workflow opens an issue labelled quality for a bad grade; while
  // one is open the grade is not clean, whatever the numbers say.
  const issue = run.issue ? `, issue #${run.issue.n} open` : '';
  return mk('quality', serious === 0 && a11yAll && !run.issue ? 'ok' : 'warn', `home perf ${perf ?? 'none'}, ${axe}, ${ago(Date.parse(run.at), i.now)}${issue}`);
}

function githubNode(i: SystemInput): SystemNode {
  const u = i.upstream;
  if (u === undefined) return mk('github', 'pending', 'asking GitHub about itself');
  if (u === null) return mk('github', 'unknown', 'its status page could not be read just now');
  const degraded = u.degraded.length ? `, ${u.degraded.map((c) => `${c.name} ${componentWord(c.status)}`).join(', ')}` : '';
  if (u.indicator === 'none') return mk('github', 'ok', `${u.description}${degraded}`);
  if (u.indicator === 'unknown') return mk('github', 'unknown', `${u.description}${degraded}`);
  const state: NodeState = u.indicator === 'major' || u.indicator === 'critical' ? 'down' : 'warn';
  return mk('github', state, `${INDICATOR_WORD[u.indicator]}: ${u.description}${degraded}`);
}

function statusPageNode(): SystemNode {
  return mk('status-page', 'ok', 'reads the three branches and the API live');
}

/** The twelve nodes, in lane order, from facts already fetched. */
export function buildNodes(i: SystemInput): SystemNode[] {
  const byId: Record<NodeId, SystemNode> = {
    you: youNode(i),
    edge: edgeNode(i),
    pages: pagesNode(i),
    main: mainNode(i),
    deploy: deployNode(i),
    image: imageNode(i),
    probe: probeNode(i),
    'status-branch': branchNode(i),
    incidents: incidentsNode(i),
    quality: qualityNode(i),
    github: githubNode(i),
    'status-page': statusPageNode(),
  };
  return LANES.flatMap((lane) => lane.nodes.map((id) => byId[id]));
}

// ---- the line at the top ----------------------------------------------------------

export type SummaryState = 'pending' | 'ok' | 'busy' | 'warn' | 'down';

export interface Summary {
  state: SummaryState;
  sentence: string;
}

// What a node's state means, in the words of the line at the top. The
// status branch goes quiet when the probe does, so the two share a phrase
// and it is said once.
const DOWN_PHRASE: Partial<Record<NodeId, string>> = {
  edge: 'the edge is not answering',
  deploy: 'the last deploy failed',
  probe: 'the probe says down',
  incidents: 'an incident is open',
  github: 'GitHub has an incident',
};

const WARN_PHRASE: Partial<Record<NodeId, string>> = {
  edge: 'this copy did not come through the edge',
  probe: 'the probe is late',
  'status-branch': 'the probe is late',
  quality: 'the last quality run found something',
  github: 'GitHub reports a problem',
};

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

function listOf(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function unique(xs: string[]): string[] {
  return Array.from(new Set(xs));
}

export function summary(nodes: SystemNode[]): Summary {
  const downs = unique(nodes.filter((n) => n.state === 'down').map((n) => DOWN_PHRASE[n.id] ?? `the ${n.title} is down`));
  if (downs.length) return { state: 'down', sentence: `Something is down: ${listOf(downs)}.` };
  if (nodes.some((n) => n.state === 'busy')) return { state: 'busy', sentence: 'Deploying now.' };
  if (!nodes.length || nodes.some((n) => n.state === 'pending')) return { state: 'pending', sentence: 'Reading each part.' };
  const warns = unique(nodes.filter((n) => n.state === 'warn').map((n) => WARN_PHRASE[n.id] ?? `the ${n.title} needs a look`));
  if (warns.length) {
    const n = COUNT[Math.min(warns.length, COUNT.length - 1)];
    return { state: 'warn', sentence: `${n} ${warns.length === 1 ? 'thing needs' : 'things need'} a look: ${listOf(warns)}.` };
  }
  const unknown = nodes.filter((n) => n.state === 'unknown').length;
  if (unknown) {
    const n = COUNT[Math.min(unknown, COUNT.length - 1)];
    return { state: 'ok', sentence: `Everything that could be read is up. ${n} ${unknown === 1 ? 'part' : 'parts'} could not be read.` };
  }
  return { state: 'ok', sentence: 'Everything is up.' };
}
