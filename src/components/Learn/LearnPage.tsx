import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { LEARN, getLearnPage } from '@/app/learn/pages';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import Visited from './Visited';
import styles from './learnpage.module.css';

// Metadata for a field guide page, from the registry.
export function learnMetadata(slug: string): Metadata {
  const p = getLearnPage(slug);
  const image = { url: `/og/learn-${slug}.png`, width: 1200, height: 630, alt: `${p.title}, from the field guide on sagarbudhathoki.com` };
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: `/learn/${slug}/` },
    openGraph: { type: 'article', title: p.title, description: p.description, url: `/learn/${slug}/`, images: [image] },
    twitter: { card: 'summary_large_image', title: p.title, description: p.description, images: [image.url] },
  };
}

// The frame around one explainer: breadcrumb kicker, title, the registry
// blurb as lede, an optional second line, the page, and the other pages.
export default function LearnPage({
  slug,
  wide = false,
  intro,
  children,
}: {
  slug: string;
  wide?: boolean;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const p = getLearnPage(slug);
  const others = LEARN.filter((x) => x.slug !== slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: p.title,
    description: p.description,
    url: `${SITE_URL}/learn/${slug}/`,
    author: { '@id': PERSON_ID },
  };
  const crumbs = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Learn', url: `${SITE_URL}/learn/` },
    { name: p.title, url: `${SITE_URL}/learn/${slug}/` },
  ]);
  return (
    <PageShell current="learn" wide={wide}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <PageHeader
        kicker={
          <span className={styles.kicker}>
            <Link href="/learn" className={styles.back}>
              Learn
            </Link>
            <span aria-hidden> / </span>
            <span>{p.kind}</span>
          </span>
        }
        title={<span style={{ viewTransitionName: `learn-${p.slug}` }}>{p.title}</span>}
        lede={p.blurb}
      >
        {intro ? <p className={styles.intro}>{intro}</p> : null}
      </PageHeader>

      <Visited slug={slug} />
      {children}

      <nav aria-label="More from the field guide" className={styles.others}>
        <h2 className={styles.othersTitle}>More from the field guide</h2>
        <ul className={styles.othersList}>
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={`/learn/${o.slug}`} className={styles.otherLink}>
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
