// 10 bölümü üretir ve doğrular: node kargo/tools/generate.mjs → kargo/levels.js
import { writeFileSync } from 'node:fs';
import { Sim, DIRS, cap, cellsOf, pathOf } from '../core.js';

function rngOf(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, a) => a[Math.floor(rng() * a.length)];

// win: "eşleşen aracı seçen ama ileriyi düşünmeyen" oyuncunun hedef kazanma oranı
const PLAN = [
  { n: 4, colors: 2, cols: 5, rows: 5, big: 0, win: [0.9, 1], jam: 0 },
  { n: 6, colors: 3, cols: 5, rows: 6, big: 0, win: [0.8, 1], jam: 2 },
  { n: 8, colors: 3, cols: 6, rows: 6, big: 0, win: [0.6, 0.85], jam: 3 },
  { n: 9, colors: 4, cols: 6, rows: 6, big: 2, win: [0.6, 0.85], jam: 3 },
  { n: 11, colors: 4, cols: 6, rows: 7, big: 2, win: [0.4, 0.6], jam: 4 },
  { n: 12, colors: 5, cols: 6, rows: 7, big: 3, win: [0.3, 0.5], jam: 5 },
  { n: 13, colors: 5, cols: 7, rows: 7, big: 3, win: [0.35, 0.55], jam: 5 },
  { n: 14, colors: 5, cols: 7, rows: 7, big: 4, win: [0.2, 0.35], jam: 6 },
  { n: 16, colors: 6, cols: 7, rows: 8, big: 4, win: [0.12, 0.25], jam: 7 },
  { n: 18, colors: 6, cols: 7, rows: 8, big: 5, win: [0.05, 0.15], jam: 8 },
];

function makeLot(rng, p) {
  const { cols, rows } = p;
  const used = new Set();
  const trucks = [];
  const colors = Array.from({ length: p.n }, (_, i) => 1 + (i % p.colors)).sort(() => rng() - 0.5);
  for (let tries = 0; trucks.length < p.n; tries++) {
    if (tries > 3000) return null;
    const d = Math.floor(rng() * 4);
    const len = rng() < 0.3 ? 3 : 2;
    const h = d % 2 === 0;
    const t = {
      x: Math.floor(rng() * (cols - (h ? len : 1) + 1)), y: Math.floor(rng() * (rows - (h ? 1 : len) + 1)),
      d, len, c: colors[trucks.length],
    };
    // Her araç, kendinden önce konanlar arasından çıkabilmeli: otopark hiçbir zaman kilitlenmez.
    if ([...cellsOf(t), ...pathOf(t, cols, rows)].some(([x, y]) => used.has(y * cols + x))) continue;
    cellsOf(t).forEach(([x, y]) => used.add(y * cols + x));
    trucks.push(t);
  }
  return trucks;
}

function makeLevel(rng, p) {
  const trucks = makeLot(rng, p);
  if (!trucks) return null;
  const level = { cols: p.cols, rows: p.rows, docks: 4, trucks, lanes: [[], [], []] };
  const lot = new Sim(level);
  if (trucks.filter((_, i) => lot.blocker(i) >= 0).length < p.jam) return null;

  // Bir çözüm oynayıp kolileri o sırayla dağıt.
  const order = [];
  const seq = [];
  const docked = [];
  while (order.length < p.n || docked.length) {
    if (order.length < p.n && docked.length < 4 && (!docked.length || rng() < 0.3)) {
      const i = pick(rng, trucks.map((_, k) => k).filter((k) => !lot.gone[k] && lot.blocker(k) < 0));
      lot.gone[i] = true;
      order.push(i);
      docked.push({ i, left: cap(trucks[i]) });
    } else {
      const k = Math.floor(rng() * docked.length);
      seq.push({ c: trucks[docked[k].i].c, lane: Math.floor(rng() * 3) });
      if (!--docked[k].left) docked.splice(k, 1);
    }
  }
  // Büyük koliler: t anında üç bandın önünde olacak kolileri tek kutuya koy.
  for (let b = 0; b < p.big; b++) {
    const from = Math.floor(seq.length * (b + 0.4) / (p.big + 0.4));
    let done = false;
    for (let t = Math.max(1, from); t < seq.length - 6 && !done; t++) {
      if (seq[t - 1].box || seq[t - 1].off) continue;
      const next = [0, 1, 2].map((l) => seq.findIndex((s, i) => i >= t && s.lane === l && !s.off));
      if (next.some((i) => i < 0 || seq[i].box) || new Set(next.map((i) => seq[i].c)).size < 2) continue;
      seq[t - 1].box = next.map((i) => seq[i].c);
      next.forEach((i) => { seq[i].off = true; });
      done = true;
    }
    if (!done) return null;
  }
  for (const s of seq) {
    if (!s.off) level.lanes[s.lane].push(s.c);
    if (s.box) level.lanes[s.lane].push(s.box);
  }
  if (Math.max(...level.lanes.map((l) => l.length)) - Math.min(...level.lanes.map((l) => l.length)) > 8) return null;
  const sim = new Sim(level);
  for (const i of order) if (!sim.send(i)) return null;
  return sim.status === 'win' ? { level, order } : null;
}

function playout(level, rng) {
  const sim = new Sim(level);
  while (sim.status === 'play') {
    const open = level.trucks.map((_, i) => i).filter((i) => sim.canSend(i));
    const fronts = sim.lanes.map((l) => l[0]);
    const docked = sim.docks.filter((t) => t !== null).map((t) => level.trucks[t].c);
    const good = open.filter((i) => fronts.includes(level.trucks[i].c) && !docked.includes(level.trucks[i].c));
    sim.send(pick(rng, good.length ? good : open));
  }
  return sim.status === 'win';
}
const rate = (level, n) => {
  const rng = rngOf(99);
  let w = 0;
  for (let i = 0; i < n; i++) w += playout(level, rng);
  return w / n;
};

const levels = PLAN.map((p, idx) => {
  for (let seed = 1; seed < 40000; seed++) {
    const made = makeLevel(rngOf(seed * 7919 + idx * 104729), p);
    if (!made) continue;
    const quick = rate(made.level, 40);
    if (quick < p.win[0] - 0.1 || quick > p.win[1] + 0.1) continue;
    const win = rate(made.level, 400);
    if (win < p.win[0] || win > p.win[1]) continue;
    console.log(`bölüm ${idx + 1}: ${p.n} araç, ${made.level.lanes.flat(2).length} koli, sade oyuncu kazanma %${Math.round(win * 100)}`);
    return { ...made.level, solution: made.order };
  }
  throw new Error(`bölüm ${idx + 1} üretilemedi`);
});
writeFileSync(new URL('../levels.js', import.meta.url),
  `// Otomatik üretildi: node kargo/tools/generate.mjs\nexport default [\n${levels.map((l) => JSON.stringify(l)).join(',\n')}\n];\n`);
