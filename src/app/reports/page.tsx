import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { REPORTS_BRANCH_URL, formatDrafted, getReports } from '@/lib/reports';
import styles from './reports.module.css';

const TITLE = 'Reports';
const DESCRIPTION =
  'On the first of each month sagarbudhathoki.com drafts a review of the month before from everything it recorded about itself: availability against the SLO, incidents, deploys and the DORA measures, Lighthouse and axe runs, and the user journeys. The decisions are added by hand, the way an SRE team holds a monthly SLO review.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/reports/' },
  openGraph: {
    type: 'website',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    url: '/reports/',
    images: [
      {
        url: '/og/reports.png',
        width: 1200,
        height: 630,
        alt: 'The monthly review: availability, incidents, delivery, quality and journeys, drafted by the system',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Sagar Budhathoki`,
    description: DESCRIPTION,
    images: ['/og/reports.png'],
  },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Reports', url: `${SITE_URL}/reports/` },
]);

export default function ReportsPage() {
  const reports = getReports();

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <PageHeader
        kicker="Reports"
        title="The monthly review"
        lede={
          <>
            On the first of each month the system drafts a review of the month before from everything it
            recorded about itself: availability, incidents, deploys, quality and journeys. The decisions are
            added by hand.
          </>
        }
      />

      {reports.length ? (
        <ol className={styles.rows} data-testid="reports-list">
          {reports.map((r) => (
            <li key={r.month} className={styles.row} data-testid="reports-row" data-month={r.month}>
              <Link href={`/reports/${r.month}/`} className={styles.rowTitle}>
                {r.title}
              </Link>
              <span className={styles.rowWhen}>
                drafted <time dateTime={r.draftedAt}>{formatDrafted(r.draftedAt)}</time>
              </span>
              <span className={styles.rowNotes} data-written={r.hasNotes ? '' : undefined}>
                {r.hasNotes ? 'decisions written' : 'no decisions yet'}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.foot} data-testid="reports-empty">
          Nothing has been reviewed yet. The first review is drafted on the first of next month.
        </p>
      )}

      <p className={styles.foot}>
        Each draft is written by a workflow that reads the same logs as{' '}
        <Link href="/status" className={styles.link}>
          the status page
        </Link>{' '}
        and commits the result to{' '}
        <a href={REPORTS_BRANCH_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
          the reports branch
        </a>
        . The system knows what happened; what to do about it is written under each review by a person, in{' '}
        <code className={styles.code}>content/reports/</code> on main.
      </p>
    </PageShell>
  );
}
