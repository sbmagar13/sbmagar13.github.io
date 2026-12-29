// One small ink drawing per toy for the hub cards. Strokes in currentColor;
// the single live mark in each one uses the `live` class (signal).

import type { ReactNode } from 'react';

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 160 90" role="img" aria-label={label} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export function PingGlyph({ live }: { live: string }) {
  return (
    <Frame label="Two dots on a map joined by an arc">
      <path d="M8 62 Q 40 20 80 30 T 152 26" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
      <path d="M12 76 Q 60 70 100 74 T 150 60" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
      <path d="M34 58 Q 80 8 126 50" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2 4" />
      <circle cx="34" cy="58" r="3.2" fill="currentColor" />
      <circle cx="126" cy="50" r="3.2" className={live} />
      <text x="34" y="74" fontSize="8" fill="currentColor" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace">
        ? ms
      </text>
    </Frame>
  );
}

export function UntangleGlyph({ live }: { live: string }) {
  return (
    <Frame label="Ports joined by cables, two of them crossing">
      <path d="M24 18 L136 72" stroke="currentColor" strokeWidth="1.4" />
      <path d="M24 72 L136 18" stroke="currentColor" strokeWidth="1.4" className={live} />
      <path d="M24 18 L24 72" stroke="currentColor" strokeWidth="1.4" />
      <path d="M136 18 L80 45" stroke="currentColor" strokeWidth="1.4" />
      {[
        [24, 18],
        [136, 18],
        [24, 72],
        [136, 72],
        [80, 45],
      ].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x - 4} y={y - 4} width="8" height="8" fill="var(--paper)" stroke="currentColor" strokeWidth="1.4" />
      ))}
    </Frame>
  );
}

export function OnCallGlyph({ live }: { live: string }) {
  return (
    <Frame label="A pager with three alert cards, one of them live">
      <rect x="18" y="20" width="124" height="50" rx="3" stroke="currentColor" strokeWidth="1.4" />
      <rect x="26" y="30" width="30" height="30" rx="2" stroke="currentColor" strokeWidth="1.2" />
      <rect x="65" y="30" width="30" height="30" rx="2" className={live} fill="none" strokeWidth="1.6" />
      <rect x="104" y="30" width="30" height="30" rx="2" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 3" />
      <path d="M32 41h18M32 47h12" stroke="currentColor" strokeWidth="1.2" />
      <path d="M71 41h18M71 47h12" className={live} strokeWidth="1.2" />
      <path d="M110 41h18M110 47h12" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.2" />
    </Frame>
  );
}

export function CronGlyph({ live }: { live: string }) {
  const rows = [
    [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1],
  ];
  return (
    <Frame label="A step sequencer grid with a playhead">
      {rows.map((r, y) =>
        r.map((on, x) => (
          <rect
            key={`${x}-${y}`}
            x={16 + x * 8}
            y={22 + y * 16}
            width="6"
            height="10"
            rx="1"
            fill={on ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeOpacity={on ? 1 : 0.35}
            strokeWidth="1"
          />
        )),
      )}
      <path d="M59 16v60" className={live} strokeWidth="1.4" />
    </Frame>
  );
}

export function LightsGlyph({ live }: { live: string }) {
  const on = new Set([6, 7, 8, 11, 13, 16, 17, 18]);
  return (
    <Frame label="A five by five grid of LEDs, some lit">
      <rect x="40" y="8" width="80" height="74" rx="3" stroke="currentColor" strokeWidth="1.4" />
      {Array.from({ length: 25 }, (_, i) => {
        const x = 52 + (i % 5) * 14;
        const y = 19 + Math.floor(i / 5) * 13;
        return on.has(i) ? (
          <circle key={i} cx={x} cy={y} r="3.4" className={live} />
        ) : (
          <circle key={i} cx={x} cy={y} r="3.4" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
        );
      })}
    </Frame>
  );
}

export function TypeGlyph({ live }: { live: string }) {
  return (
    <Frame label="A line of text being typed, with a cursor">
      <text x="18" y="48" fontSize="11" fill="currentColor" fontFamily="var(--font-plex-mono), monospace">
        kubectl rollout und
      </text>
      <rect x="138" y="38" width="7" height="13" className={live} />
      <path d="M18 62h100" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" />
    </Frame>
  );
}

export function BisectGlyph({ live }: { live: string }) {
  const ticks = Array.from({ length: 16 }, (_, i) => 16 + i * 8.5);
  return (
    <Frame label="A row of commits with a bracket closing in on one of them">
      <path d="M12 45 H148" stroke="currentColor" strokeWidth="1.2" />
      {ticks.map((x, i) => (
        <path key={x} d={`M${x} 39 V51`} stroke="currentColor" strokeWidth={i < 6 ? 2.2 : 1.2} strokeOpacity={i < 6 ? 1 : 0.5} />
      ))}
      <path d="M67 28 V62 M67 28 h5 M67 62 h5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M93 28 V62 M93 28 h-5 M93 62 h-5" stroke="currentColor" strokeWidth="1.4" />
      <path d={`M${ticks[9]} 36 V54`} strokeWidth="3" className={live} />
      <text x="16" y="74" fontSize="8" fill="currentColor" fontFamily="var(--font-plex-mono), monospace">good</text>
      <text x="144" y="74" fontSize="8" fill="currentColor" textAnchor="end" fontFamily="var(--font-plex-mono), monospace">bad</text>
    </Frame>
  );
}

export function BytesGlyph({ live }: { live: string }) {
  const cells: [number, number][] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) cells.push([c, r]);
  const x0 = 24;
  const y0 = 10;
  const s = 24;
  const g = 4;
  return (
    <Frame label="A grid of tiles labelled with storage sizes">
      {cells.map(([c, r]) => (
        <rect key={`${c}-${r}`} x={x0 + c * (s + g)} y={y0 + r * (s + g)} width={s} height={s} rx="3" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.35" />
      ))}
      <rect x={x0 + 0 * (s + g)} y={y0 + 2 * (s + g)} width={s} height={s} rx="3" stroke="currentColor" strokeWidth="1.4" />
      <rect x={x0 + 1 * (s + g)} y={y0 + 2 * (s + g)} width={s} height={s} rx="3" stroke="currentColor" strokeWidth="1.4" />
      <rect x={x0 + 3 * (s + g)} y={y0 + 2 * (s + g)} width={s} height={s} rx="3" className={live} />
      <text x={x0 + 0 * (s + g) + s / 2} y={y0 + 2 * (s + g) + 15} fontSize="7.5" fill="currentColor" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace">512M</text>
      <text x={x0 + 1 * (s + g) + s / 2} y={y0 + 2 * (s + g) + 15} fontSize="7.5" fill="currentColor" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace">512M</text>
      <text x={x0 + 3 * (s + g) + s / 2} y={y0 + 2 * (s + g) + 15} fontSize="7.5" fill="var(--paper)" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace">1 TB</text>
    </Frame>
  );
}

export function StatusGlyph({ live }: { live: string }) {
  const codes = ['301', '404', '418'];
  return (
    <Frame label="Three status codes, one of them a teapot">
      {codes.map((code, i) => (
        <g key={code}>
          <rect x={16 + i * 44} y="30" width="40" height="30" rx="3" stroke="currentColor" strokeWidth="1.4" className={i === 2 ? live : undefined} fill={i === 2 ? undefined : 'none'} />
          <text x={36 + i * 44} y="50" fontSize="11" fill={i === 2 ? 'var(--paper)' : 'currentColor'} textAnchor="middle" fontFamily="var(--font-plex-mono), monospace">
            {code}
          </text>
        </g>
      ))}
    </Frame>
  );
}

export function QueueGlyph({ live }: { live: string }) {
  // Requests waiting in a line, oldest nearest the workers.
  const marks = [26, 36, 46, 56, 66, 76, 86];
  const boxes = [22, 40, 58];
  return (
    <Frame label="A line of requests feeding three workers, the longest wait marked">
      <path d="M18 45 H104" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" />
      {marks.map((mx) => (
        <path key={mx} d={`M${mx} 40 V50`} stroke="currentColor" strokeWidth="1.6" strokeOpacity={0.5 + (mx - 26) / 120} />
      ))}
      <circle cx="96" cy="45" r="3.2" className={live} />
      {boxes.map((by) => (
        <g key={by}>
          <path d={`M104 45 L116 ${by + 6}`} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
          <rect x="116" y={by} width="26" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" />
        </g>
      ))}
      <text x="18" y="70" fontSize="8" fill="currentColor" fontFamily="var(--font-plex-mono), monospace">
        p95 ? ms
      </text>
    </Frame>
  );
}

export const GLYPHS: Record<string, (p: { live: string }) => ReactNode> = {
  ping: PingGlyph,
  untangle: UntangleGlyph,
  'on-call': OnCallGlyph,
  cron: CronGlyph,
  lights: LightsGlyph,
  type: TypeGlyph,
  bisect: BisectGlyph,
  bytes: BytesGlyph,
  status: StatusGlyph,
  queue: QueueGlyph,
};
