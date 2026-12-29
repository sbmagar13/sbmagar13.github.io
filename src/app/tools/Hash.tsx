'use client';

import { useEffect, useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import Copy from './Copy';
import { Dl, ErrorLine, type Row } from './Dl';
import { ALGOS, ALGO_BITS, byteLength, decodeUlid, decodeUuid, digestHex, remark, ulid, uuidV4, uuidV7, type Algo } from './lib/hash';
import { formatMedium } from './lib/time';

const START = 'The quick brown fox jumps over the lazy dog';

type Digests = Record<Algo, string>;
interface Ids {
  v4: string;
  v7: string;
  ulid: string;
}

function fresh(): Ids {
  const now = Date.now();
  return { v4: uuidV4(), v7: uuidV7(now), ulid: ulid(now) };
}

// "29 Dec 2026, 13:00:00.123, local time"
function stamp(ms: number): string {
  return `${formatMedium(ms)}.${String(ms % 1000).padStart(3, '0')}, local time`;
}

export default function Hash() {
  const [text, setText] = useState(START);
  const [digests, setDigests] = useState<Digests | null>(null);
  const [error, setError] = useState('');
  const [ids, setIds] = useState<Ids | null>(null);
  const bytes = useMemo(() => byteLength(text), [text]);
  const chars = useMemo(() => Array.from(text).length, [text]);

  useEffect(() => {
    let stale = false;
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      setError('This browser does not expose crypto.subtle here. It needs a secure context: HTTPS, or localhost.');
      return;
    }
    Promise.all(ALGOS.map((a) => digestHex(a, text)))
      .then((hs) => {
        if (stale) return;
        const out = {} as Digests;
        ALGOS.forEach((a, i) => {
          out[a] = hs[i];
        });
        setDigests(out);
        setError('');
      })
      .catch(() => {
        if (!stale) setError('The browser refused to hash that.');
      });
    return () => {
      stale = true;
    };
  }, [text]);

  // Identifiers are made on the client only, so the server render and the
  // first client render agree.
  useEffect(() => {
    setIds(fresh());
  }, []);

  const aside = remark(text, bytes);
  const pastedUuid = decodeUuid(text);
  const pastedUlid = pastedUuid ? null : decodeUlid(text);

  const rows: Row[] = [
    {
      term: 'Input',
      value: (
        <>
          {bytes.toLocaleString('en-US')} {bytes === 1 ? 'byte' : 'bytes'} of UTF-8
          <span className={styles.quiet}>
            , {chars.toLocaleString('en-US')} {chars === 1 ? 'character' : 'characters'}
          </span>
        </>
      ),
    },
    ...ALGOS.map(
      (a): Row => ({
        term: `${a}, ${ALGO_BITS[a]} bits`,
        value: (
          <span className={styles.valueRow}>
            <span className={styles.value} id={`hash-${a.toLowerCase().replace('-', '')}`}>
              {digests ? digests[a] : <span className={styles.quiet}>computing</span>}
            </span>
            <Copy text={digests ? digests[a] : ''} label={a} />
          </span>
        ),
      }),
    ),
  ];

  const idRow = (term: string, key: keyof Ids, make: () => string, decoded: string, id: string): Row => ({
    term,
    value: (
      <>
        <span className={styles.valueRow}>
          <span className={styles.value} id={id}>
            {ids ? ids[key] : <span className={styles.quiet}>press New</span>}
          </span>
          <button
            type="button"
            className={`${shared.btn} ${styles.copy}`}
            onClick={() => setIds((p) => ({ ...(p ?? fresh()), [key]: make() }))}
            aria-label={`New ${term}`}
          >
            New
          </button>
          <Copy text={ids ? ids[key] : ''} label={term} />
        </span>
        <span className={styles.sub}>{decoded}</span>
      </>
    ),
  });

  const v7Time = ids ? decodeUuid(ids.v7)?.timeMs ?? null : null;
  const ulidTime = ids ? decodeUlid(ids.ulid)?.timeMs ?? null : null;

  return (
    <div>
      <label className={styles.field}>
        <span className={styles.label}>Text</span>
        <textarea
          id="hash-input"
          className={`${styles.textarea} ${styles.textareaShort}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="Type or paste anything"
          aria-describedby="hash-error"
        />
      </label>
      <div className={shared.btnRow}>
        <button type="button" className={shared.btn} onClick={() => setText('')}>
          Clear
        </button>
        <button type="button" className={shared.btn} onClick={() => setText(START)}>
          The fox again
        </button>
      </div>
      <ErrorLine id="hash-error">{error}</ErrorLine>

      <Dl label="Digests" rows={rows} />
      {aside ? <p className={styles.note}>{aside}</p> : null}
      {pastedUuid ? (
        <p className={styles.note}>
          That is a UUID, version {pastedUuid.version}, {pastedUuid.variant} variant.
          {pastedUuid.timeMs !== null
            ? ` A v7 carries its time in the first 48 bits: ${stamp(pastedUuid.timeMs)}.`
            : pastedUuid.version === 4
              ? ' A v4 is random bits and nothing else; there is no time to read out of it.'
              : ''}
        </p>
      ) : null}
      {pastedUlid ? (
        <p className={styles.note}>That is a ULID. Its first ten characters say it was made {stamp(pastedUlid.timeMs)}.</p>
      ) : null}

      <p className={styles.subhead}>Identifiers</p>
      <Dl
        label="Identifiers"
        rows={[
          idRow('UUID v4', 'v4', uuidV4, '122 random bits, no time inside (RFC 9562 section 5.4).', 'hash-uuid4'),
          idRow(
            'UUID v7',
            'v7',
            () => uuidV7(Date.now()),
            v7Time !== null
              ? `Made ${stamp(v7Time)}: 48 bits of Unix milliseconds, then 74 random bits (RFC 9562 section 5.7). Sorts by time.`
              : '48 bits of Unix milliseconds, then 74 random bits (RFC 9562 section 5.7). Sorts by time.',
            'hash-uuid7',
          ),
          idRow(
            'ULID',
            'ulid',
            () => ulid(Date.now()),
            ulidTime !== null
              ? `Made ${stamp(ulidTime)}: 10 characters of time, 16 of randomness, Crockford base32. Sorts by time.`
              : '10 characters of time, 16 of randomness, Crockford base32. Sorts by time.',
            'hash-ulid',
          ),
        ]}
      />
      <p className={styles.note}>
        SHA-1 is here because git and old checksums still use it. It has had a public collision since 2017 (the
        SHAttered attack), so it identifies, it does not protect; SHA-256 and up are the SHA-2 family (FIPS 180-4) and
        have no public collision. MD5 is not in the browser&apos;s Web Crypto API at all. Everything here runs in the
        browser; nothing you type leaves the page.
      </p>
    </div>
  );
}
