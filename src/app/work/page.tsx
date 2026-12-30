import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from '@/components/Site/Link';
import {
  IDENTITY,
  MILESTONES,
  EDUCATION,
  CERTIFICATIONS,
  realProjects,
  warStories,
  skillsByCategory,
  type Category,
} from '@/data/career';
import { askSite, SAMPLE_QUESTIONS } from '@/lib/ask';
import { SITE_URL, PERSON_ID, breadcrumb, faqPage } from '@/lib/seo';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import Overlap from './Overlap';
import styles from './work.module.css';
import overlap from './overlap.module.css';

export const metadata: Metadata = {
  title: 'Work',
  description:
    'Sagar Budhathoki, Senior DevOps / SRE Engineer: production work, war stories, milestones, and full skills. Sole owner of a multi-tenant SaaS on AWS.',
  alternates: { canonical: '/work/' },
};

// ProfilePage JSON-LD: ties this page to the Person node the root
// layout declares (same @id), instead of redeclaring the person here.
const PROFILE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  dateModified: '2026-06-12',
  mainEntity: { '@id': PERSON_ID },
};

// Breadcrumb: Home -> Work. Additive, does not touch the Person node.
const BREADCRUMB_JSON_LD = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Work', url: `${SITE_URL}/work/` },
]);

// Strip any non-ASCII (e.g. the middot the site uses elsewhere) so the FAQ
// answer text stays clean printable ASCII, then collapse whitespace.
function asciiClean(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// FAQPage built at build time from the real ask engine: each sample recruiter
// question is answered by askSite (grounded in career.ts), so the structured
// Q&A is authentic, not invented. Google has scaled back FAQ rich results, so
// this is for semantic clarity and AI-search ingestion, not guaranteed
// snippets.
const FAQ_JSON_LD = faqPage(
  SAMPLE_QUESTIONS.map((question) => ({
    question,
    answer: asciiClean(askSite(question).answer),
  })),
);

// Display labels for the skill groups. The category ids and the skills
// themselves live in src/data/career.ts; only neutral headings live here.
const CATEGORY_LABELS: Record<Category, string> = {
  infrastructure: 'Infrastructure',
  cicd: 'CI/CD',
  cloud: 'Cloud',
  database: 'Databases',
  monitoring: 'Monitoring',
  development: 'Development',
  security: 'Security',
  'ai-ml': 'AI / ML',
  os: 'Operating systems',
  misc: 'Misc',
};

// career.ts separates compound labels with a middle dot ("2024 · production").
// This page reads them as plain text, so the dot becomes a comma on display,
// or "to" where the two halves are the ends of a span ("2016 · 2020").
function plain(text: string): string {
  return text.replace(/\s*·\s*/g, ', ');
}
function span(text: string): string {
  return text.replace(/\s*·\s*/g, ' to ');
}

// One hairline row: a short key in the left column, anything on the right.
function Row({ k, tight, children }: { k: ReactNode; tight?: boolean; children: ReactNode }) {
  return (
    <li className={tight ? `${styles.row} ${styles.rowTight}` : styles.row}>
      <span className={styles.key}>{k}</span>
      <div>{children}</div>
    </li>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>
      {children}
    </a>
  );
}

export default function WorkPage() {
  const projects = realProjects();
  const stories = warStories();
  const groups = skillsByCategory();

  return (
    <PageShell current="work">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(PROFILE_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

      <PageHeader
        kicker={`${IDENTITY.name}, ${IDENTITY.title}`}
        title="Work"
        lede={`Production work, war stories, the journey so far, and the full skills list. ${IDENTITY.yearsLabel.toLowerCase()} in the field, based in Kathmandu, Nepal, building AI agents for ops and open to remote senior roles.`}
      >
        <p className={styles.headerNote}>
          Also as a{' '}
          <a href="/resume.pdf" className={styles.link}>
            PDF resume
          </a>
          , or the{' '}
          <Link href="/" className={styles.link}>
            interactive version
          </Link>{' '}
          on the home page, where the platform is a working model you can break.
        </p>
      </PageHeader>

      <section aria-labelledby="overlap">
        <SectionTitle id="overlap">The overlap</SectionTitle>
        <p className={overlap.lede}>When I am awake relative to you, as arithmetic rather than a claim.</p>
        <Overlap />
      </section>

      <section aria-labelledby="selected-work">
        <SectionTitle id="selected-work">Selected work</SectionTitle>
        <ul className={styles.rows} data-cascade="">
          {projects.map((p) => (
            <Row key={p.id} k={p.status}>
              <h3 className={styles.title}>{p.label}</h3>
              <p className={styles.sub}>{plain(p.sublabel)}</p>
              <p className={styles.body}>{p.description}</p>
              {p.metrics ? (
                <dl className={styles.metrics}>
                  {p.metrics.map((m) => (
                    <div key={m.label}>
                      <dt>{m.label}</dt>
                      <dd>{plain(m.value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <p className={styles.meta}>{p.tech.join(', ')}</p>
              {p.github ? (
                <p className={styles.rowLinks}>
                  <ExternalLink href={p.github}>{p.github.replace('https://', '')}</ExternalLink>
                </p>
              ) : null}
            </Row>
          ))}
        </ul>
      </section>

      <section aria-labelledby="side-projects">
        <SectionTitle id="side-projects">Side projects</SectionTitle>
        <ul className={styles.rows} data-cascade="">
          <Row k="Live">
            <h3 className={styles.title}>Recipe Jar</h3>
            <p className={styles.sub}>Local-first recipe keeper</p>
            <p className={styles.body}>
              Paste a recipe link, get a clean card: ingredients and steps, nothing else. Unlimited
              saves that live in your browser, no account, works offline. A static site plus one
              stateless Cloudflare proxy, so it costs nothing to run at any scale and stays free
              forever.
            </p>
            <p className={styles.meta}>Svelte 5, TypeScript, IndexedDB, Cloudflare Pages, PWA</p>
            <p className={styles.rowLinks}>
              <ExternalLink href="https://recipejar.app">recipejar.app</ExternalLink>
              <ExternalLink href="https://github.com/sbmagar13/recipe-jar">
                github.com/sbmagar13/recipe-jar
              </ExternalLink>
            </p>
            <a
              href="https://www.producthunt.com/products/recipe-jar?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-recipe-jar"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block"
              aria-label="Recipe Jar on Product Hunt"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="Recipe Jar - Just the recipe, yours to keep. Free, offline, unlimited | Product Hunt"
                width={250}
                height={54}
                className={styles.badgeDay}
                src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1190857&theme=light"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt=""
                aria-hidden
                width={250}
                height={54}
                className={styles.badgeNight}
                src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1190857&theme=dark"
              />
            </a>
          </Row>
        </ul>
      </section>

      <section aria-labelledby="war-stories">
        <SectionTitle id="war-stories">War stories</SectionTitle>
        <ul className={`${styles.rows} ${styles.rowsWide}`} data-cascade="">
          {stories.map((s) => (
            <Row key={s.id} k={plain(s.when)}>
              <h3 className={styles.title}>{s.title}</h3>
              <p className={styles.sub}>{s.tool}</p>
              <p className={styles.body}>{s.body}</p>
            </Row>
          ))}
        </ul>
      </section>

      <section aria-labelledby="journey">
        <SectionTitle id="journey">Journey</SectionTitle>
        <ol className={styles.rows} data-cascade="">
          {MILESTONES.map((m) => (
            <Row key={m.year} k={m.year}>
              <h3 className={styles.title}>{m.title}</h3>
              <p className={styles.body}>{m.description}</p>
            </Row>
          ))}
        </ol>
      </section>

      <section aria-labelledby="skills">
        <SectionTitle id="skills">Skills</SectionTitle>
        <ul className={styles.rows} data-cascade="">
          {(Object.keys(CATEGORY_LABELS) as Category[]).map((cat) => {
            const skills = groups[cat];
            if (!skills.length) return null;
            return (
              <Row key={cat} k={CATEGORY_LABELS[cat]} tight>
                <p className={styles.skills}>
                  {skills.map((s, i) => (
                    <span key={s.id}>
                      <span className={s.highlight ? styles.skillOwn : undefined}>{s.name}</span>{' '}
                      <span className={styles.years}>{s.years}y</span>
                      {i < skills.length - 1 ? ', ' : ''}
                    </span>
                  ))}
                </p>
              </Row>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="education">
        <SectionTitle id="education">Education</SectionTitle>
        <ul className={styles.rows} data-cascade="">
          {EDUCATION.map((edu) => (
            <Row key={edu.degree} k={span(edu.period)} tight>
              <h3 className={styles.title}>{edu.degree}</h3>
              <p className={styles.sub}>
                {edu.institution}, {edu.location}
              </p>
            </Row>
          ))}
        </ul>
      </section>

      <section aria-labelledby="certifications">
        <SectionTitle id="certifications">Certifications and recognition</SectionTitle>
        <ul className={styles.rows} data-cascade="">
          {CERTIFICATIONS.map((cert) => (
            <Row key={cert.title} k={cert.year} tight>
              <h3 className={styles.title}>{cert.title}</h3>
              <p className={styles.sub}>{cert.issuer}</p>
            </Row>
          ))}
        </ul>
      </section>

      <section aria-labelledby="contact">
        <SectionTitle id="contact">Contact</SectionTitle>
        <ul className={styles.rows} data-cascade="">
          <Row k="Email" tight>
            <a href={`mailto:${IDENTITY.email}`} className={`${styles.link} ${styles.contactValue}`}>
              {IDENTITY.email}
            </a>
          </Row>
          <Row k="GitHub" tight>
            <ExternalLink href={IDENTITY.links.github}>
              {IDENTITY.links.github.replace('https://', '')}
            </ExternalLink>
          </Row>
          <Row k="LinkedIn" tight>
            <ExternalLink href={IDENTITY.links.linkedin}>
              {IDENTITY.links.linkedin.replace('https://', '')}
            </ExternalLink>
          </Row>
          <Row k="Blog" tight>
            <ExternalLink href={IDENTITY.links.blog}>
              {IDENTITY.links.blog.replace('https://', '')}
            </ExternalLink>
          </Row>
          <Row k="Resume" tight>
            <a href="/resume.pdf" className={styles.link}>
              /resume.pdf
            </a>
          </Row>
        </ul>
      </section>
    </PageShell>
  );
}
