import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import github from '@/data/github.json';
import type { SystemSnapshot } from '@/lib/system';
import System from './System';

const TITLE = 'System';
const DESCRIPTION =
  'How sagarbudhathoki.com runs, as one live diagram: the request through the Fastly edge to GitHub Pages, the deploy from main to the gh-pages branch and the container image, the probe, the status branch, the incident issues and the quality run. Every node shows its real state, read in your browser from the same places the status page reads.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/system/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/system/',
    images: [
      {
        url: '/og/system.png',
        width: 1200,
        height: 630,
        alt: 'How this site runs: three lanes of boxes, the request, the delivery and the watching, on a GitHub band',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/system.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'System', url: `${SITE_URL}/system/` },
]);

// The snapshot taken at build time (scripts/fetch-github.mjs): what the
// server renders for the deploy and the probe, until the live answers come.
const SNAPSHOT: SystemSnapshot = {
  deploys: github.deploys,
  probe: github.probe,
  build: (github as { build?: { sha?: string } }).build ?? null,
  generatedAt: github.generatedAt,
};

export default function SystemPage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="System"
        title="How this site runs"
        lede={
          <>
            The whole system in one picture, with every node showing its real state, read live in your browser
            from the same places the status page reads. Nothing is sent anywhere.
          </>
        }
      />
      <System snapshot={SNAPSHOT} />
    </PageShell>
  );
}
