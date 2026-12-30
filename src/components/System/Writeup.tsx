'use client';

// =============================================================================
// The write-up panel: the postmortem the platform wrote, shown under the log
// as rendered-looking plain text, with copy, download and close. A panel, not
// a dialog: focus moves in when it opens and back to the button when it
// closes, and Escape closes it from anywhere inside.
// =============================================================================

import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { drillEvent } from '@/lib/drill';
import ShareButton from '@/components/Play/ShareButton';
import styles from './system.module.css';

interface Block {
  kind: 'h1' | 'h2' | 'pre';
  text: string;
}

// Headings become headings; everything between them is kept as written, in
// a pre that wraps. No Markdown renderer: the text already reads as a document.
export function blocksOf(md: string): Block[] {
  const out: Block[] = [];
  let buf: string[] = [];
  const flush = () => {
    while (buf.length && buf[0].trim() === '') buf.shift();
    while (buf.length && buf[buf.length - 1].trim() === '') buf.pop();
    if (buf.length) out.push({ kind: 'pre', text: buf.join('\n') });
    buf = [];
  };
  for (const line of md.split('\n')) {
    if (line.startsWith('# ')) {
      flush();
      out.push({ kind: 'h1', text: line.slice(2) });
    } else if (line.startsWith('## ')) {
      flush();
      out.push({ kind: 'h2', text: line.slice(3) });
    } else {
      buf.push(line);
    }
  }
  flush();
  return out;
}

export default function Writeup({ md, name, onClose }: { md: string; name: string; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const blocks = useMemo(() => blocksOf(md), [md]);

  // Focus moves into the panel when it opens, and again when it is rewritten.
  useEffect(() => {
    ref.current?.focus();
  }, [md]);

  // Opening the write-up is the drill's last step.
  useEffect(() => {
    drillEvent('writeup');
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    onClose();
  };

  const download = () => {
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section
      ref={ref}
      id="writeup"
      className={styles.writeup}
      tabIndex={-1}
      aria-labelledby="writeup-label"
      onKeyDown={onKeyDown}
    >
      <div className={styles.writeupHead}>
        <p id="writeup-label" className={styles.writeupKicker}>
          Postmortem, Markdown. <span className={styles.writeupName}>{name}</span>
        </p>
        <div className={styles.writeupActions}>
          <ShareButton text={md} title="Postmortem" label="Copy markdown" />
          <button type="button" className={styles.writeupBtn} onClick={download}>
            Download .md
          </button>
          <button type="button" className={styles.writeupBtn} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div className={styles.writeupBody} tabIndex={0} role="region" aria-label="Postmortem text">
        {blocks.map((b, i) =>
          b.kind === 'h1' ? (
            <h3 key={i}>{b.text}</h3>
          ) : b.kind === 'h2' ? (
            <h4 key={i}>{b.text}</h4>
          ) : (
            <pre key={i}>{b.text}</pre>
          ),
        )}
      </div>
    </section>
  );
}
