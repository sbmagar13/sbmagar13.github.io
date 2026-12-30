import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Ask from './Ask';

const TITLE = 'Ask me anything';
const DESCRIPTION =
  'Ask a question about Sagar Budhathoki and get an answer from the record on this site, with the page it came from. No model is involved: a pattern match over the career data, so the same question gets the same answer for everyone. If the record does not have it, the answer says so and gives you an email address.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/ask/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/ask/',
    images: [{ url: '/og-card.png', width: 1200, height: 630, alt: 'Sagar Budhathoki, Senior DevOps / SRE Engineer' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og-card.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Ask', url: `${SITE_URL}/ask/` },
]);

export default function AskPage() {
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Ask"
        title="Ask me anything"
        lede={
          <>
            Every answer comes from the record on this site, with the page it came from. No model is involved: a
            pattern match over the career data, so the same question gets the same answer for everyone. If the record
            does not have it, the answer says so and gives you an email address.
          </>
        }
      />
      <Ask />
    </PageShell>
  );
}
