import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Trace from './Trace';

const TITLE = 'Trace';
const DESCRIPTION =
  'The path your request to this page took, drawn as a small distributed trace: your browser, the service worker, the Fastly cache node that answered and whether GitHub Pages was asked at all. Measured in your browser from one extra request for this page; nothing is sent anywhere.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/trace/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/trace/',
    images: [
      {
        url: '/og/trace.png',
        width: 1200,
        height: 630,
        alt: 'Your request, traced: browser, Fastly cache node, GitHub Pages, measured in your browser',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/trace.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Trace', url: `${SITE_URL}/trace/` },
]);

export default function TracePage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Trace"
        title="Your request, traced"
        lede={
          <>
            The hops between you and this page, as a small distributed trace: your browser, the service worker if
            one is in the way, the Fastly cache node that answered, and whether GitHub Pages was asked at all. It is
            measured in your browser from one extra request for this page, and nothing is sent anywhere.
          </>
        }
      />
      <Trace />
    </PageShell>
  );
}
