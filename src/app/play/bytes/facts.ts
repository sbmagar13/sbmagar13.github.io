// One line per size on the ladder, shown the first time a tile of that
// size appears. Sizes are the game's binary ones: a "GB" tile is 2^30
// bytes, a gibibyte in IEC terms, and 1024 of them make the game's 1 TB.
// Every figure here is either a published limit, named, or arithmetic
// on those powers of two.

export interface Fact {
  // Size in GB, as on the tile.
  gb: number;
  fact: string;
}

export const FACTS: readonly Fact[] = [
  {
    gb: 1,
    fact:
      'One tile is 1,073,741,824 bytes, 2^30. That is 728 of the old 1.44 MB floppies, each of which held 1,474,560 bytes, a figure that is neither 1.44 million nor 1.44 times 2^20.',
  },
  {
    gb: 2,
    fact:
      '2^31 bytes, one more than the largest number a signed 32-bit integer holds. Programs that kept a file position in one could not seek past this point, which is the old 2 GB file size limit.',
  },
  {
    gb: 4,
    fact:
      '2^32 bytes, as far as a 32-bit address reaches. FAT32 stops one byte short of it: a file size is stored in 32 bits, so the largest file it can hold is 4,294,967,295 bytes.',
  },
  {
    gb: 8,
    fact: 'A dual-layer DVD is sold as 8.5 GB. That is decimal, about 7.9 GiB, so this tile does not fit on one.',
  },
  {
    gb: 16,
    fact: '17,179,869,184 bytes. Copying it at 100 MB/s, the pace of a slow spinning disk, takes just under three minutes.',
  },
  {
    gb: 32,
    fact:
      'The SD Association draws a line here. SDHC cards run up to 32 GB and ship formatted FAT32; SDXC starts at 32 GB, ships exFAT, and runs to 2 TB.',
  },
  {
    gb: 64,
    fact:
      "2^36 bytes. The Pentium Pro's Physical Address Extension widened 32-bit x86 physical addresses to 36 bits, so this is the most RAM such a processor could address.",
  },
  {
    gb: 128,
    fact:
      'It takes thirty single-layer DVDs, 4.7 GB (decimal) each, to hold this tile, and the thirtieth is only a quarter full. At 100 MB/s the copy takes about 23 minutes.',
  },
  {
    gb: 256,
    fact:
      '274,877,906,944 bytes. Over gigabit Ethernet running flat out at 1 Gbit/s, moving this tile takes a little over 36 minutes, and that is with no overhead at all.',
  },
  {
    gb: 512,
    fact: '2^39 bytes, half of what the next tile calls a terabyte. At 100 MB/s the copy runs about an hour and a half.',
  },
  {
    gb: 1024,
    fact:
      'A 1 TB drive on the shelf holds 10^12 bytes. This tile is 2^40, 1,099,511,627,776 bytes, a tebibyte, about ten percent more. Plug the shelf drive into an operating system that counts in binary and it reports about 931 GiB.',
  },
  {
    gb: 2048,
    fact:
      'The MBR ceiling. A master boot record stores a partition length as a 32-bit sector count, and 2^32 sectors of 512 bytes is exactly 2 TiB. Larger disks needed a new table, which is why GPT exists.',
  },
  {
    gb: 4096,
    fact:
      '4,398,046,511,104 bytes, past anything an MBR can describe. Copying it at 100 MB/s takes a little over twelve hours; over gigabit Ethernet with no overhead, closer to ten.',
  },
];

// The fact for exactly this size, or null above the top of the list.
export function factFor(gb: number): string | null {
  return FACTS.find((f) => f.gb === gb)?.fact ?? null;
}
