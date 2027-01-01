import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import Highlight from '@/components/Site/Highlight';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import github from '@/data/github.json';
import Status, { type Snapshot } from './Status';

const TITLE = 'Status';
const DESCRIPTION =
  'sagarbudhathoki.com has an SLO: 99.9 percent availability over a rolling thirty days, measured every fifteen minutes by a probe on GitHub Actions, with the error budget and the four DORA measures computed live from the deploy log.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/status/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/status/',
    images: [{ url: '/og/status.png', width: 1200, height: 630, alt: 'This site has an SLO: availability, error budget, and the deploy log' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/status.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Status', url: `${SITE_URL}/status/` },
]);

// The snapshot taken at build time (scripts/fetch-github.mjs): what the
// server renders, and what the page shows until the live numbers arrive.
const SNAPSHOT: Snapshot = {
  deploys: github.deploys,
  incidents: (github as { incidents?: Snapshot['incidents'] }).incidents ?? [],
  probe: github.probe,
  quality: (github as { quality?: Snapshot['quality'] }).quality ?? null,
  // Through unknown: a passing journey in the snapshot has no error key, and
  // the JSON's inferred type would otherwise refuse the cast.
  journeys: (github as unknown as { journeys?: Snapshot['journeys'] }).journeys ?? null,
  generatedAt: github.generatedAt,
};

export default function StatusPage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Status"
        title="This site has an SLO"
        lede={
          <>
            Availability of 99.9 percent over a rolling thirty days, measured every fifteen minutes by a
            probe that runs on GitHub Actions and keeps its log in the repository. The delivery numbers
            come from the deploy log, live, and when a probe fails the incident writes itself up.{' '}
            <Highlight delay={300}>When the numbers are bad, they stay on this page.</Highlight>
          </>
        }
      />
      <Status snapshot={SNAPSHOT} />
    </PageShell>
  );
}
