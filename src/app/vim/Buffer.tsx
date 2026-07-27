'use client';

// Presentational Vim buffer: lines, block/bar cursor, target ring, changed-row
// flash, tilde tail, and an airline statusline. Used by both the dojo and the
// attract-mode demo reel.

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
  const modeColor = state.mode === 'insert' ? 'bg-emerald-300/90' : 'bg-cyan-300/90';
  const textSize = compact ? 'text-[13px] leading-6' : 'text-[15px] leading-7';

  return (
    <div className={styles.crt}>
      <div className={`px-4 ${compact ? 'py-2' : 'py-3'} font-mono ${textSize}`}>
        {state.lines.map((line, row) => (
          <div key={row} className={`flex ${flashRows?.has(row) ? styles.flashRow : ''}`}>
            <span className="w-8 select-none pr-3 text-right text-slate-600">{row + 1}</span>
            <span className="whitespace-pre">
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
                          ? `${styles.cursorInsert} text-slate-100`
                          : styles.cursorBlock
                        : isTarget
                          ? 'rounded-sm bg-purple-400/30 text-purple-200 ring-1 ring-purple-300/70'
                          : 'text-slate-300'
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
          <div key={`tilde-${i}`} className="flex">
            <span className="w-8 pr-3" />
            <span className="text-slate-700">~</span>
          </div>
        ))}
      </div>

      <div className="flex items-stretch border-t border-slate-800 bg-slate-900/90 font-mono text-xs">
        <span
          className={`flex items-center whitespace-nowrap px-3 py-1.5 font-bold text-slate-950 ${modeColor}`}
        >
          {modeChip}
        </span>
        <span className="hidden items-center whitespace-nowrap px-3 text-slate-500 sm:flex">
          {filename}
        </span>
        <span className="flex items-center px-2 text-amber-300">
          {state.pending.length ? state.pending.join('') : ''}
        </span>
        <span className="ml-auto flex items-center gap-4 whitespace-nowrap px-3 text-slate-500">
          {rightStatus ? <span className="hidden md:inline">{rightStatus}</span> : null}
          <span>
            {state.row + 1},{state.col + 1}
          </span>
        </span>
      </div>

      {/* the translator: every executed command, narrated */}
      <div className="flex min-h-8 items-center gap-2 border-t border-slate-800/60 bg-[#0B0E13] px-4 py-1.5 font-mono text-xs">
        {narration ? (
          <span key={narrationNonce} className={`${styles.narration} flex items-baseline gap-2`}>
            <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-cyan-200">
              {narration.keys.replaceAll('Escape', '⎋')}
            </kbd>
            <span aria-hidden className="text-slate-600">→</span>
            <span className="text-slate-400">{narration.description}</span>
          </span>
        ) : (
          <span className="text-slate-600">the translator narrates every command you run</span>
        )}
      </div>
    </div>
  );
}
