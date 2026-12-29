import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { coverSources } from '@/lib/covers';
import { getAllBlogPosts, getAllTags } from '@/lib/blog';
import { IDENTITY } from '@/data/career';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import { PostList, formatDate, linkClass, postMeta } from './PostCard';

const TITLE = 'Blog';
const DESCRIPTION =
  'DevOps notes from production: Vim, AWS, Kubernetes, Terraform, and the incidents that taught me things.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/blog/',
    types: { 'application/rss+xml': '/feed.xml' },
  },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: '/blog/',
    images: [{ url: `${SITE_URL}/blog/covers/00-series.png`, width: 1200, height: 630 }],
  },
};

export default function BlogIndexPage() {
  const posts = getAllBlogPosts();
  const tags = getAllTags();
  const [featured, ...rest] = posts;

  const blogJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${SITE_URL}/blog/#blog`,
    name: 'Sagar Budhathoki, Blog',
    description: DESCRIPTION,
    url: `${SITE_URL}/blog/`,
    author: { '@id': PERSON_ID },
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: `${SITE_URL}/blog/${post.slug}/`,
      datePublished: post.date,
      author: { '@id': PERSON_ID },
      ...(post.cover ? { image: `${SITE_URL}${post.cover}` } : {}),
    })),
  };

  const breadcrumbJsonLd = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Blog', url: `${SITE_URL}/blog/` },
  ]);

  return (
    <PageShell current="writing" wide>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <PageHeader title="Writing" lede={DESCRIPTION}>
        <nav aria-label="Tags" id="tags" className="mt-5 max-w-[60ch] text-[0.9375rem]">
          <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0">
            {tags.map(({ tag, count }) => (
              <li key={tag} className="whitespace-nowrap">
                <Link href={`/blog/tags/${tag}/`} className={linkClass}>
                  {tag}
                </Link>{' '}
                <span className="text-ink-3">{count}</span>
              </li>
            ))}
          </ul>
        </nav>
      </PageHeader>

      {featured ? (
        <section
          aria-label="Latest post"
          className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start md:gap-10"
        >
          {featured.cover ? (
            // The title link beside it carries the name; this one is decoration.
            <Link href={`/blog/${featured.slug}/`} className="block" tabIndex={-1} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                {...coverSources(featured.cover)}
                alt=""
                width={1200}
                height={630}
                fetchPriority="high"
                decoding="async"
                className="aspect-[1200/630] w-full border border-rule object-cover"
              />
            </Link>
          ) : null}
          <div className="min-w-0">
            <p className="text-[0.9375rem] text-ink-3 [font-variation-settings:'wdth'_92]">
              Latest, <time dateTime={featured.date}>{formatDate(featured.date)}</time>
            </p>
            <h2 className="mt-2 max-w-[22ch] text-[1.5rem] font-semibold leading-tight tracking-tight sm:text-[1.75rem]">
              <Link href={`/blog/${featured.slug}/`} className={linkClass}>
                <span style={{ viewTransitionName: `post-${featured.slug}` }}>{featured.title}</span>
              </Link>
            </h2>
            <p className="mt-3 max-w-[48ch] text-[1rem] leading-relaxed text-ink-2">
              {featured.excerpt}
            </p>
            <p className="mt-3 text-sm text-ink-3">{postMeta(featured)}</p>
          </div>
        </section>
      ) : null}

      {rest.length ? (
        <section aria-labelledby="earlier-h">
          <SectionTitle id="earlier-h">Earlier posts</SectionTitle>
          <PostList posts={rest} />
        </section>
      ) : null}

      <p className="mt-10 max-w-[60ch] text-[0.9375rem] leading-relaxed text-ink-2">
        Older posts live on the previous blog,{' '}
        <a
          href={IDENTITY.links.blog}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
        >
          blog.budhathokisagar.com.np
        </a>
        . There is also an{' '}
        <a href="/feed.xml" className={linkClass}>
          RSS feed
        </a>
        .
      </p>
    </PageShell>
  );
}
