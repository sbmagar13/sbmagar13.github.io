import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import BlogNav from '../blog/BlogNav';
import VimDojo from './VimDojo';
import DemoReel from './DemoReel';

const TITLE = 'Vim Dojo — learn Vim by playing';
const DESCRIPTION =
  'An interactive Vim trainer in the browser: 10 levels teaching real motions, operators, text objects, counts, and the dot command. Golf scoring included.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/vim/' },
  keywords: ['vim', 'learn vim', 'vim tutorial', 'vim game', 'vim golf', 'interactive vim'],
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: '/vim/',
    images: [{ url: `${SITE_URL}/vim-og.png`, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [`${SITE_URL}/vim-og.png`],
  },
};

const APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Vim Dojo',
  applicationCategory: 'EducationalApplication',
  description: DESCRIPTION,
  url: `${SITE_URL}/vim/`,
  operatingSystem: 'Web browser',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  author: { '@id': PERSON_ID },
};

const BREADCRUMB_JSON_LD = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Vim Dojo', url: `${SITE_URL}/vim/` },
]);

export default function VimPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(APP_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_JSON_LD) }}
      />
      <BlogNav active="/vim" />

      <main className="mx-auto max-w-5xl px-6 py-12">
        <header className="grid items-center gap-8 lg:grid-cols-[1fr_420px]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-purple-300/80">
              interactive · no install · keyboard required
            </p>
            <h1 className="mt-3 font-mono text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Vim Dojo
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Vim is a language: verbs like <code className="text-cyan-200">d</code> and{' '}
              <code className="text-cyan-200">c</code>, nouns like{' '}
              <code className="text-cyan-200">iw</code> and <code className="text-cyan-200">i&quot;</code>.
              Ten levels, a daily golf hole, real keystrokes, and a translator that narrates every
              command you run. Beat par on all ten and you know more Vim than most people who use
              it daily. The theory lives in{' '}
              <Link href="/blog/vim-is-a-language/" className="text-cyan-300 underline decoration-slate-700 underline-offset-4">
                the blog series
              </Link>
              .
            </p>
            <p className="mt-3 font-mono text-xs text-slate-500">
              the demo buffer is editing itself: the dot-command rename from part 1, on loop.
            </p>
          </div>
          <DemoReel />
        </header>

        <div className="mt-10">
          <VimDojo />
        </div>

        <footer className="mt-16 border-t border-slate-800/80 pt-6">
          <p className="text-sm text-slate-500">
            Stuck? <code className="font-mono text-xs">:help</code> shows a hint. The real thing:
            run <code className="font-mono text-xs">vimtutor</code> in any terminal.
          </p>
        </footer>
      </main>
    </div>
  );
}
