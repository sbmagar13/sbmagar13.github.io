import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import { PageShell, PageHeader } from '@/components/Site/Page';
import VimDojo from './VimDojo';
import DemoReel from './DemoReel';

const TITLE = 'Vim Dojo: learn Vim by playing';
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

const CODE = 'font-mono text-[0.92em] text-ink';
const LINK = 'text-ink underline underline-offset-[3px] decoration-rule hover:decoration-signal';

export default function VimPage() {
  return (
    <PageShell current="play" wide>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(APP_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_JSON_LD) }}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_420px] lg:items-start lg:gap-14">
        <PageHeader
          kicker="In the browser, no install. Keyboard required."
          title="Vim Dojo"
          lede={
            <>
              Vim is a language: verbs like <code className={CODE}>d</code> and{' '}
              <code className={CODE}>c</code>, nouns like <code className={CODE}>iw</code> and{' '}
              <code className={CODE}>i&quot;</code>. Ten levels, a daily golf hole, real keystrokes,
              and a translator that narrates every command you run. Beat par on all ten and you know
              more Vim than most people who use it daily. The theory lives in{' '}
              <Link href="/blog/vim-is-a-language/" className={LINK}>
                the blog series
              </Link>
              .
            </>
          }
        />
        <figure className="m-0 lg:pt-2">
          <DemoReel />
          <figcaption className="mt-2 text-sm text-ink-3">
            The demo buffer is editing itself: the dot-command rename from part 1, on loop.
          </figcaption>
        </figure>
      </div>

      <div className="mt-10 lg:mt-12">
        <VimDojo />
      </div>

      <p className="mt-16 max-w-[65ch] border-t border-rule pt-6 text-[0.9375rem] text-ink-2">
        Stuck? <code className={CODE}>:help</code> shows a hint. The real thing: run{' '}
        <code className={CODE}>vimtutor</code> in any terminal.
      </p>
    </PageShell>
  );
}
