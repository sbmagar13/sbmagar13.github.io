import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from '@/components/Site/Link';
import { IDENTITY } from '@/data/career';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import styles from './post.module.css';
import Replay from './Replay';

// Every career fact in this writeup comes from src/data/career.ts
// (the aws war story, the reliability rack, and the 2024 milestone).
// The connective prose around them is structural, not new claims.

const TITLE = 'Redis KEYS and the 19-minute outage';
const DESCRIPTION =
  'Sagar Budhathoki postmortem: a 19-minute production outage from blocking Redis KEYS calls exhausting the JDBC thread pool, and the 68-task reliability fix.';
const CANONICAL = '/writing/redis-keys-outage';
const PUBLISHED = '2026-06-11';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: CANONICAL },
  openGraph: {
    type: 'article',
    title: TITLE,
    description: DESCRIPTION,
    url: CANONICAL,
    publishedTime: PUBLISHED,
    authors: [IDENTITY.links.site],
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  datePublished: PUBLISHED,
  // Reference the Person node from the root layout by @id rather than
  // redeclaring identity here, so the author resolves to the one canonical
  // Person and nothing is duplicated.
  author: { '@id': PERSON_ID },
  mainEntityOfPage: `${IDENTITY.links.site}${CANONICAL}/`,
  url: `${IDENTITY.links.site}${CANONICAL}/`,
};

// Breadcrumb: Home -> the post. There is no /writing index page, so we skip a
// dead middle crumb and point the second crumb straight at this article rather
// than inventing a /writing URL that would 404.
const BREADCRUMB_JSON_LD = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: TITLE, url: `${SITE_URL}${CANONICAL}/` },
]);

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// The sequence, in the order it happened. The only numbers are the two the
// story already has: minute zero and minute nineteen.
const TIMELINE: { k: string; body: ReactNode }[] = [
  {
    k: 'Minute 0',
    body: (
      <>
        <strong>Blocking KEYS calls start against Redis.</strong> KEYS scans the whole keyspace,
        so every caller behind one waits for it to finish.
      </>
    ),
  },
  {
    k: 'Cascade',
    body: (
      <>
        <strong>The waits back up into the application tier.</strong> Requests hold Tomcat/JDBC
        threads while they wait; new requests find no threads left.
      </>
    ),
  },
  {
    k: 'Outage',
    body: (
      <>
        <strong>The platform stops answering.</strong> Not one slow endpoint, not one degraded
        tenant: the whole platform.
      </>
    ),
  },
  {
    k: 'Minute 19',
    body: (
      <>
        <strong>Recovered.</strong> Connection-pool checkout timeouts and tuned RDS parameters go
        in.
      </>
    ),
  },
  {
    k: 'Afterwards',
    body: (
      <>
        <strong>A 68-task reliability program</strong> across 11 epics and 7 sprints, to make sure
        it does not happen again.
      </>
    ),
  },
];

const LESSONS: ReactNode[] = [
  <>
    A cache is a production dependency, not a side detail. One blocking command pattern in Redis
    was enough to take the whole platform down.
  </>,
  <>
    Bound every wait. The durable part of the fix was timeouts at the connection-pool checkout
    boundary: a slow dependency should fail one request, not absorb the entire thread pool.
  </>,
  <>
    The fix is not the postmortem. Preventing recurrence took a structured program (68 tasks, 11
    epics, 7 sprints), not a single patch.
  </>,
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <SectionTitle id={id}>{title}</SectionTitle>
      {children}
    </section>
  );
}

export default function RedisKeysOutagePage() {
  return (
    <PageShell current="writing">
      <div className={styles.progress} data-progress="" aria-hidden="true" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_JSON_LD) }}
      />

      <article className={styles.article}>
        <PageHeader
          kicker={
            <>
              Postmortem, <time dateTime={PUBLISHED}>{DATE.format(new Date(PUBLISHED))}</time>
            </>
          }
          title={TITLE}
          lede="A 19-minute full-platform outage in 2024, traced to blocking Redis KEYS calls exhausting the Tomcat/JDBC thread pool. What happened, what fixed it, and the reliability program that followed."
        >
          <p className={styles.tags}>Aurora, Redis, JDBC, postmortem, SLOs</p>
        </PageHeader>

        <Section id="context" title="Context">
          <div className={styles.prose}>
            <p>
              The platform is a Swedish multi-tenant event-management SaaS with customers across
              Europe: ECS Fargate services behind ALB, Aurora PostgreSQL with schema-per-tenant,
              ElastiCache Redis, Amazon MQ, and tenant routing via a DynamoDB registry. I run it as
              sole platform owner, so the person diagnosing this outage and the person accountable
              for the platform were the same person.
            </p>
          </div>
        </Section>

        <Section id="impact" title="Impact">
          <div className={styles.prose}>
            <p>
              In 2024 the platform took a 19-minute full-platform outage in production. Not one
              slow endpoint, not one degraded tenant: the whole platform, for 19 minutes.
            </p>
          </div>
        </Section>

        <Section id="timeline" title="Timeline">
          <Replay />
          <ol className={styles.rows}>
            {TIMELINE.map((t, i) => (
              <li key={t.k} className={styles.row} data-stage={i}>
                <span className={styles.key}>{t.k}</span>
                <p className={styles.rowBody}>{t.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="root-cause" title="Root cause">
          <div className={styles.prose}>
            <p>
              The trigger was blocking Redis <code>KEYS</code> calls. <code>KEYS</code> is a
              blocking, full-keyspace scan, so every caller behind one waits until it finishes.
              Those waits backed up into the application tier and exhausted the Tomcat/JDBC thread
              pool: requests held threads while they waited, new requests found no threads left,
              and the platform stopped answering.
            </p>
          </div>
        </Section>

        <Section id="resolution" title="Resolution">
          <div className={styles.prose}>
            <p>
              Two fixes went in: connection-pool checkout timeouts, so a request that cannot get a
              connection fails fast instead of holding a thread indefinitely, and tuned RDS
              parameters.
            </p>
          </div>
        </Section>

        <Section id="follow-through" title="Follow-through">
          <div className={styles.prose}>
            <p>
              The incident fix was the small part. From the postmortem I drove a 68-task
              reliability program across 11 epics and 7 sprints to prevent recurrence.
            </p>
          </div>
        </Section>

        <Section id="lessons" title="Lessons">
          <ol className={styles.rows}>
            {LESSONS.map((l, i) => (
              <li key={i} className={styles.row}>
                <span className={styles.key}>{i + 1}</span>
                <p className={styles.rowBody}>{l}</p>
              </li>
            ))}
          </ol>
          <p className={styles.note}>
            Every fact above (the 19 minutes, the KEYS calls, the thread pool, the 68 tasks) comes
            from the same data file that drives the rest of this site.
          </p>
        </Section>

        <footer className={styles.author}>
          <p className={styles.authorName}>{IDENTITY.name}</p>
          <p className={styles.authorTitle}>{IDENTITY.title}</p>
          <p className={styles.authorBody}>
            Sole owner of the platform in this story. The plain-text career surface is at{' '}
            <Link href="/work" className={styles.link}>
              /work
            </Link>
            , and the{' '}
            <Link href="/" className={styles.link}>
              home page
            </Link>{' '}
            is a working model of the platform, with this outage as one of the things you can
            replay.
          </p>
        </footer>
      </article>
    </PageShell>
  );
}
