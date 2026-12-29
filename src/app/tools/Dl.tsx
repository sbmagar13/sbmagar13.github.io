import type { ReactNode } from 'react';
import styles from './tools.module.css';

// Results live in a definition list: the term in the quiet ink, the value in
// mono unless it is a sentence (`text`).
export interface Row {
  term: string;
  value: ReactNode;
  text?: boolean;
}

export function Dl({ rows, label }: { rows: Row[]; label?: string }) {
  return (
    <dl className={styles.dl} aria-label={label}>
      {rows.map((r) => (
        <div key={r.term} className={styles.dlRow}>
          <dt>{r.term}</dt>
          <dd className={r.text ? styles.text : undefined}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Always rendered so the live region exists before the first error.
export function ErrorLine({ id, children }: { id?: string; children?: ReactNode }) {
  return (
    <p id={id} className={styles.error} role="status" aria-live="polite">
      {children}
    </p>
  );
}
