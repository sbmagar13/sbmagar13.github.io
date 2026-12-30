'use client';

import { useEffect, useRef, useState } from 'react';
import { drillEvent } from '@/lib/drill';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';
import { ErrorLine } from './Dl';
import {
  RESOLVERS,
  STATUS_MEANING,
  TYPES,
  digCommand,
  lookup,
  plan,
  remark,
  sameAnswers,
  statusName,
  ttlSpan,
  typeName,
  type Answer,
  type Lookup,
  type Plan,
  type RecordType,
} from './lib/dig';

const EXAMPLES: { name: string; type: RecordType }[] = [
  { name: 'sagarbudhathoki.com', type: 'A' },
  { name: 'github.com', type: 'AAAA' },
  { name: 'gmail.com', type: 'MX' },
  { name: '_dmarc.google.com', type: 'TXT' },
  { name: '1.1.1.1', type: 'PTR' },
];

interface Result {
  plan: Plan;
  lookups: Lookup[];
  // when AAAA came back empty: whether an A record exists
  aExists: boolean | null;
}

export default function Dig() {
  const [name, setName] = useState('sagarbudhathoki.com');
  const [type, setType] = useState<RecordType>('A');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(n: string, t: RecordType) {
    const planned = plan(n, t);
    if (!planned.ok) {
      setError(planned.error);
      setResult(null);
      return;
    }
    setError('');
    // a typed address is reversed and asked as PTR; show that in the selector
    if (planned.plan.type !== t) setType(planned.plan.type);
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    try {
      const p = planned.plan;
      const lookups = await Promise.all(RESOLVERS.map((r) => lookup(r, p.name, p.type, ac.signal)));
      let aExists: boolean | null = null;
      if (p.type === 'AAAA' && lookups.every((l) => l.ok && l.response.status === 0 && l.response.answers.length === 0)) {
        const a = await lookup(RESOLVERS[0], p.name, 'A', ac.signal);
        aExists = a.ok && a.response.status === 0 ? a.response.answers.some((x) => x.type === 1) : null;
      }
      if (ac.signal.aborted) return;
      setResult({ plan: p, lookups, aExists });
      if (lookups.some((l) => l.ok)) drillEvent('dns');
    } catch {
      // only an abort gets here, and a newer lookup owns the screen
    } finally {
      if (abortRef.current === ac) setBusy(false);
    }
  }

  const good = result ? result.lookups.filter((l): l is Extract<Lookup, { ok: true }> => l.ok) : [];
  const disagree =
    good.length === 2 &&
    (good[0].response.status !== good[1].response.status || !sameAnswers(good[0].response.answers, good[1].response.answers));
  const aside = result ? remark(result.plan, result.lookups, result.aExists) : null;

  return (
    <div>
      <form
        className={styles.row}
        onSubmit={(e) => {
          e.preventDefault();
          void run(name, type);
        }}
      >
        <label className={styles.field}>
          <span className={styles.label}>Hostname, or an IP address for PTR</span>
          <input
            id="dig-name"
            className={styles.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            inputMode="url"
            placeholder="example.com"
            aria-invalid={error !== ''}
            aria-describedby="dig-error"
          />
        </label>
        <label className={`${styles.field} ${styles.fieldNarrow}`}>
          <span className={styles.label}>Record type</span>
          <select
            id="dig-type"
            className={`${styles.input} ${styles.select}`}
            value={type}
            onChange={(e) => setType(e.target.value as RecordType)}
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={shared.btnPrimary} disabled={busy} id="dig-go">
          {busy ? 'Looking up' : 'Look up'}
        </button>
      </form>

      <ul className={styles.examples}>
        <li className={styles.examplesLabel}>Try</li>
        {EXAMPLES.map((e) => (
          <li key={`${e.name}-${e.type}`}>
            <button
              type="button"
              className={`${shared.btn} ${styles.mono}`}
              onClick={() => {
                setName(e.name);
                setType(e.type);
                void run(e.name, e.type);
              }}
            >
              {e.name} {e.type}
            </button>
          </li>
        ))}
      </ul>

      <ErrorLine id="dig-error">{error}</ErrorLine>

      {result ? (
        <div id="dig-results" aria-busy={busy}>
          <p className={styles.note}>
            Asked both resolvers for <span className={styles.mono}>{result.plan.name} {result.plan.type}</span>
            {result.plan.address ? `, the reverse name for ${result.plan.address}` : ''}. On a terminal:{' '}
            <span className={styles.mono}>{digCommand(result.plan)}</span>
          </p>
          {disagree ? (
            <p className={`${styles.note} ${styles.noteInk}`} id="dig-disagree">
              The two resolvers disagree, which usually means a change is still propagating. Each resolver caches what it
              last saw for as long as the TTL allows, so one can be ahead of the other for that long.
            </p>
          ) : null}
          <div className={styles.pair}>
            {result.lookups.map((l) => (
              <ResolverCard key={l.resolver} lookup={l} />
            ))}
          </div>
          {aside ? <p className={styles.note}>{aside}</p> : null}
        </div>
      ) : (
        <p className={styles.note}>Press Look up, or one of the examples. Nothing is sent until you do.</p>
      )}

      <p className={styles.note}>
        The name you type is sent to Cloudflare&apos;s resolver (cloudflare-dns.com) and Google&apos;s (dns.google)
        over HTTPS, using their JSON lookup API, and nowhere else. Nothing is logged here. The two are asked in
        parallel so a cache difference shows up as a disagreement rather than a mystery. The rest of this page makes
        no network requests at all.
      </p>
    </div>
  );
}

function ResolverCard({ lookup: l }: { lookup: Lookup }) {
  if (!l.ok) {
    return (
      <div className={styles.resolver}>
        <div className={styles.resolverHead}>
          <span className={styles.resolverName}>{l.resolver}</span>
          <span className={styles.resolverMeta}>{l.ms} ms</span>
        </div>
        <ErrorLine>{l.error}</ErrorLine>
      </div>
    );
  }
  const r = l.response;
  const status = statusName(r.status);
  const meaning = STATUS_MEANING[status];
  const count = r.answers.length;
  return (
    <div className={styles.resolver} data-resolver={l.resolver}>
      <div className={styles.resolverHead}>
        <span className={styles.resolverName}>{l.resolver}</span>
        <span className={styles.resolverMeta}>
          <span className={styles.mono}>{status}</span>
          {r.status !== 0 && meaning ? ` (${meaning})` : ''}
          {r.status === 0 ? `, ${count === 1 ? '1 answer' : `${count} answers`}` : ''}, {l.ms} ms
          {r.ad ? ', DNSSEC validated' : ''}
          {r.tc ? ', truncated' : ''}
        </span>
      </div>
      {count > 0 ? (
        <Records records={r.answers} label={`${l.resolver} answers`} />
      ) : (
        <p className={styles.note}>
          No records in the answer section.
          {r.authority.length > 0 ? ' The authority section carries the zone that said so:' : ''}
        </p>
      )}
      {count === 0 && r.authority.length > 0 ? <Records records={r.authority} label={`${l.resolver} authority`} /> : null}
      {r.comment ? <p className={styles.sub}>{r.comment}</p> : null}
    </div>
  );
}

// Break opportunities at the dots, so a long name folds label by label.
function breakable(name: string) {
  const labels = name.split('.');
  return labels.map((label, i) => (
    <span key={i}>
      {i > 0 ? '.' : ''}
      {i > 0 ? <wbr /> : null}
      {label}
    </span>
  ));
}

function Records({ records, label }: { records: Answer[]; label: string }) {
  return (
    <ul className={styles.answers} aria-label={label}>
      {records.map((a, i) => (
        <li key={`${a.name}-${a.type}-${a.data}-${i}`} className={styles.rr}>
          <span className={styles.rrName}>{breakable(a.name)}</span>
          <span className={styles.rrType}>{typeName(a.type)}</span>
          <span className={styles.rrTtl}>
            <span className={shared.srOnly}>TTL </span>
            {a.ttl} s<span className={styles.quiet}>, {ttlSpan(a.ttl)}</span>
          </span>
          <span className={styles.rrData}>{a.data}</span>
        </li>
      ))}
    </ul>
  );
}
