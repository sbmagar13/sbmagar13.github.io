// Pure IPv4 CIDR arithmetic on unsigned 32 bit integers.

export interface CidrInfo {
  input: string;
  prefix: number;
  network: string;
  // null for /31 (RFC 3021, point to point) and /32 (a single host)
  broadcast: string | null;
  firstHost: string;
  lastHost: string;
  netmask: string;
  wildcard: string;
  total: number;
  usable: number;
  // the typed address was the network address itself
  inputIsNetwork: boolean;
}

export type CidrResult = { ok: true; info: CidrInfo } | { ok: false; error: string };

export function toDotted(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

function parseAddress(text: string, what: string): number | string {
  const m = text.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return `"${text}" is not an IPv4 ${what}. Use four numbers separated by dots, like 10.0.0.0.`;
  let n = 0;
  for (let i = 1; i <= 4; i++) {
    const o = Number(m[i]);
    if (o > 255) return `Octet ${o} is out of range (0 to 255).`;
    n = (n << 8) | o;
  }
  return n >>> 0;
}

function maskToPrefix(mask: number): number | null {
  // A valid mask is a run of ones followed by zeros.
  if (mask === 0) return 0;
  const inverted = ~mask >>> 0;
  if (((inverted + 1) & inverted) !== 0) return null;
  let p = 0;
  for (let i = 31; i >= 0 && (mask >>> i) & 1; i--) p++;
  return p;
}

export function parseCidr(text: string): CidrResult {
  const t = text.trim();
  if (!t) return { ok: false, error: 'Type an address with a prefix length, like 10.0.0.0/22.' };
  const slash = t.indexOf('/');
  if (slash < 0) {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(t)) return { ok: false, error: `Add a prefix length, like ${t}/24.` };
    return { ok: false, error: `"${t}" is not IPv4 CIDR notation. Try something like 192.168.1.0/24.` };
  }
  const addrText = t.slice(0, slash);
  const prefixText = t.slice(slash + 1);

  const ip = parseAddress(addrText, 'address');
  if (typeof ip === 'string') return { ok: false, error: ip };

  let prefix: number;
  if (/^\d{1,2}$/.test(prefixText)) {
    prefix = Number(prefixText);
    if (prefix > 32) return { ok: false, error: `Prefix /${prefix} is out of range (0 to 32).` };
  } else if (prefixText.includes('.')) {
    const mask = parseAddress(prefixText, 'subnet mask');
    if (typeof mask === 'string') return { ok: false, error: mask };
    const p = maskToPrefix(mask);
    if (p === null) return { ok: false, error: `${prefixText} is not a valid subnet mask (the ones must be contiguous).` };
    prefix = p;
  } else {
    return { ok: false, error: `Prefix "/${prefixText}" should be a number from 0 to 32.` };
  }

  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const wildcard = ~mask >>> 0;
  const broadcast = (network | wildcard) >>> 0;
  const total = 2 ** (32 - prefix);

  let usable: number;
  let firstHost: number;
  let lastHost: number;
  let bcast: string | null = toDotted(broadcast);
  if (prefix === 32) {
    usable = 1;
    firstHost = network;
    lastHost = network;
    bcast = null;
  } else if (prefix === 31) {
    usable = 2;
    firstHost = network;
    lastHost = broadcast;
    bcast = null;
  } else {
    usable = total - 2;
    firstHost = network + 1;
    lastHost = broadcast - 1;
  }

  return {
    ok: true,
    info: {
      input: t,
      prefix,
      network: toDotted(network),
      broadcast: bcast,
      firstHost: toDotted(firstHost),
      lastHost: toDotted(lastHost),
      netmask: toDotted(mask),
      wildcard: toDotted(wildcard),
      total,
      usable,
      inputIsNetwork: ip === network,
    },
  };
}

// One dry line about the block, for the ones with a reputation.
export function remark(info: CidrInfo): string | null {
  const [a, b] = info.network.split('.').map(Number);
  if (info.prefix === 32) return 'One address. The loneliest subnet.';
  if (info.prefix === 31) return 'Two addresses and no broadcast. A point to point link, and a trivia question.';
  if (info.prefix === 0) return 'The whole IPv4 internet. Ambitious.';
  if (a === 127) return 'Loopback. There is no place like it.';
  if (a === 169 && b === 254) return 'Link local: the address you get when DHCP has given up on you.';
  if (a === 10) return 'Private space (RFC 1918). Every corporate VPN on earth, all overlapping.';
  if (a === 192 && b === 168) return "Private space (RFC 1918). Your home router's favourite.";
  if (a === 172 && b >= 16 && b <= 31) return 'Private space (RFC 1918). The range everyone forgets exists, so Docker took it.';
  if (a === 100 && b >= 64 && b <= 127) return "Carrier grade NAT space. Your ISP's problem, and now yours.";
  if (a >= 224 && a <= 239) return 'Multicast. Rarely seen outside a textbook and a very confused switch.';
  if (a >= 240) return 'Reserved for future use since 1989. The future is taking its time.';
  if (info.prefix <= 8) return 'Sixteen million addresses, give or take. You will still run out.';
  if (info.prefix >= 30) return 'A handful of addresses. Fine for a link, cruel for a team.';
  return null;
}
