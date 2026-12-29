// Pure helpers for the small jokes that depend on the clock: what time it
// is in Kathmandu and what Sagar is probably doing, how long this tab has
// been open, what the tab should say while you are away. No DOM.

import { HOME_ZONE, clock, hourIn } from '@/components/Site/visitor';

function weekdayIn(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone }).format(date);
  } catch {
    return '';
  }
}

// One guess at what is going on in Kathmandu right now. "Probably" is doing
// a lot of work in these sentences, on purpose. Saturday is the weekend in
// Nepal, one day of it.
export function kathmanduDoing(date: Date): string {
  const h = hourIn(date, HOME_ZONE);
  const saturday = weekdayIn(date, HOME_ZONE) === 'Sat';
  if (h < 5) return 'Sagar is asleep, unless the pager has other plans.';
  if (h < 7) return 'Sagar is probably up. The pager definitely is.';
  if (h < 9) return 'Sagar is probably on a first cup of chiya.';
  if (saturday && h < 18) return 'It is Saturday, the one day off in Nepal. Sagar is probably not looking at a dashboard. Probably.';
  if (h < 12) return 'Sagar is probably in a stand-up that could have been a message.';
  if (h < 14) return 'Lunch in Kathmandu. Dal bhat, if you must know.';
  if (h < 18) return 'Sagar is probably deep in a Terraform plan with 47 changes, all of them tags.';
  if (h < 22) return 'Sagar is off the clock. The pager disagrees.';
  return 'Sagar should be asleep. The pager is wide awake.';
}

export function kathmanduLine(date: Date): string {
  const t = clock(date, HOME_ZONE);
  return t ? `It is ${t} in Kathmandu. ${kathmanduDoing(date)}` : kathmanduDoing(date);
}

// What the footer says when the tab has no network. The service worker keeps
// the games, the tools and the field guide; the writing is whatever the
// browser already fetched.
export const OFFLINE_LINE =
  'You are offline. The games, the tools and the field guide still work; the writing you have opened does too.';

// How long this tab has been open: the only honest uptime a static site has.
export function uptimeLine(ms: number): string {
  if (ms < 60_000) return 'You arrived less than a minute ago.';
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `You have been here ${m} minute${m === 1 ? '' : 's'}. That is the only honest uptime a static site has.`;
  const h = Math.floor(m / 60);
  return `You have been here ${h} hour${h === 1 ? '' : 's'}. Either the tab is forgotten or you are very thorough. Both are fine.`;
}

export const AWAY_TITLES = [
  'Paging you. Come back.',
  '503 until you return',
  'The tab misses you',
  'Still here. Still static.',
  'Nothing broke while you were gone',
];

export function pickAwayTitle(rand: number): string {
  return AWAY_TITLES[Math.floor(Math.min(0.999, Math.max(0, rand)) * AWAY_TITLES.length)];
}

// Labels for the "pick one" button on /play. Decided once per visit.
export const PICK_LABELS = ['Pick one for me', 'I cannot decide', 'Surprise me', 'Dealer’s choice', 'Roll the dice'];
