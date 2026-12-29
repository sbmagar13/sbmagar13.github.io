import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { GAMES, TAG_LABEL, getGame } from '@/app/play/games';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import Visited from './Visited';
import { GLYPHS } from '@/app/play/Glyphs';
import styles from './gamepage.module.css';

// Metadata for a game route, from the registry, so titles and descriptions
// are maintained once.
export function gameMetadata(slug: string): Metadata {
  const g = getGame(slug);
  const title = `${g.title}, a game`;
  const image = { url: `/og/play-${slug}.png`, width: 1200, height: 630, alt: `${g.title}, a game on sagarbudhathoki.com` };
  return {
    title,
    description: g.description,
    alternates: { canonical: `/play/${slug}/` },
    openGraph: { type: 'website', title, description: g.description, url: `/play/${slug}/`, images: [image] },
    twitter: { card: 'summary_large_image', title, description: g.description, images: [image.url] },
  };
}

// The frame around one toy: back link, title, the registry blurb as lede,
// an optional "how to" line, the game, and the other toys.
export default function GamePage({
  slug,
  wide = false,
  how,
  children,
}: {
  slug: string;
  wide?: boolean;
  how?: ReactNode;
  children: ReactNode;
}) {
  const g = getGame(slug);
  const Glyph = GLYPHS[slug];
  const others = GAMES.filter((x) => x.slug !== slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: g.title,
    description: g.description,
    url: `${SITE_URL}/play/${slug}/`,
    gamePlatform: 'Web browser',
    applicationCategory: 'Game',
    author: { '@id': PERSON_ID },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };
  const crumbs = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Play', url: `${SITE_URL}/play/` },
    { name: g.title, url: `${SITE_URL}/play/${slug}/` },
  ]);
  return (
    <PageShell current="play" wide={wide}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <PageHeader
        kicker={
          <span className={styles.kicker}>
            <Link href="/play" className={styles.back}>
              Play
            </Link>
            <span aria-hidden> / </span>
            <span>{g.tags.map((t) => TAG_LABEL[t]).join(', ')}</span>
          </span>
        }
        title={<span style={{ viewTransitionName: `game-${slug}` }}>{g.title}</span>}
        lede={g.blurb}
        aside={
          Glyph ? (
            <span className={styles.headerGlyph} style={{ viewTransitionName: `glyph-${slug}` }} aria-hidden>
              <Glyph live={styles.headerLive} />
            </span>
          ) : null
        }
      >
        {how ? <p className={styles.how}>{how}</p> : null}
      </PageHeader>

      <Visited slug={slug} />
      {children}

      <nav aria-label="Other games" className={styles.others} data-reveal="">
        <h2 className={styles.othersTitle}>More to play</h2>
        <ul className={styles.othersList}>
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={`/play/${o.slug}`} className={styles.otherLink}>
                {o.title}
              </Link>
              <span className={styles.otherBlurb}>{o.blurb}</span>
            </li>
          ))}
        </ul>
      </nav>
    </PageShell>
  );
}
