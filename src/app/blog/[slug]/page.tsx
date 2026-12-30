import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { coverSources } from '@/lib/covers';
import {
  getBlogSlugs,
  getBlogPostBySlug,
  getAdjacentPosts,
  getSeriesPosts,
  getRelatedPosts,
} from '@/lib/blog';
import { renderMarkdown, extractToc } from '@/lib/markdown';
import { IDENTITY } from '@/data/career';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import { PostList, formatDate, linkClass } from '../PostCard';
import styles from './post.module.css';

export function generateStaticParams() {
  return getBlogSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  const canonical = `/blog/${slug}/`;

  return {
    title: post.title,
    description: post.excerpt,
    keywords: post.tags,
    authors: [{ name: 'Sagar Budhathoki', url: SITE_URL }],
    alternates: {
      canonical,
      types: { 'application/rss+xml': '/feed.xml' },
    },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.excerpt,
      url: canonical,
      publishedTime: post.date,
      authors: [IDENTITY.links.site],
      section: post.series ?? 'DevOps',
      tags: post.tags,
      images: post.cover
        ? [{ url: `${SITE_URL}${post.cover}`, width: 1200, height: 630, alt: post.title }]
        : undefined,
    },
    twitter: {
      card: post.cover ? 'summary_large_image' : 'summary',
      title: post.title,
      description: post.excerpt,
      images: post.cover ? [`${SITE_URL}${post.cover}`] : undefined,
    },
  };
}

// A neighbour row for the older / newer navigation: label left, title right.
function AdjacentRow({
  label,
  rel,
  post,
}: {
  label: string;
  rel: 'prev' | 'next';
  post: { slug: string; title: string };
}) {
  return (
    <li className="grid gap-x-6 gap-y-1 border-b border-rule py-4 sm:grid-cols-[6rem_1fr]">
      <span className="text-sm text-ink-3 sm:pt-[0.15rem] sm:text-[0.9375rem]">{label}</span>
      <Link href={`/blog/${post.slug}/`} rel={rel} className={`font-semibold ${linkClass}`}>
        {post.title}
      </Link>
    </li>
  );
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  const contentHtml = await renderMarkdown(post.content);
  const toc = extractToc(post.content);
  const { older, newer } = getAdjacentPosts(slug);
  const seriesPosts = post.series ? getSeriesPosts(post.series) : [];
  const related = getRelatedPosts(post);
  const canonical = `/blog/${slug}/`;

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    dateModified: post.date,
    keywords: post.tags.join(', '),
    author: { '@id': PERSON_ID },
    isPartOf: { '@id': `${SITE_URL}/blog/#blog` },
    mainEntityOfPage: `${SITE_URL}${canonical}`,
    url: `${SITE_URL}${canonical}`,
    ...(post.cover ? { image: `${SITE_URL}${post.cover}` } : {}),
  };

  const breadcrumbJsonLd = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Blog', url: `${SITE_URL}/blog/` },
    { name: post.title, url: `${SITE_URL}${canonical}` },
  ]);

  return (
    <PageShell current="writing">
      <div className={styles.progress} data-progress="" aria-hidden="true" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <article>
        <PageHeader
          kicker={
            <>
              <time dateTime={post.date}>{formatDate(post.date)}</time>, {post.readTime} read
            </>
          }
          title={<span style={{ viewTransitionName: `post-${post.slug}` }}>{post.title}</span>}
          lede={post.excerpt}
        >
          <p className="mt-4 text-[0.9375rem] text-ink-2">
            Tagged{' '}
            {post.tags.map((tag, i) => (
              <span key={tag}>
                {i > 0 ? ', ' : ''}
                <Link href={`/blog/tags/${tag}/`} className={linkClass}>
                  {tag}
                </Link>
              </span>
            ))}
            .
          </p>
        </PageHeader>

        {post.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...coverSources(post.cover)}
            alt={post.title}
            width={1200}
            height={630}
            fetchPriority="high"
            decoding="async"
            className="mb-10 h-auto w-full border border-rule"
          />
        ) : null}

        {seriesPosts.length > 1 ? (
          <nav aria-label="Series" className="mb-10 max-w-[65ch]">
            <p className="text-[0.9375rem] text-ink-2">
              Part {post.part} of {seriesPosts.length} in &ldquo;{post.series}&rdquo;.
            </p>
            <ol className="m-0 mt-3 list-none border-t border-rule p-0">
              {seriesPosts.map((entry) => (
                <li
                  key={entry.slug}
                  className="grid grid-cols-[2rem_1fr] gap-x-4 border-b border-rule py-2.5 text-[0.9375rem]"
                >
                  <span className="text-ink-3">{entry.part}</span>
                  {entry.slug === post.slug ? (
                    <span className="font-semibold text-ink" aria-current="page">
                      {entry.title}
                    </span>
                  ) : (
                    <Link href={`/blog/${entry.slug}/`} className={linkClass}>
                      {entry.title}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        {toc.length > 2 ? (
          <details className={styles.toc}>
            <summary>On this page</summary>
            <ul>
              {toc.map((entry) => (
                <li key={entry.id} className={entry.depth === 3 ? styles.tocSub : undefined}>
                  <a href={`#${entry.id}`}>{entry.text}</a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className={styles.body} dangerouslySetInnerHTML={{ __html: contentHtml }} />
      </article>

      {older || newer ? (
        <nav aria-labelledby="adjacent-h">
          <SectionTitle id="adjacent-h">Keep reading</SectionTitle>
          <ul className="m-0 list-none border-t border-rule p-0">
            {newer ? <AdjacentRow label="Newer" rel="next" post={newer} /> : null}
            {older ? <AdjacentRow label="Older" rel="prev" post={older} /> : null}
          </ul>
        </nav>
      ) : null}

      {related.length ? (
        <section aria-labelledby="related-h">
          <SectionTitle id="related-h">Related</SectionTitle>
          <PostList posts={related} compact />
        </section>
      ) : null}

      <p className="mt-10 text-[0.9375rem] text-ink-2">
        <Link href="/blog" className={linkClass}>
          All posts
        </Link>
      </p>
    </PageShell>
  );
}
