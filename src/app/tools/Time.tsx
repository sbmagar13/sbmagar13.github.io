'use client';

import { useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine } from './Dl';
import { useNow } from './useNow';
import { UNIT_LABEL, formatLocal, parseInstant, relative, remark, timeZoneName } from './lib/time';

export default function Time() {
  const now = useNow(30_000);
  // null until the visitor types: the field starts out holding "now".
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? (now !== null ? String(Math.floor(now / 1000)) : '');
  const res = now !== null ? parseInstant(value, now) : null;

  return (
    <div>
      <div className={styles.row}>
        <label className={styles.field}>
          <span className={styles.label}>Unix seconds, milliseconds, or an ISO date</span>
          <input
            id="time-input"
            className={styles.input}
            value={value}
            onChange={(e) => setTyped(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            placeholder="1700000000 or 2023-11-14T22:13:20Z"
            aria-invalid={res !== null && !res.ok}
            aria-describedby="time-error"
          />
        </label>
        <button type="button" className={shared.btn} onClick={() => setTyped(String(Math.floor(Date.now() / 1000)))}>
          Now
        </button>
      </div>
      <ErrorLine id="time-error">{res && !res.ok ? res.error : ''}</ErrorLine>

      {res && res.ok && now !== null ? (
        <Dl
          label="Timestamp result"
          rows={[
            { term: 'Read as', value: UNIT_LABEL[res.unit], text: true },
            { term: 'UTC', value: new Date(res.ms).toISOString() },
            { term: `Local (${timeZoneName()})`, value: formatLocal(res.ms) },
            { term: 'Unix seconds', value: String(Math.floor(res.ms / 1000)) },
            { term: 'Unix milliseconds', value: String(res.ms) },
            { term: 'Relative', value: relative(res.ms, now), text: true },
          ]}
        />
      ) : null}
      {res && res.ok && now !== null && remark(res.ms, now) ? <p className={styles.note}>{remark(res.ms, now)}</p> : null}
    </div>
  );
}
