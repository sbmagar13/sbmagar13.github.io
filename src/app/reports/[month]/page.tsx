import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { renderMarkdown } from '@/lib/markdown';
import { REPORTS_BRANCH_URL, formatDrafted, getReport, getReports, monthLabel } from '@/lib/reports';
import styles from '../reports.module.css';

// One page per drafted month. The set is closed at build time (the JSON
// the report workflow writes), so anything else is a 404, not a build.
export const dynamicParams = false;

type Params = Promise<{ month: string }>;

export function generateStaticParams() {
  return getReports().map((r) => ({ month: r.month }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { month } = await params;
  const report = getReport(month);
  if (!report) notFound();
  const label = monthLabel(month);
  const title = `${label} review`;
  const description = `The monthly review of sagarbudhathoki.com for ${label}: availability against the SLO, incidents, deploys, quality runs and journeys, drafted by the system on ${formatDrafted(report.draftedAt)}, with the decisions added by hand.`;
  const canonical = `/reports/${month}/`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      title: `${title} | Sagar Budhathoki`,
      description,
      url: canonical,
      publishedTime: report.draftedAt,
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
      title: `${title} | Sagar Budhathoki`,
      description,
      images: ['/og/reports.png'],
    },
  };
}

// remark-gfm emits a bare <table>; each one is wrapped in a focusable block
// that scrolls sideways on a phone, so the page itself never does.
function wrapTables(html: string): string {
  return html
    .replace(/<table>/g, `<div class="${styles.tableWrap}" tabindex="0"><table>`)
    .replace(/<\/table>/g, '</table></div>');
}

export default async function ReportPage({ params }: { params: Params }) {
  const { month } = await params;
  const report = getReport(month);
  if (!report) notFound();

  const label = monthLabel(month);
  const drafted = formatDrafted(report.draftedAt);
  const bodyHtml = wrapTables(await renderMarkdown(report.markdown));
  const notesHtml = report.notes ? wrapTables(await renderMarkdown(report.notes)) : null;

  const crumbs = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Reports', url: `${SITE_URL}/reports/` },
    { name: label, url: `${SITE_URL}/reports/${month}/` },
  ]);

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <PageHeader
        kicker="Monthly review"
        title={label}
        lede={
          <>
            Drafted by the system on <time dateTime={report.draftedAt}>{drafted}</time> from the probe log, the
            deploy log, the incidents, the quality runs and the journeys.
          </>
        }
      />

      <article className={styles.body} data-testid="report-body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />

      <section className={styles.section} aria-labelledby="decisions-h">
        <h2 id="decisions-h" className={styles.h2}>
          Decisions
        </h2>
        {notesHtml ? (
          <div
            className={`${styles.body} ${styles.notes}`}
            data-testid="report-notes"
            data-state="written"
            dangerouslySetInnerHTML={{ __html: notesHtml }}
          />
        ) : (
          <p className={styles.empty} data-testid="report-notes" data-state="empty">
            No decisions written yet. They go in <code className={styles.code}>content/reports/{month}.md</code> on
            main.
          </p>
        )}
      </section>

      <p className={styles.foot}>
        The numbers above come from the same logs as{' '}
        <Link href="/status" className={styles.link}>
          the status page
        </Link>
        , the checks from{' '}
        <Link href="/runbook" className={styles.link}>
          the runbook
        </Link>
        , and the draft itself lives on{' '}
        <a href={REPORTS_BRANCH_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
          the reports branch
        </a>
        .{' '}
        <Link href="/reports" className={styles.link}>
          All reviews
        </Link>
        .
      </p>
    </PageShell>
  );
}
