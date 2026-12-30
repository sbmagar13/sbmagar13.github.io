import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import Highlight from '@/components/Site/Highlight';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Drill from './Drill';

const TITLE = 'The drill';
const DESCRIPTION =
  'A pager goes off. Five steps across sagarbudhathoki.com, each one a real thing an on-call engineer would do: take the page, check DNS, find the bad commit, read the real postmortem, write yours up. The clock runs from the start; your time is your MTTR.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/drill/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/drill/',
    images: [{ url: '/og/drill.png', width: 1200, height: 630, alt: 'The drill: five steps across the site, against the clock' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/drill.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'The drill', url: `${SITE_URL}/drill/` },
]);

export default function DrillPage() {
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="The drill"
        title="A pager goes off"
        lede={
          <>
            Five steps across this site, each one a real thing you would do on call: take the page, check DNS,
            find the bad commit, read the real postmortem, write yours up.{' '}
            <Highlight delay={300}>The clock runs from the moment you start. Your time is your MTTR.</Highlight>
          </>
        }
      />
      <Drill />
    </PageShell>
  );
}
