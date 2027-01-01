'use client';

// /system: the architecture with the lights on. One diagram of the twelve
// parts, every node showing a state read in the visitor's browser from the
// same places /status reads: one HEAD request to this origin for the edge,
// the GitHub API for the deploy log and the incident list, the status and
// quality branches, and GitHub's own status page. The server renders the
// build snapshot (the newest deploy, the last probe) and marks the rest as
// reading; nothing in render touches the window, the clock or the network.
// The diagram and the list under it are drawn from the same node array.
// A node keeps its pending look until its fact arrives, then lights (the
// attribute data-lit; the CSS does the rest); a request edge flows once both
// of its ends have answered, a deploy edge while a deploy runs; the summary
// is underlined once every part has been read.

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import { locateByTimeZone } from '@/components/Atlas/tz';
import { unlockDiscovery } from '@/lib/discoveries';
import { parseEdge } from '@/lib/trace';
import type { Incident, ProbeLog, QualityLog } from '@/lib/status';
import { loadIncidents, loadProbes, loadQuality, loadRuns, type RunsView } from '@/lib/statusLive';
import { loadUpstream, type Upstream } from '@/lib/upstream';
import {
  EDGES,
  LANES,
  STATE_WORD,
  buildNodes,
  summary,
  type EdgeResult,
  type Fetched,
  type NodeId,
  type SystemEdge,
  type SystemNode,
  type SystemSnapshot,
  type Visitor,
} from '@/lib/system';
import styles from './system.module.css';

// ---- the drawing ----------------------------------------------------------------

// A fixed canvas; the SVG scales with its container.
const W = 980;
const H = 480;
const NODE_W = 200;
const NODE_H = 96;
const COL = [40, 280, 520, 760];
const ROW = { request: 20, delivery: 200, watching: 340 };

// Where each node sits. GitHub is the band behind the right-hand side and
// the lower two lanes; its words sit in the band's top right corner.
const POS: Record<NodeId, { x: number; y: number }> = {
  you: { x: COL[0], y: ROW.request },
  edge: { x: COL[1], y: ROW.request },
  pages: { x: COL[2], y: ROW.request },
  github: { x: COL[3], y: ROW.request },
  main: { x: COL[0], y: ROW.delivery },
  deploy: { x: COL[1], y: ROW.delivery },
  image: { x: COL[2], y: ROW.delivery },
  quality: { x: COL[3], y: ROW.delivery },
  probe: { x: COL[0], y: ROW.watching },
  'status-branch': { x: COL[1], y: ROW.watching },
  incidents: { x: COL[2], y: ROW.watching },
  'status-page': { x: COL[3], y: ROW.watching },
};

// The polyline of each edge, in canvas units, and where its label goes.
const PATHS: Record<string, { pts: [number, number][]; label?: [number, number] }> = {
  'you>edge': { pts: [[240, 68], [280, 68]] },
  'edge>pages': { pts: [[480, 68], [520, 68]] },
  'main>deploy': { pts: [[240, 248], [280, 248]] },
  'deploy>pages': { pts: [[360, 200], [360, 146], [620, 146], [620, 116]], label: [490, 140] },
  'deploy>image': { pts: [[480, 248], [520, 248]] },
  'deploy>quality': { pts: [[400, 200], [400, 176], [860, 176], [860, 200]], label: [630, 171] },
  'quality>status-page': { pts: [[860, 296], [860, 340]] },
  'probe>status-branch': { pts: [[240, 388], [280, 388]] },
  'status-branch>status-page': { pts: [[420, 340], [420, 318], [820, 318], [820, 340]] },
  'probe>incidents': { pts: [[140, 436], [140, 456], [620, 456], [620, 436]], label: [380, 470] },
  'status-branch>you': { pts: [[300, 340], [300, 318], [12, 318], [12, 68], [40, 68]], label: [156, 312] },
};

// The GitHub band: an L around Pages and everything in the lower lanes.
const BAND = '508,8 972,8 972,448 28,448 28,164 508,164';

// About 27 mono characters fit a node's width; a long word is broken.
const NOTE_CHARS = 27;

function wrap(s: string, max: number, lines: number): string[] {
  const words = s.split(' ').flatMap((w) => {
    if (w.length <= max) return [w];
    const parts: string[] = [];
    for (let k = 0; k < w.length; k += max) parts.push(w.slice(k, k + max));
    return parts;
  });
  const out: string[] = [];
  let cur = '';
  for (let k = 0; k < words.length; k++) {
    const w = words[k];
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= max || !cur) {
      cur = next;
      continue;
    }
    out.push(cur);
    cur = w;
    if (out.length === lines - 1) {
      const rest = words.slice(k).join(' ');
      out.push(rest.length <= max ? rest : `${rest.slice(0, max - 1).trimEnd()}\u2026`);
      return out;
    }
  }
  out.push(cur);
  return out;
}

// A node is lit once its fact has arrived, whatever the fact says.
const lit = (n: SystemNode) => n.state !== 'pending';

// A request edge carries traffic once both of its ends have answered and
// neither is down or unread; a deploy edge only while a deploy runs.
function edgeLive(e: SystemEdge, byId: Record<NodeId, SystemNode>, deploying: boolean): boolean {
  if (e.flow === 'deploy') return deploying;
  if (e.flow !== 'request') return false;
  const flowing = (id: NodeId) => lit(byId[id]) && byId[id].state !== 'down' && byId[id].state !== 'unknown';
  return flowing(e.from) && flowing(e.to);
}

function NodeBox({ n, plain = false }: { n: SystemNode; plain?: boolean }) {
  const { x, y } = POS[n.id];
  const lines = wrap(n.note, NOTE_CHARS, 2);
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={styles.gNode} data-state={n.state} data-node={n.id} data-lit={lit(n) ? '' : undefined}>
        {plain ? null : <rect className={styles.nRect} width={NODE_W} height={NODE_H} rx={3} />}
        <text className={styles.nTitle} x={12} y={27}>
          {n.title}
        </text>
        <circle className={styles.nDot} cx={NODE_W - 16} cy={22} r={3.5} />
        <text className={styles.nState} x={12} y={47}>
          {STATE_WORD[n.state]}
        </text>
        {lines.map((l, k) => (
          <text key={k} className={styles.nNote} x={12} y={67 + k * 15}>
            {l}
          </text>
        ))}
      </g>
    </g>
  );
}

function Diagram({ nodes, deploying, label }: { nodes: SystemNode[]; deploying: boolean; label: string }) {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n])) as Record<NodeId, SystemNode>;
  return (
    <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} data-testid="system-diagram">
      <defs>
        <marker id="sys-arrow" viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
          <path d="M0 0.5 L7.5 4 L0 7.5 Z" className={styles.arrow} />
        </marker>
      </defs>
      <polygon className={styles.band} points={BAND} data-state={byId.github.state} />
      <text className={styles.laneLabel} x={COL[0]} y={12}>
        {LANES[0].title}
      </text>
      <text className={styles.laneLabel} x={COL[0]} y={ROW.delivery - 8}>
        {LANES[1].title}
      </text>
      <text className={styles.laneLabel} x={COL[0]} y={ROW.watching - 8}>
        {LANES[2].title}
      </text>
      {EDGES.map((e) => {
        const key = `${e.from}>${e.to}`;
        const p = PATHS[key];
        if (!p) return null;
        const live = edgeLive(e, byId, deploying);
        return (
          <g key={key}>
            <polyline
              className={styles.edge}
              data-flow={e.flow}
              data-live={live ? '' : undefined}
              points={p.pts.map(([px, py]) => `${px},${py}`).join(' ')}
              markerEnd="url(#sys-arrow)"
            />
            {e.label && p.label ? (
              <text className={styles.eLabel} x={p.label[0]} y={p.label[1]} textAnchor="middle">
                {e.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {nodes.map((n) => (
        <NodeBox key={n.id} n={n} plain={n.id === 'github'} />
      ))}
    </svg>
  );
}

// ---- the list -----------------------------------------------------------------------

function NodeRow({ n }: { n: SystemNode }) {
  const label = `${n.title}: ${n.linkLabel}`;
  return (
    <li className={styles.node} data-testid={`system-node-${n.id}`} data-state={n.state} data-lane={n.lane} data-lit={lit(n) ? '' : undefined}>
      <div className={styles.nodeHead}>
        <span className={styles.nodeTitle}>{n.title}</span>
        <span className={styles.pill} data-state={n.state}>
          {n.state === 'busy' ? <span className={styles.pillDot} aria-hidden /> : null}
          {STATE_WORD[n.state]}
        </span>
      </div>
      <span className={styles.note}>{n.note}</span>
      {n.external ? (
        <a href={n.href} className={styles.link} target="_blank" rel="noopener noreferrer" aria-label={label}>
          {n.linkLabel}
        </a>
      ) : (
        <Link href={n.href} className={styles.link} aria-label={label}>
          {n.linkLabel}
        </Link>
      )}
    </li>
  );
}

// ---- the component -------------------------------------------------------------------

const RUNS_RECHECK_MS = 60_000;

export default function System({ snapshot }: { snapshot: SystemSnapshot }) {
  // The same clock on the server and on the first client render, so the
  // markup agrees; the real clock after mount, and every half minute.
  const [now, setNow] = useState(() => Date.parse(snapshot.generatedAt));
  const [visitor, setVisitor] = useState<Visitor | null>(null);
  const [edge, setEdge] = useState<EdgeResult | undefined>(undefined);
  const [runs, setRuns] = useState<Fetched<RunsView>>(undefined);
  const [probe, setProbe] = useState<Fetched<ProbeLog | 'missing'>>(undefined);
  const [incidents, setIncidents] = useState<Fetched<Incident[]>>(undefined);
  const [quality, setQuality] = useState<Fetched<QualityLog | 'missing'>>(undefined);
  const [upstream, setUpstream] = useState<Fetched<Upstream>>(undefined);
  const stamped = useRef(false);

  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let on = true;
    let worker = false;
    try {
      worker = Boolean(navigator.serviceWorker?.controller);
    } catch {
      worker = false;
    }
    const where = locateByTimeZone();
    setVisitor({ label: where.label, zone: where.zone, known: where.known, worker });

    // HEAD: no body, and the service worker only handles GET, so this goes
    // to the network and the edge's headers come back untouched.
    void (async () => {
      try {
        const res = await fetch('/', { method: 'HEAD', cache: 'no-store' });
        if (!on) return;
        setEdge({ status: res.status, edge: parseEdge((name) => res.headers.get(name)) });
      } catch {
        if (on) setEdge({ status: null, edge: null });
      }
    })();
    void loadRuns().then((v) => {
      if (on) setRuns(v);
    });
    void loadProbes().then((p) => {
      if (on) setProbe(p);
    });
    void loadIncidents().then((l) => {
      if (on) setIncidents(l);
    });
    void loadQuality().then((q) => {
      if (on) setQuality(q);
    });
    void loadUpstream().then((u) => {
      if (on) setUpstream(u);
    });
    return () => {
      on = false;
    };
  }, []);

  // A deploy in flight: read the log again every minute until it is done,
  // so the lights go back to still when it finishes.
  const active = runs ? runs.active : null;
  useEffect(() => {
    if (!active) return;
    let on = true;
    const t = window.setInterval(() => {
      void loadRuns(true).then((v) => {
        if (on && v) setRuns(v);
      });
    }, RUNS_RECHECK_MS);
    return () => {
      on = false;
      window.clearInterval(t);
    };
  }, [active]);

  const nodes = useMemo(
    () => buildNodes({ now, snapshot, visitor, edge, runs, probe, incidents, quality, upstream }),
    [now, snapshot, visitor, edge, runs, probe, incidents, quality, upstream],
  );
  const line = summary(nodes);
  const deploying = nodes.some((n) => n.id === 'deploy' && n.state === 'busy');
  const allRead = nodes.every(lit);

  // Having seen the whole picture lit is its own stamp.
  useEffect(() => {
    if (stamped.current || nodes.some((n) => n.state === 'pending')) return;
    stamped.current = true;
    unlockDiscovery('system');
  }, [nodes]);

  const label = `How this site runs, as three lanes. ${LANES.map((l) => `${l.title}: ${l.nodes.map((id) => nodes.find((n) => n.id === id)?.title ?? id).join(', ')}`).join('. ')}. The states are in the list that follows.`;

  return (
    <div className={styles.system}>
      <p className={styles.summary} data-testid="system-summary" data-state={line.state} data-done={allRead ? '' : undefined} aria-live="polite">
        <span className={styles.summaryText}>{line.sentence}</span>
      </p>

      <figure className={styles.figure}>
        <Diagram nodes={nodes} deploying={deploying} label={label} />
      </figure>

      <ul className={styles.list} data-testid="system-nodes">
        {LANES.map((lane) => (
          <li key={lane.id} className={styles.lane} data-lane={lane.id}>
            <h2 className={styles.laneTitle}>{lane.title}</h2>
            <ul className={styles.laneNodes}>
              {lane.nodes.map((id) => {
                const n = nodes.find((x) => x.id === id);
                return n ? <NodeRow key={id} n={n} /> : null;
              })}
            </ul>
          </li>
        ))}
      </ul>

      <p className={styles.foot}>
        Three lanes, top to bottom. The request is the one your browser just made: through the Fastly edge to
        GitHub Pages. The delivery is a commit on main, the deploy workflow that publishes it to the gh-pages
        branch, the container image built beside it and the quality run it sets off. The watching is the probe
        every fifteen minutes, the status branch it writes to, the incident issue it opens when a check fails, and
        the status page that reads all of it. GitHub is the band behind everything on its side. A moving dash is a
        flow that is live right now; a still line is one that is not.
      </p>
      <p className={styles.foot}>
        Every state is read in your browser from the same places{' '}
        <Link href="/status" className={styles.link}>
          the status page
        </Link>{' '}
        reads: one HEAD request to this origin, the GitHub API without a token, the status and quality branches
        of the repository, and GitHub&apos;s own status page. Nothing about you is sent anywhere, and nothing here
        is guessed; a part that could not be read says so.{' '}
        <Link href="/runbook" className={styles.link}>
          The runbook
        </Link>{' '}
        is what to do when a light is not green.
      </p>
    </div>
  );
}
