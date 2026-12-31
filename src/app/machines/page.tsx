import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Machines from './Machines';

const TITLE = 'For machines';
const DESCRIPTION =
  'Everything on sagarbudhathoki.com that is meant to be read by a program: the search index, the resume as JSON and plain text, the build version, an OpenAPI document, the sitemap, the feed, the probe log, the deploy log and the container image, each with the exact request and a button that runs it from your browser.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/machines/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/machines/',
    images: [
      {
        url: '/og/machines.png',
        width: 1200,
        height: 630,
        alt: 'Everything here a program can read: three curl commands against sagarbudhathoki.com, no keys, no login',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/machines.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'For machines', url: `${SITE_URL}/machines/` },
]);

export default function MachinesPage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Machines"
        title="For machines"
        lede={
          <>
            Everything on this site that is meant to be read by a program, with the exact request for each. The Try
            it buttons run that request from your browser, with the cache off, and show what comes back.
          </>
        }
      />
      <Machines />
    </PageShell>
  );
}
