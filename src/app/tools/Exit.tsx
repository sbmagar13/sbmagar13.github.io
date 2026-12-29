'use client';

import { useEffect, useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine, type Row } from './Dl';
import { ARCH_NOTE, SIGNALS, parseExit, remark } from './lib/exit';

const EXAMPLES = ['0', '1', '2', '126', '127', '130', '137', '143', '255'];

export default function Exit() {
  const [text, setText] = useState('137');
  // The palette deep links here with ?code=143.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('code');
    if (q && /^\d{1,3}$/.test(q)) setText(q);
  }, []);
  const res = useMemo(() => parseExit(text), [text]);
  const info = res.ok ? res.info : null;
  const aside = info ? remark(info.code) : null;

  const rows: Row[] = [];
  if (info) {
    rows.push({ term: 'In short', value: info.title, text: true });
    rows.push({ term: 'Meaning', value: info.meaning, text: true });
    if (info.signal) {
      rows.push({
        term: 'Signal',
        value: (
          <>
            {info.signal.name} ({info.signal.num})
            <span className={styles.quiet}>
              , default action: {info.signal.action}
              {info.signal.uncatchable ? ', cannot be caught' : ''}
            </span>
          </>
        ),
      });
    }
    rows.push({ term: 'Docker and Kubernetes', value: info.containers, text: true });
    if (info.reproduce) rows.push({ term: 'Try it', value: info.reproduce });
  }

  return (
    <div>
      <label className={styles.field}>
        <span className={styles.label}>Exit code</span>
        <input
          id="exit-input"
          className={`${styles.input} ${styles.inputShort}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          inputMode="numeric"
          maxLength={6}
          spellCheck={false}
          autoComplete="off"
          placeholder="137"
          aria-invalid={!res.ok}
          aria-describedby="exit-error"
        />
      </label>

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

      <ErrorLine id="exit-error">{res.ok ? '' : res.error}</ErrorLine>

      {info ? <Dl label="Exit code result" rows={rows} /> : null}
      {aside ? <p className={styles.note}>{aside}</p> : null}

      <p className={styles.subhead}>Signals</p>
      <table className={styles.table}>
        <caption className={shared.srOnly}>
          Signals by number, with the default action and how each is usually sent. The signal name sets the exit code
          above.
        </caption>
        <thead>
          <tr>
            <th scope="col">Signal</th>
            <th scope="col">Default</th>
            <th scope="col">Usually sent by</th>
          </tr>
        </thead>
        <tbody>
          {SIGNALS.map((s) => {
            const hit = info?.signal?.num === s.num;
            return (
              <tr key={s.num} className={hit ? styles.hit : undefined} aria-current={hit ? 'true' : undefined}>
                <td>
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => setText(String(128 + s.num))}
                    aria-label={`${s.name}, signal ${s.num}, exit code ${128 + s.num}`}
                  >
                    {s.name}
                  </button>
                  <span className={styles.sub}>
                    {s.num}, exit {128 + s.num}
                  </span>
                </td>
                <td>{s.action}</td>
                <td>{s.sent}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={styles.note}>{ARCH_NOTE}</p>
      <p className={styles.note}>
        The 128 + n rule is the shell&apos;s: bash, zsh and sh all report a process that died from signal n this way,
        and Docker and Kubernetes pass the number through. Sources: the exit status section of the bash manual,
        signal(7), and sysexits(3).
      </p>
    </div>
  );
}
