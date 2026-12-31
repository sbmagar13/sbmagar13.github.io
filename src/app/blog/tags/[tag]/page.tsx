import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { getAllTags, getPostsByTag } from '@/lib/blog';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { PostList, linkClass } from '../../PostCard';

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
  const count = `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`;

  const breadcrumbJsonLd = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Blog', url: `${SITE_URL}/blog/` },
    { name: `#${decoded}`, url: `${SITE_URL}/blog/tags/${decoded}/` },
  ]);

  return (
    <PageShell current="writing" wide>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <PageHeader kicker="Posts tagged" title={decoded} lede={`${count} about ${decoded}.`} />

      <PostList posts={posts} headingLevel="h2" aria-label="Posts" />

      <p className="mt-10 text-[0.9375rem] text-ink-2">
        <Link href="/blog" className={linkClass}>
          All posts
        </Link>
        , or{' '}
        <Link href="/blog#tags" className={linkClass}>
          every tag
        </Link>
        .
      </p>
    </PageShell>
  );
}
