// Macera bölümünü üretir: node tools/make-levels.mjs → src/core/levels.js
// Hamle sınırı, acemi botun hedef oranda kazandığı hamle sayısından çıkar.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Game } from '../src/core/game.js';
import { mulberry32 } from '../src/core/pieces.js';
import { fullLines, GEM, ICE, THICK, KEY, LOCK, WALL } from '../src/core/board.js';
import { botMove, CASUAL } from './bot.mjs';

const RUNS = 60;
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

const COUNT = 204; // 34 pencere x 6 bölüm
/** Taş duvarların tahtaya verdiği şekiller */
const SHAPES = [
  [[0, 0], [0, 7], [7, 0], [7, 7]],
  [[3, 3], [3, 4], [4, 3], [4, 4]],
  [[0, 0], [0, 1], [1, 0], [0, 6], [0, 7], [1, 7], [6, 0], [7, 0], [7, 1], [7, 6], [7, 7], [6, 7]],
  [[2, 2], [2, 5], [5, 2], [5, 5]],
  [[0, 3], [0, 4], [7, 3], [7, 4]],
  [[3, 0], [4, 0], [3, 7], [4, 7], [0, 0], [0, 7], [7, 0], [7, 7]],
  [[1, 1], [6, 6], [1, 6], [6, 1], [3, 3], [4, 4]],
];

function design(index, rng) {
  const chapter = Math.floor(index / 6);
  const k = Math.min(1, index / 140); // hedefler burada doyar, sonrasını kazanma oranı zorlaştırır
  const kind = index % 6;
  const board = new Array(64).fill(0);
  const color = () => 1 + Math.floor(rng() * 5);
  const n = (a, b, step = 1) => Math.round(lerp(a, b, k) / step) * step;
  const goals = [];
  const free = (count) => pattern(rng, 64).filter((i) => !board[i]).slice(0, count);
  const walls = () => SHAPES[(chapter * 5 + kind) % SHAPES.length].forEach(([r, c]) => { board[r * 8 + c] = WALL; });
  const ice = (count, thick) => {
    free(count).forEach((i, j) => { board[i] = color() | (j < thick ? THICK : ICE); });
    goals.push({ type: 'ice', need: count });
  };
  const stars = (need, preset) => {
    free(preset).forEach((i) => { board[i] = color() | GEM; });
    goals.push({ type: 'stars', need });
  };
  const locks = (count, keys) => {
    const spots = free(count + keys);
    spots.forEach((i, j) => { board[i] = color() | (j < keys ? KEY : LOCK); });
    goals.push({ type: 'locks', need: count });
  };
  const keys = chapter < 8 ? 2 : chapter < 16 ? 3 : 4;
  const lines = (need) => goals.push({ type: 'lines', need });
  const thick = chapter < 6 ? 0 : 4;
  const wallsOn = chapter >= 2; // 13. bölümden sonra
  const locksOn = chapter >= 4; // 25. bölümden sonra
  const odd = chapter % 2 === 1;
  if (kind === 0) {
    if (wallsOn && !odd) walls();
    if (locksOn && chapter % 4 === 0) { locks(4, 2); lines(n(3, 7)); } else lines(n(3, 13));
  }
  if (kind === 1) stars(n(4, 14), n(4, 8, 4));
  if (kind === 2) { if (wallsOn && odd) walls(); ice(n(4, 16, 4), thick); }
  if (kind === 3) {
    if (locksOn && odd) locks(n(4, 8, 4), keys);
    else { if (wallsOn) walls(); goals.push({ type: 'score', need: n(150, 700, 50) }); }
  }
  if (kind === 4) {
    if (locksOn && chapter % 3 === 0) { locks(4, keys); stars(n(2, 6), 4); } else { ice(n(4, 8, 4), 0); stars(n(2, 7), 4); }
  }
  if (kind === 5) {
    if (locksOn && chapter % 3 === 1) { locks(4, keys); ice(n(4, 8, 4), 0); } else { if (wallsOn && chapter % 3 === 2) walls(); ice(n(4, 20, 4), thick); }
  }
  // Hedef dışı süs blokları: boş tahtadan daha ilginç başlangıç
  if (chapter > 0 && kind !== 5) pattern(rng, 4 * Math.min(3, Math.ceil(chapter / 3))).forEach((i) => { board[i] ||= color(); });
  return { board, goals };
}

/** Bir bölüm: acemi botun hedef oranda kazandığı en kısa hamle sınırı. */
function make(index) {
  const k = index / (COUNT - 1);
  const help = Math.round(lerp(1, 0.65, k) * 100) / 100;
  const cap = Math.round(lerp(28, 50, Math.min(1, k * 2))); // kısa kalsın
  // Zorluk dalgalı artar: her resmin son bölümü zor, ilk bölümü rahat.
  const wave = [0.05, 0.02, 0, -0.02, -0.04, -0.1][index % 6];
  const wanted = Math.min(0.97, index < 6 ? 0.97 : lerp(0.94, 0.7, k) + wave);
  for (let seed = 1; seed <= 200; seed++) {
    const target = wanted - Math.floor(seed / 8) * 0.01; // bulunamazsa hedefi azıcık gevşet
    const base = design(index, mulberry32(index * 100003 + seed * 31));
    const full = base.board.filter((v) => v && v !== WALL).length;
    if (fullLines(base.board).cells.length || full > 36) continue;
    const wins = Math.ceil(target * RUNS);
    const need = [];
    for (let i = 0; i < RUNS && i - need.length <= RUNS - wins; i++) {
      const rng = mulberry32(i * 77 + index);
      const g = new Game(null, rng, { ...base, help, moves: cap });
      while (g.status() === 'play') {
        const m = botMove(g, rng, CASUAL);
        g.place(m.s, m.r, m.c);
      }
      if (g.status() === 'win') need.push(g.state.moves);
    }
    if (need.length < wins) continue;
    const moves = need.sort((a, b) => a - b)[wins - 1] + 1;
    if (index > 5 && moves < 12) continue; // göz açıp kapayana dek bitmesin
    return { level: { ...base, moves, help }, target };
  }
  throw new Error(`bölüm ${index + 1} üretilemedi`);
}

const WORKERS = 4;
if (!isMainThread) {
  for (let i = workerData; i < COUNT; i += WORKERS) parentPort.postMessage([i, make(i)]);
} else {
  const out = [];
  await Promise.all(Array.from({ length: WORKERS }, (_, w) => new Promise((ok, fail) => {
    new Worker(new URL(import.meta.url), { workerData: w })
      .on('message', ([i, r]) => { out[i] = r; }).on('error', fail).on('exit', ok);
  })));
  out.forEach(({ level: l, target }, i) => console.log(String(i + 1).padStart(2),
    l.goals.map((g) => `${g.need} ${g.type}`).join(' + ').padEnd(24), `${l.moves} hamle`, `acemi %${Math.round(target * 100)}`));
  writeFileSync(new URL('../src/core/levels.js', import.meta.url),
    `// Otomatik üretildi: npm run levels\nexport const LEVELS = [\n${out.map((r) => `  ${JSON.stringify(r.level)},`).join('\n')}\n];\n`);
}
