import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import Verify from './Verify';

const TITLE = 'Verify';
const DESCRIPTION =
  'Is this the real site? The export of sagarbudhathoki.com carries a manifest with the SHA-256 of every file, GitHub attests that manifest when it deploys, and this page hashes what your browser received and compares it, in your browser, down to the entry in the public transparency log.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/verify/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/verify/',
    images: [
      {
        url: '/og/verify.png',
        width: 1200,
        height: 630,
        alt: 'Is this the real site? The manifest, the attestation and the transparency log, checked in your browser',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/verify.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Verify', url: `${SITE_URL}/verify/` },
]);

export default function VerifyPage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Verify"
        title="Is this the real site?"
        lede={
          <>
            The export carries a manifest with the SHA-256 of every file it serves, and GitHub attests that manifest
            when it deploys, naming the workflow, the commit and an entry in the public transparency log. This page
            hashes what your browser received and compares it with the manifest, and the manifest with the
            attestation, in your browser.
          </>
        }
      />
      <Verify />
    </PageShell>
  );
}
