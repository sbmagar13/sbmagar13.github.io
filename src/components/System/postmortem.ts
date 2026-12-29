// =============================================================================
// The platform writes its own postmortem. Pure: it reads the model's state
// and returns Markdown in the shape real ones take (compare /writing). Nothing
// here changes the model; it only looks at the log and the incidents.
// =============================================================================

import {
  BASE_RPS,
  BUDGET_MS,
  MIN_TASKS,
  PER_TASK_RPS,
  fmtBudget,
  fmtDuration,
  type Incident,
  type LogLine,
  type Sim,
} from './sim';

const S = 1000;
// Same window the model uses: an action this long before an incident opens
// still counts as one of its causes.
const CAUSE_WINDOW = 30 * S;

const CLOSING = 'Written by the platform itself, which was not consulted before any of this.';

const TIMELINE_NOTE =
  "Times are the wall clock in the operator's browser; the model compresses minutes into seconds. Lines marked (operator) are the operator's own doing.";

// --- public API ---------------------------------------------------------------

export function postmortemFileName(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `postmortem-${y}-${m}-${d}.md`;
}

export function postmortem(sim: Sim, now: Date): string {
  const lines = chronological(sim);
  const date = longDate(now);
  const actions = actionsFrom(lines);
  if (sim.incidents.length === 0) return quiet(sim, lines, actions, date);

  const doc: string[] = [];
  doc.push(`# Postmortem: ${headline(sim)}, ${date}`, '');
  doc.push('## Summary', '', summary(sim, lines, now, date), '');
  doc.push('## Impact', '', ...impact(sim, lines, now), '');
  doc.push('## Timeline', '', TIMELINE_NOTE, '', ...timeline(sim, lines), '');
  doc.push('## Root cause', '', ...rootCauses(sim, lines), '');
  doc.push('## What went well', '', ...wentWell(sim, lines), '');
  doc.push('## What went badly', '', ...wentBadly(sim, lines, actions), '');
  doc.push('## Action items', '', ...actionItems(sim, lines, actions), '');
  doc.push(CLOSING, '');
  return doc.join('\n');
}

// --- the quiet case -----------------------------------------------------------

function quiet(sim: Sim, lines: LogLine[], actions: Action[], date: string): string {
  const labels = compressKills(uniq(actions.map((a) => a.label)));
  const tried = labels.length
    ? `The operator (the visitor to this page) ${joinWords(labels)}, and the platform absorbed it. Error budget left this month: ${fmtBudget(sim.budgetMs)} of ${fmtBudget(BUDGET_MS)}.`
    : `The operator (the visitor to this page) has not touched anything. ${BASE_RPS} requests a second across ${word(MIN_TASKS)} tasks, zero errors, which is the plan.`;
  return [
    `# Postmortem: nothing broke, ${date}`,
    '',
    'Nothing broke. This document exists to make that official.',
    '',
    tried,
    '',
    '## Timeline',
    '',
    TIMELINE_NOTE,
    '',
    ...timeline(sim, lines),
    '',
    CLOSING,
    '',
  ].join('\n');
}

// --- sections -------------------------------------------------------------------

function headline(sim: Sim): string {
  const labels = compressKills(uniq(sim.incidents.flatMap((i) => i.causes)));
  if (labels.length === 0) return `${count(sim.incidents.length, 'incident')}`;
  const what = labels.length > 3 ? `${labels.slice(0, 3).join(', ')}, and more` : joinWords(labels);
  return `the operator ${what}`;
}

function summary(sim: Sim, lines: LogLine[], now: Date, date: string): string {
  const n = sim.incidents.length;
  const first = sim.incidents[0];
  const last = sim.incidents[n - 1];
  const from = clock(openedAt(sim, lines, first, now));
  const to = last.end === null ? clock(now) : clock(closedAt(sim, lines, last, now) ?? now);
  const labels = compressKills(uniq(sim.incidents.flatMap((i) => i.causes)));
  const did = labels.length ? joinWords(labels) : 'pressed something';
  const open = sim.open ? `, and counting: incident ${sim.open.n} is still open as this is written` : '';
  const closed = sim.incidents.filter((i) => i.end !== null);
  const byRestore = closed.filter((i) => endedByRestore(sim, lines, i)).length;
  const bySelf = closed.length - byRestore;
  let recovery = '';
  if (closed.length > 0) {
    if (byRestore === 0) recovery = `${closed.length === 1 ? 'It' : 'Each'} recovered on its own.`;
    else if (bySelf === 0)
      recovery = `${closed.length === 1 ? 'It' : 'Each'} ended when the operator pressed Restore everything, which production does not have.`;
    else
      recovery = `${cap(word(bySelf))} recovered on ${bySelf === 1 ? 'its' : 'their'} own; ${word(byRestore)} ended when the operator pressed Restore everything.`;
  }
  return [
    `Between ${from} and ${to} on ${date} the platform was down ${times(n)}, for ${fmtDuration(sim.downtimeMs)} in all${open}.`,
    `The operator (the visitor to this page, who was invited to break it) ${did}.`,
    `Users saw errors ${n === 1 ? 'throughout' : 'through each incident'}.`,
    recovery,
  ]
    .filter(Boolean)
    .join(' ');
}

function impact(sim: Sim, lines: LogLine[], now: Date): string[] {
  const out: string[] = [];
  let worst: Incident = sim.incidents[0];
  for (const inc of sim.incidents) {
    const dur = duration(sim, inc);
    if (dur > duration(sim, worst)) worst = inc;
    const opened = clock(openedAt(sim, lines, inc, now));
    const regions = regionsOf(sim, lines, inc);
    const span =
      inc.end === null
        ? `opened ${opened}, still open, ${fmtDuration(dur)} so far`
        : `${opened} to ${clock(closedAt(sim, lines, inc, now) ?? now)}, ${fmtDuration(dur)}`;
    const parts = [
      `Incident ${inc.n}: ${span}.`,
      `Regions: ${regions.length ? regions.join(', ') : 'the serving region'}.`,
    ];
    if (inc.unwatched) {
      const took = detectionDelay(lines, inc, sim);
      parts.push(
        `Detection took ${took ?? 'most of it'} and came from a customer; the pager was in Frankfurt, which was dark too.`,
      );
    }
    if (inc.end !== null) {
      parts.push(endedByRestore(sim, lines, inc) ? 'Ended when the operator pressed Restore everything.' : 'Recovered on its own.');
    }
    out.push(`- ${parts.join(' ')}`);
  }
  out.push(`- Total downtime: ${fmtDuration(sim.downtimeMs)}${sim.open ? ', and counting' : ''}.`);
  out.push(
    `- Error budget burned: ${fmtBudget(BUDGET_MS - sim.budgetMs)} of ${fmtBudget(BUDGET_MS)} for the month (99.9% over 30 days); ${fmtBudget(sim.budgetMs)} left. The model meters error-weighted time, not requests.`,
  );
  out.push(
    `- Worst stretch: incident ${worst.n}, ${fmtDuration(duration(sim, worst))} with at least half of all requests failing${worst.end === null ? ', and still open' : ''}.`,
  );
  return out;
}

function timeline(sim: Sim, lines: LogLine[]): string[] {
  const out: string[] = [];
  const written = Math.max(0, sim.nextLog - 1);
  const kept = lines.filter((l) => l.id >= 1).length;
  const dropped = Math.max(0, written - kept);
  if (dropped > 0) {
    out.push(`- (earlier)  ${dropped} earlier line${dropped === 1 ? '' : 's'} scrolled off the log and ${dropped === 1 ? 'is' : 'are'} not shown.`);
  }
  for (const l of lines) out.push(`- ${clock(l.wall)}  ${l.text}${l.tone === 'you' ? ' (operator)' : ''}`);
  if (out.length === 0) out.push('- Nothing in the log.');
  return out;
}

function rootCauses(sim: Sim, lines: LogLine[]): string[] {
  const out: string[] = [];
  for (const inc of sim.incidents) {
    const sentences = explainCauses(sim, lines, inc);
    out.push(`Incident ${inc.n}: ${sentences.join(' ')}`);
    out.push('');
  }
  out.pop();
  return out;
}

function explainCauses(sim: Sim, lines: LogLine[], inc: Incident): string[] {
  const causes = uniq(inc.causes);
  const out: string[] = [];
  const kills = causes.filter((c) => c.startsWith('killed app-')).map((c) => c.slice('killed '.length));
  const lostSto = causes.includes('lost Stockholm');
  const lostDub = causes.includes('lost Dublin');
  const lostFra = causes.includes('lost Frankfurt');
  const inWindow = windowOf(sim, lines, inc);

  if (lostSto && lostDub) {
    out.push(
      'The operator took both app regions, eu-north-1 (Stockholm) and eu-west-1 (Dublin), off the map. There was nothing left to fail over to, and nothing could change that but a region coming back, which takes 75 s in this model.',
    );
  } else if (lostSto || lostDub) {
    const aws = lostSto ? 'eu-north-1' : 'eu-west-1';
    const city = lostSto ? 'Stockholm' : 'Dublin';
    const otherCity = lostSto ? 'Dublin' : 'Stockholm';
    const kind = lostKind(inWindow, aws);
    if (kind === 'standby') {
      out.push(
        `The operator took ${aws} (${city}), the standby, off the map. Nothing user-facing changed at that moment; it removed the place the platform would have failed over to.`,
      );
    } else {
      out.push(
        `The operator took ${aws} (${city}) off the map: ALB, tasks, Aurora writer, Redis and the Grafana and Loki that watch them. Nothing could serve until Route 53 pointed at ${otherCity}, which takes a pager, a person and the runbook.`,
      );
    }
  }
  if (lostFra) {
    out.push(
      inc.unwatched
        ? 'The operator had also taken eu-central-1 (Frankfurt): status page, uptime checks, on-call. Nothing user-facing lives there, but the pager does, so nobody was paged. Detection came from a customer.'
        : 'The operator had also taken eu-central-1 (Frankfurt), where the uptime checks and the pager live. It did not decide this incident; it would have decided a region loss.',
    );
  }
  if (causes.includes('replayed the 2024 outage')) {
    out.push(
      'The operator replayed the 2024 outage: the same KEYS call with the connection-pool checkout timeouts switched off. Nothing timed out, so every Tomcat thread ended up waiting on Redis and the JDBC pool filled behind them. The platform stopped answering until the app tier was restarted.',
    );
  } else if (causes.includes('ran KEYS * on Redis')) {
    out.push(
      'The operator ran KEYS * on a Redis holding millions of keys, which blocks its single thread for about 4 s. Requests that touch the cache waited and threads piled up. The checkout timeout (3 s) tripped and shed load, so on its own this degrades the platform rather than stopping it.',
    );
  }
  if (kills.length) {
    out.push(
      `The operator killed ${joinWords(kills)}. Each task serves ${PER_TASK_RPS} requests a second against a usual load of ${BASE_RPS}, so the margin is about one task; ECS needs roughly 8 s to notice a dead task and bring a replacement through health checks.`,
    );
  }
  if (causes.includes('failed the Aurora writer')) {
    out.push(
      'The operator failed the Aurora writer. Writes errored for about 5 s until Aurora promoted a reader in another availability zone and the pools reconnected. On its own that is below the incident line; it added to the rest.',
    );
  }
  if (causes.includes('tripled the traffic')) {
    out.push(
      'The operator put an event on sale: three times the usual traffic, all at once. The autoscaler adds a task only after 2 s of sustained heat and then cools down for 3 s, so capacity trailed demand.',
    );
  }
  if (out.length === 0) {
    out.push(
      `No operator action is on record in the ${CAUSE_WINDOW / S} s before this incident opened. The platform does not break on its own, so the record is more likely incomplete than the platform guilty.`,
    );
  }
  return out;
}

interface Win {
  re: RegExp;
  text: (hits: LogLine[]) => string;
}

const WINS: Win[] = [
  {
    re: /ALB health check failed for app-\d+\. Draining it\./,
    text: (h) => `The ALB caught ${count(h.length, 'dead task')} by health check and drained ${h.length === 1 ? 'it' : 'them'} before anything else was tried.`,
  },
  {
    re: /ECS starts app-\d+ \(replacing a dead task\)/,
    text: (h) => `ECS started ${count(h.length, 'replacement')} without being asked.`,
  },
  {
    re: /passed its health checks\. In service\./,
    text: (h) => `${cap(count(h.length, 'task'))} took traffic only after passing health checks.`,
  },
  {
    re: /Connection-pool checkout timeout \(3 s\) trips/,
    text: () =>
      'The connection-pool checkout timeout (3 s) tripped and shed load instead of eating a thread per request. The 2024 fix held.',
  },
  {
    re: /Aurora promotes the reader in another availability zone/,
    text: () => 'Aurora promoted a reader in another availability zone and the pools reconnected on their own.',
  },
  {
    re: /OneUptime probes fail from eu-central-1/,
    text: () => 'Frankfurt noticed within 3 s and paged Kathmandu. The pager lived somewhere the outage was not.',
  },
  {
    re: /^Acked after (\d+ s)\./,
    text: (h) => `The page reached a person. Acked after ${/^Acked after (\d+ s)/.exec(h[0].text)?.[1] ?? 'a moment'}.`,
  },
  {
    re: /Promote the Aurora Global secondary/,
    text: () =>
      'The runbook ran: declare disaster recovery, promote the Aurora Global secondary. Replication lag was under a second.',
  },
  {
    re: /is the writer now\. Nothing was lost\./,
    text: () => 'Nothing was lost in the failover. Same data, new writer.',
  },
  {
    re: /ECR replicates/,
    text: () => 'The images were already in the standby region. ECR replicates.',
  },
  {
    re: /^Route 53 points at (\w+)\./,
    text: (h) =>
      `Route 53 moved traffic to ${/points at (\w+)/.exec(h[h.length - 1].text)?.[1] ?? 'the other region'}. The operator was served from there without doing anything.`,
  },
  {
    re: /Autoscaling: .*\(request count per target\)/,
    text: (h) => `Autoscaling added ${count(h.length, 'task')} on request count per target.`,
  },
  {
    re: /Scale-in is slower on purpose/,
    text: () => 'Scale-in waited for sustained quiet. Slower on purpose.',
  },
  {
    re: /failing back is a planned move, not a reflex/,
    text: () => 'When the lost region came back, the platform stayed put. Failing back is a planned move, not a reflex.',
  },
  {
    re: /is back and nothing else could serve, so it serves again/,
    text: () => 'The lost region came back and, with nothing else able to serve, served again on its own.',
  },
  {
    re: /is back while .* is still dark\. Promoting its replica/,
    text: () => 'A region came back while the other was still dark, promoted its replica and took over.',
  },
  {
    re: /eu-central-1 is back\. The pager works again\./,
    text: () => 'Frankfurt came back and the pager worked again.',
  },
  {
    re: /^App tier restarted\. Threads come back\./,
    text: () => 'In the 2024 replay, restarting the app tier brought the threads back. That was the fix available at the time.',
  },
];

function wentWell(sim: Sim, lines: LogLine[]): string[] {
  const found: { at: number; text: string }[] = [];
  for (const w of WINS) {
    const hits = lines.filter((l) => l.id >= 1 && w.re.test(l.text));
    if (hits.length) found.push({ at: lines.indexOf(hits[0]), text: w.text(hits) });
  }
  found.sort((a, b) => a.at - b.at);
  if (found.length === 0) return ['- Very little was asked of the platform, and it did that.'];
  return found.map((f) => `- ${f.text}`);
}

function wentBadly(sim: Sim, lines: LogLine[], actions: Action[]): string[] {
  const n = sim.incidents.length;
  const out = [
    `The operator took ${count(sim.actions, 'deliberate action')} against a production platform, causing ${count(n, 'incident')} and ${fmtDuration(sim.downtimeMs)} of downtime.`,
  ];
  const kills = actions.filter((a) => a.kind === 'kill');
  if (kills.length === 1) out.push(`Killed ${kills[0].label.slice('killed '.length)} to see what would happen.`);
  else if (kills.length > 1) out.push(`Killed ${count(kills.length, 'task')}, one after another.`);
  const keys = actions.filter((a) => a.kind === 'keys').length;
  if (keys) out.push(`Ran KEYS * on a production Redis${keys > 1 ? `, ${times(keys)}` : ''}. There is a postmortem about exactly this on the same site.`);
  if (actions.some((a) => a.kind === 'replay')) out.push('Switched off the 2024 fix to watch that outage happen again.');
  const db = actions.filter((a) => a.kind === 'db').length;
  if (db) out.push(`Failed the database writer on purpose${db > 1 ? `, ${times(db)}` : ''}.`);
  if (actions.some((a) => a.kind === 'traffic')) out.push('Put an event on sale without telling the autoscaler first.');
  const lost = uniq(actions.filter((a) => a.kind === 'lose-sto' || a.kind === 'lose-dub').map((a) => a.label.slice('lost '.length)));
  if (lost.length) out.push(`Took ${joinWords(lost)} off the map.`);
  if (sim.incidents.some((i) => i.causes.includes('lost Stockholm') && i.causes.includes('lost Dublin'))) {
    out.push('Both app regions at once. The design survives one region; nobody designed for the operator.');
  }
  if (actions.some((a) => a.kind === 'lose-fra')) {
    const unwatched = sim.incidents.some((i) => i.unwatched);
    out.push(`Took the region the pager lives in${unwatched ? ', so an outage went unnoticed until a customer wrote in' : ''}.`);
  }
  const restores = lines.filter((l) => /^Everything restored\./.test(l.text)).length;
  if (restores) out.push(`Pressed Restore everything ${times(restores)}. Production does not have that button.`);
  if (sim.open) out.push(`Asked for a write-up while incident ${sim.open.n} is still open.`);
  return out.map((t) => `- ${t}`);
}

function actionItems(sim: Sim, lines: LogLine[], actions: Action[]): string[] {
  const items = ['Stop letting the operator near production. Owner: the operator. Due: never.'];
  const unwatched = sim.incidents.some((i) => i.unwatched);
  const paged = lines.some((l) => /OneUptime probes fail from eu-central-1/.test(l.text));
  const has = (k: Kind) => actions.some((a) => a.kind === k);
  const bothRegions = sim.incidents.some((i) => i.causes.includes('lost Stockholm') && i.causes.includes('lost Dublin'));
  const failedOver = lines.some((l) => /^Route 53 points at/.test(l.text));
  const restores = lines.some((l) => /^Everything restored\./.test(l.text));

  if (unwatched) {
    items.push('Keep the pager somewhere the outage is not. It was, until the operator took Frankfurt as well. Owner: platform. Due: done; leave Frankfurt alone.');
  } else if (paged) {
    items.push('Keep the pager in Frankfurt; it worked. Owner: nobody. Due: not applicable.');
  }
  if (has('replay')) {
    items.push('Do not switch off the 2024 fix to see what happens. We know what happens; it is written up on this site. Owner: the operator. Due: now.');
  } else if (has('keys')) {
    items.push('Keep the connection-pool checkout timeout at 3 s. It is the reason this took seconds and not minutes. Owner: platform. Due: done in 2024.');
  }
  if (bothRegions) {
    items.push('Accept that two app regions are the budget. A third costs more than this incident did. Owner: whoever pays. Due: revisit when the budget says so.');
  } else if (failedOver) {
    const inc = sim.incidents.find((i) => i.causes.includes('lost Stockholm') || i.causes.includes('lost Dublin'));
    const took = inc ? fmtDuration(duration(sim, inc)) : 'under a minute';
    items.push(`Keep the standby warm and the runbook short. Failover took ${took} end to end. Owner: platform. Due: ongoing.`);
  }
  if (has('kill')) {
    items.push(`Let ECS do its job. Minimum ${word(MIN_TASKS)} tasks, health checks before traffic. Owner: ECS. Due: ongoing.`);
  }
  if (has('traffic')) {
    items.push('Pre-scale before an event goes on sale. Tell the autoscaler, not the postmortem. Owner: whoever sells the tickets. Due: before the next sale.');
  }
  if (has('db')) {
    items.push('Nothing. Aurora promoted a reader in about 5 s. Owner: Aurora. Due: not applicable.');
  }
  if (restores) {
    items.push('Retire the Restore everything button. Production does not have one. Owner: the operator. Due: after this write-up.');
  }
  items.push(
    `Read the error budget before pressing anything. ${fmtBudget(sim.budgetMs)} of ${fmtBudget(BUDGET_MS)} left this month. Owner: the operator. Due: before the month ends.`,
  );
  return items.slice(0, 5).map((t, i) => `${i + 1}. ${t}`);
}

// --- reading the model ----------------------------------------------------------

type Kind = 'kill' | 'keys' | 'replay' | 'db' | 'traffic' | 'lose-sto' | 'lose-dub' | 'lose-fra';

interface Action {
  kind: Kind;
  // The same wording the model uses for incident causes.
  label: string;
  line: LogLine;
}

// The operator's actions, read back from the log. The model only keeps
// causes on incidents; the log keeps everything the operator did.
function actionsFrom(lines: LogLine[]): Action[] {
  const out: Action[] = [];
  for (const l of lines) {
    if (l.tone !== 'you') continue;
    const kill = /^You killed app-(\d+)/.exec(l.text);
    const took = /^You took (eu-north-1|eu-west-1|eu-central-1) off the map/.exec(l.text);
    if (kill) out.push({ kind: 'kill', label: `killed app-${kill[1]}`, line: l });
    else if (/^You ran KEYS/.test(l.text)) out.push({ kind: 'keys', label: 'ran KEYS * on Redis', line: l });
    else if (/^Replay, 2024\./.test(l.text)) out.push({ kind: 'replay', label: 'replayed the 2024 outage', line: l });
    else if (/^You failed the Aurora writer/.test(l.text)) out.push({ kind: 'db', label: 'failed the Aurora writer', line: l });
    else if (/^You put an event on sale/.test(l.text)) out.push({ kind: 'traffic', label: 'tripled the traffic', line: l });
    else if (took) {
      const kind: Kind = took[1] === 'eu-north-1' ? 'lose-sto' : took[1] === 'eu-west-1' ? 'lose-dub' : 'lose-fra';
      const city = took[1] === 'eu-north-1' ? 'Stockholm' : took[1] === 'eu-west-1' ? 'Dublin' : 'Frankfurt';
      out.push({ kind, label: `lost ${city}`, line: l });
    }
  }
  return out;
}

// The log is kept newest first; the timeline wants oldest first.
function chronological(sim: Sim): LogLine[] {
  return [...sim.log].reverse();
}

function duration(sim: Sim, inc: Incident): number {
  return (inc.end ?? sim.t) - inc.start;
}

// Sim time to wall clock, anchored on now.
function wallAt(sim: Sim, now: Date, t: number): Date {
  return new Date(now.getTime() - (sim.t - t));
}

function openedAt(sim: Sim, lines: LogLine[], inc: Incident, now: Date): Date {
  const l = lines.find((x) => x.text.startsWith(`Incident ${inc.n} open.`));
  return l ? l.wall : wallAt(sim, now, inc.start);
}

function closedAt(sim: Sim, lines: LogLine[], inc: Incident, now: Date): Date | null {
  if (inc.end === null) return null;
  const l = lines.find((x) => x.text.startsWith(`Incident ${inc.n} closed`));
  return l ? l.wall : wallAt(sim, now, inc.end);
}

// Log lines from the cause window before an incident to its end.
function windowOf(sim: Sim, lines: LogLine[], inc: Incident): LogLine[] {
  const end = inc.end ?? sim.t;
  return lines.filter((l) => l.id >= 1 && l.t >= inc.start - CAUSE_WINDOW && l.t <= end);
}

function endedByRestore(sim: Sim, lines: LogLine[], inc: Incident): boolean {
  const end = inc.end;
  if (end === null) return false;
  return lines.some((l) => /^Everything restored\./.test(l.text) && l.t >= inc.start && l.t <= end);
}

function lostKind(inWindow: LogLine[], aws: string): 'serving' | 'standby' | 'unknown' {
  for (const l of inWindow) {
    if (!l.text.startsWith(`You took ${aws} off the map.`)) continue;
    if (l.text.includes('that was the standby')) return 'standby';
    return 'serving';
  }
  return 'unknown';
}

const REGION_WORDS: { re: RegExp; name: string }[] = [
  { re: /eu-north-1|Stockholm/, name: 'eu-north-1 (Stockholm)' },
  { re: /eu-west-1|Dublin/, name: 'eu-west-1 (Dublin)' },
  { re: /eu-central-1|Frankfurt/, name: 'eu-central-1 (Frankfurt)' },
];

function regionsOf(sim: Sim, lines: LogLine[], inc: Incident): string[] {
  const inWindow = windowOf(sim, lines, inc);
  return REGION_WORDS.filter((r) => inWindow.some((l) => r.re.test(l.text))).map((r) => r.name);
}

function detectionDelay(lines: LogLine[], inc: Incident, sim: Sim): string | null {
  for (const l of windowOf(sim, lines, inc)) {
    const m = /^(\d+ s) later a customer writes in\./.exec(l.text);
    if (m) return m[1];
  }
  return null;
}

// --- words ----------------------------------------------------------------------

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

function word(n: number): string {
  return n >= 0 && n < WORDS.length ? WORDS[n] : String(n);
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function count(n: number, noun: string): string {
  return `${word(n)} ${noun}${n === 1 ? '' : 's'}`;
}

function times(n: number): string {
  if (n === 1) return 'once';
  if (n === 2) return 'twice';
  return `${word(n)} times`;
}

function uniq<T>(xs: T[]): T[] {
  return xs.filter((x, i) => xs.indexOf(x) === i);
}

function joinWords(xs: string[]): string {
  if (xs.length === 0) return '';
  if (xs.length === 1) return xs[0];
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(', ')}, and ${xs[xs.length - 1]}`;
}

// "killed app-2", "killed app-3" reads better as "killed two tasks".
function compressKills(labels: string[]): string[] {
  const kills = labels.filter((l) => l.startsWith('killed app-'));
  if (kills.length < 2) return labels;
  const rest = labels.filter((l) => !l.startsWith('killed app-'));
  const at = labels.indexOf(kills[0]);
  rest.splice(Math.min(at, rest.length), 0, `killed ${count(kills.length, 'task')}`);
  return rest;
}

function clock(d: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(d);
  } catch {
    return d.toISOString().slice(11, 19);
  }
}

function longDate(d: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
