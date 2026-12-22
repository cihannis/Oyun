import { SHAPES, randomPiece } from './pieces.js';
import { N, emptyBoard, canPlace, fits, fullLines, stamp, clearCells, solvable, colorOf, hasGem } from './board.js';

export const COMBO_GRACE = 3; // bu kadar hamle temizleme olmazsa kombo biter
export const PURE_GEMS = 3; // tek renk çizgi ödülü
export const PURE_SCORE = 200;
export const CLEAN_SCORE = 300; // tahtayı tamamen boşaltma

/** Oyunun tamamı düz veri olan `state` içinde yaşar; doğrudan kaydedilebilir. */
export class Game {
  constructor(state, rng = Math.random) {
    this.rng = rng;
    this.prev = null; // tek adım geri alma
    if (Game.valid(state)) {
      this.state = structuredClone(state);
    } else {
      this.state = {
        board: emptyBoard(), tray: [null, null, null],
        score: 0, gems: 0, lines: 0, combo: 0, idle: 0, best: 0, moves: 0, revives: 0,
      };
      this.deal();
    }
  }

  static valid(s) {
    return !!s && Array.isArray(s.board) && s.board.length === N * N
      && Array.isArray(s.tray) && s.tray.length === 3
      && s.tray.every((p) => p === null || SHAPES[p?.s]) && Number.isFinite(s.score);
  }

  /** Zorluk: başta hep çözülebilir üçlü gelir, skor arttıkça garanti %55'e iner. */
  guarantee() {
    return Math.max(0.55, 1 - this.state.score / 12000);
  }

  deal() {
    const { board } = this.state;
    const free = board.filter((v) => !v).length;
    const maxCells = free < 20 ? 4 : free < 32 ? 5 : 9;
    const three = () => [0, 1, 2].map(() => randomPiece(this.rng, maxCells));
    const sure = this.rng() < this.guarantee();
    let tray = three();
    for (let i = 0; i < 40; i++) {
      // Garanti yoksa bile en az bir parça mutlaka sığmalı.
      if (sure ? solvable(board, tray) : tray.some((p) => fits(board, p))) break;
      tray = three();
    }
    if (!tray.some((p) => fits(board, p))) tray[0] = { ...tray[0], s: 0, g: -1 };
    this.state.tray = tray;
  }

  canPlace(slot, r, c) {
    const p = this.state.tray[slot];
    return !!p && canPlace(this.state.board, p, r, c);
  }

  /** Önizleme: bu hamle hangi hücreleri temizler? */
  preview(slot, r, c) {
    return this.canPlace(slot, r, c) ? fullLines(stamp(this.state.board, this.state.tray[slot], r, c)).cells : [];
  }

  place(slot, r, c) {
    if (!this.canPlace(slot, r, c)) return null;
    this.prev = structuredClone(this.state);
    const s = this.state;
    const piece = s.tray[slot];
    const placed = stamp(s.board, piece, r, c);
    const { rows, cols, cells } = fullLines(placed);
    const lines = rows.length + cols.length;
    let gained = SHAPES[piece.s].cells.length;
    let gems = 0;
    let pure = 0;

    if (lines) {
      s.combo++;
      s.idle = 0;
      gained += 10 * lines * (lines + 1) / 2 * s.combo;
      gems = cells.filter((i) => hasGem(placed[i])).length;
      const line = (f) => Array.from({ length: N }, (_, j) => colorOf(placed[f(j)]));
      const all = [...rows.map((y) => line((j) => y * N + j)), ...cols.map((x) => line((j) => j * N + x))];
      pure = all.filter((l) => l.every((v) => v === l[0])).length;
      gained += pure * PURE_SCORE;
      gems += pure * PURE_GEMS;
    } else if (s.combo && ++s.idle >= COMBO_GRACE) {
      s.combo = 0;
      s.idle = 0;
    }

    s.board = clearCells(placed, cells);
    const clean = lines > 0 && s.board.every((v) => !v);
    if (clean) gained += CLEAN_SCORE;
    s.score += gained;
    s.gems += gems;
    s.lines += lines;
    s.moves++;
    s.best = Math.max(s.best, s.combo);
    s.tray[slot] = null;
    if (s.tray.every((p) => !p)) this.deal();
    return {
      placed, cells, lines, gained, gems, pure, clean, combo: s.combo, color: piece.c, over: this.isOver(),
    };
  }

  isOver() {
    return !this.state.tray.some((p) => p && fits(this.state.board, p));
  }

  undo() {
    if (!this.prev) return false;
    this.state = this.prev;
    this.prev = null;
    return true;
  }

  refresh() {
    this.prev = null;
    this.deal();
  }

  /** 3x3 patlatma; temizlenen hücreleri döner (boşsa hiçbir şey olmaz). */
  hammer(r, c) {
    const cells = [];
    for (let y = r - 1; y <= r + 1; y++) {
      for (let x = c - 1; x <= c + 1; x++) {
        if (y >= 0 && x >= 0 && y < N && x < N && this.state.board[y * N + x]) cells.push(y * N + x);
      }
    }
    if (!cells.length) return null;
    this.prev = null;
    const before = this.state.board;
    this.state.board = clearCells(before, cells);
    return { placed: before, cells };
  }

  /** Devam et: en dolu 3 satır ve 1 sütunu boşaltır, yeni parçalar verir. */
  revive() {
    const before = this.state.board;
    const count = (f) => Array.from({ length: N }, (_, i) => i)
      .map((i) => [i, Array.from({ length: N }, (_, j) => before[f(i, j)]).filter(Boolean).length])
      .sort((a, b) => b[1] - a[1]).map(([i]) => i);
    const rows = count((i, j) => i * N + j).slice(0, 3);
    const cols = count((i, j) => j * N + i).slice(0, 1);
    const cells = before.map((v, i) => i)
      .filter((i) => before[i] && (rows.includes(Math.floor(i / N)) || cols.includes(i % N)));
    this.prev = null;
    this.state.board = clearCells(before, cells);
    this.state.revives++;
    this.deal();
    return { placed: before, cells };
  }
}
