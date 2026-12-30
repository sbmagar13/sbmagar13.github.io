import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Fact from '@/components/Learn/Fact';
import { LEARN } from './pages';
import styles from './learn.module.css';

const TITLE = 'Learn: a field guide to how the internet actually works';
const DESCRIPTION =
  'Five interactive explainers measured from your own browser: what happened when this page loaded, the latency ladder from a nanosecond to the Atlantic, what each nine of availability buys, the handshake before the first byte, and the words people say on call. Plus one true thing a day.';

export const metadata: Metadata = {
  title: { absolute: 'Learn | Sagar Budhathoki' },
  description: DESCRIPTION,
  alternates: { canonical: '/learn/' },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: '/learn/',
    images: [{ url: '/og/learn.png', width: 1200, height: 630, alt: 'Learn: a field guide on sagarbudhathoki.com' }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/og/learn.png'] },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Learn', url: `${SITE_URL}/learn/` },
]);

const DECODERS = [
  { href: '/cheatsheet', title: 'The cheat sheet', body: 'Exit codes, signals, ports, status codes, the nines, cron, chmod and bytes on one printable page.' },
  { href: '/tools#exit', title: 'Exit codes and signals', body: 'Why 137 means the kernel killed you and 143 means someone asked nicely.' },
  { href: '/tools#ports', title: 'Port lookup', body: 'Which service lives on 6379, and why SSH got 22.' },
  { href: '/tools#bytes', title: 'Bytes, honestly', body: 'Why a 1 TB drive shows up as 931 GB, and how long a gigabyte takes to move.' },
  { href: '/tools#cron', title: 'Cron explainer', body: 'What a schedule means in plain words, and the next five times it runs where you are.' },
];

const ELSEWHERE = [
  { href: '/play/status', title: 'Status', body: 'A daily quiz on HTTP status codes, with the full list and a dry line about each.' },
  { href: '/play/bisect', title: 'Bisect', body: 'Learn git bisect by doing it: find the bad commit in log2(n) tests.' },
  { href: '/play/ping', title: 'Ping', body: 'Guess how long light takes between two cities. Physics, then your ISP.' },
  { href: '/writing/redis-keys-outage', title: 'The 19 minute outage', body: 'A real postmortem, with what changed afterwards.' },
];

export default function LearnHub() {
  return (
    <PageShell current="learn" wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        title="Learn"
        lede="A field guide to how the internet actually works, measured from your chair where it can be. Nothing here needs an account, a login, or a prior career in operations. Each page takes about ten minutes and leaves you with one thing you will use."
      />

      <ul className={styles.grid}>
        {LEARN.map((p, i) => (
          <li key={p.slug} className={styles.card} data-spot="" data-cursor="Read" style={{ '--i': i } as CSSProperties}>
            <Link href={`/learn/${p.slug}`} className={styles.cardLink}>
              <span className={styles.cardKicker}>
                <span className={styles.cardIndex}>{String(i + 1).padStart(2, '0')}</span> {p.kind}
              </span>
              <span className={styles.cardTitle} style={{ viewTransitionName: `learn-${p.slug}` }}>
                {p.title}
              </span>
              <span className={styles.cardBlurb}>{p.blurb}</span>
            </Link>
          </li>
        ))}
      </ul>

      <SectionTitle>One true thing a day</SectionTitle>
      <p className={styles.lede}>
        Fifty-odd facts about computers and the internet, each checked against a primary source and each with the
        line the source left out. The same one for everyone on the same day.
      </p>
      <Fact />

      <SectionTitle>Decoders</SectionTitle>
      <p className={styles.lede}>Small reference tools on the Tools page that explain as they go.</p>
      <ul className={styles.more} data-cascade="">
        {DECODERS.map((m) => (
          <li key={m.href} className={styles.moreItem}>
            <Link href={m.href} className={styles.moreTitle}>
              {m.title}
            </Link>
            <p className={styles.moreBody}>{m.body}</p>
          </li>
        ))}
      </ul>

      <SectionTitle>Learning disguised as something else</SectionTitle>
      <ul className={styles.more} data-cascade="">
        {ELSEWHERE.map((m) => (
          <li key={m.href} className={styles.moreItem}>
            <Link href={m.href} className={styles.moreTitle}>
              {m.title}
            </Link>
            <p className={styles.moreBody}>{m.body}</p>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
