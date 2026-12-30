import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import Highlight from '@/components/Site/Highlight';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { LAYER_COUNT } from '@/lib/image';
import Me from './Me';

const TITLE = 'The image';
const DESCRIPTION =
  'Sagar Budhathoki as a container image: twelve true layers, where he lives, studied and worked, the outage, the disaster recovery, the monitoring, the Python, the pipelines, the AI agents and what comes next, each one pulled from a different page of this site. The portrait fills in as you explore.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/me/' },
  openGraph: {
    type: 'profile',
    title: `sagar:latest | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/me/',
    images: [{ url: '/og/me.png', width: 1200, height: 630, alt: 'A halftone portrait of Sagar Budhathoki, drawn as a container image being pulled' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `sagar:latest | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/me.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'The image', url: `${SITE_URL}/me/` },
]);

export default function MePage() {
  return (
    <PageShell wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="The image"
        title="sagar:latest"
        lede={
          <>
            Me, as a container image. {LAYER_COUNT === 12 ? 'Twelve' : String(LAYER_COUNT)} layers, each one a true
            thing, each one pulled from a different room on this site.{' '}
            <Highlight delay={300}>Every layer you pull develops one piece of the photograph. The last one is the face.</Highlight>
          </>
        }
      />
      <Me />
    </PageShell>
  );
}
