// The phases of one navigation, in order, as the browser reports them.
// Shared by the waterfall, the sticky strip and the step-through sections.

export type PhaseId = 'redirect' | 'dns' | 'tcp' | 'tls' | 'ttfb' | 'download' | 'parse' | 'load';

// The sections a reader can step through. 'parse' owns the 'load' phase too.
export type SectionId = 'dns' | 'tcp' | 'tls' | 'ttfb' | 'download' | 'parse';

export interface Phase {
  id: PhaseId;
  // Short label for a waterfall row.
  label: string;
  // The section that explains it, if there is one.
  section?: SectionId;
}

export const PHASES: Phase[] = [
  { id: 'redirect', label: 'Redirect' },
  { id: 'dns', label: 'DNS', section: 'dns' },
  { id: 'tcp', label: 'TCP', section: 'tcp' },
  { id: 'tls', label: 'TLS', section: 'tls' },
  { id: 'ttfb', label: 'First byte', section: 'ttfb' },
  { id: 'download', label: 'Download', section: 'download' },
  { id: 'parse', label: 'Parse', section: 'parse' },
  { id: 'load', label: 'Until load', section: 'parse' },
];

export const SECTIONS: SectionId[] = ['dns', 'tcp', 'tls', 'ttfb', 'download', 'parse'];

// The phases a fetch of the page can show again (no document phases).
export const AGAIN_PHASES: PhaseId[] = ['dns', 'tcp', 'tls', 'ttfb', 'download'];

export function phasesOf(section: SectionId): PhaseId[] {
  return PHASES.filter((p) => p.section === section).map((p) => p.id);
}
