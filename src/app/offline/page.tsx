import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { GAMES } from '@/app/play/games';
import { LEARN } from '@/app/learn/pages';
import { TOOLS } from '@/app/tools/tools';
import styles from './offline.module.css';

export const metadata: Metadata = {
  title: 'Offline',
  description: 'What still works on this site without a connection.',
  robots: { index: false },
  alternates: { canonical: '/offline/' },
};

// The page the service worker serves when a navigation fails and nothing
// is cached for it. Every link below was put in the cache when the worker
// installed, so each one opens with no network. Not in the sitemap.
const KEPT = [
  { href: '/play', room: 'Play', inside: GAMES.map((g) => ({ href: `/play/${g.slug}`, label: g.title })) },
  { href: '/tools', room: 'Tools', inside: TOOLS.map((t) => ({ href: `/tools/#${t.id}`, label: t.title })) },
  { href: '/learn', room: 'Learn', inside: LEARN.map((p) => ({ href: `/learn/${p.slug}`, label: p.title })) },
  { href: '/cheatsheet', room: 'Cheat sheet', inside: [], line: 'One printable page of the numbers.' },
  { href: '/map', room: 'Map', inside: [], line: 'Every room on the site, the visited ones inked.' },
];

export default function OfflinePage() {
  return (
    <PageShell>
      <PageHeader
        kicker="No network"
        title="Offline"
        lede="Nothing is reaching this tab right now. Everything below was kept in your browser, so it works without a connection."
      />

      <dl className={styles.kept}>
        {KEPT.map((k) => (
          <div key={k.href} className={styles.group}>
            <dt className={styles.room}>
              <Link href={k.href} className={styles.link}>
                {k.room}
              </Link>
            </dt>
            <dd className={styles.inside}>
              {k.inside.length
                ? k.inside.map((l) => (
                    <Link key={l.href} href={l.href} className={styles.link}>
                      {l.label}
                    </Link>
                  ))
                : k.line}
            </dd>
          </div>
        ))}
      </dl>

      <p className={styles.note}>
        Anything else you opened while online is probably still here too. The footer line will say when you are back.
      </p>
    </PageShell>
  );
}
