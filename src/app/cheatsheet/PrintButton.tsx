'use client';

import styles from '@/components/Play/play.module.css';

// The one interactive thing on the sheet: hand the page to the printer.
export default function PrintButton() {
  return (
    <button type="button" className={styles.btn} onClick={() => window.print()}>
      Print this
    </button>
  );
}
