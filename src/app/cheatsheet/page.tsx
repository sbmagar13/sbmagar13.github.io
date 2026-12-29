import type { Metadata } from 'next';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import PrintButton from './PrintButton';
import Sheet from './Sheet';
import styles from './cheatsheet.module.css';

const TITLE = 'Cheat sheet';
const DESCRIPTION =
  'One printable page of the numbers an operator looks up every week: exit codes, signals, ports, HTTP status codes, the nines, the latency ladder, cron fields, chmod bits and byte units, each from a named source.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/cheatsheet/' },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: '/cheatsheet/',
    images: [
      { url: '/og/cheatsheet.png', width: 1200, height: 630, alt: 'The operator cheat sheet from sagarbudhathoki.com' },
    ],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/og/cheatsheet.png'] },
};

const CRUMBS = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Learn', url: `${SITE_URL}/learn/` },
  { name: 'Cheat sheet', url: `${SITE_URL}/cheatsheet/` },
]);

export default function CheatSheetPage() {
  return (
    <PageShell current="learn" wide printClean>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(CRUMBS) }} />
      <div className={styles.root}>
        <div className={styles.head}>
          <PageHeader
            kicker="One page, for the wall"
            title="Cheat sheet"
            lede="The numbers that come up every week, on one sheet, every one of them from a named source. Print it, pin it, and pretend you never look at it."
          >
            <div className={`${styles.actions} ${styles.noPrint}`}>
              <PrintButton />
              <p className={styles.fits}>Fits one sheet of A4 or Letter, both sides if your printer insists.</p>
            </div>
            <p className={styles.fromTop}>sagarbudhathoki.com/cheatsheet</p>
          </PageHeader>
        </div>

        <Sheet />

        <p className={styles.sources}>
          Sources: the IANA Service Name and Port Number Registry (RFC 6335), RFC 9110 for HTTP, man 7 signal and the
          Bash manual for exit codes, Colin Scott&apos;s latency chart at its 2020 setting, and the availability
          arithmetic from the SRE book. The jokes are the author&apos;s.
        </p>
        <p className={styles.from}>sagarbudhathoki.com/cheatsheet</p>
      </div>
    </PageShell>
  );
}
