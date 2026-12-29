// A bank of true things about computers and the internet, one a day. Every
// entry was checked against a primary source or a well documented account;
// `source` names it. The `note` is the dry tail. Add only what you can cite.

export interface Fact {
  fact: string;
  note: string;
  source: string;
  tags: string[];
}

export const FACTS: Fact[] = [
  {
    fact: 'HTTP status 418, "I’m a teapot", comes from RFC 2324, the Hyper Text Coffee Pot Control Protocol, published on 1 April 1998.',
    note: 'It is still the only status code with a fan club.',
    source: 'RFC 2324',
    tags: ['http'],
  },
  {
    fact: 'The story that 404 was named after a room at CERN is a myth. It is the fourth entry in the fourth class of codes, client errors, and nothing more.',
    note: 'The room exists in the sense that every building has a room 404.',
    source: 'W3C and CERN histories of the status codes',
    tags: ['http'],
  },
  {
    fact: 'The first web server was a NeXT computer at CERN. It carried a handwritten sticker: "This machine is a server. DO NOT POWER IT DOWN!!"',
    note: 'The first runbook, and still the most read.',
    source: 'CERN, The birth of the Web',
    tags: ['history'],
  },
  {
    fact: 'Unix time overflows a signed 32-bit integer at 03:14:07 UTC on 19 January 2038, when it reaches 2,147,483,647 seconds.',
    note: 'Set a reminder. On a 64-bit device.',
    source: 'POSIX time_t; the Year 2038 problem',
    tags: ['time'],
  },
  {
    fact: 'Nepal runs on UTC+5:45, one of only a few offsets in the world that are not on the hour or the half hour.',
    note: 'Every cron job in Kathmandu has made peace with it.',
    source: 'IANA time zone database, Asia/Kathmandu',
    tags: ['time'],
  },
  {
    fact: 'Light in optical fibre travels at roughly two thirds of its speed in vacuum, about 200,000 km per second, because glass has a refractive index of about 1.47.',
    note: 'A round trip across the Atlantic cannot be faster than about 60 ms. Your packets are not slow; physics is.',
    source: 'Refractive index of silica fibre, about 1.47',
    tags: ['network'],
  },
  {
    fact: 'The famous 500 mile email: a university mail server could not send mail further than about 500 miles, because a misconfigured timeout of about 3 milliseconds was exactly the time light needs to go that far and back.',
    note: 'The best bug reports sound impossible and are not.',
    source: 'Trey Harris, "The case of the 500-mile email" (2002)',
    tags: ['network', 'history'],
  },
  {
    fact: 'The name Kubernetes is Greek for helmsman. The abbreviation k8s counts the eight letters between the k and the s.',
    note: 'Which is the only part of Kubernetes that is simple.',
    source: 'kubernetes.io, What is Kubernetes',
    tags: ['kubernetes'],
  },
  {
    fact: 'The Kubernetes wheel has seven spokes because the project’s original codename at Google was Project Seven, after Seven of Nine from Star Trek.',
    note: 'Resistance to it was, in fact, futile.',
    source: 'Google Cloud blog, "From Google to the world: the Kubernetes origin story" (2016)',
    tags: ['kubernetes', 'history'],
  },
  {
    fact: 'Amazon S3 launched in March 2006 and EC2 followed in August 2006. The cloud, as a product people pay for by the hour, is younger than many of the servers it replaced.',
    note: 'Some of those servers are still running. Nobody knows where.',
    source: 'AWS launch announcements, 2006',
    tags: ['cloud', 'history'],
  },
  {
    fact: 'Cloudflare uses a wall of about a hundred lava lamps in its San Francisco lobby, photographed continuously, as one source of randomness for its encryption keys.',
    note: 'It is the most expensive lamp shop in the city and it has never sold a lamp.',
    source: 'Cloudflare blog, "Randomness 101: LavaRand in production"',
    tags: ['security'],
  },
  {
    fact: 'The first computer bug in the literal sense was a moth, found in a relay of the Harvard Mark II in 1947 and taped into the logbook with the note "First actual case of bug being found."',
    note: 'The logbook is in the Smithsonian. The moth did not get a postmortem.',
    source: 'Smithsonian National Museum of American History, Grace Hopper’s logbook',
    tags: ['history'],
  },
  {
    fact: 'The ping command was written by Mike Muuss in 1983 and named after the sound of sonar.',
    note: 'It remains the first thing anyone types when something is wrong, and the last thing that works.',
    source: 'Mike Muuss, "The Story of the PING Program"',
    tags: ['network', 'history'],
  },
  {
    fact: 'SSH listens on port 22 because its author, Tatu Ylonen, asked IANA for it in 1995 and it sat free between FTP on 21 and Telnet on 23.',
    note: 'Moving it to 2222 does not make you safer. It makes you harder to help.',
    source: 'Tatu Ylonen, "The story of getting SSH port 22"',
    tags: ['network', 'history'],
  },
  {
    fact: 'There are 13 root name server identities, named a through m, but they are served by well over a thousand machines around the world using anycast.',
    note: 'The thirteen is a limit from the size of one UDP packet in the 1980s. The internet keeps its old furniture.',
    source: 'root-servers.org',
    tags: ['dns'],
  },
  {
    fact: 'Linus Torvalds named git after himself, by his own account: "I’m an egotistical bastard, and I name all my projects after myself. First Linux, now git." The README offers "global information tracker" for when you are in a good mood.',
    note: 'And "goddamn idiotic truckload of sh*t" for when you are not. Also from the README.',
    source: 'git README, "GIT - the stupid content tracker"',
    tags: ['git', 'history'],
  },
  {
    fact: 'When a Linux machine runs out of memory, the kernel’s OOM killer picks a process to kill by a score that favours whoever is using the most memory, and sends it SIGKILL.',
    note: 'It does not ask. It does not warn. It is the one teammate who always meets the deadline.',
    source: 'Linux kernel documentation, mm/oom_kill.c',
    tags: ['linux'],
  },
  {
    fact: 'A process killed by a signal exits with 128 plus the signal number. 137 is 128 + 9, SIGKILL, the usual sign of an out of memory kill; 143 is 128 + 15, SIGTERM, a polite stop.',
    note: '137 in a Kubernetes pod means it ate more than its limit and the kernel was not asked twice.',
    source: 'POSIX shell exit status convention; Linux signal(7)',
    tags: ['linux', 'kubernetes'],
  },
  {
    fact: 'When you delete a Kubernetes pod, the kubelet sends SIGTERM, waits the grace period, 30 seconds by default, then sends SIGKILL.',
    note: 'Your application has thirty seconds to finish its sentence.',
    source: 'Kubernetes documentation, Pod lifecycle, termination of pods',
    tags: ['kubernetes'],
  },
  {
    fact: 'The first spam email was sent on 3 May 1978 to a few hundred ARPANET users by a marketer at DEC advertising a product demo.',
    note: 'The replies were not kind. Nothing about spam has changed since, including that.',
    source: 'Brad Templeton, "Reaction to the DEC Spam of 1978"',
    tags: ['history', 'email'],
  },
  {
    fact: 'The @ sign in email addresses was chosen by Ray Tomlinson in 1971 because it was the one key on the keyboard that could not appear in a name.',
    note: 'He later said he did not remember what the first email said, which is the correct amount of ceremony.',
    source: 'Ray Tomlinson, "The First Network Email"',
    tags: ['history', 'email'],
  },
  {
    fact: 'A TCP connection begins with a three-way handshake: SYN, SYN-ACK, ACK. That is one full round trip before a single byte of data is sent.',
    note: 'Keep-alive exists so you only pay it once per conversation instead of once per sentence.',
    source: 'RFC 9293 (TCP)',
    tags: ['network'],
  },
  {
    fact: 'TLS 1.3 completes its handshake in one round trip, down from two in TLS 1.2, and can resume a known connection with zero.',
    note: 'The web got noticeably faster in 2018 and almost nobody noticed, which is the goal.',
    source: 'RFC 8446 (TLS 1.3)',
    tags: ['network', 'security'],
  },
  {
    fact: 'HTTP/3 runs on QUIC, which runs on UDP, not TCP. QUIC folds the transport and encryption handshakes into one so a connection can start a round trip sooner.',
    note: 'UDP spent thirty years being the protocol for things that did not matter. Then it got the web.',
    source: 'RFC 9114 (HTTP/3), RFC 9000 (QUIC)',
    tags: ['network'],
  },
  {
    fact: 'Three nines of availability, 99.9%, allows about 8 hours and 46 minutes of downtime a year. Four nines allows about 52 minutes. Five nines allows about 5 minutes and 15 seconds.',
    note: 'Five nines is a number for machines. A human cannot be paged, wake up and find their laptop in five minutes.',
    source: 'Arithmetic over a 365.25 day year',
    tags: ['sre'],
  },
  {
    fact: 'The Y2K problem was real work, not a hoax: decades of software stored years as two digits, and the quiet outcome was the result of years of fixes, not proof that nothing needed fixing.',
    note: 'The best incident is the one that becomes a joke because it did not happen.',
    source: 'US Senate Special Committee on the Year 2000 Technology Problem, final report (2000)',
    tags: ['time', 'history'],
  },
  {
    fact: 'In February 2017 a large part of the internet broke for about four hours when an AWS engineer, debugging the S3 billing system in us-east-1, entered a command with a typo that removed far more servers than intended.',
    note: 'The status page could not show the outage, because the status page’s icons were stored in S3.',
    source: 'AWS, "Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region"',
    tags: ['cloud', 'incidents'],
  },
  {
    fact: 'In October 2021 Facebook, Instagram and WhatsApp vanished from the internet for about six hours after a maintenance command withdrew the BGP routes that announced their DNS servers to the world.',
    note: 'The internal tools that would have fixed it were behind the same DNS. Reportedly, so were the door badges.',
    source: 'Meta Engineering, "More details about the October 4 outage"',
    tags: ['network', 'incidents'],
  },
  {
    fact: 'In 2012 Knight Capital lost about 440 million dollars in 45 minutes after a deployment left old code running on one of eight servers, which then reused a flag that had been given a new meaning.',
    note: 'The deploy was manual. The eighth server was missed. Everything after that was arithmetic.',
    source: 'US SEC, In the Matter of Knight Capital Americas LLC (2013)',
    tags: ['incidents', 'deploys'],
  },
  {
    fact: 'NASA lost the Mars Climate Orbiter in 1999 because one team’s software produced thruster impulse in pound-force seconds and another expected newton seconds.',
    note: 'Units are a type system. Everyone finds out eventually, and some find out in orbit.',
    source: 'NASA Mars Climate Orbiter Mishap Investigation Board report (1999)',
    tags: ['incidents'],
  },
  {
    fact: 'GNU rm refuses to delete the root directory unless you add --no-preserve-root, a guard added to coreutils in 2006 after enough people had typed it by accident.',
    note: 'The flag is named so that you have to say out loud what you are about to do.',
    source: 'GNU coreutils NEWS, rm --preserve-root default (6.x, 2006)',
    tags: ['linux'],
  },
  {
    fact: 'Linux jumped from version 2.6.39 to 3.0 in 2011 for the kernel’s twentieth anniversary. Linus said the change was "nothing special", just a renumbering because the 2.6.x numbers had grown too large.',
    note: 'The most honest release note in the history of version numbers.',
    source: 'Linus Torvalds, Linux 3.0 release announcement (2011)',
    tags: ['linux', 'history'],
  },
  {
    fact: 'Loopback is not one address. The whole 127.0.0.0/8 block, more than sixteen million addresses, points back at your own machine.',
    note: '127.0.0.1 is the one everyone uses, which leaves 16,777,213 for showing off.',
    source: 'RFC 1122, section 3.2.1.3',
    tags: ['network'],
  },
  {
    fact: 'IPv4 has about 4.3 billion addresses. IPv6 has about 340 undecillion, 3.4 times ten to the 38th, enough to give every grain of sand on Earth its own internet.',
    note: 'The address space is not the problem. The migration was.',
    source: 'RFC 791 (IPv4), RFC 8200 (IPv6)',
    tags: ['network'],
  },
  {
    fact: 'The private address ranges 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16 were set aside in 1996 by RFC 1918 so that networks could number themselves without asking anyone.',
    note: 'Every company VPN picked 10.0.0.0 and now none of them can talk to each other.',
    source: 'RFC 1918',
    tags: ['network'],
  },
  {
    fact: 'The word DevOps comes from DevOpsDays, a conference Patrick Debois organised in Ghent in October 2009. The name was the hashtag.',
    note: 'It has been a job title, a team name, a culture and a tool category since, often in the same company.',
    source: 'Patrick Debois, DevOpsDays Ghent 2009',
    tags: ['history', 'sre'],
  },
  {
    fact: 'Google’s first Site Reliability Engineering team was formed in 2003 under Ben Treynor Sloss, who described SRE as "what happens when you ask a software engineer to design an operations function."',
    note: 'The job has since been asked to design everything else as well.',
    source: 'Site Reliability Engineering (O’Reilly, 2016), chapter 1',
    tags: ['sre', 'history'],
  },
  {
    fact: 'An error budget is simply one minus your availability target. At 99.9% over thirty days you may be broken for about 43 minutes; spend it and the rule is you stop shipping features until it refills.',
    note: 'It is the only budget in a company that everyone wants to leave unspent.',
    source: 'Site Reliability Engineering, chapter 3, "Embracing Risk"',
    tags: ['sre'],
  },
  {
    fact: 'Netflix built Chaos Monkey around 2011 to randomly kill production instances during business hours, so that engineers would build services that survive it, and open sourced it in 2012.',
    note: 'It is the only monkey with a job that has never been automated away.',
    source: 'Netflix Tech Blog, "The Netflix Simian Army" (2011)',
    tags: ['sre', 'history'],
  },
  {
    fact: 'Vim was first released in 1991 by Bram Moolenaar as "Vi IMitation", renamed "Vi IMproved" in 1993. He maintained it for over thirty years.',
    note: 'The Stack Overflow question "How do I exit Vim" has been viewed millions of times, which is its own kind of tribute.',
    source: 'vim.org history; Stack Overflow question 11828270',
    tags: ['tools', 'history'],
  },
  {
    fact: 'Bash is the "Bourne-again shell", a pun on Stephen Bourne’s sh from 1979. Brian Fox wrote it for the GNU project in 1989.',
    note: 'The pun is the oldest thing in your terminal that still works.',
    source: 'GNU Bash manual, introduction',
    tags: ['tools', 'history'],
  },
  {
    fact: 'A terabyte is 10 to the 12th bytes. A tebibyte is 2 to the 40th, about ten percent more. Disk makers sell terabytes; operating systems have historically counted in binary, so a 1 TB drive shows as about 931 GB.',
    note: 'The missing 69 GB is not missing. It was never there.',
    source: 'IEC 80000-13',
    tags: ['storage'],
  },
  {
    fact: 'The Unix epoch, second zero, is 00:00:00 UTC on 1 January 1970. Nothing happened then; it was a round number close to when Unix time was defined.',
    note: 'Everything before it is negative. Unix handles that better than most people.',
    source: 'POSIX.1, "Seconds Since the Epoch"',
    tags: ['time'],
  },
  {
    fact: 'Leap seconds have been added to UTC 27 times since 1972, the last on 31 December 2016, and the world’s metrology body has voted to stop adding them by 2035.',
    note: 'Every one of them broke something somewhere. The last one took down a few well known websites at midnight.',
    source: 'IERS Bulletin C; CGPM Resolution 4 (2022)',
    tags: ['time'],
  },
  {
    fact: 'The first message sent over ARPANET, on 29 October 1969, was meant to be "LOGIN". The system crashed after two letters, so the first message on the internet was "LO".',
    note: 'The first outage was two characters in.',
    source: 'UCLA, Leonard Kleinrock’s account of the first ARPANET message',
    tags: ['history', 'network'],
  },
  {
    fact: 'Base64 makes data about a third larger: every three bytes become four characters.',
    note: 'It is not encryption. It is not even hiding. It is a costume.',
    source: 'RFC 4648',
    tags: ['encoding'],
  },
  {
    fact: 'A JSON Web Token’s header and payload are only base64url encoded, not encrypted. Anyone who holds a token can read everything in it; the signature only proves who made it.',
    note: 'Do not put secrets in a JWT. People have, and the tokens are still out there.',
    source: 'RFC 7519',
    tags: ['security', 'encoding'],
  },
  {
    fact: 'The /tmp directory is usually mode 1777: writable by everyone, with the sticky bit set so that only a file’s owner can delete it.',
    note: 'The sticky bit once meant "keep this program in swap". It has had a second career.',
    source: 'Linux chmod(1) and sticky(8)',
    tags: ['linux'],
  },
  {
    fact: 'sudo was first written around 1980 at the State University of New York at Buffalo, and the "This incident will be reported" message is real: by default it logs the attempt and mails the administrator.',
    note: 'Reported to whom depends on whether anyone still reads that mailbox. Usually not.',
    source: 'sudo.ws, A Brief History of sudo; sudoers(5) mail_badpass',
    tags: ['linux', 'history'],
  },
  {
    fact: 'Docker was shown to the public in March 2013 in a five minute lightning talk at PyCon by Solomon Hykes. Kubernetes reached 1.0 in July 2015. Terraform shipped its first release in July 2014.',
    note: 'The whole modern stack is younger than the jeans some of its operators wear.',
    source: 'PyCon 2013 talk "The future of Linux Containers"; Kubernetes and Terraform release histories',
    tags: ['history', 'cloud'],
  },
  {
    fact: 'Northern Virginia, us-east-1, was AWS’s first region in 2006 and remains the one whose outages make the news, because so much of the internet still defaults to it.',
    note: 'The tutorial said us-east-1. Everyone followed the tutorial.',
    source: 'AWS, Global Infrastructure history',
    tags: ['cloud'],
  },
  {
    fact: 'HTTP/0.9, from 1991, had exactly one method, GET, no headers and no status codes. The server sent the document and closed the connection.',
    note: 'It did not need a 404 because there was nothing to say. It just hung up.',
    source: 'W3C, "The Original HTTP as defined in 1991"',
    tags: ['http', 'history'],
  },
  {
    fact: '"DNS propagation" is a misnomer. Nothing propagates. Caches around the world simply hold the old answer until its TTL expires, which is why a change can look done for you and broken for a colleague.',
    note: 'It is always DNS, because DNS is the only system that is allowed to be wrong for a while on purpose.',
    source: 'RFC 1034, section 4.3.4, caching',
    tags: ['dns'],
  },
  {
    fact: 'Cron first shipped with Version 7 Unix in 1979. The version most Linux systems run descends from Paul Vixie’s rewrite from 1987.',
    note: 'Its syntax has not changed since, which is either a design triumph or the reason this site has a cron explainer.',
    source: 'Version 7 Unix manual, cron(8); Vixie cron history',
    tags: ['tools', 'history'],
  },
  {
    fact: 'A year is a leap year if it is divisible by 4, except that century years are not, except that years divisible by 400 are. 2000 was a leap year; 1900 and 2100 are not.',
    note: 'Half of all date bugs are a programmer remembering the first rule and not the other two.',
    source: 'Gregorian calendar rules, Inter gravissimas (1582)',
    tags: ['time'],
  },
  {
    fact: 'The submarine cables that carry almost all intercontinental internet traffic add up to well over a million kilometres, enough to circle the Earth dozens of times, and are about the width of a garden hose on the deep sea floor.',
    note: 'The cloud is mostly wet.',
    source: 'TeleGeography, Submarine Cable FAQ',
    tags: ['network'],
  },
];

// The same fact for everyone on the same local day.
export function factForDay(day: number): Fact {
  return FACTS[((day % FACTS.length) + FACTS.length) % FACTS.length];
}
