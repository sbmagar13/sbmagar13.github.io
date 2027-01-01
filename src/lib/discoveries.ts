/**
 * Stamps (the terminal calls them achievements, the 3D site calls them
 * discoveries; same list). One record per thing worth noticing: playing a
 * game well, taking the home page down, finding the console, being here at
 * three in the morning.
 *
 * Pure TS, SSR-safe. Everything that touches localStorage guards on
 * `typeof window` and wraps access in try/catch for private-mode browsers.
 * `unlockDiscovery` tells subscribers about a new one so the sitewide toast
 * and the panel on /play can react without owning the list.
 */

export interface Discovery {
  id: string;
  title: string;
  // One line, shown once it is found.
  detail: string;
  // One line, shown while it is not, so the panel on /play says how without
  // saying everything.
  hint: string;
}

const STORAGE_KEY = 'sb_discoveries';

export const DISCOVERIES: Record<string, Discovery> = {
  // ---- playing well -----------------------------------------------------
  'ping-perfect': {
    id: 'ping-perfect',
    title: 'Speed of Light',
    detail: 'A perfect 100 in Ping. Either you know fibre, or you got lucky. Both count.',
    hint: 'Get one round of Ping exactly right.',
  },
  'ping-streak': {
    id: 'ping-streak',
    title: 'Regular',
    detail: 'Three days of Ping in a row. Set an alert for the fourth.',
    hint: 'Play Ping three days running.',
  },
  untangled: {
    id: 'untangled',
    title: 'Cable Management',
    detail: 'Untangled a rack. It will be a mess again by Friday. It always is.',
    hint: 'Finish a rack in Untangle.',
  },
  shift: {
    id: 'shift',
    title: 'Quiet Tuesday',
    detail: 'Two minutes on call without being escalated. In production this is called a quiet Tuesday.',
    hint: 'Last two minutes in On call.',
  },
  producer: {
    id: 'producer',
    title: 'Producer',
    detail: 'Copied a Cron groove. Somewhere, a job is now running in 4/4.',
    hint: 'Share a pattern from Cron.',
  },
  par: {
    id: 'par',
    title: 'At Par',
    detail: 'Rack lights solved at par. The rack is dark, and so is your coffee.',
    hint: 'Turn a rack dark in par presses.',
  },
  'fast-fingers': {
    id: 'fast-fingers',
    title: 'Fast Fingers',
    detail: '80 words per minute in Runbook. Faster than the incident channel can read.',
    hint: 'Hit 80 words per minute in Runbook.',
  },
  bisected: {
    id: 'bisected',
    title: 'Binary Search',
    detail: 'Found the bad commit at par in Bisect. Somewhere a senior engineer nodded, once.',
    hint: 'Find the bad commit in Bisect without a wasted test.',
  },
  terabyte: {
    id: 'terabyte',
    title: 'One Terabyte',
    detail: 'Merged your way to a terabyte in Bytes. The cloud bill has noticed.',
    hint: 'Reach 1 TB in Bytes.',
  },
  'status-perfect': {
    id: 'status-perfect',
    title: 'Teapot',
    detail: 'Eight out of eight in Status. You knew 418, and you are not ashamed.',
    hint: 'A perfect round of Status.',
  },
  'all-six': {
    id: 'all-six',
    title: 'Did the Rounds',
    detail: 'Opened every game on the page. The on-call night is now officially long.',
    hint: 'Open every game on this page.',
  },
  scholar: {
    id: 'scholar',
    title: 'Field Guide',
    detail: 'Read every page of the field guide. You now know what a thundering herd is and cannot unknow it.',
    hint: 'Read the whole field guide.',
  },
  challenger: {
    id: 'challenger',
    title: 'Bet You Cannot',
    detail: 'Sent a challenge link. Somebody’s evening just got competitive.',
    hint: 'Challenge a friend from a daily game.',
  },
  'beat-it': {
    id: 'beat-it',
    title: 'Beat It',
    detail: 'Opened a challenge link and beat the score. They will hear about it.',
    hint: 'Beat a challenge somebody sent you.',
  },
  flicker: {
    id: 'flicker',
    title: 'Indecisive',
    detail: 'Day, night, day, night, ten times in ten seconds. Pick one. Or do not; the sun will.',
    hint: 'The header has a button. Overdo it.',
  },

  // ---- the home page ----------------------------------------------------
  outage: {
    id: 'outage',
    title: 'Took It Down',
    detail: 'Both regions down on the home page. The 503 was real. The users were not.',
    hint: 'The home page has buttons. Press the wrong two.',
  },
  restored: {
    id: 'restored',
    title: 'Incident Commander',
    detail: 'The outage ended and the page came back. Nobody will thank you, which is how you know it worked.',
    hint: 'Take it down, then live through the recovery.',
  },

  // ---- the terminal and the 3D site -------------------------------------
  chaos: {
    id: 'chaos',
    title: 'Chaos Engineer',
    detail: 'You ran the chaos command and watched things break on purpose.',
    hint: 'The terminal has a monkey.',
  },
  ask: {
    id: 'ask',
    title: 'You Asked',
    detail: 'You asked the site a question. Curiosity counts here.',
    hint: 'Ask the site something, here or in the terminal.',
  },
  tour: {
    id: 'tour',
    title: 'Took the Tour',
    detail: 'You ran the guided terminal tour instead of guessing.',
    hint: 'Let the terminal show you around.',
  },
  'vim-escape': {
    id: 'vim-escape',
    title: 'You Escaped Vim',
    detail: 'Found your way out of vim. More than most can say.',
    hint: 'Get out of vim. Anywhere on the site.',
  },
  autopilot: {
    id: 'autopilot',
    title: 'Hands Off the Wheel',
    detail: 'You watched the full autopilot tour of the 3D site, start to finish.',
    hint: 'Let the 3D site drive, all the way to the end.',
  },

  // ---- doing something you were not supposed to -------------------------
  konami: {
    id: 'konami',
    title: 'Up Up Down Down',
    detail: 'You typed the Konami code. Thirty lives, on a static site. Some habits never leave.',
    hint: 'A sequence older than most of this stack.',
  },
  console: {
    id: 'console',
    title: 'Looked Under the Hood',
    detail: 'Opened the console and asked for help. Of course you did.',
    hint: 'Developers will know.',
  },
  lost: {
    id: 'lost',
    title: 'Explorer',
    detail: 'Found a page that does not exist. Please file a ticket.',
    hint: 'Get lost.',
  },
  'night-owl': {
    id: 'night-owl',
    title: 'Night Owl',
    detail: 'Here between one and five in the morning. On call, or avoiding sleep. Same thing.',
    hint: 'Some stamps are about when, not what.',
  },
  palette: {
    id: 'palette',
    title: 'Spotlight',
    detail: 'You opened the palette. Everything on this site is now one keypress away, including the parts I forgot.',
    hint: 'Press the two keys every app has taught you to press.',
  },
  everywhere: {
    id: 'everywhere',
    title: 'Been Everywhere',
    detail: 'Every room on the map, inked. The cleaning staff would like a word.',
    hint: 'There is a map. Fill it in.',
  },
  drill: {
    id: 'drill',
    title: 'Closed It',
    detail: 'Ran the drill end to end: the page, DNS, the bad commit, the real postmortem, the write-up. Five steps, one clock, a time to beat.',
    hint: 'There is a drill. A pager goes off. Run it.',
  },
  image: {
    id: 'image',
    title: 'Pulled It',
    detail: 'Every layer of sagar:latest, then docker run. You know more about me than the hiring form asks, and you got it by wandering around.',
    hint: 'There is an image of me. Pull every layer, then run it.',
  },
  slo: {
    id: 'slo',
    title: 'Budget Conscious',
    detail: 'You read the error budget. Most people only read it after it is gone.',
    hint: 'Find out whether this site keeps its SLO.',
  },
  witness: {
    id: 'witness',
    title: 'You Saw It Down',
    detail: 'You were on the status page while the probe said down. The incident is already filed; you are the eyewitness.',
    hint: 'Be there when the numbers are bad.',
  },
  trace: {
    id: 'trace',
    title: 'Traced',
    detail: 'You followed your own request to the cache node that served it. Most people never find out where their pages come from.',
    hint: 'Find out which edge served you this page.',
  },
  runbook: {
    id: 'runbook',
    title: 'On Call',
    detail: 'You ran every check in the runbook. DNS, the edge, the deploy, the probe, GitHub: that is the whole page, and now you know how it fails.',
    hint: 'There is a runbook. Run all of it.',
  },
  verified: {
    id: 'verified',
    title: 'Chain of Custody',
    detail: 'You hashed the pages you received and matched them to the manifest GitHub attested. Trust, but verify; you verified.',
    hint: 'Ask the site to prove it is the real site.',
  },
  system: {
    id: 'system',
    title: 'The Whole Picture',
    detail: 'You saw the whole system with its lights on: the edge, the deploys, the probe, the grader, the image, all live.',
    hint: 'There is a diagram where every light is real.',
  },
  'shared-status': {
    id: 'shared-status',
    title: 'Posted It',
    detail: 'You took the status page with you as a picture. The numbers in it were measured a minute ago; the picture is as honest as they were.',
    hint: 'The status page can leave as an image.',
  },
  run: {
    id: 'run',
    title: 'Shipped',
    detail: 'You copied the command that runs this whole site as a container. It works on a plane, in a cluster, and in the dark.',
    hint: 'This site is also an image. Take it with you.',
  },
};

export const DISCOVERY_LIST: Discovery[] = Object.values(DISCOVERIES);

/** Read the raw stored id list. Returns [] on SSR or any storage failure. */
function readStore(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Keep only known, string ids so a corrupted store can't poison callers.
    return parsed.filter(
      (id): id is string => typeof id === 'string' && id in DISCOVERIES,
    );
  } catch {
    return [];
  }
}

/** Persist the id list. Silently no-ops on SSR or storage failure. */
function writeStore(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // private mode or quota: discoveries just won't persist, that's fine
  }
}

type Listener = (d: Discovery) => void;
const listeners = new Set<Listener>();
// Stamps found before anyone was listening (a page unlocks one in its own
// mount effect, which runs before the toast in the layout subscribes). The
// first listener gets them.
let pending: Discovery[] = [];

/** Hear about newly found stamps. Returns the unsubscribe. */
export function onDiscovery(fn: Listener): () => void {
  listeners.add(fn);
  if (pending.length) {
    const held = pending;
    pending = [];
    held.forEach((d) => fn(d));
  }
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Unlock a discovery by id.
 *
 * Returns the Discovery only when it was NEWLY unlocked, so the caller can
 * fire a one-time toast. Returns null for unknown ids or ones already found.
 */
export function unlockDiscovery(id: string): Discovery | null {
  const discovery = DISCOVERIES[id];
  if (!discovery) return null;

  const unlocked = readStore();
  if (unlocked.includes(id)) return null;

  writeStore([...unlocked, id]);
  if (listeners.size === 0) {
    pending = [...pending, discovery].slice(-3);
  } else {
    // After the current render, so a game that unlocks a stamp from inside
    // a state updater never makes the toast set state mid-render.
    queueMicrotask(() => listeners.forEach((l) => l(discovery)));
  }
  return discovery;
}

/** All currently unlocked discovery ids. */
export function getUnlocked(): string[] {
  return readStore();
}

/** Progress as { found, total }. */
export function discoveryProgress(): { found: number; total: number } {
  return {
    found: readStore().length,
    total: Object.keys(DISCOVERIES).length,
  };
}
