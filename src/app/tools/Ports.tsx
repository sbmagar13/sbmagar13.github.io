'use client';

import { useEffect, useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine } from './Dl';
import { PORTS, RANGES, parseQuery, rangeOf, remark, searchPorts } from './lib/ports';

const EXAMPLES = ['22', '443', '3389', '6379', '6443', 'kafka', 'dns'];
const LIMIT = 30;

export default function Ports() {
  const [text, setText] = useState('22');
  // The palette and the cheat sheet deep link here with ?port=6379.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('port');
    if (q && q.length <= 40) setText(q);
  }, []);
  const query = useMemo(() => parseQuery(text), [text]);
  const hits = useMemo(() => searchPorts(query), [query]);
  const aside = remark(query, hits);
  const range = query.kind === 'number' ? rangeOf(query.port) : null;
  const shown = hits.slice(0, LIMIT);

  return (
    <div>
      <label className={styles.field}>
        <span className={styles.label}>Port number or service name</span>
        <input
          id="ports-input"
          className={styles.input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          placeholder="22, or ssh"
          aria-invalid={query.kind === 'error'}
          aria-describedby="ports-error"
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

      <ErrorLine id="ports-error">{query.kind === 'error' ? query.error : ''}</ErrorLine>

      {shown.length > 0 ? (
        <table className={styles.table} id="ports-results">
          <caption className={shared.srOnly}>
            {hits.length === 1 ? 'One matching port' : `${hits.length} matching ports`}
          </caption>
          <thead>
            <tr>
              <th scope="col">Port</th>
              <th scope="col">Service</th>
              <th scope="col">Transport</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={`${p.port}-${p.name}`}>
                <td className={styles.code}>
                  {p.port}
                  {p.end !== undefined ? <span className={styles.sub}>to {p.end}</span> : null}
                </td>
                <td>
                  <span className={styles.service}>{p.name}</span>
                  {p.note ? <span className={styles.sub}>{p.note}</span> : null}
                </td>
                <td className={`${styles.code} ${styles.codeWrap}`}>{p.transport}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {hits.length > LIMIT ? (
        <p className={styles.note}>
          Showing {LIMIT} of {hits.length} matches. Keep typing.
        </p>
      ) : null}

      {range && query.kind === 'number' ? (
        <p className={styles.note}>
          {query.port} is in the {range.name.toLowerCase()} range ({range.from.toLocaleString('en-US')} to{' '}
          {range.to.toLocaleString('en-US')}). {range.description}
        </p>
      ) : null}
      {aside ? <p className={styles.note}>{aside}</p> : null}

      <p className={styles.subhead}>The three ranges</p>
      <Dl
        label="Port ranges"
        rows={RANGES.map((r) => ({
          term: `${r.name}, ${r.from.toLocaleString('en-US')} to ${r.to.toLocaleString('en-US')}`,
          value: r.description,
          text: true,
        }))}
      />
      <p className={styles.note}>
        The assignments follow the IANA Service Name and Transport Protocol Port Number Registry (RFC 6335), with a
        few de facto ones marked as such; {PORTS.length} entries, which is nowhere near all of it. The notes are
        folklore, and should be read as folklore.
      </p>
    </div>
  );
}
