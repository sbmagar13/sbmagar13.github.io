import type { Metadata } from 'next';

// The Three.js experience used to be the front door. It now lives here as a
// lab piece; the page itself is unchanged.
export const metadata: Metadata = {
  title: 'The data center, in 3D',
  description:
    'A Three.js walk through eleven server racks, one per real project, with the Journey, Skills Hall and Avatar scenes. The previous front door of sagarbudhathoki.com.',
  alternates: { canonical: '/3d/' },
  robots: { index: true, follow: true },
};

export default function ThreeDLayout({ children }: { children: React.ReactNode }) {
  return children;
}
