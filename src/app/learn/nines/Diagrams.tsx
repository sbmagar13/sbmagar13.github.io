// Static ink drawings for the composition section. Server rendered.

const MONO = 'var(--font-plex-mono), ui-monospace, monospace';

const svgStyle = { display: 'block', width: '100%', maxWidth: 440, height: 'auto', color: 'var(--ink)' } as const;

function Box({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <rect x={x} y={y} width={84} height={32} rx={3} fill="var(--paper)" stroke="currentColor" strokeWidth={1} />
      <text x={x + 42} y={y + 20} textAnchor="middle" fontSize={13} fontFamily={MONO} fill="currentColor">
        {label}
      </text>
    </g>
  );
}

// Three boxes on one wire: all of them must work.
export function SeriesDiagram() {
  return (
    <svg viewBox="0 0 360 64" style={svgStyle} role="img" aria-label="Three services at 99.9% on one wire, in series">
      <line x1={0} y1={32} x2={360} y2={32} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <Box x={24} y={16} label="99.9" />
      <Box x={138} y={16} label="99.9" />
      <Box x={252} y={16} label="99.9" />
    </svg>
  );
}

// Two boxes side by side on a split wire: one of them is enough.
export function ParallelDiagram() {
  return (
    <svg viewBox="0 0 360 96" style={svgStyle} role="img" aria-label="Two copies at 99% on a split wire, in parallel">
      <line x1={0} y1={48} x2={72} y2={48} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={72} y1={24} x2={72} y2={72} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={72} y1={24} x2={138} y2={24} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={72} y1={72} x2={138} y2={72} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={222} y1={24} x2={288} y2={24} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={222} y1={72} x2={288} y2={72} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={288} y1={24} x2={288} y2={72} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <line x1={288} y1={48} x2={360} y2={48} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      <Box x={138} y={8} label="99" />
      <Box x={138} y={56} label="99" />
    </svg>
  );
}
