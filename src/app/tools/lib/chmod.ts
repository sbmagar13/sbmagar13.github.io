// Pure chmod arithmetic: octal, symbolic (rwxr-xr-x) and plain English.

export type Who = 'owner' | 'group' | 'others';
export type What = 'read' | 'write' | 'exec';
export type Special = 'setuid' | 'setgid' | 'sticky';

export const WHO: Who[] = ['owner', 'group', 'others'];
export const WHAT: What[] = ['read', 'write', 'exec'];
export const SPECIALS: Special[] = ['setuid', 'setgid', 'sticky'];

export const PERM: Record<Who, Record<What, number>> = {
  owner: { read: 0o400, write: 0o200, exec: 0o100 },
  group: { read: 0o040, write: 0o020, exec: 0o010 },
  others: { read: 0o004, write: 0o002, exec: 0o001 },
};

export const SPECIAL: Record<Special, number> = {
  setuid: 0o4000,
  setgid: 0o2000,
  sticky: 0o1000,
};

export type ModeResult = { ok: true; mode: number } | { ok: false; error: string };

export function has(mode: number, bit: number): boolean {
  return (mode & bit) !== 0;
}

// Three digits, or four when any special bit is set.
export function toOctal(mode: number): string {
  const m = mode & 0o7777;
  return m & 0o7000 ? m.toString(8).padStart(4, '0') : m.toString(8).padStart(3, '0');
}

export function toSymbolic(mode: number): string {
  let out = '';
  WHO.forEach((who, idx) => {
    out += has(mode, PERM[who].read) ? 'r' : '-';
    out += has(mode, PERM[who].write) ? 'w' : '-';
    const x = has(mode, PERM[who].exec);
    const specialBit = idx === 0 ? SPECIAL.setuid : idx === 1 ? SPECIAL.setgid : SPECIAL.sticky;
    const ch = idx === 2 ? 't' : 's';
    if (has(mode, specialBit)) out += x ? ch : ch.toUpperCase();
    else out += x ? 'x' : '-';
  });
  return out;
}

export function parseOctal(text: string): ModeResult {
  const t = text.trim().replace(/^0o/i, '');
  if (!t) return { ok: false, error: 'Type three or four octal digits, like 644 or 4755.' };
  const bad = t.match(/[^0-7]/);
  if (bad) return { ok: false, error: `"${bad[0]}" is not an octal digit. Use 0 to 7.` };
  if (t.length < 3 || t.length > 4) {
    return { ok: false, error: `Use three or four digits, like 644 or 4755 (${t.length} given).` };
  }
  return { ok: true, mode: parseInt(t, 8) };
}

export function parseSymbolic(text: string): ModeResult {
  let t = text.trim();
  // Accept the ten character form from ls -l, with the type character.
  if (t.length === 10 && /^[-dlbcps]/.test(t)) t = t.slice(1);
  if (t.length !== 9) {
    return { ok: false, error: `Symbolic mode needs nine characters like rwxr-xr-x (${t.length} given).` };
  }
  let mode = 0;
  for (let i = 0; i < 9; i++) {
    const ch = t[i];
    const who = WHO[Math.floor(i / 3)];
    const pos = i % 3;
    if (pos === 0) {
      if (ch === 'r') mode |= PERM[who].read;
      else if (ch !== '-') return { ok: false, error: `Position ${i + 1} should be r or -, not "${ch}".` };
    } else if (pos === 1) {
      if (ch === 'w') mode |= PERM[who].write;
      else if (ch !== '-') return { ok: false, error: `Position ${i + 1} should be w or -, not "${ch}".` };
    } else {
      const specialBit = who === 'owner' ? SPECIAL.setuid : who === 'group' ? SPECIAL.setgid : SPECIAL.sticky;
      const s = who === 'others' ? 't' : 's';
      if (ch === 'x') mode |= PERM[who].exec;
      else if (ch === s) mode |= PERM[who].exec | specialBit;
      else if (ch === s.toUpperCase()) mode |= specialBit;
      else if (ch !== '-') {
        return { ok: false, error: `Position ${i + 1} should be x, ${s}, ${s.toUpperCase()} or -, not "${ch}".` };
      }
    }
  }
  return { ok: true, mode };
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}

// "owner can read, write and run; group and others can read and run"
export function describe(mode: number): string {
  const groups: { names: string[]; perms: string[] }[] = [];
  for (const who of WHO) {
    const perms = WHAT.filter((w) => has(mode, PERM[who][w])).map((w) => (w === 'exec' ? 'run' : w));
    const key = perms.join(',');
    const g = groups.find((x) => x.perms.join(',') === key);
    if (g) g.names.push(who);
    else groups.push({ names: [who], perms });
  }
  const parts = groups.map((g) => {
    const names = joinList(g.names);
    if (g.perms.length === 0) return `${names} ${g.names.length > 1 ? 'have' : 'has'} no access`;
    return `${names} can ${joinList(g.perms)}`;
  });
  if (has(mode, SPECIAL.setuid)) parts.push('runs as the owner (setuid)');
  if (has(mode, SPECIAL.setgid)) parts.push('runs as the group (setgid)');
  if (has(mode, SPECIAL.sticky)) parts.push('sticky: inside this directory only a file’s owner can delete it');
  return parts.join('; ');
}

// One dry line about the mode, for the ones that have earned it.
export function remark(mode: number): string | null {
  const perms = mode & 0o777;
  if (perms === 0o777) return 'Everything for everyone. Including the intern, including the bot you forgot about.';
  if (perms === 0) return 'Nothing for anyone. Including you. Especially you.';
  if (perms === 0o666) return 'Read and write for all, and the number of the beast. Both feel about right.';
  if (has(mode, SPECIAL.setuid) && has(mode, PERM.others.exec)) {
    return 'setuid and runnable by anyone. Half the CVE list starts like this.';
  }
  if (has(mode, PERM.others.write)) return 'World writable. Someone will write to it, and it will not be you.';
  if (!has(mode, PERM.owner.read) && (has(mode, PERM.group.read) || has(mode, PERM.others.read))) {
    return 'Others can read it and the owner cannot. Technically allowed. Spiritually, a cry for help.';
  }
  if (perms === 0o600) return 'Private. The right answer for keys, and for more files than people think.';
  if (perms === 0o700) return 'Yours alone. The directory equivalent of a locked office.';
  if (perms === 0o644) return 'The default for files. Nothing to see here, which is the point.';
  if (perms === 0o755) return 'The usual for scripts and directories. Anyone can run it; only you can change it.';
  return null;
}
