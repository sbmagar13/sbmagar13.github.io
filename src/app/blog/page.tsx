import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllBlogPosts, getAllTags } from '@/lib/blog';
import { IDENTITY } from '@/data/career';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import BlogNav from './BlogNav';
import PostCard from './PostCard';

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
    name: 'Sagar Budhathoki — Blog',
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
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <BlogNav />

      <main className="mx-auto max-w-4xl px-6 py-12">
        <header>
          <h1 className="font-mono text-3xl font-semibold tracking-tight text-white">Blog</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">{DESCRIPTION}</p>
          <nav aria-label="Tags" className="mt-5 flex flex-wrap gap-2">
            {tags.map(({ tag, count }) => (
              <Link
                key={tag}
                href={`/blog/tags/${tag}/`}
                className="rounded border border-slate-800 bg-slate-900/60 px-2.5 py-1 font-mono text-xs text-slate-400 transition-colors hover:border-cyan-300/40 hover:text-cyan-300"
              >
                {tag} <span className="text-slate-600">{count}</span>
              </Link>
            ))}
          </nav>
        </header>

        {featured ? (
          <section aria-label="Latest post" className="mt-10">
            <article className="group overflow-hidden rounded-lg border border-slate-800/80 bg-slate-900/40 transition-colors hover:border-slate-700">
              {featured.cover ? (
                <Link href={`/blog/${featured.slug}/`} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={featured.cover}
                    alt=""
                    width={1200}
                    height={630}
                    className="aspect-[1200/630] w-full object-cover"
                  />
                </Link>
              ) : null}
              <div className="p-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-purple-300/80">
                  latest
                  {featured.series
                    ? ` · ${featured.series}${featured.part ? ` · part ${featured.part}` : ''}`
                    : ''}
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-slate-100">
                  <Link
                    href={`/blog/${featured.slug}/`}
                    className="transition-colors group-hover:text-cyan-300"
                  >
                    {featured.title}
                  </Link>
                </h2>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
                  {featured.excerpt}
                </p>
                <p className="mt-3 font-mono text-xs text-slate-500">
                  {featured.date} · {featured.readTime} · {featured.tags.join(' · ')}
                </p>
              </div>
            </article>
          </section>
        ) : null}

        {rest.length ? (
          <section aria-label="All posts" className="mt-8 grid gap-6 sm:grid-cols-2">
            {rest.map((post) => (
              <PostCard key={post.slug} post={post} />
            ))}
          </section>
        ) : null}

        <footer className="mt-16 border-t border-slate-800/80 pt-6">
          <p className="text-sm text-slate-500">
            Older posts live on the previous blog:{' '}
            <a
              href={IDENTITY.links.blog}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-cyan-300"
            >
              blog.budhathokisagar.com.np
            </a>
            {' '}· <a href="/feed.xml" className="text-slate-400 underline decoration-slate-700 underline-offset-4 transition-colors hover:text-cyan-300">RSS feed</a>
          </p>
        </footer>
      </main>
    </div>
  );
}
