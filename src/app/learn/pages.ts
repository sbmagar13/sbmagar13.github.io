// The registry for /learn, the field guide. One entry per page; the hub, the
// cross links under each page, the sitemap and the home page read from here.

export interface LearnPage {
  slug: string;
  title: string;
  // One sentence for the hub card and the home page.
  blurb: string;
  // Meta description; a little longer.
  description: string;
  // What makes it worth the visit, in two words for the kicker.
  kind: string;
}

export const LEARN: LearnPage[] = [
  {
    slug: 'request',
    title: 'This page, timed',
    blurb:
      'What happened in the few hundred milliseconds between you pressing enter and this sentence appearing, measured in your own browser.',
    description:
      'An explainer of one HTTPS request, DNS to first paint, drawn as a waterfall from the Navigation Timing numbers your own browser recorded while loading this page.',
    kind: 'measured live',
  },
  {
    slug: 'latency',
    title: 'The latency ladder',
    blurb:
      'From a nanosecond in the CPU cache to a packet crossing the Atlantic, on one scale, with your own round trips drawn on it.',
    description:
      'The latency numbers every engineer should know, from an L1 cache hit to a transatlantic round trip, on an interactive log scale with a human scale mode and the round trips measured from your browser.',
    kind: 'interactive',
  },
  {
    slug: 'nines',
    title: 'The nines',
    blurb:
      'What 99.9% actually buys you, in minutes you are allowed to be down, and why chaining three of them is worse than you think.',
    description:
      'An interactive explainer of availability: what each nine means in downtime per day, month and year, error budgets, and how availability composes across dependencies and replicas.',
    kind: 'interactive',
  },
  {
    slug: 'handshake',
    title: 'The handshake',
    blurb:
      'Every message between your browser and a server before the first byte of an HTTPS response, drawn with your own round trip.',
    description:
      'An interactive sequence diagram of DNS, TCP, TLS and the first request, in round trips, drawn with the round trip measured from your browser; switch between TLS 1.2, TLS 1.3, 0-RTT resumption and HTTP/3 over QUIC and watch the first byte move.',
    kind: 'interactive',
  },
  {
    slug: 'glossary',
    title: 'Words we say on call',
    blurb: 'Every term from an incident channel, defined once, with the line nobody puts in the official docs.',
    description:
      'A glossary of site reliability and operations vocabulary: SLO, error budget, blast radius, thundering herd, split brain and seventy more, each with a plain definition and a dry note.',
    kind: 'reference',
  },
];

export function getLearnPage(slug: string): LearnPage {
  const p = LEARN.find((x) => x.slug === slug);
  if (!p) throw new Error(`unknown learn page ${slug}`);
  return p;
}
