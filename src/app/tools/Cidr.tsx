'use client';

import { useMemo, useState } from 'react';
import styles from './tools.module.css';
import { Dl, ErrorLine } from './Dl';
import { parseCidr, remark } from './lib/cidr';

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

export default function Cidr() {
  const [text, setText] = useState('10.0.0.0/22');
  const res = useMemo(() => parseCidr(text), [text]);

  return (
    <div>
      <label className={styles.field}>
        <span className={styles.label}>Address and prefix</span>
        <input
          id="cidr-input"
          className={styles.input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          inputMode="decimal"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          placeholder="10.0.0.0/22"
          aria-invalid={!res.ok}
          aria-describedby="cidr-error"
        />
      </label>
      <ErrorLine id="cidr-error">{res.ok ? '' : res.error}</ErrorLine>

      {res.ok ? (
        <>
          <Dl
            label="CIDR result"
            rows={[
              { term: 'Network', value: `${res.info.network}/${res.info.prefix}` },
              {
                term: 'Broadcast',
                value:
                  res.info.broadcast ?? (
                    <span className={styles.quiet}>
                      {res.info.prefix === 32 ? 'none, a single host' : 'none, point to point (RFC 3021)'}
                    </span>
                  ),
              },
              { term: 'First usable host', value: res.info.firstHost },
              { term: 'Last usable host', value: res.info.lastHost },
              { term: 'Subnet mask', value: res.info.netmask },
              { term: 'Wildcard mask', value: res.info.wildcard },
              {
                term: 'Usable hosts',
                value: (
                  <>
                    {fmt(res.info.usable)}
                    <span className={styles.quiet}> of {fmt(res.info.total)} addresses</span>
                  </>
                ),
              },
            ]}
          />
          {!res.info.inputIsNetwork ? (
            <p className={styles.note}>
              {res.info.input.split('/')[0]} is a host inside {res.info.network}/{res.info.prefix}, not the network
              address itself.
            </p>
          ) : null}
          {remark(res.info) ? <p className={styles.note}>{remark(res.info)}</p> : null}
        </>
      ) : null}
    </div>
  );
}
