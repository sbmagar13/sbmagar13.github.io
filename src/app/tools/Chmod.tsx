'use client';

import { useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine } from './Dl';
import {
  PERM,
  SPECIAL,
  SPECIALS,
  WHAT,
  WHO,
  describe,
  has,
  parseOctal,
  parseSymbolic,
  remark,
  toOctal,
  toSymbolic,
  type Special,
  type What,
  type Who,
} from './lib/chmod';

const WHO_LABEL: Record<Who, string> = { owner: 'Owner', group: 'Group', others: 'Others' };
const WHAT_LABEL: Record<What, string> = { read: 'Read', write: 'Write', exec: 'Execute' };
const SPECIAL_LABEL: Record<Special, string> = { setuid: 'setuid', setgid: 'setgid', sticky: 'sticky bit' };

export default function Chmod() {
  const [mode, setMode] = useState(0o755);
  const [octal, setOctal] = useState('755');
  const [sym, setSym] = useState('rwxr-xr-x');
  const [error, setError] = useState('');

  const apply = (next: number) => {
    setMode(next);
    setOctal(toOctal(next));
    setSym(toSymbolic(next));
    setError('');
  };

  const onOctal = (v: string) => {
    setOctal(v);
    const r = parseOctal(v);
    if (r.ok) {
      setMode(r.mode);
      setSym(toSymbolic(r.mode));
      setError('');
    } else {
      setError(r.error);
    }
  };

  const onSym = (v: string) => {
    setSym(v);
    const r = parseSymbolic(v);
    if (r.ok) {
      setMode(r.mode);
      setOctal(toOctal(r.mode));
      setError('');
    } else {
      setError(r.error);
    }
  };

  // Leaving a half typed field snaps it back to the last good mode.
  const snap = () => {
    setOctal(toOctal(mode));
    setSym(toSymbolic(mode));
    setError('');
  };

  return (
    <div className={styles.split}>
      <div>
        <table className={styles.perms}>
          <caption className={shared.srOnly}>Permission bits</caption>
          <thead>
            <tr>
              <td />
              {WHAT.map((what) => (
                <th key={what} scope="col">
                  {WHAT_LABEL[what]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WHO.map((who) => (
              <tr key={who}>
                <th scope="row">{WHO_LABEL[who]}</th>
                {WHAT.map((what) => (
                  <td key={what}>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={has(mode, PERM[who][what])}
                        onChange={() => apply(mode ^ PERM[who][what])}
                        aria-label={`${WHO_LABEL[who]} ${WHAT_LABEL[what].toLowerCase()}`}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className={styles.specials}>
          {SPECIALS.map((s) => (
            <li key={s}>
              <label className={styles.specialLabel}>
                <input type="checkbox" checked={has(mode, SPECIAL[s])} onChange={() => apply(mode ^ SPECIAL[s])} />
                {SPECIAL_LABEL[s]}
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className={styles.row}>
          <label className={styles.field}>
            <span className={styles.label}>Octal</span>
            <input
              id="chmod-octal"
              className={styles.input}
              value={octal}
              onChange={(e) => onOctal(e.target.value)}
              onBlur={snap}
              inputMode="numeric"
              maxLength={5}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="chmod-error"
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Symbolic</span>
            <input
              id="chmod-symbolic"
              className={styles.input}
              value={sym}
              onChange={(e) => onSym(e.target.value)}
              onBlur={snap}
              maxLength={10}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              aria-describedby="chmod-error"
            />
          </label>
        </div>
        <ErrorLine id="chmod-error">{error}</ErrorLine>
        <Dl
          label="chmod result"
          rows={[
            { term: 'Meaning', value: describe(mode), text: true },
            { term: 'Command', value: `chmod ${toOctal(mode)} path` },
            { term: 'ls -l shows', value: `-${toSymbolic(mode)}` },
          ]}
        />
        {remark(mode) ? <p className={styles.note}>{remark(mode)}</p> : null}
      </div>
    </div>
  );
}
