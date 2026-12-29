import LearnPage, { learnMetadata } from '@/components/Learn/LearnPage';
import shared from '@/components/Learn/learn.module.css';
import play from '@/components/Play/play.module.css';
import { SITE_URL } from '@/lib/seo';
import { TERMS } from './content';
import { sortTerms } from './logic';
import Explainer from './Explainer';

export const metadata = learnMetadata('glossary');

// Every term as schema.org DefinedTerm, so each one is a thing with a URL.
function definedTerms() {
  const url = `${SITE_URL}/learn/glossary/`;
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    '@id': url,
    name: 'Words we say on call',
    url,
    hasDefinedTerm: sortTerms(TERMS).map((t) => ({
      '@type': 'DefinedTerm',
      name: t.term,
      description: t.definition,
      url: `${url}#${t.slug}`,
      inDefinedTermSet: url,
    })),
  };
}

export default function Page() {
  return (
    <LearnPage
      slug="glossary"
      intro={
        <>
          Type to narrow the list, pick a letter, or take a random one. Every term is its own link, so you can send
          someone the exact word. <kbd className={play.kbd}>/</kbd> jumps to the filter and{' '}
          <kbd className={play.kbd}>Esc</kbd> clears it.
        </>
      }
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(definedTerms()) }} />
      <Explainer />
      <p className={shared.source}>
        Sources: Site Reliability Engineering (Beyer, Jones, Petoff and Murphy, O&rsquo;Reilly 2016, free to read at
        sre.google) and The Site Reliability Workbook (2018) for the SRE vocabulary; the RFCs, papers, posts and
        documentation named under each term for the rest. The definitions are this site&rsquo;s own wording; where a
        number appears, the note says where it came from. {TERMS.length} terms.
      </p>
    </LearnPage>
  );
}
