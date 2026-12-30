import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { getAllBlogPosts } from '@/lib/blog';
import { buildWings } from './rooms';
import Map from './Map';

const TITLE = 'Map';
const DESCRIPTION =
  'Every room on sagarbudhathoki.com on one floor plan. Rooms you have visited are inked, in your browser only.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/map/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/map/',
    images: [{ url: '/og/map.png', width: 1200, height: 630, alt: 'A map of sagarbudhathoki.com' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/map.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Map', url: `${SITE_URL}/map/` },
]);

// Server component: reads the blog posts from disk at build time, builds the
// wings, hands the plan to the client piece that knows where you have been.
export default function MapPage() {
  const posts = getAllBlogPosts().map((p) => ({ slug: p.slug, title: p.title }));
  const wings = buildWings(posts);

  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="The premises"
        title="Map"
        lede="Every room on this site, on one floor you can walk: arrow keys, or tap a room. The ones you have been in are inked, in this browser only, so I will never know how lost you got."
      />
      <Map wings={wings} />
    </PageShell>
  );
}
