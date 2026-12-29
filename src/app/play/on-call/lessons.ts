// What the pager was trying to tell you. One line per real symptom (what it
// means and the first thing to look at) and one lesson per kind of strike.
// Data only; the end card reads it after a shift.

import type { StrikeKind } from './logic';

// Keyed by the exact symptom text in REAL_SYMPTOMS.
export const MEANS: Record<string, string> = {
  'p99 above 2 s for 3 min':
    'The slowest one in a hundred requests takes over two seconds and has for three minutes, so this is sustained, not a blip; check for a recent deploy or a slow dependency first.',
  '5xx at 14%':
    'One request in seven is failing with a server error; check the error logs for the common exception, then whether a deploy just went out.',
  'disk 97% on db-2':
    'The database host is about to run out of disk, and a full disk stops writes; find what is growing (logs, write ahead log, temp files) and free space now.',
  'certificate expires in 2 h':
    'Renew and reload now; after the certificate expires every TLS handshake fails and clients see an error instead of the site.',
  'queue depth 40k and rising':
    'Producers are outpacing consumers, so work is piling up; check whether the consumers are down, stuck, or stalled on one bad message.',
  'OOM killed twice in 5 min':
    'The container keeps hitting its memory limit and being killed; check for a leak, or raise the limit while you look.',
  'replica lag 48 s':
    'The read replica is 48 seconds behind the writer, so reads can return stale data; look for long transactions or a saturated writer.',
  'error budget burning 14x':
    'Errors are using up the error budget fourteen times faster than the SLO allows, so a month of budget goes in a couple of days; find the failing requests now.',
  'pod crash looping':
    'The process keeps starting and dying; read the previous container logs first, they usually name a missing config value or a dependency it cannot reach.',
  'no heartbeat for 90 s':
    'The service has stopped reporting in, so it is down, hung, or cut off from the network; check whether the process is alive before anything else.',
  'connection pool exhausted':
    'Every database connection is in use and new requests are queuing for one; look for slow queries holding connections, or code that never returns them.',
  'latency 4x baseline':
    'Requests take four times longer than they normally do at this hour; check for a deploy, a saturated dependency, or a noisy neighbour on the same host.',
  'TLS handshakes failing':
    'Clients cannot complete a secure connection; check the certificate chain and expiry first, then the protocol and cipher settings on both ends.',
  'DNS lookups timing out':
    'Name resolution is failing, so everything that calls anything by hostname is about to fail too; check the resolver, then whether its upstream is reachable.',
  'writes rejected, read only':
    'The database refuses writes, which happens when a disk is full or a failover left the app pointing at a replica; check disk space and which node is primary.',
  'memory 94% and climbing':
    'Memory use is rising and has not levelled off, which is the shape of a leak; find the process that is growing and plan a restart before the kernel chooses for you.',
};

export function meansFor(symptom: string): string | null {
  return MEANS[symptom] ?? null;
}

// One sentence per kind of strike.
export const LESSONS: Record<StrikeKind, string> = {
  flapping:
    'A metric hugging its threshold crosses it all night; alert only once it has stayed over the line for a few minutes (a for clause, in Prometheus terms), or give the alert and the clear different thresholds.',
  resolved:
    'A notice that an alert cleared is information, not a page; send resolved notifications to a channel and keep the pager for things that still need a human.',
  staging:
    'Non-production alerts belong in a channel, never on a pager; route by environment label so staging cannot wake anyone.',
  duplicate:
    'The same alert firing again while the first is still open should be grouped and deduplicated by the pager, not sent as a fresh page; one incident, one page.',
  missed:
    'A real alert nobody acknowledged escalates; the first minute goes to reading the symptom and checking the thing it points at.',
};

// The debrief line for a strike: a drained alert gets what its symptom
// meant, the rest get the lesson for their kind.
export function lessonFor(kind: StrikeKind, symptom: string): string {
  if (kind === 'missed') return meansFor(symptom) ?? LESSONS.missed;
  return LESSONS[kind];
}
