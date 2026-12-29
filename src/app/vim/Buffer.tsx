'use client';

// Presentational Vim buffer: lines, block/bar cursor, target ring, changed-row
// flash, tilde tail, and an airline statusline. Used by both the dojo and the
// attract-mode demo reel. Colours come from the local dark surface in
// vim.module.css; the cursor and live marks use the page's --signal.

import type { VimState } from '@/lib/vim/engine';
import styles from './vim.module.css';

export interface BufferProps {
  state: VimState;
  filename: string;
  rightStatus?: string;
  targetCursor?: { row: number; col: number } | null;
  flashRows?: ReadonlySet<number>;
  minRows?: number;
  narration?: { keys: string; description: string } | null;
  narrationNonce?: number;
  compact?: boolean;
}

export default function Buffer({
  state,
  filename,
  rightStatus,
  targetCursor,
  flashRows,
  minRows = 8,
  narration,
  narrationNonce = 0,
  compact = false,
}: BufferProps) {
  const modeChip = state.mode === 'insert' ? '-- INSERT --' : '-- NORMAL --';
  const textSize = compact ? 'text-[13px] leading-6' : 'text-[15px] leading-7';

  return (
    <div>
      <div className={`${styles.lines} ${compact ? styles.linesCompact : ''} ${textSize}`}>
        {state.lines.map((line, row) => (
          <div key={row} className={`${styles.row} ${flashRows?.has(row) ? styles.flashRow : ''}`}>
            <span className={styles.lineNo}>{row + 1}</span>
            <span className={styles.text}>
              {Array.from({ length: Math.max(line.length, 1) }).map((_, col) => {
                const ch = line[col] ?? ' ';
                const isCursor = row === state.row && col === state.col;
                const isTarget =
                  targetCursor && row === targetCursor.row && col === targetCursor.col;
                return (
                  <span
                    key={col}
                    className={
                      isCursor
                        ? state.mode === 'insert'
                          ? styles.cursorInsert
                          : styles.cursorBlock
                        : isTarget
                          ? styles.target
                          : undefined
                    }
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
          </div>
        ))}
        {Array.from({ length: Math.max(0, minRows - state.lines.length) }).map((_, i) => (
          <div key={`tilde-${i}`} className={styles.row}>
            <span className={styles.lineNo} />
            <span className={styles.tilde}>~</span>
          </div>
        ))}
      </div>

      <div className={styles.status}>
        <span className={`${styles.mode} ${state.mode === 'insert' ? styles.modeInsert : ''}`}>
          {modeChip}
        </span>
        <span className={`${styles.statusCell} ${styles.atSm}`}>{filename}</span>
        <span className={`${styles.statusCell} ${styles.pending}`}>
          {state.pending.length ? state.pending.join('') : ''}
        </span>
        <span className={`${styles.statusCell} ${styles.statusRight}`}>
          {rightStatus ? <span className={styles.atMd}>{rightStatus}</span> : null}
          <span>
            {state.row + 1},{state.col + 1}
          </span>
        </span>
      </div>

      {/* the translator: every executed command, narrated */}
      <div className={styles.narrationBar}>
        {narration ? (
          <span key={narrationNonce} className={styles.narration}>
            <kbd className={styles.narrationKeys}>{narration.keys.replaceAll('Escape', '⎋')}</kbd>
            <span aria-hidden className={styles.narrationArrow}>
              →
            </span>
            <span>{narration.description}</span>
          </span>
        ) : (
          <span className={styles.narrationIdle}>the translator narrates every command you run</span>
        )}
      </div>
    </div>
  );
}
