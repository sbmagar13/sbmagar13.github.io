// Words we say on call. One entry per term; the page sorts and groups them.
// Rules for every line: plain enough for a non-engineer, correct enough for
// an engineer, no exclamation marks, no em or en dashes, nothing cruel.
// Where a term has a canonical source it is named in `source`.

export interface Term {
  term: string;
  // Kebab case, unique; the anchor id and the deep link.
  slug: string;
  // One or two accurate sentences.
  definition: string;
  // One dry line, the thing the official docs leave out.
  note: string;
  // Extra words the filter should match on.
  tags: string[];
  // Where the term, the number or the quote comes from.
  source?: string;
}

export const TERMS: Term[] = [
  {
    term: 'Active active',
    slug: 'active-active',
    definition:
      'Two or more sites or clusters all serving live traffic at the same time, so losing one means the others absorb its share rather than a standby waking up.',
    note: 'The hard part is not the second site. It is the data both sites are writing to at once.',
    tags: ['dr', 'redundancy', 'multi-region', 'failover', 'multi-site'],
    source: 'AWS, "Disaster Recovery of Workloads on AWS", which calls this strategy multi-site active/active.',
  },
  {
    term: 'Active passive',
    slug: 'active-passive',
    definition:
      'One site serves traffic while a second sits ready to take over when the first fails. The passive side costs money and does nothing until that day.',
    note: 'A standby that has never taken traffic is a hypothesis, not a plan.',
    tags: ['dr', 'redundancy', 'standby', 'failover'],
  },
  {
    term: 'Alert fatigue',
    slug: 'alert-fatigue',
    definition:
      'What happens when alerts fire so often that the people meant to act on them stop reading them, so the one that matters gets the same glance as the rest.',
    note: 'The term was borrowed from hospitals, where monitor alarms were being tuned out for exactly the same reason.',
    tags: ['alerting', 'on-call', 'paging', 'noise', 'monitoring'],
    source:
      'The Joint Commission, Sentinel Event Alert 50 on medical device alarm safety (2013); Site Reliability Engineering, chapter 6, on keeping every page actionable.',
  },
  {
    term: 'Anycast',
    slug: 'anycast',
    definition:
      'One IP address announced from many places at once, so the routing of the internet delivers each visitor to whichever copy is nearest by the routers’ reckoning.',
    note: 'The thirteen root DNS server addresses are served from well over a thousand sites this way, which is why thirteen is not the limit it sounds like.',
    tags: ['network', 'dns', 'bgp', 'routing', 'cdn'],
    source: 'RFC 4786, Operation of Anycast Services (2006); root-servers.org lists the instances.',
  },
  {
    term: 'Autoscaling',
    slug: 'autoscaling',
    definition:
      'Adding or removing capacity automatically in response to a measured signal such as CPU, queue depth or request rate, within limits you set.',
    note: 'New machines take minutes to arrive and traffic spikes take seconds. Autoscaling catches the second wave, not the first.',
    tags: ['capacity', 'cloud', 'scaling', 'kubernetes', 'hpa'],
  },
  {
    term: 'Backpressure',
    slug: 'backpressure',
    definition:
      'A way for a slow consumer to tell a fast producer to ease off, so that queues stay bounded instead of growing until something falls over.',
    note: 'TCP has done this since the beginning with its receive window. Most application queues learn it after their first out-of-memory crash.',
    tags: ['queue', 'flow control', 'overload', 'streams'],
    source: 'TCP flow control is specified in RFC 9293; the Reactive Streams specification (2015) made it an application-level contract.',
  },
  {
    term: 'Bastion',
    slug: 'bastion',
    definition:
      'A single hardened host at the edge of a private network that is the only way in, so there is one door to watch and lock instead of many. Also called a jump host.',
    note: 'One door is a fine idea right up until someone leaves port 22 on it open to the whole internet.',
    tags: ['ssh', 'jump host', 'network', 'security', 'access'],
  },
  {
    term: 'BGP',
    slug: 'bgp',
    definition:
      'Border Gateway Protocol, the routing protocol the networks that make up the internet use to tell each other which addresses they can reach. It runs on trust between operators, with few checks.',
    note: 'The six-hour Facebook outage of 4 October 2021 was a maintenance command that withdrew its own routes. With the network gone, so were the internal tools needed to put them back.',
    tags: ['network', 'routing', 'internet', 'outage', 'border gateway protocol'],
    source: 'RFC 4271, A Border Gateway Protocol 4 (2006); Meta Engineering, "More details about the October 4 outage" (2021).',
  },
  {
    term: 'Bikeshedding',
    slug: 'bikeshedding',
    definition:
      'Spending a disproportionate amount of discussion on a trivial detail because everyone understands it well enough to have an opinion, while the hard decision next to it goes through unexamined.',
    note: 'In the original story a committee passes a nuclear reactor in two and a half minutes and spends three quarters of an hour on the bicycle shed. Poul-Henning Kamp gave it the name on the FreeBSD mailing list in 1999.',
    tags: ['meetings', 'process', 'team', 'law of triviality', 'parkinson'],
    source: 'C. Northcote Parkinson, Parkinson’s Law (1957), the law of triviality; Poul-Henning Kamp, "A bike shed (any colour will do) on greener grass" (1999).',
  },
  {
    term: 'Blameless',
    slug: 'blameless',
    definition:
      'An approach to reviewing incidents that assumes people acted reasonably with what they knew at the time, and asks what about the system made the mistake easy rather than who made it.',
    note: 'The point is not kindness. People who expect punishment leave things out of the timeline, and the thing they leave out is the thing you needed.',
    tags: ['postmortem', 'culture', 'incident', 'just culture', 'retrospective'],
    source: 'John Allspaw, "Blameless PostMortems and a Just Culture" (Etsy, 2012); Sidney Dekker, Just Culture (2007).',
  },
  {
    term: 'Blast radius',
    slug: 'blast-radius',
    definition:
      'How much can be affected if one thing fails or one change goes wrong: how many users, services, regions or accounts. Reducing it means arranging things so a single mistake stays small.',
    note: 'Everyone who has typed a command into the wrong terminal has an instinctive feel for this one.',
    tags: ['risk', 'failure domain', 'change', 'isolation', 'cells'],
  },
  {
    term: 'Blue green',
    slug: 'blue-green',
    definition:
      'Running two identical production environments and switching traffic from the current one (blue) to the new one (green) in a single step, keeping the old one around to switch back.',
    note: 'The database is usually shared between the two colours, which is where the simple diagram and the real deploy part ways.',
    tags: ['deploy', 'release', 'rollback', 'environments'],
    source: 'Martin Fowler, "BlueGreenDeployment" (2010), after Jez Humble and David Farley, Continuous Delivery (2010).',
  },
  {
    term: 'Brownout',
    slug: 'brownout',
    definition:
      'Deliberately degrading a service, by turning off optional features or serving simpler responses, so the core keeps working under load instead of the whole thing going dark.',
    note: 'Borrowed from power grids, where dimming every bulb on the street beats cutting the street off.',
    tags: ['overload', 'degradation', 'load shedding', 'graceful degradation'],
  },
  {
    term: 'Bus factor',
    slug: 'bus-factor',
    definition:
      'The number of people who would have to be hit by a bus before a project could no longer continue, because the knowledge lived only in their heads. Low numbers are bad; one is common.',
    note: 'The phrase traces to a 1994 mailing list question about what would happen to Python if Guido van Rossum were hit by a bus. He was not, and the question outlived its urgency.',
    tags: ['team', 'knowledge', 'risk', 'documentation', 'truck factor'],
  },
  {
    term: 'Cache stampede',
    slug: 'cache-stampede',
    definition:
      'Many requests arrive for the same cached item just after it expires, all miss, and all recompute it at once, hammering the database the cache was there to protect. Also called dog piling.',
    note: 'The fix is dull: let one request refresh while the others wait or use the stale copy. The paper that made it rigorous suggests expiring a little early, at random.',
    tags: ['cache', 'thundering herd', 'database', 'expiry', 'dog pile'],
    source: 'Vattani, Chierichetti and Lowenstein, "Optimal Probabilistic Cache Stampede Prevention" (VLDB 2015).',
  },
  {
    term: 'Canary',
    slug: 'canary',
    definition:
      'Releasing a change to a small slice of servers or users first and comparing its behaviour against the rest before letting it go everywhere.',
    note: 'Named after the birds miners carried underground. The job of the bird was to suffer first, which is also the job of the canary server.',
    tags: ['deploy', 'release', 'rollout', 'testing in production'],
    source: 'The Site Reliability Workbook, chapter 16, "Canarying Releases" (2018).',
  },
  {
    term: 'CAP theorem',
    slug: 'cap-theorem',
    definition:
      'A distributed data store cannot guarantee both that every read returns the latest write (consistency) and that every request gets a response (availability) while the network between its nodes is broken. Since networks do break, it is a choice about what to do during the break.',
    note: 'It is about partitions, not a menu of two from three. Brewer himself wrote in 2012 that the two-of-three framing misleads.',
    tags: ['distributed systems', 'consistency', 'availability', 'partition', 'database'],
    source: 'Eric Brewer, PODC keynote (2000); Gilbert and Lynch, the formal proof (2002); Brewer, "CAP Twelve Years Later" (2012).',
  },
  {
    term: 'Cardinality',
    slug: 'cardinality',
    definition:
      'The number of distinct values a field can take. In monitoring, every distinct combination of label values becomes its own time series, so a label like user ID turns one metric into millions.',
    note: 'The metrics bill arrives before anyone has looked at the dashboard that needed the label.',
    tags: ['metrics', 'prometheus', 'labels', 'observability', 'cost'],
    source: 'Prometheus documentation, "Metric and label naming".',
  },
  {
    term: 'CDN',
    slug: 'cdn',
    definition:
      'A content delivery network: servers in many cities that keep copies of your files and serve them from near the visitor, so most requests never reach your origin.',
    note: 'The first thing a CDN speeds up is your origin, by taking most of the traffic away from it.',
    tags: ['cache', 'edge', 'latency', 'network', 'content delivery network'],
  },
  {
    term: 'Change freeze',
    slug: 'change-freeze',
    definition:
      'A period, usually around holidays or a big sale, when deploys and configuration changes are banned or need special approval, so nothing breaks while nobody is around to fix it.',
    note: 'Everything that was waiting behind the freeze lands in the same week it lifts.',
    tags: ['deploy', 'risk', 'process', 'holiday', 'moratorium'],
  },
  {
    term: 'Chaos engineering',
    slug: 'chaos-engineering',
    definition:
      'Running deliberate experiments on a live system, such as killing instances or adding latency, with a hypothesis about what should happen, to find weaknesses before they find you.',
    note: 'Netflix built Chaos Monkey around 2010 to switch off production servers at random during business hours. The principle is that failure should be a scheduled event rather than a surprise.',
    tags: ['resilience', 'testing', 'chaos monkey', 'game day', 'fault injection'],
    source: 'Netflix Tech Blog (2010, open sourced 2012); "Principles of Chaos Engineering" (2016).',
  },
  {
    term: 'CIDR',
    slug: 'cidr',
    definition:
      'Classless Inter-Domain Routing notation writes a range of IP addresses as an address and a count of fixed bits, so 10.0.0.0/8 is every address starting with 10, about 16.8 million of them, and a /24 is 256.',
    note: 'The number after the slash counts fixed bits, so a bigger number is a smaller network. Nobody gets this right the first time.',
    tags: ['network', 'ip', 'subnet', 'addressing', 'vpc'],
    source: 'RFC 4632 (2006), which replaced RFC 1519 (1993).',
  },
  {
    term: 'Circuit breaker',
    slug: 'circuit-breaker',
    definition:
      'A wrapper around calls to another service that counts failures and, past a threshold, stops making the calls for a while and fails fast instead, then lets a trial request through to see whether things have recovered.',
    note: 'Named after the device in your fuse box, for the same reason: it is cheaper to cut the circuit than to burn the house down waiting on a timeout.',
    tags: ['resilience', 'timeout', 'dependency', 'failure', 'pattern'],
    source: 'Michael Nygard, Release It! (2007); Martin Fowler, "CircuitBreaker" (2014).',
  },
  {
    term: 'Cold start',
    slug: 'cold-start',
    definition:
      'The extra delay the first request pays when the code that serves it is not already running: a container pulled, a runtime started, caches empty. Serverless functions pay it after sitting idle.',
    note: 'The function that runs once a day runs a cold start once a day.',
    tags: ['serverless', 'latency', 'lambda', 'startup', 'jvm'],
  },
  {
    term: 'Connection pool',
    slug: 'connection-pool',
    definition:
      'A set of open connections to a database or service that is kept and reused, because opening a new one costs round trips for the handshake and memory on the far side.',
    note: 'Postgres gives each connection its own process and defaults to a hundred of them. Fifty application instances with pools of ten each discover this at the worst possible time.',
    tags: ['database', 'postgres', 'tcp', 'pgbouncer', 'exhaustion'],
    source: 'PostgreSQL documentation, max_connections.',
  },
  {
    term: 'Consensus',
    slug: 'consensus',
    definition:
      'Getting a group of machines to agree on one value, such as who is leader or what the next log entry is, even when some of them crash or messages are lost.',
    note: 'Proven impossible to guarantee in a fully asynchronous network with one faulty node (1985), then done anyway in practice with timeouts: Paxos first, then Raft for people who wanted to understand it.',
    tags: ['distributed systems', 'paxos', 'raft', 'etcd', 'zookeeper', 'agreement'],
    source:
      'Fischer, Lynch and Paterson (1985); Lamport, "The Part-Time Parliament" (1998); Ongaro and Ousterhout, "In Search of an Understandable Consensus Algorithm" (2014).',
  },
  {
    term: 'Conway’s law',
    slug: 'conways-law',
    definition:
      'Any organization that designs a system will produce a design whose structure copies the communication structure of the organization. Four teams build a four-part system, with the seams where the teams do not talk.',
    note: 'Melvin Conway published it in 1968 after Harvard Business Review turned it down for lack of evidence. The evidence arrived over the following decades.',
    tags: ['organization', 'architecture', 'teams', 'microservices'],
    source: 'Melvin Conway, "How Do Committees Invent?", Datamation (1968); the rejection story is on his own site.',
  },
  {
    term: 'Cron',
    slug: 'cron',
    definition:
      'The Unix scheduler that runs commands on a timetable written as five fields: minute, hour, day of month, month, day of week. A star means every.',
    note: 'If both the day-of-month and day-of-week fields are set, the job runs when either one matches. This is in the manual and surprises everyone anyway.',
    tags: ['scheduling', 'unix', 'crontab', 'jobs', 'timer'],
    source: 'crontab(5); Vixie cron (1987), the version most systems still carry.',
  },
  {
    term: 'Cron drift',
    slug: 'cron-drift',
    definition:
      'The gap that grows between when a repeating job was meant to run and when it actually runs. Cron itself fires on the clock and does not drift, but any loop that sleeps a fixed interval after each run does, by however long the run took, every time.',
    note: 'Every five minutes measured from the end of the last run is every five minutes plus the run, forever. Add a daylight saving change and the 02:30 job runs twice or never.',
    tags: ['scheduling', 'timers', 'dst', 'jobs', 'sleep loop'],
  },
  {
    term: 'Dark launch',
    slug: 'dark-launch',
    definition:
      'Deploying new code to production and running it on real traffic while hiding its results from users, so you learn how it behaves under load before anyone can see it.',
    note: 'Facebook Chat launched this way in 2008: the browsers of millions of users were quietly making chat requests well before the feature appeared.',
    tags: ['deploy', 'release', 'feature flag', 'shadow traffic', 'testing in production'],
    source: 'Facebook Engineering, "Facebook Chat" (2008).',
  },
  {
    term: 'Dead letter queue',
    slug: 'dead-letter-queue',
    definition:
      'A holding queue for messages that could not be processed after the allowed retries, kept aside so they do not block the rest and can be inspected or replayed later.',
    note: 'A dead letter queue nobody monitors is a bin with a nicer name.',
    tags: ['queue', 'messaging', 'retries', 'failure', 'sqs', 'kafka'],
  },
  {
    term: 'Disaster recovery',
    slug: 'disaster-recovery',
    definition:
      'The plan, and the practised ability, to bring a service back after a large loss: a region, a data centre, a database. It is specified by how long recovery may take (RTO) and how much data may be lost (RPO).',
    note: 'A disaster recovery plan that has never been run is a document about hope.',
    tags: ['dr', 'backup', 'rto', 'rpo', 'business continuity'],
    source: 'NIST SP 800-34, Contingency Planning Guide for Federal Information Systems.',
  },
  {
    term: 'DNS propagation',
    slug: 'dns-propagation',
    definition:
      'The time after you change a DNS record before everyone sees the new value. The name is a misnomer: nothing propagates. The old value sits in caches around the world until the TTL of each one runs out, and anyone asking fresh gets the new answer immediately.',
    note: 'Lower the TTL a day before the change and the famous forty-eight hours becomes five minutes. The forty-eight hours was only ever a long TTL.',
    tags: ['dns', 'ttl', 'cache', 'migration', 'misnomer'],
    source: 'RFC 1034 and RFC 1035 (1987) define caching by TTL.',
  },
  {
    term: 'Drift',
    slug: 'drift',
    definition:
      'The difference between what your infrastructure code says should exist and what actually exists, usually because someone changed something by hand in a console during an incident and never came back.',
    note: 'terraform plan is a drift detector that people mostly run when they are about to make it worse.',
    tags: ['iac', 'terraform', 'config', 'state', 'infrastructure as code'],
  },
  {
    term: 'Error budget',
    slug: 'error-budget',
    definition:
      'The amount of unreliability your objective allows. If the SLO is 99.9 percent over thirty days, the budget is the other 0.1 percent, about 43 minutes, to be spent on incidents, risky deploys or planned work.',
    note: 'A budget you never spend means you are shipping slower than you need to. The SRE book says so, and it is still an unpopular thing to say in a meeting.',
    tags: ['slo', 'sli', 'reliability', 'risk', 'nines'],
    source: 'Site Reliability Engineering (Google, 2016), chapters 3 and 4.',
  },
  {
    term: 'Escalation policy',
    slug: 'escalation-policy',
    definition:
      'The rule for what happens when a page is not acknowledged: who gets it next and after how many minutes, usually ending with a manager or the whole team.',
    note: 'An escalation policy is a promise that the pager keeps ringing until a human answers, which is also why people sleep with it face down.',
    tags: ['on-call', 'paging', 'alerting', 'pagerduty', 'opsgenie'],
  },
  {
    term: 'Eventual consistency',
    slug: 'eventual-consistency',
    definition:
      'A promise that if writes stop, all copies of the data will come to agree, given enough time. In the meantime a read might return an older value than the one you just wrote.',
    note: 'Eventually is not a duration. Werner Vogels gave the model its name in 2008, and people have been asking how long ever since.',
    tags: ['consistency', 'replication', 'distributed systems', 'database', 'dynamo'],
    source: 'Werner Vogels, "Eventually Consistent", ACM Queue (2008).',
  },
  {
    term: 'Exponential backoff',
    slug: 'exponential-backoff',
    definition:
      'Waiting longer between each retry, typically doubling: one second, then two, four, eight, up to a cap, so a struggling service gets room to recover instead of a steady hammering.',
    note: 'Backoff without jitter makes every client retry at the same instant. The AWS post that explains why is still the one to send.',
    tags: ['retry', 'jitter', 'resilience', 'rate limiting', 'overload'],
    source: 'Marc Brooker, "Exponential Backoff And Jitter", AWS Architecture Blog (2015).',
  },
  {
    term: 'Failback',
    slug: 'failback',
    definition:
      'Moving service back to the original primary after a failover, once it has been repaired. It often requires reversing the direction of data replication first.',
    note: 'Failover gets rehearsed because it has to be. Failback gets done once, on a Sunday, by the person who wrote the runbook.',
    tags: ['dr', 'failover', 'primary', 'recovery', 'ha'],
  },
  {
    term: 'Failover',
    slug: 'failover',
    definition:
      'Switching service from a failed primary to a standby, automatically or by hand. How long it took and whether anything was lost in the switch are the two numbers people ask about afterward.',
    note: 'The failover that works is the one that has been run on purpose recently.',
    tags: ['dr', 'ha', 'standby', 'replica', 'high availability'],
  },
  {
    term: 'Feature flag',
    slug: 'feature-flag',
    definition:
      'A switch in the code that turns a feature on or off at runtime, for everyone or for a chosen group, without a new deploy. It separates shipping code from releasing a behaviour.',
    note: 'Flags live longer than planned. Every codebase has some number of flags that nobody dares delete and nobody remembers the default of.',
    tags: ['deploy', 'release', 'toggle', 'launchdarkly', 'rollout'],
    source: 'Pete Hodgson, "Feature Toggles (aka Feature Flags)", martinfowler.com (2017).',
  },
  {
    term: 'Five whys',
    slug: 'five-whys',
    definition:
      'Asking why a failure happened, then why that happened, and so on, roughly five times, until you reach something you can change. It comes from the Toyota Production System.',
    note: 'Five is not a rule, and a chain of whys tends to end at whichever person or team the asker suspected before they started.',
    tags: ['postmortem', 'root cause', 'toyota', 'analysis', 'incident'],
    source: 'Taiichi Ohno, Toyota Production System (1978); the critique is John Allspaw, "The Infinite Hows" (2014).',
  },
  {
    term: 'Flapping',
    slug: 'flapping',
    definition:
      'A check or alert that changes state rapidly, OK then failing then OK, so it pages repeatedly for what is really one marginal condition.',
    note: 'Nagios looked at the last 21 results to decide a service was flapping and then stopped notifying. Newer tools reinvented this and called it something else.',
    tags: ['alerting', 'monitoring', 'nagios', 'noise', 'hysteresis'],
    source: 'Nagios Core documentation, "Detection and Handling of State Flapping".',
  },
  {
    term: 'Game day',
    slug: 'game-day',
    definition:
      'A scheduled exercise where a team deliberately breaks something, or pretends to, and practises the response: who gets paged, which runbook, how long recovery takes.',
    note: 'Amazon ran these under Jesse Robbins, whose job title was Master of Disaster. The Google version, DiRT, has been pulling the plug on real systems since 2006.',
    tags: ['chaos engineering', 'dr', 'practice', 'drill', 'resilience'],
    source: 'Robbins, Krishnan, Allspaw and Limoncelli, "Resilience Engineering: Learning to Embrace Failure", ACM Queue (2012).',
  },
  {
    term: 'GitOps',
    slug: 'gitops',
    definition:
      'Operating infrastructure by keeping its desired state in Git and having an agent in the cluster continuously pull and apply it, so a merge is the deploy and the repository is the audit log.',
    note: 'Weaveworks coined it in 2017. The principles fit on an index card: declarative, versioned, pulled automatically, continuously reconciled.',
    tags: ['kubernetes', 'argocd', 'flux', 'deploy', 'infrastructure as code'],
    source: 'OpenGitOps principles v1.0.0 (CNCF, 2021).',
  },
  {
    term: 'Golden signals',
    slug: 'golden-signals',
    definition:
      'The four things to measure for any user-facing service: latency, traffic, errors and saturation. If you can only watch four things, watch these.',
    note: 'Saturation is the one that gets dropped from the dashboard, and it is the one that predicts the other three.',
    tags: ['monitoring', 'metrics', 'latency', 'errors', 'saturation', 'traffic'],
    source: 'Site Reliability Engineering, chapter 6, "Monitoring Distributed Systems".',
  },
  {
    term: 'Graceful shutdown',
    slug: 'graceful-shutdown',
    definition:
      'Stopping a process in order: stop taking new work, finish the requests in hand, close connections, then exit. The alternative is being cut off in the middle of a request.',
    note: 'Kubernetes sends SIGTERM, waits 30 seconds by default, then sends SIGKILL. The whole art is in what your code does during those 30 seconds.',
    tags: ['kubernetes', 'sigterm', 'deploy', 'lifecycle', 'drain'],
    source: 'Kubernetes documentation, pod lifecycle, terminationGracePeriodSeconds.',
  },
  {
    term: 'Head of line blocking',
    slug: 'head-of-line-blocking',
    definition:
      'When the first item in a queue is stuck, everything behind it waits even though it could have been handled. It happens in network protocols, message queues and the checkout line at the supermarket.',
    note: 'HTTP/2 fixed it at the request level and left it at the TCP level. HTTP/3 moved to QUIC largely to fix it there too.',
    tags: ['network', 'http', 'queue', 'tcp', 'quic', 'latency'],
    source: 'RFC 9000, QUIC: A UDP-Based Multiplexed and Secure Transport (2021).',
  },
  {
    term: 'Health check',
    slug: 'health-check',
    definition:
      'A small endpoint or probe that answers whether a process is alive and whether it is ready for traffic. Kubernetes separates the two: a failed liveness probe restarts you, a failed readiness probe just stops sending you requests.',
    note: 'A health check that returns OK without checking anything is the most common health check.',
    tags: ['kubernetes', 'liveness', 'readiness', 'probe', 'load balancer'],
    source: 'Kubernetes documentation on liveness, readiness and startup probes.',
  },
  {
    term: 'Hot shard',
    slug: 'hot-shard',
    definition:
      'When data is split across many shards or partitions but one of them receives far more than its share, because the keys are uneven: a celebrity account, a popular product, anything keyed by today’s date. Also hot partition.',
    note: 'Partitioning by date puts every write of the day on one partition. It is a hot partition by design, and the design always seemed reasonable at the time.',
    tags: ['database', 'partition', 'sharding', 'skew', 'hot partition', 'dynamodb'],
  },
  {
    term: 'Hotfix',
    slug: 'hotfix',
    definition:
      'A small change pushed straight to production to stop an active problem, outside the usual release train, with the proper fix to follow.',
    note: 'The proper fix follows the way a thank-you note follows the gift.',
    tags: ['deploy', 'incident', 'patch', 'release'],
  },
  {
    term: 'Hyrum’s law',
    slug: 'hyrums-law',
    definition:
      'With enough users of an interface, every observable behaviour will be depended on by somebody, whatever the documentation promises. Change the order of a list that was never sorted and someone’s report breaks.',
    note: 'Hyrum Wright, at Google, said it out loud after enough years of trying to change things. xkcd 1172 drew the same point: a user whose Emacs setup depended on the CPU overheating when the spacebar was held.',
    tags: ['api', 'compatibility', 'contract', 'breaking change'],
    source: 'hyrumslaw.com; Software Engineering at Google (2020), chapter 1; xkcd 1172, "Workflow".',
  },
  {
    term: 'Idempotent',
    slug: 'idempotent',
    definition:
      'An operation that has the same effect whether you do it once or many times. Setting a value is idempotent; adding one to it is not. Idempotent operations are safe to retry.',
    note: 'Payment APIs ask for an idempotency key so that a retried request charges the card once. The retries are coming either way.',
    tags: ['retry', 'http', 'api', 'idempotency key', 'put', 'safety'],
    source: 'RFC 9110, HTTP Semantics, section 9.2.2 (2022).',
  },
  {
    term: 'Immutable infrastructure',
    slug: 'immutable-infrastructure',
    definition:
      'Never changing a running server. To update anything, build a new image and replace the machine, so every server is exactly what its build produced and nothing has accumulated.',
    note: 'Pets versus cattle, in the usual phrase. Cattle do not get SSH access.',
    tags: ['iac', 'images', 'ami', 'containers', 'pets vs cattle'],
    source: 'Chad Fowler, "Trash Your Servers and Burn Your Code" (2013).',
  },
  {
    term: 'Incident commander',
    slug: 'incident-commander',
    definition:
      'The one person who runs an incident response: setting priorities, assigning work, keeping the record and the communications moving, and explicitly not fixing anything themselves.',
    note: 'Borrowed from firefighting through the Incident Command System of FEMA. The commander who starts debugging has stopped commanding.',
    tags: ['incident', 'roles', 'ic', 'response', 'coordination'],
    source: 'Site Reliability Engineering, chapter 14, "Managing Incidents".',
  },
  {
    term: 'Infrastructure as code',
    slug: 'infrastructure-as-code',
    definition:
      'Describing servers, networks and permissions in files kept in version control and applied by a tool, instead of clicking through a console, so environments can be reviewed, reproduced and diffed.',
    note: 'The code is the easy part. The hard part is the thing somebody still changed by hand.',
    tags: ['iac', 'terraform', 'cloudformation', 'pulumi', 'drift'],
    source: 'Kief Morris, Infrastructure as Code (2016).',
  },
  {
    term: 'Jitter',
    slug: 'jitter',
    definition:
      'A small random amount added to a timer so that many clients do not act in the same instant: retries, cache expiries, scheduled jobs. In networking the word means variation in packet delay instead.',
    note: 'Twenty thousand devices that all check for updates at 03:00:00 are a thundering herd. Twenty thousand that check between 03:00 and 03:30 are traffic.',
    tags: ['retry', 'backoff', 'thundering herd', 'network', 'randomness'],
    source: 'Marc Brooker (2015) for backoff jitter; RFC 3393 for packet delay variation.',
  },
  {
    term: 'Keep-alive',
    slug: 'keep-alive',
    definition:
      'Two different things with one name. HTTP keep-alive reuses one connection for many requests instead of opening a new one each time. TCP keepalive sends a probe on an idle connection to check that the other side is still there.',
    note: 'The default TCP keepalive interval is two hours, a number from RFC 1122 in 1989 that most load balancers will time out long before.',
    tags: ['http', 'tcp', 'connection', 'timeout', 'persistent connection'],
    source: 'RFC 9112, section 9.3, persistent connections; RFC 1122, section 4.2.3.6, TCP keepalives.',
  },
  {
    term: 'Kill switch',
    slug: 'kill-switch',
    definition:
      'A flag or control that turns a feature, an integration or a whole subsystem off immediately, prepared in advance so that the first incident response is a toggle rather than a deploy.',
    note: 'A kill switch that has never been pulled in staging is a label on a wall.',
    tags: ['feature flag', 'incident', 'rollback', 'safety'],
  },
  {
    term: 'Leader election',
    slug: 'leader-election',
    definition:
      'How a group of nodes agrees on which one is in charge, so that exactly one takes writes or runs a job, and how they pick another when it goes away.',
    note: 'Two leaders is split brain. Zero leaders is an outage. Most of the engineering lives in the few seconds between them.',
    tags: ['consensus', 'raft', 'etcd', 'zookeeper', 'cluster', 'primary'],
    source: 'Raft (Ongaro and Ousterhout, 2014) describes the mechanism most tools now use.',
  },
  {
    term: 'Least privilege',
    slug: 'least-privilege',
    definition:
      'Giving each person, process or service only the permissions it needs for its job and nothing more, so that a compromise or a mistake can do only limited damage.',
    note: 'Saltzer and Schroeder wrote it down in 1975. The IAM policy with a star in it was written last Tuesday.',
    tags: ['security', 'iam', 'permissions', 'access', 'principle'],
    source: 'Saltzer and Schroeder, "The Protection of Information in Computer Systems" (1975).',
  },
  {
    term: 'Load shedding',
    slug: 'load-shedding',
    definition:
      'Deliberately rejecting some requests when a service is overloaded, so the ones you do accept succeed quickly instead of everything timing out together.',
    note: 'Serving 80 percent of users well beats serving all of them nothing. The other 20 percent rarely see it that way, which is what the 503 and the Retry-After header are for.',
    tags: ['overload', 'capacity', '503', 'brownout', 'cascading failure'],
    source: 'Site Reliability Engineering, chapter 21, "Handling Overload".',
  },
  {
    term: 'MTBF',
    slug: 'mtbf',
    definition:
      'Mean time between failures: the average time a system runs before it fails again. Combined with how long repairs take, it gives availability: MTBF divided by MTBF plus MTTR.',
    note: 'A hardware number borrowed by software, where failures are rarely independent and rarely random.',
    tags: ['metrics', 'reliability', 'availability', 'mean time between failures'],
  },
  {
    term: 'MTTD',
    slug: 'mttd',
    definition:
      'Mean time to detect: the average time between a failure starting and anyone, human or alert, noticing it. It is the part of an outage nobody was watching.',
    note: 'The outage usually began well before the first page. Customers found it; the pager found out.',
    tags: ['metrics', 'monitoring', 'incident', 'mean time to detect'],
  },
  {
    term: 'MTTR',
    slug: 'mttr',
    definition:
      'Mean time to recovery (or repair, respond or resolve, depending who is talking): the average time from a failure to service restored.',
    note: 'Four meanings for one acronym makes it a poor number to compare between teams, and incident durations are so spread out that the mean describes almost none of them, as the VOID report found.',
    tags: ['metrics', 'incident', 'recovery', 'mean time to recovery'],
    source: 'Courtney Nash, The VOID Report (Verica, 2021).',
  },
  {
    term: 'Multi-AZ',
    slug: 'multi-az',
    definition:
      'Running across more than one availability zone: separate data centres within one cloud region, with their own power, cooling and network, close enough for fast replication and far enough that one flood or fire should not take two.',
    note: 'AWS says its zones are many kilometres apart and all within about 100 km of each other. Close enough to share a storm.',
    tags: ['aws', 'availability zone', 'redundancy', 'region', 'ha'],
    source: 'AWS Global Infrastructure documentation on regions and availability zones.',
  },
  {
    term: 'Multi-region',
    slug: 'multi-region',
    definition:
      'Running in more than one geographic region, hundreds or thousands of kilometres apart, so that a regional outage leaves another copy serving. The distance makes keeping data in sync the central problem.',
    note: 'Everyone wants multi-region until the first meeting about where the writes go.',
    tags: ['dr', 'geography', 'replication', 'latency', 'aws'],
  },
  {
    term: 'Murphy’s law',
    slug: 'murphys-law',
    definition:
      'Anything that can go wrong will go wrong. In operations the corollary is about timing: it goes wrong on a Friday at 16:55, just after the deploy, once everyone has left.',
    note: 'Named for Edward Murphy, an engineer on 1949 rocket sled tests. The Friday deploy version is folklore, and the counterargument is that if a Friday deploy frightens you, the problem is the deploy.',
    tags: ['friday', 'deploy', 'folklore', 'risk'],
    source: 'Charity Majors, "Friday Deploy Freezes Are Exactly Like Murdering Puppies" (2019).',
  },
  {
    term: 'NAT',
    slug: 'nat',
    definition:
      'Network address translation: a router rewriting addresses so that many devices with private addresses share one public one. Your home network does it; so do most cloud subnets.',
    note: 'It was a stopgap for running out of IPv4 addresses in the 1990s, and the stopgap is now older than many of the people maintaining it.',
    tags: ['network', 'ip', 'ipv4', 'router', 'private addresses', 'nat gateway'],
    source: 'RFC 3022, Traditional IP Network Address Translator (2001); RFC 1918 for the private ranges.',
  },
  {
    term: 'Noisy neighbour',
    slug: 'noisy-neighbour',
    definition:
      'Another tenant on the same physical hardware using so much CPU, disk or network that your workload slows down, through no fault of your own and with nothing in your logs to show it.',
    note: 'The cloud version of the upstairs flat. Dedicated instances are the cost of a detached house.',
    tags: ['cloud', 'multi-tenant', 'performance', 'virtualization', 'noisy neighbor'],
  },
  {
    term: 'Observability',
    slug: 'observability',
    definition:
      'How well you can understand what a system is doing from what it emits, including answering questions nobody thought to ask in advance. Monitoring tells you something is wrong; observability lets you work out what.',
    note: 'The word comes from control theory, where Kálmán defined it in 1960. Vendors found it around 2017.',
    tags: ['monitoring', 'telemetry', 'logs', 'metrics', 'traces', 'o11y'],
    source: 'Rudolf Kálmán, "On the general theory of control systems" (1960); Twitter Engineering, "Observability at Twitter" (2013).',
  },
  {
    term: 'On-call rota',
    slug: 'on-call-rota',
    definition:
      'The schedule saying who carries the pager when, so that someone is always reachable and nobody is reachable always.',
    note: 'The published Google rule of thumb: at least eight people on a rota, and no more than two incidents per twelve-hour shift, or the people start to break before the systems do.',
    tags: ['on-call', 'schedule', 'paging', 'rotation', 'shift'],
    source: 'Site Reliability Engineering, chapter 11, "Being On-Call".',
  },
  {
    term: 'OOM killed',
    slug: 'oom-killed',
    definition:
      'When a machine or container runs out of memory, Linux picks a process and kills it outright. In a container the limit is the cgroup’s, and the process exits with code 137.',
    note: '137 is 128 plus 9, and 9 is SIGKILL. That number in a pod status is the kernel telling you it chose your process, and it did not ask.',
    tags: ['linux', 'memory', 'kubernetes', 'oom killer', '137', 'cgroup'],
    source: 'Linux kernel documentation on the OOM killer; Kubernetes documentation on resource limits.',
  },
  {
    term: 'p50, p95, p99',
    slug: 'p50-p95-p99',
    definition:
      'Percentiles of a measurement, usually latency. The p95 is the value that 95 percent of requests came in under, so one request in twenty was slower than it. The p50 is the median.',
    note: 'A page that makes fifty requests, each with a one percent chance of being slow, is slow for about forty percent of visitors. Averages do not see this.',
    tags: ['latency', 'percentile', 'metrics', 'median', 'tail latency', 'histogram'],
    source: 'Dean and Barroso, "The Tail at Scale", Communications of the ACM (2013).',
  },
  {
    term: 'Paging',
    slug: 'paging',
    definition:
      'Sending an alert that must reach a human now, whatever the hour, by phone call, push or SMS, as opposed to a ticket or an email for the morning.',
    note: 'The device went out of fashion around the turn of the century. The verb stayed, and so did the feeling.',
    tags: ['alerting', 'on-call', 'incident', 'pager', 'pagerduty'],
  },
  {
    term: 'Playbook',
    slug: 'playbook',
    definition:
      'A collection of plays for a category of situation, each describing what to check and what to try, written for cases that need judgment rather than a fixed sequence. Google uses the word for the document behind an alert.',
    note: 'Google says playbook, almost everyone else says runbook, and both mean the document that is slightly out of date.',
    tags: ['documentation', 'on-call', 'runbook', 'procedure', 'incident'],
    source: 'Site Reliability Engineering, chapter 6, on linking every alert to a playbook.',
  },
  {
    term: 'Postmortem',
    slug: 'postmortem',
    definition:
      'A written account of an incident, produced afterward: what happened, as a timeline, what the impact was, what contributed, and what will be done about it. Also called an incident review or retrospective.',
    note: 'The timeline is the valuable part. The action items are the part that gets scheduled and then re-scheduled.',
    tags: ['incident', 'review', 'retrospective', 'blameless', 'learning'],
    source: 'Site Reliability Engineering, chapter 15, "Postmortem Culture: Learning from Failure".',
  },
  {
    term: 'Quorum',
    slug: 'quorum',
    definition:
      'The minimum number of nodes that must agree before a decision counts, usually a majority: two of three, three of five. It is what stops both halves of a split cluster from making decisions.',
    note: 'Two is the worst cluster size. It has all the coordination cost and none of the fault tolerance, since losing either node loses the majority.',
    tags: ['consensus', 'cluster', 'majority', 'split brain', 'etcd', 'voting'],
  },
  {
    term: 'Rate limiting',
    slug: 'rate-limiting',
    definition:
      'Capping how many requests a client may make in a window, and rejecting the excess, so that one heavy user or a bug in a loop cannot consume the service for everyone else.',
    note: 'The polite response is HTTP 429 with a Retry-After header. The common response is 429 with nothing, and a support ticket.',
    tags: ['throttling', '429', 'api', 'token bucket', 'overload'],
    source: 'RFC 6585 (2012) defines 429 Too Many Requests.',
  },
  {
    term: 'RED method',
    slug: 'red-method',
    definition:
      'Three metrics for every service: rate (requests per second), errors (how many failed), duration (how long they took). A checklist for what belongs on a service dashboard.',
    note: 'The point Tom Wilkie made was that if you only instrument three things per service, these are the three. Most dashboards have forty.',
    tags: ['monitoring', 'metrics', 'dashboard', 'rate', 'errors', 'duration', 'use method'],
    source: 'Tom Wilkie, "The RED Method" (2015).',
  },
  {
    term: 'Replication lag',
    slug: 'replication-lag',
    definition:
      'How far behind a replica is from the primary it copies. Reads from a lagging replica return the past, which is fine for a report and surprising for a user who just pressed save.',
    note: 'Read your own writes is the feature every application assumes and no replica promises.',
    tags: ['database', 'replica', 'consistency', 'eventual consistency', 'read replica'],
  },
  {
    term: 'Retry storm',
    slug: 'retry-storm',
    definition:
      'When a service slows down and its callers all retry, and their callers retry, so that the load on the struggling service multiplies just when it can least take it.',
    note: 'Three layers each trying three times means twenty-seven attempts at the bottom for one at the top. Retry budgets exist because somebody did this arithmetic too late.',
    tags: ['retry', 'cascading failure', 'overload', 'backoff', 'amplification'],
    source: 'Site Reliability Engineering, chapter 22, "Addressing Cascading Failures".',
  },
  {
    term: 'Roll forward',
    slug: 'roll-forward',
    definition:
      'Fixing a bad release by shipping a corrected version on top of it instead of reverting, because the revert is slower, the database has already changed shape, or the fix is one line.',
    note: 'Rolling forward is the right call surprisingly often, and the confident call slightly more often than that.',
    tags: ['deploy', 'release', 'rollback', 'incident', 'fix forward'],
  },
  {
    term: 'Rollback',
    slug: 'rollback',
    definition:
      'Returning to the previous known-good version of the software after a bad release. Fast if the old artifact is still there and the data still fits it; slow or impossible if a migration has run.',
    note: 'A rollback is a deploy. It can fail in all the ways a deploy can, plus one: the schema moved on without it.',
    tags: ['deploy', 'release', 'revert', 'incident', 'migration'],
  },
  {
    term: 'Rolling deploy',
    slug: 'rolling-deploy',
    definition:
      'Replacing instances a few at a time with the new version, so the service never goes fully down and a problem shows up on the first batch rather than everywhere.',
    note: 'For a while, two versions are serving at once. Code that assumes otherwise finds out during the roll.',
    tags: ['deploy', 'release', 'kubernetes', 'rolling update'],
  },
  {
    term: 'Root cause',
    slug: 'root-cause',
    definition:
      'The single underlying reason an incident happened, in the traditional telling. In practice complex failures need several things to go wrong at once, so the more honest phrase is contributing factors: each necessary, none sufficient on its own.',
    note: 'Richard Cook put it plainly in 1998: attributing an accident to a root cause is fundamentally wrong, because the root cause is wherever the investigator stopped.',
    tags: ['postmortem', 'contributing factors', 'analysis', 'incident', 'five whys', 'rca'],
    source: 'Richard I. Cook, "How Complex Systems Fail" (1998), point 7.',
  },
  {
    term: 'RPO',
    slug: 'rpo',
    definition:
      'Recovery point objective: the most data, measured in time, that you are prepared to lose in a disaster. An RPO of one hour means your backups or replication must never be more than an hour behind.',
    note: 'An RPO of one hour with nightly backups is a wish, and the gap is found at the one moment it can no longer be fixed.',
    tags: ['dr', 'backup', 'replication', 'objective', 'recovery point objective'],
  },
  {
    term: 'RTO',
    slug: 'rto',
    definition:
      'Recovery time objective: how long a service may be down after a disaster before the business considers the plan to have failed. It sets how much standby capacity you have to pay for.',
    note: 'The RTO is agreed in a meeting. The actual recovery time is discovered in a game day or, failing that, a disaster.',
    tags: ['dr', 'downtime', 'objective', 'recovery time objective'],
  },
  {
    term: 'Runbook',
    slug: 'runbook',
    definition:
      'A step-by-step procedure for a known situation: this alert fired, do these things in this order, here is how to tell it worked. Written so that the person at 3 am does not have to think.',
    note: 'A runbook is correct on the day it is written and for some time after. The runbook link in the alert points at the previous architecture.',
    tags: ['documentation', 'on-call', 'procedure', 'playbook', 'incident'],
  },
  {
    term: 'Secret rotation',
    slug: 'secret-rotation',
    definition:
      'Changing passwords, keys and tokens on a schedule, and whenever they may have leaked, in a way that does not break the services using them. The test is whether you can do it on a Tuesday afternoon without an incident.',
    note: 'The secret that has not been rotated since 2019 is the one that lives in four places nobody knows about.',
    tags: ['security', 'credentials', 'keys', 'iam', 'vault', 'tokens'],
  },
  {
    term: 'Severity levels',
    slug: 'severity-levels',
    definition:
      'A scale for how bad an incident is, usually sev1 to sev4 or sev5 with the lowest number worst, each with its own response: who is paged, how often to update, whether leadership joins.',
    note: 'The first argument in every incident is about the number.',
    tags: ['incident', 'priority', 'process', 'sev1', 'triage'],
  },
  {
    term: 'SIGTERM vs SIGKILL',
    slug: 'sigterm-vs-sigkill',
    definition:
      'Two signals for stopping a process. SIGTERM (15) is a request: the process can catch it, finish up and exit. SIGKILL (9) is not: the kernel ends the process at once and nothing it was doing gets finished.',
    note: 'kill -9 is not a fix. It is an agreement to find out later what the process was in the middle of.',
    tags: ['linux', 'signals', 'process', 'kill', 'graceful shutdown', 'unix'],
    source: 'signal(7) in the Linux manual pages; POSIX.1.',
  },
  {
    term: 'Single point of failure',
    slug: 'single-point-of-failure',
    definition:
      'One component that, if it fails, takes the whole service down because nothing else can do its job. Often the load balancer in front of all the redundancy, or the one person who knows the password.',
    note: 'Redundancy tends to get added everywhere except the thing that distributes work to the redundant things.',
    tags: ['spof', 'redundancy', 'risk', 'architecture', 'availability'],
  },
  {
    term: 'SLA',
    slug: 'sla',
    definition:
      'Service level agreement: a contract with customers that promises a level of service and says what happens when it is missed, usually a credit. It is normally looser than the internal SLO, so that the alarm goes off before the money does.',
    note: 'The SLA is written by lawyers and sales. The SLO is written by whoever has to meet it.',
    tags: ['slo', 'sli', 'contract', 'uptime', 'credits', 'service level agreement'],
    source: 'Site Reliability Engineering, chapter 4, "Service Level Objectives".',
  },
  {
    term: 'SLI',
    slug: 'sli',
    definition:
      'Service level indicator: a measurement of how well the service is doing from the point of view of the user. The fraction of requests that succeeded, the fraction served under 300 ms, the fraction of minutes it was up.',
    note: 'An SLI is a ratio of good events to all events. If you cannot say which events were good, you have a metric, not an SLI.',
    tags: ['slo', 'sla', 'metrics', 'reliability', 'service level indicator'],
    source: 'Site Reliability Engineering, chapter 4; The Site Reliability Workbook, chapter 2.',
  },
  {
    term: 'SLO',
    slug: 'slo',
    definition:
      'Service level objective: the target you set for an SLI over a window, such as 99.9 percent of requests succeeding over thirty days. Everything the target allows to fail is the error budget.',
    note: 'The SLO is not 100 percent, because 100 percent is the wrong target for anything that is not a pacemaker, and it costs more than anyone will pay.',
    tags: ['sli', 'sla', 'error budget', 'reliability', 'nines', 'service level objective'],
    source: 'Site Reliability Engineering, chapter 4, "Service Level Objectives".',
  },
  {
    term: 'Span',
    slug: 'span',
    definition:
      'One timed operation within a trace: a name, a start, a duration, and a pointer to the parent span that caused it. A trace is a tree of spans.',
    note: 'The span everyone is looking for is the one with no children and a very long bar.',
    tags: ['tracing', 'observability', 'opentelemetry', 'latency', 'trace'],
    source: 'Sigelman et al., "Dapper" (Google, 2010); W3C Trace Context (2020).',
  },
  {
    term: 'Split brain',
    slug: 'split-brain',
    definition:
      'When a cluster is cut in two and each half, unable to see the other, concludes that it is in charge and carries on accepting writes. Once the network heals there are two truths and no good way to merge them.',
    note: 'The cure has a name, STONITH: shoot the other node in the head. Make sure the other side is dead before you take over.',
    tags: ['cluster', 'partition', 'quorum', 'ha', 'fencing', 'stonith'],
  },
  {
    term: 'Status page',
    slug: 'status-page',
    definition:
      'A public page, hosted somewhere other than your own infrastructure, where you tell customers what is broken and when you last looked. Good ones post an update during an incident every half hour whether or not there is news.',
    note: 'The first update is written by someone who knows almost nothing yet, which is why it always says investigating.',
    tags: ['incident', 'communication', 'customers', 'statuspage', 'uptime'],
  },
  {
    term: 'Structured logging',
    slug: 'structured-logging',
    definition:
      'Writing log lines as fields and values, usually JSON, rather than as sentences, so that a tool can filter on request ID or status code instead of a person guessing a grep pattern.',
    note: 'The sentence version is friendlier to read right up until there are ten million of them.',
    tags: ['logs', 'json', 'observability', 'telemetry', 'logging'],
  },
  {
    term: 'Tail latency',
    slug: 'tail-latency',
    definition:
      'The slow end of the latency distribution: the p99 and beyond. It matters more than the average because a page fans out into many requests and waits for the slowest one.',
    note: 'Call a hundred servers whose p99 is one second and 63 percent of your pages wait a second. The paper that did the arithmetic is from 2013 and still the one to read.',
    tags: ['latency', 'percentile', 'p99', 'performance', 'fan out'],
    source: 'Dean and Barroso, "The Tail at Scale" (2013).',
  },
  {
    term: 'Telemetry',
    slug: 'telemetry',
    definition:
      'The data a system sends out about itself: metrics, logs and traces. The word means measuring at a distance, which is still exactly what it is.',
    note: 'OpenTelemetry exists because every vendor had its own agent and nobody wanted to install five.',
    tags: ['observability', 'metrics', 'logs', 'traces', 'opentelemetry', 'otel'],
    source: 'OpenTelemetry (CNCF, formed in 2019 from OpenTracing and OpenCensus).',
  },
  {
    term: 'The 3 am test',
    slug: 'the-3-am-test',
    definition:
      'A test for an alert: would you be glad to be woken at 3 am for this, and could you do something useful about it half asleep? If not, it should be a ticket for the morning, or nothing.',
    note: 'Rob Ewaschuk wrote the version everyone quotes in a Google internal document in 2013. The alerts that fail the test are usually the ones added right after a postmortem.',
    tags: ['alerting', 'on-call', 'paging', 'actionable', '3am'],
    source: 'Rob Ewaschuk, "My Philosophy on Alerting" (2013), reproduced in Site Reliability Engineering, chapter 6.',
  },
  {
    term: 'Thundering herd',
    slug: 'thundering-herd',
    definition:
      'Many waiting processes or clients all waking for the same event at the same moment, when only one can be served, so the rest burn effort and retry together. Every device reconnecting the second the network returns is the everyday case.',
    note: 'The kernel version, every worker waking for one incoming connection, was bad enough that Linux grew a flag for it in 2016. The application version is still fixed one outage at a time.',
    tags: ['overload', 'retry', 'cache stampede', 'jitter', 'reconnect', 'wakeup'],
    source: 'Linux EPOLLEXCLUSIVE (kernel 4.5, 2016); the term itself is older Unix folklore.',
  },
  {
    term: 'Toil',
    slug: 'toil',
    definition:
      'Operational work that is manual, repetitive, automatable, interrupt-driven and leaves no lasting value: restarting the thing, approving the thing, resizing the thing. The SRE book caps it at half of an engineer’s time.',
    note: 'Toil grows with the service. Engineering effort does not have to, which is the whole argument.',
    tags: ['sre', 'automation', 'ops', 'manual work', 'interrupts'],
    source: 'Site Reliability Engineering, chapter 5, "Eliminating Toil".',
  },
  {
    term: 'Tracing',
    slug: 'tracing',
    definition:
      'Following one request as it passes through many services, recording where the time went in each, so that a slow page can be blamed on the right hop. Each hop is a span; the whole path is a trace.',
    note: 'Google published Dapper in 2010 and everyone built their own. A decade later they agreed on one header format.',
    tags: ['observability', 'span', 'opentelemetry', 'jaeger', 'zipkin', 'distributed tracing'],
    source: 'Sigelman et al., "Dapper, a Large-Scale Distributed Systems Tracing Infrastructure" (2010); W3C Trace Context.',
  },
  {
    term: 'TTL',
    slug: 'ttl',
    definition:
      'Time to live. On a DNS record, the number of seconds a resolver may cache it before asking again. On an IP packet, a counter each router decrements so that a routing loop ends when it hits zero; that one has nothing to do with time.',
    note: 'Set to 300 before a migration, 86400 the rest of the time, and forgotten in whichever state the last incident left it.',
    tags: ['dns', 'cache', 'ip', 'expiry', 'time to live', 'hop limit'],
    source: 'RFC 1035 (DNS); RFC 791 (IP).',
  },
  {
    term: 'USE method',
    slug: 'use-method',
    definition:
      'Three questions for every resource (CPU, memory, disk, network): utilization (how busy is it), saturation (how much is queued for it), errors. A checklist for finding a bottleneck fast.',
    note: 'RED is for the service and USE is for the box underneath it. One looks out, one looks in.',
    tags: ['monitoring', 'performance', 'utilization', 'saturation', 'errors', 'red method'],
    source: 'Brendan Gregg, "The USE Method" (2012).',
  },
  {
    term: 'War room',
    slug: 'war-room',
    definition:
      'The room, call or channel where everyone responding to an incident gathers, so there is one place for the facts and one record of what was tried.',
    note: 'It is a chat channel now. It is still called the room, and someone still has to ask who is driving.',
    tags: ['incident', 'communication', 'bridge', 'channel', 'response'],
  },
  {
    term: 'Warm standby',
    slug: 'warm-standby',
    definition:
      'A scaled-down copy of production running in another region, with data replicating to it, that can be scaled up and switched to in minutes. Cheaper than active active, faster than restoring from backup.',
    note: 'AWS ranks the options as backup and restore, pilot light, warm standby, active active. Each is faster to recover and more expensive to keep than the one before.',
    tags: ['dr', 'standby', 'failover', 'pilot light', 'aws'],
    source: 'AWS, "Disaster Recovery of Workloads on AWS: Recovery in the Cloud".',
  },
  {
    term: 'Yak shaving',
    slug: 'yak-shaving',
    definition:
      'The chain of small, unrelated tasks you have to finish before you can do the thing you set out to do. You wanted to fix a typo; you are now upgrading the Docker version on the CI runner.',
    note: 'Coined at the MIT AI Lab in the 1990s, after a Ren and Stimpy episode. The yak is never the point and always the afternoon.',
    tags: ['productivity', 'distraction', 'dependencies', 'jargon'],
    source: 'The Jargon File entry for yak shaving, which credits Carlin Vieri.',
  },
  {
    term: 'Zero trust',
    slug: 'zero-trust',
    definition:
      'A security model where being on the internal network earns you nothing. Every request is authenticated and authorized on its own merits, based on who is asking and from what device.',
    note: 'The old model was a hard shell around a soft centre. Zero trust is the observation that the attacker is already inside, so there is no centre.',
    tags: ['security', 'network', 'identity', 'beyondcorp', 'vpn', 'access'],
    source: 'John Kindervag, Forrester (2010); Google, the BeyondCorp papers (2014); NIST SP 800-207 (2020).',
  },
];
