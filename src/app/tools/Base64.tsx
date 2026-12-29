'use client';

import { useState } from 'react';
import styles from './tools.module.css';
import { Dl, ErrorLine } from './Dl';
import { decodeBase64, encodeBase64, looksSecret, utf8Bytes } from './lib/base64';

const START = 'Hello, wörld';

export default function Base64() {
  const [plain, setPlain] = useState(START);
  const [encoded, setEncoded] = useState(() => encodeBase64(START));
  const [urlSafe, setUrlSafe] = useState(false);
  const [error, setError] = useState('');

  const onPlain = (v: string) => {
    setPlain(v);
    setEncoded(encodeBase64(v, urlSafe));
    setError('');
  };

  const onEncoded = (v: string) => {
    setEncoded(v);
    const r = decodeBase64(v);
    if (r.ok) {
      setPlain(r.text);
      setError('');
    } else {
      setError(r.error);
    }
  };

  const onUrlSafe = (next: boolean) => {
    setUrlSafe(next);
    setEncoded(encodeBase64(plain, next));
    setError('');
  };

  const bytes = utf8Bytes(plain).length;
  const chars = Array.from(plain).length;
  const b64chars = encoded.replace(/\s+/g, '').length;

  return (
    <div>
      <div className={styles.pair}>
        <label className={styles.field}>
          <span className={styles.label}>Text</span>
          <textarea
            id="b64-plain"
            className={styles.textarea}
            value={plain}
            onChange={(e) => onPlain(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Type here to encode"
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Base64</span>
          <textarea
            id="b64-encoded"
            className={styles.textarea}
            value={encoded}
            onChange={(e) => onEncoded(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Paste here to decode"
            aria-invalid={error !== ''}
            aria-describedby="b64-error"
          />
        </label>
      </div>

      <div className={styles.between}>
        <label className={styles.toggle}>
          <input id="b64-urlsafe" type="checkbox" checked={urlSafe} onChange={(e) => onUrlSafe(e.target.checked)} />
          URL safe (uses - and _ instead of + and /, no padding)
        </label>
      </div>
      <ErrorLine id="b64-error">{error}</ErrorLine>

      <Dl
        label="Base64 sizes"
        rows={[
          {
            term: 'Size',
            value: `${bytes} bytes (${chars} characters) of text, ${b64chars} characters of base64`,
          },
        ]}
      />
      {looksSecret(plain) ? (
        <p className={styles.note}>
          Base64 is not encryption. Anyone can read this as easily as you just did. If it came out of a config file,
          tell someone, gently.
        </p>
      ) : null}
    </div>
  );
}
