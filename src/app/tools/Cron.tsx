'use client';

import { useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine } from './Dl';
import { useNow } from './useNow';
import { FIELD_NAMES, describe, nextRuns, parseCron, remark } from './lib/cron';
import { formatShort, relative, timeZoneName } from './lib/time';

const EXAMPLES = ['*/5 * * * *', '0 9 * * 1-5', '30 2 * * 1', '0 */2 1 1 *', '0 0 13 * 5', '@weekly'];

export default function Cron() {
  const [text, setText] = useState('*/5 * * * *');
  const now = useNow(30_000);
  const parsed = useMemo(() => parseCron(text), [text]);
  const runs = useMemo(
    () => (parsed.ok && now !== null ? nextRuns(parsed.cron, now, 5) : null),
    [parsed, now],
  );
  const zone = now !== null ? timeZoneName() : 'your time zone';
  const aside = parsed.ok ? remark(parsed.cron) : null;

  return (
    <div>
      <label className={styles.field}>
        <span className={styles.label}>Expression</span>
        <input
          id="cron-input"
          className={styles.input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          placeholder="*/5 * * * *"
          aria-invalid={!parsed.ok}
          aria-describedby="cron-error"
        />
      </label>

      {parsed.ok ? (
        <ol className={styles.fields} aria-label="Fields">
          {parsed.cron.source.split(' ').map((token, i) => (
            <li key={FIELD_NAMES[i]}>
              <span className={styles.fieldValue}>{token}</span>
              <span className={styles.fieldName}>{FIELD_NAMES[i]}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <ul className={styles.examples}>
        <li className={styles.examplesLabel}>Try</li>
        {EXAMPLES.map((e) => (
          <li key={e}>
            <button type="button" className={`${shared.btn} ${styles.mono}`} onClick={() => setText(e)}>
              {e}
            </button>
          </li>
        ))}
      </ul>

      <ErrorLine id="cron-error">{parsed.ok ? '' : parsed.error}</ErrorLine>

      {parsed.ok ? (
        <Dl
          label="Cron result"
          rows={[
            { term: 'Meaning', value: describe(parsed.cron), text: true },
            {
              term: `Next 5 runs (${zone})`,
              value:
                runs === null ? (
                  <span className={styles.quiet}>Working it out</span>
                ) : runs.length === 0 ? (
                  <span className={styles.quiet}>
                    No runs in the next 4 years. Does that day exist? A 31st of February never comes.
                  </span>
                ) : (
                  <ol className={styles.runs}>
                    {runs.map((d) => (
                      <li key={d.getTime()}>
                        <span>{formatShort(d.getTime())}</span>
                        <span className={styles.quiet}>{relative(d.getTime(), now ?? d.getTime())}</span>
                      </li>
                    ))}
                  </ol>
                ),
            },
          ]}
        />
      ) : null}
      {aside ? <p className={styles.note}>{aside}</p> : null}
    </div>
  );
}
