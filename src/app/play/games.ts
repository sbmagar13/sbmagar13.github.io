// The registry for /play. One entry per toy; the hub, the cross links under
// each game, the sitemap, and the home page all read from here.

export type Tag = 'daily' | 'keyboard' | 'touch' | 'sound' | 'quick';

export interface Game {
  slug: string;
  title: string;
  // One sentence for the hub card and the home page.
  blurb: string;
  // Meta description; a little longer, no second person imperative.
  description: string;
  tags: Tag[];
}

export const GAMES: Game[] = [
  {
    slug: 'ping',
    title: 'Ping',
    blurb:
      'Two cities. How long does light take to get there and back? Five rounds a day, then one more measured from your own browser, with your ISP as the wildcard. Every answer comes with what else takes that long.',
    description:
      'A daily geography game about latency: guess the round trip for light in fibre between two cities, five rounds a day, then a sixth round measured live from your browser to Stockholm. Each reveal puts the number on a scale (frames, mains cycles, light around the equator), works out the first byte over HTTPS on that path, and shows the hop as a share of the far side of the Earth.',
    tags: ['daily', 'keyboard', 'touch', 'quick'],
  },
  {
    slug: 'untangle',
    title: 'Untangle',
    blurb:
      'The cables behind the rack are crossed, because of course they are. Drag the ports until none of them cross, then see the straight runs the rack was cut from.',
    description:
      'A planarity puzzle drawn as rack cabling: drag the ports until no two cables cross. Levels grow, the clock runs, and the daily rack is the same for everyone. A hint marks one port and where it goes, for ten seconds on the clock. Once a rack is solved the board can show the arrangement it was cut from, straight runs laid across each other, with Euler’s count of its faces on the end card.',
    tags: ['touch', 'keyboard'],
  },
  {
    slug: 'on-call',
    title: 'On call',
    blurb:
      'Alerts arrive faster than you can read them. Acknowledge the real ones, leave the noise, and never ack the same page twice. Miss three and someone senior gets woken up. The debrief tells you what every alert meant.',
    description:
      'A reaction game about being on call: alerts land on a pager, some real and some noise, including flapping metrics, staging pages and duplicates the pager should have grouped. Acknowledge the real ones in time, leave the rest, and read the debrief: what each symptom means and the first thing to check.',
    tags: ['keyboard', 'touch', 'quick'],
  },
  {
    slug: 'cron',
    title: 'Cron',
    blurb:
      'A drum machine where every row is a cron line, with a line under the grid that reads it back in words. Tap a pattern, turn the tempo, share the link. Three schedules a day to set by hand, if you can read cron.',
    description:
      'A sixteen step drum machine in the browser where each instrument row is written out as a cron expression and a line under the grid says what it means. Patterns live in the link so you can share them. Today’s schedule hands out three cron lines a day, a range, a step and a list, to match on the grid.',
    tags: ['sound', 'touch', 'daily', 'keyboard'],
  },
  {
    slug: 'lights',
    title: 'Rack lights',
    blurb:
      'Every LED you press flips its neighbours, which is not how LEDs work, but here we are. Turn the rack dark in as few presses as you can. A new rack every day, a ladder from 3 by 3 to 7 by 7, and a hint key for when it gets silly.',
    description:
      'Lights Out on a server rack: pressing an LED flips it and its four neighbours. Turn the rack dark in as few presses as possible. A daily 5 by 5 rack with challenge links, endless random ones, and a ladder from 3 by 3 to 7 by 7. A hint comes from a solver over GF(2), a shortest solution can be shown after a solve, and a note explains how chasing the lights works.',
    tags: ['daily', 'touch', 'keyboard', 'quick'],
  },
  {
    slug: 'type',
    title: 'Runbook',
    blurb:
      'A typing test with real shell in it, and every command explains itself once you have typed it. Five lines a day, a thirty second sprint, or six scripted incidents against the clock.',
    description:
      'A typing test made of real one liners and runbook steps across kubectl, terraform, the aws cli, systemd, dig, psql and more. Each command explains itself once typed. A daily five line runbook with a share grid, a thirty second sprint, six scripted incidents with a time to recovery and a timeline, and a note on which keys were slow or mistyped.',
    tags: ['daily', 'keyboard', 'quick'],
  },
  {
    slug: 'bisect',
    title: 'Bisect',
    blurb:
      'Something broke between two commits. Find the one that did it in as few tests as you can. Some commits do not even build, and testing those costs a round anyway.',
    description:
      'A daily puzzle about git bisect: a bug appeared somewhere in a range of commits and each test says good, bad, or does not build. The log reads as the session you effectively ran, par is the binary search, and the end card replays the search a textbook bisect would have made, skips and all.',
    tags: ['daily', 'touch', 'keyboard', 'quick'],
  },
  {
    slug: 'bytes',
    title: 'Bytes',
    blurb:
      'Slide the tiles, merge the equal ones, double the storage. One board a day, the same for everyone, and a line about every size you reach on the way to a terabyte.',
    description:
      'A 2048 style sliding puzzle where the tiles are storage sizes. Today’s board deals the same tiles to everyone and keeps your progress until midnight; free play is endless and remembers your best. Each new size comes with one line about it, from the 2 GB limit of a signed 32-bit offset to the 2 TB ceiling of an MBR partition table.',
    tags: ['daily', 'touch', 'keyboard'],
  },
  {
    slug: 'status',
    title: 'Status',
    blurb:
      'Eight situations, four HTTP status codes each, or type the code from memory if you are feeling brave. 418 is in there. So is 451, and you will have an opinion about it.',
    description:
      'A daily HTTP status code quiz: eight situations, four codes each, or the three digits typed from memory, from the everyday 404 to 418, 451 and the WebDAV strays, with a streak, a line about every code, and the full list at the end.',
    tags: ['daily', 'touch', 'keyboard', 'quick'],
  },
  {
    slug: 'queue',
    title: 'Queue',
    blurb:
      'Sixty seconds of traffic, a bill per worker, and an SLO. Add workers before the queue notices, not after. Little’s law is in there, and so is the cold start.',
    description:
      'A daily capacity game: sixty seconds of traffic, seeded for the day, arrive at a service you run. Each worker serves about twenty requests a second, costs a credit a second and takes three seconds to warm up. Keep the p95 wait under the SLO for as much of the minute as possible for as few credits as possible, with a line under the board that reads the situation in queueing theory: utilisation, Little’s law, and why headroom is the price of latency. A share grid, a challenge link, and the hindsight path from the Erlang C formula on the end card.',
    tags: ['daily', 'keyboard', 'touch'],
  },
];

export function getGame(slug: string): Game {
  const g = GAMES.find((x) => x.slug === slug);
  if (!g) throw new Error(`unknown game ${slug}`);
  return g;
}

export const TAG_LABEL: Record<Tag, string> = {
  daily: 'daily',
  keyboard: 'keyboard',
  touch: 'touch',
  sound: 'sound on',
  quick: 'two minutes',
};
