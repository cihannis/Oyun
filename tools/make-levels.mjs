// 60 macera bölümünü üretir: node tools/make-levels.mjs → src/core/levels.js
// Hamle sınırı, botun hedef oranda kazandığı hamle sayısından çıkar.
import { writeFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { mulberry32 } from '../src/core/pieces.js';
import { fullLines, GEM, ICE, THICK } from '../src/core/board.js';
import { botMove } from './bot.mjs';

const RUNS = 90;
const lerp = (a, b, k) => a + (b - a) * k;

/** Dört yönlü simetrik hücre deseni: göze tasarlanmış görünür. */
function pattern(rng, count) {
  const set = new Set();
  for (let guard = 0; set.size < count && guard < 200; guard++) {
    const r = Math.floor(rng() * 4);
    const c = Math.floor(rng() * 4);
    for (const [y, x] of [[r, c], [r, 7 - c], [7 - r, c], [7 - r, 7 - c]]) if (set.size < count) set.add(y * 8 + x);
  }
  return [...set];
}

function design(index, rng) {
  const chapter = Math.floor(index / 6);
  const k = index / 59;
  const kind = index % 6;
  const board = new Array(64).fill(0);
  const color = () => 1 + Math.floor(rng() * 5);
  const n = (a, b, step = 1) => Math.round(lerp(a, b, k) / step) * step;
  const goals = [];
  const ice = (count, thick) => {
    pattern(rng, count).forEach((i, j) => { board[i] = color() | (j < thick ? THICK : ICE); });
    goals.push({ type: 'ice', need: count });
  };
  const stars = (need, preset) => {
    pattern(rng, preset + 60).filter((i) => !board[i]).slice(0, preset).forEach((i) => { board[i] = color() | GEM; });
    goals.push({ type: 'stars', need });
  };
  const thick = chapter < 3 ? 0 : chapter < 6 ? 4 : 8;
  if (kind === 0) goals.push({ type: 'lines', need: n(4, 16) });
  if (kind === 1) stars(n(4, 14), n(4, 8, 4));
  if (kind === 2) ice(n(4, 20, 4), thick);
  if (kind === 3) goals.push({ type: 'score', need: n(200, 950, 50) });
  if (kind === 4) { ice(n(4, 12, 4), 0); stars(n(3, 9), 4); }
  if (kind === 5) ice(n(8, 24, 4), thick);
  // Hedef dışı süs blokları: boş tahtadan daha ilginç başlangıç
  if (chapter > 0 && kind !== 5) pattern(rng, 4 * Math.min(3, Math.ceil(chapter / 3))).forEach((i) => { board[i] ||= color(); });
  return { board, goals };
}

const levels = [];
for (let index = 0; index < 60; index++) {
  for (let seed = 1; ; seed++) {
    if (seed > 150) throw new Error(`bölüm ${index + 1} üretilemedi`);
    const base = design(index, mulberry32(index * 100003 + seed * 31));
    const full = base.board.filter(Boolean).length;
    if (fullLines(base.board).cells.length || full > 32) continue;
    const need = [];
    for (let i = 0; i < RUNS; i++) {
      const rng = mulberry32(i * 77 + index);
      const g = new Game(null, rng, { ...base, moves: 999 });
      while (g.status() === 'play') {
        const m = botMove(g, rng, 3);
        g.place(m.s, m.r, m.c);
      }
      need.push(g.status() === 'win' ? g.state.moves : Infinity);
    }
    need.sort((a, b) => a - b);
    // Zorluk dalgalı artar: her resmin son bölümü zor, ilk bölümü rahat.
    const wave = [0.1, 0.02, 0, -0.02, -0.05, -0.12][index % 6];
    const target = Math.min(0.9, lerp(0.9, 0.5, index / 59) + wave);
    const moves = need[Math.min(RUNS - 1, Math.floor(target * RUNS))];
    if (!Number.isFinite(moves) || moves > lerp(22, 40, index / 59) + 4) continue; // kısa ve gergin kalsın
    levels.push({ ...base, moves });
    console.log(String(index + 1).padStart(2), base.goals.map((g) => `${g.need} ${g.type}`).join(' + ').padEnd(24), `${moves} hamle`, `bot %${Math.round(target * 100)}`);
    break;
  }
}
writeFileSync(new URL('../src/core/levels.js', import.meta.url),
  `// Otomatik üretildi: npm run levels\nexport const LEVELS = [\n${levels.map((l) => `  ${JSON.stringify(l)},`).join('\n')}\n];\n`);
