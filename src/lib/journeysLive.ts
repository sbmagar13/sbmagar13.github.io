// The browser side of the Journeys section: one fetch of the log from
// the `journeys` branch, which comes from raw.githubusercontent.com and
// so has no rate limit worth caching against. 'missing' before the first
// walk has written it, null when the network says no, and the caller
// keeps whatever it had.

import { JOURNEYS_URL, parseJourneys, type JourneyLog } from './journeys';

export async function loadJourneys(): Promise<JourneyLog | null | 'missing'> {
  try {
    const res = await fetch(JOURNEYS_URL, { cache: 'no-store' });
    if (res.status === 404) return 'missing';
    if (!res.ok) return null;
    return parseJourneys(await res.json());
  } catch {
    return null;
  }
}
