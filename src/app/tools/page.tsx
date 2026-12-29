import type { Metadata } from 'next';
import type { ComponentType } from 'react';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import { SITE_URL, breadcrumb, faqPage } from '@/lib/seo';
import Cron from './Cron';
import Chmod from './Chmod';
import Cidr from './Cidr';
import Time from './Time';
import Base64 from './Base64';
import Jwt from './Jwt';
import Exit from './Exit';
import Ports from './Ports';
import Bytes from './Bytes';
import Dig from './Dig';
import Hash from './Hash';
import Backoff from './Backoff';
import { TOOLS as TOOL_META } from './tools';
import styles from './tools.module.css';

const TITLE = 'Tools: cron, chmod, CIDR, timestamps, base64, JWT, exit codes, ports, bytes, dig, hashes, backoff';
const DESCRIPTION =
  'Twelve small utilities that run in your browser: a cron expression explainer with the next run times, a chmod calculator, an IPv4 CIDR calculator, a Unix timestamp converter, UTF-8 safe base64, a JWT decoder, an exit code and signal decoder, a port lookup, a bytes converter that explains why 1 TB shows as 931 GB, a dig that asks two public resolvers over DNS over HTTPS, SHA hashes with UUID v4, UUID v7 and ULID generators, and an exponential backoff calculator with jitter. Nothing you paste leaves the page, apart from the hostname you give dig, which goes to the resolvers.';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: '/tools/' },
  openGraph: { type: 'website', title: TITLE, description: DESCRIPTION, url: '/tools/' },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Tools', url: `${SITE_URL}/tools/` },
]);

const FAQ = faqPage([
  {
    question: 'What does */5 * * * * mean in cron?',
    answer:
      'Every 5 minutes. The five fields are minute, hour, day of month, month and day of week. A star means any value, and */5 in the minute field means every minute that is a multiple of 5, so the job runs at :00, :05, :10 and so on, every hour of every day.',
  },
  {
    question: 'What does chmod 755 mean?',
    answer:
      'The owner can read, write and execute; the group and everyone else can read and execute but not write. In symbolic form it is rwxr-xr-x. Each octal digit adds read (4), write (2) and execute (1) for the owner, the group and others in turn. It is the usual mode for directories and for scripts other users need to run.',
  },
  {
    question: 'How many usable hosts are in a /24?',
    answer:
      '254. A /24 has 256 addresses; one is the network address and one is the broadcast address, which leaves 254 for hosts. A /22 has 1022 usable hosts and a /16 has 65534. The exceptions are /31, which RFC 3021 defines as a point to point link with 2 usable addresses and no broadcast, and /32, which is a single host.',
  },
  {
    question: 'Does the JWT decoder verify the signature?',
    answer:
      'No. It decodes the header and payload, which are base64url encoded JSON rather than encrypted, and reads the iat, nbf and exp claims. Verifying the signature needs the secret or public key held by the issuer, so a decoder cannot tell you whether a token is genuine. Everything runs in the browser and nothing you paste is sent anywhere.',
  },
  {
    question: 'What does exit code 137 mean?',
    answer:
      'The process was killed by signal 9, SIGKILL: shells report a death by signal as 128 plus the signal number, and 128 + 9 is 137. In Docker and Kubernetes it usually means the container went past its memory limit and the kernel OOM killer ended it; Kubernetes shows the reason OOMKilled. If the reason is only Error, the kubelet sent SIGKILL itself after the termination grace period (30 seconds by default) because the process did not stop on SIGTERM, which gives 143 when it does. Related codes: 126 is found but not executable, 127 is command not found, 130 is Ctrl+C, 139 is a segmentation fault.',
  },
  {
    question: 'What is the difference between well-known, registered and dynamic ports?',
    answer:
      'IANA divides the 65,536 TCP and UDP ports into three ranges. Well-known or system ports are 0 to 1023 (SSH 22, DNS 53, HTTP 80, HTTPS 443); on Unix only root, or a process with the CAP_NET_BIND_SERVICE capability, can bind them. Registered or user ports are 1024 to 49151 (PostgreSQL 5432, Redis 6379, the Kubernetes API 6443) and anyone can bind them; IANA records assignments on request. Dynamic, private or ephemeral ports are 49152 to 65535 and are handed out by the kernel for the client end of connections, although Linux uses 32768 to 60999 for that by default.',
  },
  {
    question: 'What does NXDOMAIN mean?',
    answer:
      'The name does not exist. NXDOMAIN is DNS response code 3 (RFC 1035), returned when the servers responsible for the zone hold no records of any type at that name. The usual causes are a typo, a record that was never created, or a domain that has lapsed. Negative answers are cached too (RFC 2308), for the time given on the zone SOA record, so a fix can take a while to show. SERVFAIL is different: the resolver failed to get an answer at all, and these days that is often a DNSSEC validation failure.',
  },
  {
    question: 'What is the difference between UUID v4 and UUID v7?',
    answer:
      'Both are 128-bit identifiers in the same 8-4-4-4-12 hex format, defined in RFC 9562. A v4 is 122 random bits and nothing else, so two of them have no relation to each other. A v7 begins with 48 bits of Unix time in milliseconds and follows with 74 random bits, so ids made later sort after ids made earlier, which keeps a database index on them compact. A ULID is the same idea with 48 bits of time and 80 random bits, written as 26 characters of Crockford base32.',
  },
  {
    question: 'Why add jitter to exponential backoff?',
    answer:
      'Because without it every client that failed at the same moment also retries at the same moment, so the retries arrive in waves and the second wave can be as heavy as the first; that is a thundering herd. Full jitter picks a random wait between zero and the exponential delay, which spreads the retries out. The AWS Architecture Blog post Exponential Backoff And Jitter (2015) simulated the options and found full jitter finished in about the same time as plain backoff with far fewer calls. Decorrelated jitter drops the exponent and computes min(cap, random(base, previous wait times 3)).',
  },
  {
    question: 'Why does a 1 TB drive show as 931 GB?',
    answer:
      'Because two different units share a name. The drive maker counts in decimal: 1 TB is 1,000,000,000,000 bytes. The operating system divides by 1,024 four times, which gives 931.32, and Windows labels the result GB even though the correct name for that unit is GiB (gibibyte). Nothing is missing. macOS has counted in decimal since Snow Leopard, so it shows 1 TB; Linux tools vary, with ls -h and df -h counting in binary and fdisk printing both.',
  },
]);

const COMPONENTS: Record<string, ComponentType> = {
  cron: Cron,
  chmod: Chmod,
  cidr: Cidr,
  time: Time,
  base64: Base64,
  jwt: Jwt,
  exit: Exit,
  ports: Ports,
  bytes: Bytes,
  dig: Dig,
  hash: Hash,
  backoff: Backoff,
};

const TOOLS = TOOL_META.map((t) => ({ ...t, Component: COMPONENTS[t.id] }));

const MORE = [
  { title: 'Cheat sheet', href: '/cheatsheet', body: 'The numbers these tools look up, on one page you can print and pin.' },
  { title: 'Learn', href: '/learn', body: 'A field guide: your own page load timed, the latency ladder, the nines, the on-call glossary.' },
  { title: 'Play', href: '/play', body: 'Nine small browser games with an on-call flavour.' },
  { title: 'Vim Dojo', href: '/vim', body: 'Ten levels of real Vim with a translator that narrates every keystroke.' },
  { title: 'sagar.sh', href: '/terminal', body: 'A shell with real content behind it. Try help.' },
];

export default function ToolsPage() {
  return (
    <PageShell current="play" wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ) }} />
      <PageHeader
        title="Tools"
        lede="Small utilities for the work, the ones I kept opening other people's websites for. Everything runs in your browser and nothing you paste leaves the page (dig is the one exception, and it says where the name goes), which is more than those websites could say."
      />

      <nav aria-label="On this page">
        <ol className={styles.contents}>
          {TOOLS.map((t) => (
            <li key={t.id} className={styles.contentsItem}>
              <a href={`#${t.id}`} className={styles.contentsLink}>
                {t.title}
              </a>
              <p className={styles.contentsBody}>{t.blurb}</p>
            </li>
          ))}
        </ol>
      </nav>

      {TOOLS.map((t) => (
        <section key={t.id} id={t.id} className={styles.tool} aria-labelledby={`${t.id}-title`}>
          <SectionTitle id={`${t.id}-title`}>{t.title}</SectionTitle>
          <p className={styles.toolLede}>{t.lede}</p>
          <div className={styles.frame}>
            <t.Component />
          </div>
        </section>
      ))}

      <SectionTitle>Also on this site</SectionTitle>
      <ul className={styles.contents}>
        {MORE.map((m) => (
          <li key={m.href} className={styles.contentsItem}>
            <Link href={m.href} className={styles.contentsLink}>
              {m.title}
            </Link>
            <p className={styles.contentsBody}>{m.body}</p>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
