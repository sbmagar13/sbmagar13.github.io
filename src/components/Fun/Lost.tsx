'use client';

import { useEffect, useState } from 'react';
import { unlockDiscovery } from '@/lib/discoveries';
import { recordVisit } from '@/lib/visited';
import { kathmanduLine } from './status';
import shared from '@/components/Play/play.module.css';
import styles from './fun.module.css';

// The 404 page's live bits. A static export cannot know which path was
// asked for, but the browser can, so the shell line fills in after mount.
export function LostPath() {
  const [path, setPath] = useState('./the-page-you-wanted');
  useEffect(() => {
    const p = window.location.pathname.replace(/\/$/, '');
    if (p) setPath(`.${p}`);
    unlockDiscovery('lost');
    // The map has a room for this too.
    recordVisit('/404');
  }, []);
  return (
    <code className="font-mono text-[0.9375rem] text-ink-2">cat: {path}: No such file or directory</code>
  );
}

const SILENCED = 'Pager silenced. The on-call engineer has muted you, which is fair.';

// "Page the owner". It does nothing, which is what paging someone about a
// 404 should do, and it says so with a straight face.
export function PageOwner() {
  const [times, setTimes] = useState(0);
  const [line, setLine] = useState('');
  const page = () => {
    const n = times + 1;
    setTimes(n);
    if (n === 1) setLine(`Paged. ${kathmanduLine(new Date())} The page will still be missing in the morning.`);
    else if (n === 2) setLine('Paged again. That is called escalation, and it is frowned upon.');
    else setLine(SILENCED);
  };
  return (
    <div>
      <button type="button" className={shared.btn} onClick={page} disabled={times >= 3}>
        {times === 0 ? 'Page the owner' : times < 3 ? 'Page again' : 'Muted'}
      </button>
      <p className={styles.paged} role="status" aria-live="polite">
        {line}
      </p>
    </div>
  );
}
