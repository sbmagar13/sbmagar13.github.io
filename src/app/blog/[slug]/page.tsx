import type { Metadata } from 'next';
import Link from 'next/link';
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
import BlogNav from '../BlogNav';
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
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <BlogNav />

      <main className="mx-auto max-w-3xl px-6 py-12">
        <article>
          <header>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-purple-300/80">
              {post.date}
              {post.series ? ` · ${post.series}${post.part ? ` · part ${post.part}` : ''}` : ''}
            </p>
            <h1 className="mt-3 font-mono text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              {post.title}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">{post.excerpt}</p>
            <p className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
              <span>{post.readTime}</span>
              <span aria-hidden>·</span>
              {post.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/blog/tags/${tag}/`}
                  className="rounded border border-slate-800 bg-slate-900/60 px-2 py-0.5 text-slate-400 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
                >
                  {tag}
                </Link>
              ))}
            </p>
          </header>

          {post.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.cover}
              alt={post.title}
              width={1200}
              height={630}
              className="mt-8 rounded-lg border border-slate-800/80"
            />
          ) : null}

          {seriesPosts.length > 1 ? (
            <aside
              aria-label="Series"
              className="mt-8 rounded-lg border border-slate-800/80 bg-slate-900/40 p-5"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cyan-300">
                {post.series} · {seriesPosts.length} parts
              </p>
              <ol className="mt-3 space-y-1.5 font-mono text-sm">
                {seriesPosts.map((entry) => (
                  <li key={entry.slug} className="flex gap-3">
                    <span className="text-slate-600">{entry.part}.</span>
                    {entry.slug === post.slug ? (
                      <span className="text-slate-100">{entry.title} ◀</span>
                    ) : (
                      <Link
                        href={`/blog/${entry.slug}/`}
                        className="text-slate-400 transition-colors hover:text-cyan-300"
                      >
                        {entry.title}
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </aside>
          ) : null}

          {toc.length > 2 ? (
            <details className={`${styles.toc} mt-8`}>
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

          <div
            className={`${styles.body} mt-10`}
            dangerouslySetInnerHTML={{ __html: contentHtml }}
          />
        </article>

        {/* Prev / next, styled like a Vim statusline — same visual language
            as the post covers. */}
        <nav
          aria-label="Adjacent posts"
          className="mt-14 flex items-stretch overflow-hidden rounded border border-slate-800/80 bg-slate-900/80 font-mono text-xs"
        >
          <span className="flex items-center bg-cyan-300/90 px-3 py-2.5 font-bold uppercase tracking-wide text-slate-950">
            {post.series && post.part ? `${post.part} of ${seriesPosts.length}` : 'post'}
          </span>
          {older ? (
            <Link
              href={`/blog/${older.slug}/`}
              className="flex min-w-0 items-center gap-2 px-3 text-slate-400 transition-colors hover:text-cyan-300"
              rel="prev"
            >
              <span aria-hidden>←</span>
              <span className="truncate">{older.title}</span>
            </Link>
          ) : null}
          {newer ? (
            <Link
              href={`/blog/${newer.slug}/`}
              className="ml-auto flex min-w-0 items-center gap-2 px-3 text-slate-400 transition-colors hover:text-cyan-300"
              rel="next"
            >
              <span className="truncate">{newer.title}</span>
              <span aria-hidden>→</span>
            </Link>
          ) : null}
        </nav>

        {related.length ? (
          <section aria-label="Related posts" className="mt-12">
            <h2 className="font-mono text-xs uppercase tracking-[0.3em] text-cyan-300">
              Related
            </h2>
            <ul className="mt-4 space-y-3">
              {related.map((entry) => (
                <li key={entry.slug}>
                  <Link
                    href={`/blog/${entry.slug}/`}
                    className="text-slate-200 transition-colors hover:text-cyan-300"
                  >
                    {entry.title}
                  </Link>
                  <span className="ml-2 font-mono text-xs text-slate-600">
                    {entry.readTime}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="mt-16 border-t border-slate-800/80 pt-6">
          <p className="text-sm text-slate-500">
            <Link
              href="/blog"
              className="text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-cyan-300"
            >
              ← All posts
            </Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
