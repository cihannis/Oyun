// Parça şekilleri. Her şekil [satır, sütun] hücrelerinden oluşur; w = çıkma ağırlığı.
const S = (w, ...rows) => {
  const cells = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && cells.push([r, c])));
  return { w, cells, h: rows.length, wd: Math.max(...rows.map((r) => r.length)) };
};

export const SHAPES = [
  S(3, '#'),
  S(4, '##'), S(4, '#', '#'),
  S(5, '###'), S(5, '#', '#', '#'),
  S(5, '####'), S(5, '#', '#', '#', '#'),
  S(3, '#####'), S(3, '#', '#', '#', '#', '#'),
  S(8, '##', '##'),
  S(4, '###', '###'), S(4, '##', '##', '##'),
  S(3, '###', '###', '###'),
  S(3, '#.', '##'), S(3, '.#', '##'), S(3, '##', '#.'), S(3, '##', '.#'),
  S(3, '#..', '###'), S(3, '..#', '###'), S(3, '###', '#..'), S(3, '###', '..#'),
  S(3, '#.', '#.', '##'), S(3, '.#', '.#', '##'), S(3, '##', '#.', '#.'), S(3, '##', '.#', '.#'),
  S(3, '###', '.#.'), S(3, '.#.', '###'), S(3, '#.', '##', '#.'), S(3, '.#', '##', '.#'),
  S(2, '##.', '.##'), S(2, '.##', '##.'), S(2, '#.', '##', '.#'), S(2, '.#', '##', '#.'),
  S(2, '#..', '#..', '###'), S(2, '..#', '..#', '###'), S(2, '###', '#..', '#..'), S(2, '###', '..#', '..#'),
];

export const COLORS = 5;
export const GEM_CHANCE = 0.18;

/** Tohumlanabilir rastgele sayı üreteci (testler için). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rastgele parça: { s: şekil no, c: renk 1..COLORS, g: elmaslı hücre no ya da -1 } */
export function randomPiece(rng, maxCells = 9, gemChance = GEM_CHANCE) {
  const pool = SHAPES.map((s, i) => [i, s.cells.length <= maxCells ? s.w : 0]);
  let roll = rng() * pool.reduce((sum, [, w]) => sum + w, 0);
  let s = 0;
  for (const [i, w] of pool) {
    if (!w) continue;
    s = i;
    if ((roll -= w) < 0) break;
  }
  return {
    s,
    c: 1 + Math.floor(rng() * COLORS),
    g: rng() < gemChance ? Math.floor(rng() * SHAPES[s].cells.length) : -1,
  };
}
