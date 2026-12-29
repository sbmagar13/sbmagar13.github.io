'use client';

import { useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine, type Row } from './Dl';
import { JITTERS, WHY_JITTER, fmtMs, parseParams, remark, schedule, type Jitter, type RawParams } from './lib/backoff';

const START: RawParams = { base: '200', multiplier: '2', cap: '30000', attempts: '8', jitter: 'full', seed: '7' };

const FORMULA: Record<Jitter, string> = {
  none: 'wait(n) = min(cap, base * multiplier^(n - 1))',
  full: 'wait(n) = random(0, min(cap, base * multiplier^(n - 1)))',
  equal: 'd = min(cap, base * multiplier^(n - 1)); wait(n) = d / 2 + random(0, d / 2)',
  decorrelated: 'wait(n) = min(cap, random(base, wait(n - 1) * 3)), starting from base',
};

export default function Backoff() {
  const [raw, setRaw] = useState<RawParams>(START);
  const parsed = useMemo(() => parseParams(raw), [raw]);
  const params = parsed.ok ? parsed.params : null;
  const sched = useMemo(() => (params ? schedule(params) : null), [params]);
  const aside = params ? remark(params) : null;
  const jitter = raw.jitter !== 'none';

  const set = (key: keyof RawParams) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setRaw((p) => ({ ...p, [key]: e.target.value }));

  const field = (key: Exclude<keyof RawParams, 'jitter'>, label: string, mode: 'numeric' | 'decimal' | 'text') => (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input
        id={`backoff-${key}`}
        className={styles.input}
        value={raw[key]}
        onChange={set(key)}
        inputMode={mode}
        spellCheck={false}
        autoComplete="off"
        aria-describedby="backoff-error"
      />
    </label>
  );

  const rows: Row[] = [];
  if (params && sched) {
    rows.push({
      term: 'Last retry, worst case',
      value: (
        <>
          {fmtMs(sched.worst)}
          <span className={styles.quiet}>, every wait at its longest</span>
        </>
      ),
    });
    rows.push({
      term: 'Last retry, expected',
      value: (
        <>
          {fmtMs(sched.expected)}
          <span className={styles.quiet}>
            {params.jitter === 'decorrelated' ? ', estimated over 2,000 seeded runs' : jitter ? ', the mean of the ranges' : ', there is no spread'}
          </span>
        </>
      ),
    });
    if (jitter) {
      rows.push({
        term: 'Last retry, this sample',
        value: (
          <>
            {fmtMs(sched.sampled)}
            <span className={styles.quiet}>, with seed {params.seed}</span>
          </>
        ),
      });
    }
    rows.push({ term: 'Formula', value: FORMULA[params.jitter] });
  }

  return (
    <div>
      <div className={styles.grid}>
        {field('base', 'Base delay, ms', 'numeric')}
        {field('multiplier', 'Multiplier', 'decimal')}
        {field('cap', 'Max delay, ms', 'numeric')}
        {field('attempts', 'Retries', 'numeric')}
        <label className={styles.field}>
          <span className={styles.label}>Jitter</span>
          <select id="backoff-jitter" className={`${styles.input} ${styles.select}`} value={raw.jitter} onChange={set('jitter')}>
            {JITTERS.map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        {field('seed', 'Seed', 'text')}
      </div>
      <div className={shared.btnRow}>
        <button
          type="button"
          className={shared.btn}
          onClick={() => setRaw((p) => ({ ...p, seed: String(Math.floor(Math.random() * 1_000_000)) }))}
          disabled={!jitter}
        >
          New seed
        </button>
        <button type="button" className={shared.btn} onClick={() => setRaw(START)}>
          Reset
        </button>
      </div>
      <ErrorLine id="backoff-error">{parsed.ok ? '' : parsed.error}</ErrorLine>

      {params && sched ? (
        <>
          <table className={styles.table} id="backoff-table">
            <caption className={shared.srOnly}>
              The wait before each retry, {jitter ? 'as a range and one sampled value, ' : ''}and the time of the retry
              from the first attempt
            </caption>
            <thead>
              <tr>
                <th scope="col">Retry</th>
                <th scope="col">{jitter ? 'Wait, min to max' : 'Wait'}</th>
                {jitter ? <th scope="col">Sampled</th> : null}
                <th scope="col">At</th>
              </tr>
            </thead>
            <tbody>
              {sched.attempts.map((a) => (
                <tr key={a.n}>
                  <td className={styles.code}>{a.n}</td>
                  <td className={`${styles.code} ${styles.codeWrap}`}>
                    {jitter ? `${fmtMs(a.min)} to ${fmtMs(a.max)}` : fmtMs(a.max)}
                  </td>
                  {jitter ? <td className={styles.code}>{fmtMs(a.sample)}</td> : null}
                  <td className={styles.code}>{fmtMs(a.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.note}>
            The first attempt happens at zero and is not in the table; row n is the nth retry and the wait before it.
            {params.jitter === 'decorrelated' ? ' Decorrelated jitter does not use the multiplier; each wait grows from the last one.' : ''}
          </p>
          <Dl label="Backoff totals" rows={rows} />
        </>
      ) : null}
      {aside ? <p className={styles.note}>{aside}</p> : null}

      <p className={styles.subhead}>Why jitter</p>
      <p className={styles.note}>{WHY_JITTER}</p>
      <p className={styles.note}>
        The sampled column comes from a small seeded generator (mulberry32), so the table holds still while you read it
        and changes when the seed does. Real clients use their own randomness; the shape is what carries over.
      </p>
    </div>
  );
}
