import type { ReactNode } from 'react';
import SiteNav, { type NavKey } from './SiteNav';
import SiteFooter from './SiteFooter';
import styles from './site.module.css';

// The frame every content page shares: nav, a measured main column, footer.
// `wide` relaxes the column for pages that lay out their own grid (blog
// index, vim dojo); the default is a reading measure.
export function PageShell({
  current,
  wide = false,
  printClean = false,
  children,
}: {
  current?: NavKey;
  wide?: boolean;
  // Drop the nav and footer when printed (the cheat sheet).
  printClean?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={printClean ? `${styles.page} ${styles.printClean}` : styles.page}>
      <SiteNav current={current} />
      <main className={wide ? styles.mainWide : styles.main}>{children}</main>
      <SiteFooter />
    </div>
  );
}

// Page title block: an optional small line above (a date, a section), the
// h1, and a lede in the secondary ink. No eyebrows in caps, no rules.
export function PageHeader({
  kicker,
  title,
  lede,
  children,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={styles.pageHeader}>
      {kicker ? <p className={styles.kicker}>{kicker}</p> : null}
      <h1 className={styles.pageTitle}>{title}</h1>
      {lede ? <p className={styles.pageLede}>{lede}</p> : null}
      {children}
    </header>
  );
}

// Section heading used by content pages. Same voice as the home page.
export function SectionTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={styles.sectionTitle}>
      {children}
    </h2>
  );
}
