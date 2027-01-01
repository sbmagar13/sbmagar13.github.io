import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import github from '@/data/github.json';
import type { QualitySummary } from '../status/Status';
import Accessibility from './Accessibility';

const TITLE = 'Accessibility';
const DESCRIPTION =
  'Accessibility statement for sagarbudhathoki.com. The target is WCAG 2.1 AA across the whole site; rather than claim it, the site runs Lighthouse and axe against the live pages after every deploy and shows what they found, with a way to report a problem.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/accessibility/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/accessibility/',
    images: [
      {
        url: '/og/accessibility.png',
        width: 1200,
        height: 630,
        alt: 'Accessibility on this site, measured, not claimed: WCAG 2.1 AA as the target, every page checked after every deploy, findings listed',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/accessibility.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Accessibility', url: `${SITE_URL}/accessibility/` },
]);

// The newest quality run as the build saw it (scripts/fetch-github.mjs), or
// null before the first. The server renders from this; the live log replaces
// it in the browser, and the page says which it is showing.
const SNAPSHOT: QualitySummary | null = (github as { quality?: QualitySummary | null }).quality ?? null;

export default function AccessibilityPage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Accessibility"
        title="Measured, not claimed"
        lede="The target is WCAG 2.1 AA across the whole site. Rather than claim it, the site checks every page against it after every deploy and shows the result here."
      />
      <Accessibility snapshot={SNAPSHOT} />
    </PageShell>
  );
}
