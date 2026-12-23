// Denge ölçümü için sade bir oyuncu: hedefe bakar ama ileriyi planlamaz.
import { SHAPES } from '../src/core/pieces.js';
import { hasGem, iceOf, isKey } from '../src/core/board.js';

export const GOOD = 3;
export const CASUAL = 12; // gürültü yüksek: çizgiyi sık kaçırır

export function botMove(game, rng, noise = GOOD) {
  const { board, tray } = game.state;
  const goals = new Set((game.state.goals ?? []).filter((g) => g.n < g.need).map((g) => g.type));
  // Hedef taşıyan satır ve sütunları doldurmaya değer ver.
  const rows = new Array(8).fill(0);
  const cols = new Array(8).fill(0);
  board.forEach((v, i) => {
    if ((goals.has('ice') && iceOf(v)) || (goals.has('stars') && hasGem(v)) || (goals.has('locks') && isKey(v))) { rows[i >> 3] = 1.2; cols[i & 7] = 1.2; }
  });
  let best = null;
  for (let s = 0; s < 3; s++) {
    if (!tray[s]) continue;
    for (let i = 0; i < 64; i++) {
      const r = i >> 3;
      const c = i & 7;
      if (!game.canPlace(s, r, c)) continue;
      let v = rng() * noise;
      for (const k of game.preview(s, r, c)) {
        v += 3 + (goals.has('ice') && iceOf(board[k]) ? 5 : 0) + (goals.has('stars') && hasGem(board[k]) ? 5 : 0) + (isKey(board[k]) ? 5 : 0);
      }
      for (const [y, x] of SHAPES[tray[s].s].cells) {
        v += rows[r + y] + cols[c + x];
        for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const Y = r + y + a;
          const X = c + x + b;
          if (Y < 0 || X < 0 || Y > 7 || X > 7 || board[Y * 8 + X]) v++;
        }
      }
      if (!best || v > best.v) best = { v, s, r, c };
    }
  }
  return best;
}
