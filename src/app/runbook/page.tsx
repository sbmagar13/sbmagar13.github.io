import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Runbook from './Runbook';

const TITLE = 'Runbook';
const DESCRIPTION =
  'The operational runbook for sagarbudhathoki.com, with the diagnostic steps running live in your browser: DNS, the Fastly edge, the last deploy, the probe and GitHub itself, each with its evidence, then what the on-call does about each way the site can be down.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/runbook/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/runbook/',
    images: [
      {
        url: '/og/runbook.png',
        width: 1200,
        height: 630,
        alt: 'If this site is down: five checks that run in your browser, DNS, the edge, the deploy, the probe, GitHub',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/runbook.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Runbook', url: `${SITE_URL}/runbook/` },
]);

export default function RunbookPage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Runbook"
        title="If this site is down"
        lede={
          <>
            The runbook for this site, with the diagnostic steps live. The checks below run in your browser, in
            order, against the same things the on-call would look at: the name, the edge, the last deploy, the
            probe, and GitHub itself. Each one says what it saw and shows the evidence; one that cannot run says
            so. The rest of the page is what the on-call does about each answer.
          </>
        }
      />
      <Runbook />
    </PageShell>
  );
}
