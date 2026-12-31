import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import github from '@/data/github.json';
import Run from './Run';

const TITLE = 'Run it';
const DESCRIPTION =
  'sagarbudhathoki.com ships as a container image: the same static export behind nginx, built for amd64 and arm64 on every deploy and pushed to the GitHub registry with signed build provenance. One docker run, or one kubectl apply, and the whole site runs on your machine or in your cluster with no network at all.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/run/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/run/',
    images: [{ url: '/og/run.png', width: 1200, height: 630, alt: 'This site ships as an image: docker run it, or kubectl apply it' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/run.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Run', url: `${SITE_URL}/run/` },
]);

// The commit this copy of the site was built from, which is also the tag
// of the image built next to it. The deploy workflow writes build.sha into
// the snapshot at build time; until it does, the latest successful deploy
// in the snapshot stands in.
const build = (github as { build?: { sha?: string } }).build;
const latestOk = github.deploys.find((d) => d.ok);
const SHA = (build?.sha ?? latestOk?.sha ?? '').slice(0, 7);

export default function RunPage() {
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Run"
        title="This site ships as an image"
        lede={
          <>
            Every deploy also builds a container: the same export you are reading, behind nginx, for amd64 and
            arm64, pushed to the GitHub registry with signed build provenance. Pull it and the whole site runs on
            your machine or in your cluster, with no network at all.
          </>
        }
      />
      <Run sha={SHA} />
    </PageShell>
  );
}
