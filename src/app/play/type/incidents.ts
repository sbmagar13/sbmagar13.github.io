// Incident mode: six scripted recoveries. Each is an ordered list of steps,
// a sentence of instruction or the command that performs it, and every
// step says what it does and why it is next. The clock runs from the first
// keystroke to the last; the end card is the timeline.

export type Kind = 'shell' | 'prose';

export interface Step {
  text: string;
  does: string;
  kind: Kind;
}

export interface Incident {
  slug: string;
  title: string;
  // One line of situation, shown in the picker and above the board.
  situation: string;
  steps: Step[];
}

const sh = (text: string, does: string): Step => ({ text, does, kind: 'shell' });
const say = (text: string, does: string): Step => ({ text, does, kind: 'prose' });

export const INCIDENTS: Incident[] = [
  {
    slug: 'disk-full',
    title: 'Disk full on the database host',
    situation: 'The primary is refusing writes: no space left on device. It is 02:40.',
    steps: [
      say(
        'Post in the channel: looking at the database host.',
        'Everyone else now knows not to touch it, and the timeline has its first entry.',
      ),
      sh('df -h / /var/lib/postgresql', 'Confirms which filesystem is full and by how much; the fix depends on which one.'),
      sh('sudo du -xsh /var/lib/postgresql/* | sort -h', 'Finds what is taking the space, on this filesystem only, biggest last.'),
      sh('sudo lsof +L1 | head', 'Finds deleted files still held open, which keep their space until the process lets go.'),
      sh('sudo journalctl --vacuum-size=200M', 'Frees space from the journal, the safest thing to delete on a database host.'),
      sh("sudo find /var/log -name '*.gz' -mtime +14 -delete", 'Removes rotated logs older than two weeks; the live logs stay.'),
      say('Snapshot the volume before you resize it.', 'Resizing usually works. Usually is not a backup.'),
      sh('df -h /var/lib/postgresql', 'Confirms the space is back before anyone says recovered.'),
    ],
  },
  {
    slug: 'cert-expired',
    title: 'Certificate expired at 02:00',
    situation: 'Every client is failing the TLS handshake. The renewal cron stopped in October.',
    steps: [
      sh(
        'openssl s_client -connect api.example.com:443 </dev/null',
        'Shows the chain the server is sending; the verify result at the end says expired.',
      ),
      sh(
        'openssl x509 -in /etc/ssl/api.pem -noout -enddate',
        'Prints the expiry of the certificate on disk, to confirm it is the one being served.',
      ),
      sh(
        'sudo certbot renew --force-renewal --cert-name api.example.com',
        'Renews that one certificate now, whether certbot thinks it is due or not.',
      ),
      sh('sudo nginx -t', 'Checks the config still parses, before a reload that would otherwise fail.'),
      sh('sudo systemctl reload nginx', 'Loads the new certificate without dropping the connections that still work.'),
      sh(
        'curl -sSI https://api.example.com/health | head -n 1',
        'Confirms the handshake works from outside, which is the only place it matters.',
      ),
      say(
        'Find out why the renewal cron stopped before you close this.',
        'The fix is the certificate; the cause is the cron, and it will expire again in ninety days.',
      ),
    ],
  },
  {
    slug: 'bad-deploy',
    title: 'Bad deploy, 5xx climbing',
    situation: 'Release 2.14 went out eleven minutes ago. The error rate is at 4% and rising.',
    steps: [
      sh('kubectl rollout history deployment/api -n prod', 'Shows the revisions, so you know the previous one is there to go back to.'),
      sh('kubectl rollout undo deployment/api -n prod', 'Reverts to the previous revision. Roll back first, understand second.'),
      sh('kubectl rollout status deployment/api -n prod', 'Waits until the rollback has finished, and says so.'),
      sh('kubectl get pods -n prod -o wide | grep -v Running', 'Checks nothing is stuck pending or crashing after the switch.'),
      say(
        'Watch the error rate for five minutes before you call it.',
        'A rollback takes a while to show in the graph; calling it early twice is worse than once late.',
      ),
      sh('git log --oneline v2.13.0..v2.14.0', 'Lists what went into the release, which is where the cause is.'),
      say('Write down the time of the deploy and the time of the rollback.', 'Those two timestamps are the spine of the postmortem.'),
    ],
  },
  {
    slug: 'cache-stampede',
    title: 'Cache stampede',
    situation: 'A hot key expired. Every app server is asking the database the same question at once.',
    steps: [
      say(
        'A stampede is a design flaw, not a traffic problem.',
        'When a hot key expires everyone fetches at once; the fix is a lock or jitter, not a bigger database.',
      ),
      sh("redis-cli info stats | grep -E 'keyspace|evicted'", 'Shows hits, misses and evictions; a miss count that jumped is the stampede.'),
      sh(
        "select count(*) from pg_stat_activity where state = 'active';",
        'Counts the queries running right now, most of them the same one.',
      ),
      sh('kubectl scale deploy/worker -n prod --replicas=0', 'Stops the background workers, taking every non urgent query off the database.'),
      sh('redis-cli ttl catalog:v3', 'Shows how long the hot key has left, or -2 when it is gone.'),
      sh(
        'curl -s -o /dev/null https://api.example.com/catalog',
        'One request through the app repopulates the key; the ones after it hit the cache.',
      ),
      sh('kubectl scale deploy/worker -n prod --replicas=3', 'Brings the workers back once the database has caught up.'),
      say(
        'Add jitter to the expiry before you close the incident.',
        'Keys that expire together stampede together; a random few minutes spreads them out.',
      ),
    ],
  },
  {
    slug: 'dns-change',
    title: 'DNS change gone wrong',
    situation: 'The A record for api changed at 14:00. Half the world gets the old IP, the other half gets nothing.',
    steps: [
      sh('dig api.example.com A +noall +answer', 'Shows what your resolver says, with the TTL left on it.'),
      sh(
        'dig @ns1.example.com api.example.com +short',
        'Asks the authoritative server, bypassing every cache; this is the record as it stands.',
      ),
      sh('dig +short api.example.com @1.1.1.1', 'Asks a public resolver, to see what the rest of the world is being told.'),
      say(
        'Check the TTL that was on the record before the change.',
        'That is how long the old answer will be served, and nothing you do now shortens it.',
      ),
      sh(
        'curl --resolve api.example.com:443:10.0.0.12 https://api.example.com/',
        'Sends the request to the new IP with the hostname kept, to see whether the new host answers at all.',
      ),
      sh(
        'aws route53 list-resource-record-sets --hosted-zone-id Z1ABC',
        'Prints the zone as Route 53 has it, to see exactly what was changed.',
      ),
      say(
        'Put the old IP back. The new one can wait until it answers.',
        'A record pointing at a host that does not answer is worse than no change at all.',
      ),
      say('Lower the TTL now, so the next change is quick to undo.', 'Resolvers cache for as long as you told them to; tell them less.'),
    ],
  },
  {
    slug: 'runaway-cron',
    title: 'Runaway cron job',
    situation: 'A report job that takes a minute has been running since 01:00, and the database is at 100% CPU.',
    steps: [
      sh('uptime', 'The load averages say how long this has been going on.'),
      sh('ps aux --sort=-%cpu | head -n 5', 'Lists the five processes using the most CPU.'),
      sh('pgrep -af report.sh', 'Finds every copy of the job that is running; a cron that overlaps itself piles up.'),
      say('Kill the job, then read its log.', 'A runaway job keeps doing damage while you read.'),
      sh('sudo kill -TERM 4242 4243 4244', 'Asks each copy to exit cleanly; KILL is for the ones that do not listen.'),
      sh('select pg_terminate_backend(48213);', 'Ends the query on the database side too, in case the client did not take the hint.'),
      sh('sudo crontab -l -u report', 'Prints the schedule of the job, to see how it came to overlap.'),
      say(
        'Put a lock on the job before you close the incident.',
        'A job that cannot overlap itself cannot pile up; flock in the crontab does that.',
      ),
    ],
  },
];

export function findIncident(slug: string | null | undefined): Incident | null {
  if (!slug) return null;
  return INCIDENTS.find((i) => i.slug === slug) ?? null;
}
