import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { GAMES, TAG_LABEL } from './games';
import { GLYPHS } from './Glyphs';
import Surprise from './Surprise';
import Today from './Today';
import Dailies from './Dailies';
import Install from './Install';
import Numbers from './Numbers';
import Year from './Year';
import Stamps from '@/components/Fun/Stamps';
import styles from './play.module.css';

const TITLE = 'Play: small games and tools for a long night';
const DESCRIPTION =
  'Ten small browser games with an on-call flavour: a daily latency geography game, a cable untangling puzzle, a pager reaction game, a cron drum machine, Lights Out on a rack, a shell typing test, a git bisect puzzle, 2048 with storage sizes, an HTTP status code quiz, and a queueing game about keeping a service under its SLO. Dailies, streaks and challenge links. Nothing to install, nothing to sign in to, all of it works on a phone.';

export const metadata: Metadata = {
  title: { absolute: 'Play | Sagar Budhathoki' },
  description: DESCRIPTION,
  alternates: { canonical: '/play/' },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: '/play/',
    images: [{ url: '/og/play.png', width: 1200, height: 630, alt: 'Play: small games on sagarbudhathoki.com' }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/og/play.png'] },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Play', url: `${SITE_URL}/play/` },
]);

const MORE = [
  {
    title: 'Tools',
    href: '/tools',
    body: 'A cron explainer, chmod, CIDR, timestamps, base64, a JWT decoder, exit codes, ports, a bytes converter, dig in the browser, hashes and ids, and a backoff calculator. All of it runs in your browser.',
  },
  {
    title: 'Learn',
    href: '/learn',
    body: 'A field guide: your own page load timed, the latency ladder, the nines, and the words people say on call.',
  },
  {
    title: 'Map',
    href: '/map',
    body: 'Every room on this site on one floor. The ones you have been in are inked. There is a stamp for all of them.',
  },
  {
    title: 'Vim Dojo',
    href: '/vim',
    body: 'Ten levels of real Vim with a translator that narrates every keystroke.',
  },
  {
    title: 'sagar.sh',
    href: '/terminal',
    body: 'A shell with real content behind it. Try help.',
  },
  {
    title: 'Go on. Break it.',
    href: '/',
    body: 'The home page is a working model of a three region platform. See how long you can keep it down.',
  },
];

export default function PlayPage() {
  return (
    <PageShell current="play" wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        title="Play"
        lede="Small games for the long tail of an on-call night. Nothing to install, nothing to sign in to, nobody asking for your email. All of it works on a phone. The daily ones are the same for everyone, so you can lose to a friend fairly."
      >
        <p className={styles.surprise}>
          <Surprise />
        </p>
      </PageHeader>

      <Dailies />

      <ul className={styles.grid}>
        {GAMES.map((g, i) => {
          const Glyph = GLYPHS[g.slug];
          return (
            // --i staggers the card's entrance; see .card in play.module.css.
            <li key={g.slug} className={styles.card} data-spot="" data-cursor="Play" style={{ '--i': i } as CSSProperties}>
              <Link href={`/play/${g.slug}`} className={styles.cardLink}>
                <span className={styles.glyph} style={{ viewTransitionName: `glyph-${g.slug}` }}>
                  {Glyph ? <Glyph live={styles.live} /> : null}
                </span>
                <span className={styles.cardText}>
                  <span className={styles.cardTitle}>
                    <span style={{ viewTransitionName: `game-${g.slug}` }}>{g.title}</span>
                    {g.tags.includes('daily') ? <Today slug={g.slug} /> : null}
                  </span>
                  <span className={styles.cardBlurb}>{g.blurb}</span>
                  <span className={styles.cardTags}>{g.tags.map((t) => TAG_LABEL[t]).join(', ')}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <Install />

      <Numbers />

      <Year />

      <Stamps />

      <SectionTitle>Also on this site</SectionTitle>
      <ul className={styles.more} data-reveal="">
        {MORE.map((m) => (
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
