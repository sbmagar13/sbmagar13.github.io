'use client';

import { useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine, type Row } from './Dl';
import { useNow } from './useNow';
import {
  SAMPLE_TOKEN,
  TIME_CLAIMS,
  TIME_CLAIM_LABEL,
  claimMs,
  claimPhrase,
  decodeJwt,
  pretty,
  remark,
  status,
} from './lib/jwt';
import { formatMedium } from './lib/time';

export default function Jwt() {
  const [text, setText] = useState(SAMPLE_TOKEN);
  const now = useNow(30_000);
  const res = useMemo(() => decodeJwt(text), [text]);

  let rows: Row[] = [];
  if (res.ok) {
    const { jwt } = res;
    const exp = claimMs(jwt.payload.exp);
    const nbf = claimMs(jwt.payload.nbf);
    const bad = now !== null && ((exp !== null && exp < now) || (nbf !== null && nbf > now));

    rows = [
      {
        term: 'Status',
        value:
          now === null ? (
            <span className={styles.quiet}>Checking the clock</span>
          ) : (
            <span className={bad ? styles.live : undefined}>{status(jwt, now)}</span>
          ),
        text: true,
      },
      {
        term: 'Algorithm',
        value: `${jwt.alg ?? 'not given'}${jwt.typ ? `, type ${jwt.typ}` : ''}`,
      },
      { term: 'Header', value: <pre className={styles.pre}>{pretty(jwt.header)}</pre> },
      { term: 'Payload', value: <pre className={styles.pre}>{pretty(jwt.payload)}</pre> },
    ];

    for (const claim of TIME_CLAIMS) {
      if (!(claim in jwt.payload)) continue;
      const ms = claimMs(jwt.payload[claim]);
      rows.push({
        term: TIME_CLAIM_LABEL[claim],
        value:
          ms === null ? (
            <span className={styles.quiet}>{String(jwt.payload[claim])} is not a number of seconds</span>
          ) : now === null ? (
            String(jwt.payload[claim])
          ) : (
            <>
              {formatMedium(ms)}
              <span className={styles.quiet}>, {claimPhrase(claim, ms, now)}</span>
            </>
          ),
      });
    }

    rows.push({
      term: 'Signature',
      value: jwt.signature ? (
        <>
          {jwt.signature}
          <span className={styles.quiet}>, not verified here</span>
        </>
      ) : (
        <span className={styles.quiet}>empty, this token is unsigned</span>
      ),
    });
  }

  return (
    <div>
      <label className={styles.field}>
        <span className={styles.label}>Token</span>
        <textarea
          id="jwt-input"
          className={`${styles.textarea} ${styles.textareaShort}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="eyJhbGciOi..."
          aria-invalid={!res.ok}
          aria-describedby="jwt-error"
        />
      </label>
      <div className={shared.btnRow}>
        <button type="button" className={shared.btn} onClick={() => setText('')}>
          Clear
        </button>
        <button type="button" className={shared.btn} onClick={() => setText(SAMPLE_TOKEN)}>
          Use the sample token
        </button>
      </div>
      <ErrorLine id="jwt-error">{res.ok ? '' : res.error}</ErrorLine>

      {res.ok ? <Dl label="JWT result" rows={rows} /> : null}
      {res.ok && now !== null && remark(res.jwt, now) ? <p className={styles.note}>{remark(res.jwt, now)}</p> : null}

      <p className={styles.note}>
        The signature is not checked here. A JWT is readable by anyone, since the header and payload are only base64url
        encoded, but proving it is genuine needs the issuer&apos;s secret or public key. Nothing you paste leaves this
        page.
      </p>
    </div>
  );
}
