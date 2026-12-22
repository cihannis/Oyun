// Zorluk ölçümü: node tools/measure.mjs. Acemi (dikkati dağınık) ve iyi oyuncu botlarını karşılaştırır.
import { Game } from '../src/core/game.js';
import { mulberry32 } from '../src/core/pieces.js';
import { LEVELS } from '../src/core/levels.js';
import { botMove, CASUAL, GOOD } from './bot.mjs';

const RUNS = 150;
const run = (level, seed, noise, cap = 2000) => {
  const rng = mulberry32(seed);
  const g = new Game(null, rng, level);
  while (g.status() === 'play' && g.state.moves < cap) { const m = botMove(g, rng, noise); g.place(m.s, m.r, m.c); }
  return g;
};
const pct = (a, f) => `%${Math.round(a.filter(f).length / a.length * 100)}`.padStart(4);
console.log('bölüm  hamle | acemi: geçti, hamle bitti, sıkıştı | iyi: geçti');
[...Array(12).keys(), 17, 23, 29, 35, 41, 47, 53, 59].forEach((i) => {
  const at = (noise) => Array.from({ length: RUNS }, (_, k) => run(LEVELS[i], 9000 + k * 13 + i, noise).status());
  const a = at(CASUAL);
  console.log(String(i + 1).padStart(5), String(LEVELS[i].moves).padStart(6), '|', pct(a, (s) => s === 'win'), pct(a, (s) => s === 'moves'), pct(a, (s) => s === 'stuck'), '|', pct(at(GOOD), (s) => s === 'win'));
});
for (const [name, noise] of [['acemi', CASUAL], ['iyi', GOOD]]) {
  const m = Array.from({ length: 60 }, (_, k) => run(null, 500 + k, noise, 600).state.moves).sort((a, b) => a - b);
  console.log(`sonsuz mod, ${name}: hamle %10=${m[6]} ortanca=${m[30]} %90=${m[54]}`);
}
