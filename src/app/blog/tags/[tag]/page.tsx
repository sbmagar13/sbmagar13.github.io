import type { Metadata } from 'next';
import Link from 'next/link';
import { getAllTags, getPostsByTag } from '@/lib/blog';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import BlogNav from '../../BlogNav';
import PostCard from '../../PostCard';

export function generateStaticParams() {
  return getAllTags().map(({ tag }) => ({ tag }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const decoded = decodeURIComponent(tag);
  const title = `Posts tagged "${decoded}"`;
  const description = `Blog posts about ${decoded}: DevOps notes from production by Sagar Budhathoki.`;
  const canonical = `/blog/tags/${decoded}/`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: 'website', title, description, url: canonical },
  };
}

export default async function TagPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  const decoded = decodeURIComponent(tag);
  const posts = getPostsByTag(decoded);

  const breadcrumbJsonLd = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Blog', url: `${SITE_URL}/blog/` },
    { name: `#${decoded}`, url: `${SITE_URL}/blog/tags/${decoded}/` },
  ]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <BlogNav />

      <main className="mx-auto max-w-4xl px-6 py-12">
        <header>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-purple-300/80">
            tag
          </p>
          <h1 className="mt-2 font-mono text-3xl font-semibold tracking-tight text-white">
            #{decoded}
          </h1>
          <p className="mt-3 text-sm text-slate-400">
            {posts.length} {posts.length === 1 ? 'post' : 'posts'}
          </p>
        </header>

        <section className="mt-10 grid gap-6 sm:grid-cols-2">
          {posts.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </section>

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
