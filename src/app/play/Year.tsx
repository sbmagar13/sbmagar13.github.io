'use client';

import { useEffect, useRef, useState } from 'react';
import { SectionTitle } from '@/components/Site/Page';
import { dayIndex } from '@/components/Play/lib';
import { GAMES } from './games';
import { buildYear, countByDay, labelOf, levelOf, summaryOf, type YearData } from './calendar';
import styles from './play.module.css';

const DAILIES = GAMES.filter((g) => g.tags.includes('daily')).map((g) => g.slug);
const WEEKDAYS: [number, string][] = [
  [1, 'Mon'],
  [3, 'Wed'],
  [5, 'Fri'],
];

function storageKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) out.push(k);
    }
  } catch {
    // storage blocked: nothing to draw
  }
  return out;
}

// The last 52 weeks as a calendar, one cell per day, filled by how many
// dailies were played. Reads this browser's storage after mount; the server
// render has no section, and neither does a browser that has played nothing.
export default function Year() {
  const [data, setData] = useState<YearData | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const counts = countByDay(storageKeys(), DAILIES);
    if (counts.size === 0) return;
    setData(buildYear(counts, dayIndex()));
  }, []);

  useEffect(() => {
    if (!data) return;
    // On a narrow screen the grid scrolls inside its box; start at the right
    // edge, where this week is.
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
    // The title carries data-reveal, and the reveal observer ran before this
    // section existed. Mark it in by hand or it stays at opacity 0.
    const h = document.getElementById('year-title');
    if (h && h.dataset.in === undefined) h.dataset.in = 'now';
  }, [data]);

  if (!data) return null;
  const total = DAILIES.length;

  return (
    <section className={styles.year} aria-labelledby="year-title">
      <SectionTitle id="year-title">Your year</SectionTitle>
      <div className={styles.yearWrap}>
        <div className={styles.yearDays} aria-hidden="true">
          {WEEKDAYS.map(([row, name]) => (
            <span key={name} style={{ gridRow: row }}>
              {name}
            </span>
          ))}
        </div>
        <div className={styles.yearScroll} ref={scroller}>
          <div className={styles.yearMonths} aria-hidden="true">
            {data.months.map((m) => (
              <span key={`${m.col}-${m.label}`} style={{ gridColumn: m.col + 1 }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className={styles.yearGrid} role="group" aria-label="Dailies played per day, the last 52 weeks">
            {data.cells.map((c) => {
              const label = `${labelOf(c.day)}, ${c.count} of ${total} dailies`;
              return (
                <span key={c.day} className={styles.yearCell} data-level={levelOf(c.count)} role="img" title={label} aria-label={label} />
              );
            })}
          </div>
        </div>
      </div>
      <p className={styles.yearNote}>{summaryOf(data)}</p>
    </section>
  );
}
