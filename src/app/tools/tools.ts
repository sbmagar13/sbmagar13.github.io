// The registry for /tools. One entry per utility; the page maps ids to
// components, and the search index, the hubs and the sitemap read the words.

export interface ToolMeta {
  id: string;
  title: string;
  blurb: string;
  lede: string;
  // Extra words the palette should match on.
  keys: string;
}

export const TOOLS: ToolMeta[] = [
  {
    id: 'cron',
    title: 'Cron explainer',
    blurb: 'What a schedule means in plain English, and the next five times it runs in your time zone.',
    lede: 'Five fields: minute, hour, day of month, month, day of week. Names, lists, ranges, steps and the @daily shortcuts all work.',
    keys: 'crontab schedule */5 @daily next run',
  },
  {
    id: 'chmod',
    title: 'chmod calculator',
    blurb: 'Octal, symbolic and plain English permissions, kept in step.',
    lede: 'Tick the boxes or type a mode. Setuid, setgid and the sticky bit are in there too.',
    keys: 'permissions 755 644 777 rwx octal setuid sticky',
  },
  {
    id: 'cidr',
    title: 'CIDR calculator',
    blurb: 'Network, broadcast, host range, masks and the usable host count for an IPv4 block.',
    lede: 'IPv4 only. Paste an address with a prefix length, or with a dotted subnet mask, and get the block it belongs to.',
    keys: 'subnet netmask /24 ip range hosts broadcast',
  },
  {
    id: 'time',
    title: 'Timestamp converter',
    blurb: 'Unix seconds or milliseconds to UTC and local time, and back again.',
    lede: 'Paste Unix seconds, milliseconds, or an ISO date. Local times are shown in your zone.',
    keys: 'epoch unix time date iso 8601 utc 2038',
  },
  {
    id: 'base64',
    title: 'Base64',
    blurb: 'Encode and decode text, UTF-8 safe, with the URL safe alphabet when you need it.',
    lede: 'Type on either side and the other follows. Tick URL safe for the variant used in JWTs and query strings.',
    keys: 'encode decode b64 url safe',
  },
  {
    id: 'jwt',
    title: 'JWT decoder',
    blurb: 'Header, payload and the time claims as readable dates. The signature is not verified.',
    lede: 'Paste a token to read the header and payload and see when it was issued and when it expires.',
    keys: 'json web token claims exp iat decode bearer',
  },
  {
    id: 'exit',
    title: 'Exit code decoder',
    blurb: 'What 137, 143, 127 and the rest mean, what killed the process, and what Kubernetes makes of it.',
    lede: 'Type an exit code from 0 to 255. Codes above 128 are 128 plus a signal number, and the signals table underneath explains those.',
    keys: 'exit status 137 143 127 126 130 139 sigkill sigterm oomkilled signal kill -9',
  },
  {
    id: 'ports',
    title: 'Port lookup',
    blurb: 'A port number to its service, or a service to its port, from a table of the ones that come up at work.',
    lede: 'Type a number or a name. The assignments are from the IANA registry; the notes are folklore and say so.',
    keys: 'port number service tcp udp iana 22 443 6379 5432',
  },
  {
    id: 'bytes',
    title: 'Bytes, honestly',
    blurb: 'Decimal and binary units side by side, a transfer time, and why a 1 TB drive shows as 931 GB.',
    lede: 'Type a size in either kind of unit and the other follows. kB, MB, GB, TB are powers of 1,000; KiB, MiB, GiB, TiB are powers of 1,024.',
    keys: 'kb mb gb tb kib mib gib tib 1024 1000 931 storage size convert',
  },
  {
    id: 'dig',
    title: 'dig, in the browser',
    blurb: 'A, AAAA, MX, TXT and the rest from two public resolvers at once, with the TTL, the status, and whether they agree.',
    lede: 'Type a hostname and pick a record type; an IP address is reversed and looked up as PTR. Cloudflare and Google are asked in parallel over DNS over HTTPS. This is the one tool on the page that makes a network request, and it says where the name goes.',
    keys: 'dns lookup resolver doh records ttl mx txt spf dmarc nxdomain nslookup host ptr reverse cname soa caa',
  },
  {
    id: 'hash',
    title: 'Hashes and ids',
    blurb: 'SHA-1, SHA-256, SHA-384 and SHA-512 of your text as you type, and fresh UUID v4, UUID v7 and ULID identifiers with the time read back out of them.',
    lede: 'The digests are of the text as UTF-8, computed by the browser\'s own crypto. The identifiers are random; the ones that carry a timestamp show it as a local date.',
    keys: 'sha256 sha1 sha512 sha384 checksum digest uuid v4 v7 ulid guid id generator random',
  },
  {
    id: 'backoff',
    title: 'Backoff calculator',
    blurb: 'Exponential backoff with full, equal or decorrelated jitter: every wait, the worst case, and one sampled run.',
    lede: 'Base delay, multiplier, cap and retries give the schedule; the jitter mode spreads it. The sampled column comes from a seeded generator, so it holds still until you change the seed.',
    keys: 'retry exponential jitter thundering herd backoff retries delay sleep cap',
  },
];

export function getTool(id: string): ToolMeta {
  const t = TOOLS.find((x) => x.id === id);
  if (!t) throw new Error(`unknown tool ${id}`);
  return t;
}
