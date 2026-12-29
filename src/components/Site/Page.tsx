import type { ReactNode } from 'react';
import type React from 'react';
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

// A string split into words that rise in one after another (the .word
// rule in globals.css). Anything that is not a plain string is left alone.
export function Words({ text }: { text: ReactNode }) {
  if (typeof text !== 'string') return <>{text}</>;
  const words = text.split(' ');
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          <span className="word" style={{ '--w': i } as React.CSSProperties}>
            {w}
          </span>
          {i < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  );
}

// Page title block: an optional small line above (a date, a section), the
// h1, and a lede in the secondary ink. No eyebrows in caps, no rules.
export function PageHeader({
  kicker,
  title,
  lede,
  aside,
  children,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  // Something to the right of the title block on wide screens (a game's glyph).
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={aside ? `${styles.pageHeader} ${styles.pageHeaderAside}` : styles.pageHeader}>
      <div className={styles.pageHeaderText}>
        {kicker ? <p className={styles.kicker}>{kicker}</p> : null}
        <h1 className={styles.pageTitle}>
          <Words text={title} />
        </h1>
        {lede ? <p className={styles.pageLede}>{lede}</p> : null}
        {children}
      </div>
      {aside ? <div className={styles.pageHeaderSide}>{aside}</div> : null}
    </header>
  );
}

// Section heading used by content pages. Same voice as the home page.
export function SectionTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={styles.sectionTitle} data-reveal="">
      {children}
    </h2>
  );
}
