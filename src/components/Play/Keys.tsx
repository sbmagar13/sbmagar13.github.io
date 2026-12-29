import type { ReactNode } from 'react';
import styles from './play.module.css';

export interface KeyHint {
  // The keys, each drawn as a key cap: ['←', '→'], ['Enter'], ['1', 'to', '4'].
  // A lowercase word like 'to' or 'or' is drawn as plain text between caps.
  keys: string[];
  // What they do, two or three words.
  does: ReactNode;
}

const JOINERS = new Set(['to', 'or', 'then', '/']);

// The keyboard legend under a game: which keys do what. Hidden on devices
// without a pointer that hovers, where there are no keys to speak of.
export default function Keys({ items, label = 'Keys' }: { items: KeyHint[]; label?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={styles.keys} aria-label="Keyboard shortcuts">
      <li className={styles.keysLabel}>{label}</li>
      {items.map((it, i) => (
        <li key={i} className={styles.keysItem}>
          <span className={styles.keysCaps}>
            {it.keys.map((k, j) =>
              JOINERS.has(k) ? (
                <span key={j} className={styles.keysJoin}>
                  {k}
                </span>
              ) : (
                <kbd key={j} className={styles.kbd}>
                  {k}
                </kbd>
              ),
            )}
          </span>
          <span className={styles.keysDoes}>{it.does}</span>
        </li>
      ))}
    </ul>
  );
}
