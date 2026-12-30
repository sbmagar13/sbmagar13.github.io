'use client';

// "Share my visit": draws what this browser has done on the site as a paper
// card and hands the PNG to the share sheet where files can be shared,
// otherwise saves it. The tally is read from storage on the click, never
// before, so the card is always the current one.

import { useEffect, useRef, useState } from 'react';
import { allPaths, countVisited, type Wing } from '@/app/map/rooms';
import { DISCOVERY_LIST, getUnlocked } from '@/lib/discoveries';
import { bestMs } from '@/lib/drill';
import { LAYER_COUNT, pulledLayers } from '@/lib/image';
import { getVisited } from '@/lib/visited';
import { visitCardBlob, visitCardLines, type VisitSummary } from './visitCard';

type State = 'idle' | 'shared' | 'saved' | 'failed';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari wants the URL alive until the save has started.
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Everything the card needs, read from storage now.
function summarize(wings: Wing[]): VisitSummary {
  const visited = getVisited();
  const seen = new Set(visited);
  const paths = allPaths(wings);
  return {
    rooms: countVisited(wings, visited),
    roomsTotal: paths.length,
    stamps: getUnlocked().length,
    stampsTotal: DISCOVERY_LIST.length,
    layers: pulledLayers().length,
    layersTotal: LAYER_COUNT,
    drillBestMs: bestMs(),
    inked: paths.map((p) => seen.has(p)),
    roomTitles: wings.flatMap((w) => w.rooms.filter((r) => seen.has(r.path)).map((r) => r.title)),
  };
}

// The sentence beside the picture in the share sheet.
function shareText(s: VisitSummary): string {
  const { title } = visitCardLines(s);
  const shown = s.roomTitles.slice(0, 6);
  const more = s.roomTitles.length - shown.length;
  const rooms = shown.length ? ` Rooms: ${shown.join(', ')}${more > 0 ? `, and ${more} more` : ''}.` : '';
  return `${title} on sagarbudhathoki.com.${rooms} sagarbudhathoki.com/map`;
}

export default function ShareVisit({ wings, className }: { wings: Wing[]; className?: string }) {
  const [state, setState] = useState<State>('idle');
  const busy = useRef(false);
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 1800);
    return () => window.clearTimeout(id);
  }, [state]);

  const caption =
    state === 'shared' ? 'Shared' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Could not share' : 'Share my visit';

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const summary = summarize(wings);
      const blob = await visitCardBlob(summary);
      const name = `my-visit-${summary.rooms}-rooms.png`;
      const text = shareText(summary);
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      const nav = navigator;
      if (file && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: 'A visit to sagarbudhathoki.com', text });
          setState('shared');
        } catch (err) {
          // Closing the sheet is not a failure.
          setState(err instanceof Error && err.name === 'AbortError' ? 'idle' : 'failed');
        }
        return;
      }
      download(blob, name);
      setState('saved');
    } catch {
      setState('failed');
    } finally {
      busy.current = false;
    }
  };

  return (
    <button type="button" className={className} onClick={run} aria-live="polite" data-cursor="Share">
      {caption}
    </button>
  );
}
