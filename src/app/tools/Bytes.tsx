'use client';

import { useMemo, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { Dl, ErrorLine, type Row } from './Dl';
import {
  BINARY,
  DECIMAL,
  WHY,
  best,
  binaryTwin,
  convert,
  formatBytes,
  formatDuration,
  formatSize,
  formatValue,
  parseSize,
  remark,
  transferSeconds,
  type System,
  type Unit,
} from './lib/bytes';

const EXAMPLES = ['1 TB', '64 GB', '1.44 MB', '1 GiB', '500 GB', '4.7 GB'];

// The best unit and the two below it: "1 TB, 1,000 GB, 1,000,000 MB".
function ladder(bytes: number, system: System): string {
  const units: Unit[] = system === 'decimal' ? DECIMAL : BINARY;
  const top = best(bytes, system).unit;
  const idx = units.findIndex((u) => u.symbol === top.symbol);
  const picks = idx < 0 ? units.slice(0, 2) : units.slice(Math.max(0, idx - 2), idx + 1).reverse();
  return picks.map((u) => `${formatValue(convert(bytes, u))} ${u.symbol}`).join(', ');
}

export default function Bytes() {
  const [a, setA] = useState('1 TB');
  const [b, setB] = useState('');
  const [source, setSource] = useState<'a' | 'b'>('a');
  const [speed, setSpeed] = useState('100');

  const parsedA = useMemo(() => parseSize(a), [a]);
  const parsedB = useMemo(() => parseSize(b), [b]);
  const primary = source === 'a' ? parsedA : parsedB;
  const size = primary.ok ? primary.size : null;
  const bytes = size ? size.bytes : null;
  const otherSystem: System = size ? (size.unit.system === 'decimal' ? 'binary' : 'decimal') : 'binary';
  const derived = bytes !== null ? formatSize(bytes, otherSystem) : '';
  const aValue = source === 'a' ? a : derived;
  const bValue = source === 'b' ? b : derived;

  const mbit = Number(speed.replace(',', '.'));
  const speedOk = speed.trim() !== '' && Number.isFinite(mbit) && mbit > 0;
  const aside = bytes !== null ? remark(bytes) : null;

  const rows: Row[] = [];
  if (bytes !== null && size) {
    rows.push({ term: 'Bytes', value: formatBytes(bytes) });
    rows.push({ term: 'Decimal, powers of 1,000', value: ladder(bytes, 'decimal') });
    rows.push({ term: 'Binary, powers of 1,024', value: ladder(bytes, 'binary') });
    rows.push({
      term: speedOk ? `Transfer at ${formatValue(mbit)} Mbit/s` : 'Transfer',
      value: speedOk ? (
        <>
          {formatDuration(transferSeconds(bytes, mbit))}
          <span className={styles.quiet}>
            , on paper: {formatValue((bytes * 8) / 1e6)} Mbit over the link
          </span>
        </>
      ) : (
        <span className={styles.quiet}>type a link speed in Mbit/s</span>
      ),
    });
  }

  return (
    <div>
      <div className={styles.pair}>
        <label className={styles.field}>
          <span className={styles.label}>Size</span>
          <input
            id="bytes-a"
            className={styles.input}
            value={aValue}
            onChange={(e) => {
              setA(e.target.value);
              setSource('a');
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            placeholder="1 TB"
            aria-invalid={source === 'a' && !parsedA.ok}
            aria-describedby="bytes-error"
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Same size, other units</span>
          <input
            id="bytes-b"
            className={styles.input}
            value={bValue}
            onChange={(e) => {
              setB(e.target.value);
              setSource('b');
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            placeholder="931.32 GiB"
            aria-invalid={source === 'b' && !parsedB.ok}
            aria-describedby="bytes-error"
          />
        </label>
      </div>

      <ul className={styles.examples}>
        <li className={styles.examplesLabel}>Try</li>
        {EXAMPLES.map((e) => (
          <li key={e}>
            <button
              type="button"
              className={`${shared.btn} ${styles.mono}`}
              onClick={() => {
                setA(e);
                setSource('a');
              }}
            >
              {e}
            </button>
          </li>
        ))}
      </ul>

      <div className={styles.row}>
        <label className={styles.field}>
          <span className={styles.label}>Link speed, Mbit/s</span>
          <input
            id="bytes-speed"
            className={`${styles.input} ${styles.inputShort}`}
            value={speed}
            onChange={(e) => setSpeed(e.target.value)}
            inputMode="decimal"
            spellCheck={false}
            autoComplete="off"
            placeholder="100"
            aria-invalid={!speedOk}
          />
        </label>
      </div>

      <ErrorLine id="bytes-error">{primary.ok ? '' : primary.error}</ErrorLine>

      {rows.length > 0 ? <Dl label="Size result" rows={rows} /> : null}
      {aside ? <p className={styles.note}>{aside}</p> : null}
      {size?.ambiguous ? (
        <p className={styles.note}>
          {size.typed} is read as {size.unit.bytes.toLocaleString('en-US')} bytes here, the SI meaning. Windows and
          the memory makers mean 1,024 by KB and MB; if that is what you meant, type {binaryTwin(size.unit).symbol}.
        </p>
      ) : null}
      {bytes !== null && speedOk ? (
        <p className={styles.note}>
          Links are sold in bits, files come in bytes, so the size is multiplied by eight. Real throughput is lower:
          packet headers take a few percent, TCP needs a moment to get up to speed, and the link is rarely yours alone.
          Treat the time as a floor.
        </p>
      ) : null}

      <p className={styles.subhead}>Why a 1 TB drive shows as 931 GB</p>
      <Dl
        label="Why a 1 TB drive shows as 931 GB"
        rows={[
          { term: 'The drive maker', value: WHY.drive, text: true },
          { term: 'The operating system', value: WHY.os, text: true },
          { term: 'macOS', value: WHY.macos, text: true },
          { term: 'Linux', value: WHY.linux, text: true },
        ]}
      />
      <p className={styles.note}>
        Decimal prefixes are the SI ones (kB has a small k, since K is the kelvin); the binary ones, KiB and up, were
        defined by the IEC in 1998 so that the word gigabyte could mean one thing. It still does not.
      </p>
    </div>
  );
}
