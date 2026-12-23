import { SHAPES } from './pieces.js';

export const N = 8;
// Hücre değeri = renk (1..5) + işaret (8) + buz (16 ince, 32 kalın) + anahtar (64) + kilit (128); 256 = taş duvar
export const GEM = 8; // sonsuz modda elmas, macerada yıldız
export const ICE = 16;
export const THICK = 32;
export const KEY = 64;
export const LOCK = 128; // çizgide dolu sayılır ama bütün anahtarlar kırılana dek kırılmaz
export const WALL = 256; // tahtanın şekli: dolu sayılır, hiç kırılmaz
export const emptyBoard = () => new Array(N * N).fill(0);
export const colorOf = (v) => v & 7;
export const hasGem = (v) => (v & GEM) !== 0;
export const isKey = (v) => (v & KEY) !== 0;
export const isLock = (v) => (v & LOCK) !== 0;
export const solid = (v) => (v & (LOCK | WALL)) !== 0;
export const iceOf = (v) => (v & THICK ? 2 : v & ICE ? 1 : 0);

export function canPlace(board, piece, r, c) {
  const s = SHAPES[piece.s];
  if (r < 0 || c < 0 || r + s.h > N || c + s.wd > N) return false;
  return s.cells.every(([y, x]) => !board[(r + y) * N + c + x]);
}

export function fits(board, piece) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (canPlace(board, piece, r, c)) return true;
  return false;
}

/** Dolu satır/sütunlar: { rows, cols, cells } (cells tekrarsız) */
export function fullLines(board) {
  const rows = [];
  const cols = [];
  const cells = new Set();
  for (let i = 0; i < N; i++) {
    let row = true;
    let col = true;
    let rowGlass = false; // yalnızca taş ve kilitten oluşan çizgi sayılmaz
    let colGlass = false;
    for (let j = 0; j < N; j++) {
      const a = board[i * N + j];
      const b = board[j * N + i];
      row &&= a > 0;
      col &&= b > 0;
      rowGlass ||= a > 0 && !solid(a);
      colGlass ||= b > 0 && !solid(b);
    }
    if (row && rowGlass) rows.push(i);
    if (col && colGlass) cols.push(i);
  }
  for (let j = 0; j < N; j++) {
    rows.forEach((r) => cells.add(r * N + j));
    cols.forEach((c) => cells.add(j * N + c));
  }
  return { rows, cols, cells: [...cells].filter((i) => !solid(board[i])) };
}

/** Yerleştirir ama satır temizlemez; yeni tahta döner. */
export function stamp(board, piece, r, c) {
  const next = board.slice();
  SHAPES[piece.s].cells.forEach(([y, x], i) => {
    next[(r + y) * N + c + x] = piece.c + (piece.g === i ? GEM : 0);
  });
  return next;
}

/** Hücreleri kırar. Kalın buz önce inceye döner ve yerinde kalır; taş ve kilit etkilenmez; diğerleri boşalır. */
export function clearCells(board, cells) {
  const next = board.slice();
  let key = false;
  for (const i of cells) {
    if (solid(next[i])) continue;
    key ||= isKey(next[i]);
    next[i] = iceOf(next[i]) === 2 ? (next[i] & ~THICK) | ICE : 0;
  }
  // Son anahtar kırılınca bütün kilitler sıradan cama döner.
  if (key && !next.some(isKey)) return next.map((v) => (isLock(v) ? v & ~LOCK : v));
  return next;
}

/** Parçaların hepsi (bir sırayla) yerleştirilebilir mi? Bütçe aşılırsa false. */
export function solvable(board, pieces, budget = { n: 4000 }) {
  if (!pieces.length) return true;
  for (let i = 0; i < pieces.length; i++) {
    const rest = pieces.filter((_, k) => k !== i);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (budget.n-- <= 0) return false;
        if (!canPlace(board, pieces[i], r, c)) continue;
        const b = stamp(board, pieces[i], r, c);
        if (solvable(clearCells(b, fullLines(b).cells), rest, budget)) return true;
      }
    }
  }
  return false;
}

/** Parça şu an tek hamlede bir çizgi tamamlayabilir mi? */
export function clearsLine(board, piece) {
  for (let i = 0; i < N * N; i++) {
    const r = Math.floor(i / N);
    const c = i % N;
    if (canPlace(board, piece, r, c) && fullLines(stamp(board, piece, r, c)).cells.length) return true;
  }
  return false;
}
