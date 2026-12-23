import { SHAPES, randomPiece, GEM_CHANCE } from './pieces.js';
import { N, emptyBoard, canPlace, fits, fullLines, stamp, clearCells, solvable, clearsLine, colorOf, hasGem, iceOf, isLock, solid, WALL } from './board.js';

export const COMBO_GRACE = 3; // bu kadar hamle temizleme olmazsa kombo biter
export const PURE_GEMS = 3; // tek renk çizgi ödülü
export const PURE_SCORE = 200;
export const CLEAN_SCORE = 300; // tahtayı tamamen boşaltma
export const EXTRA_MOVES = 5; // macerada "devam et"
const STAR_CHANCE = 0.4; // yıldız toplama bölümünde parçada yıldız olasılığı

/** Oyunun tamamı düz veri olan `state` içinde yaşar; doğrudan kaydedilebilir. */
export class Game {
  /** level verilirse macera bölümü başlar: { board, goals: [{type, need}], moves, help } */
  constructor(state, rng = Math.random, level = null) {
    this.rng = rng;
    this.prev = null; // tek adım geri alma
    if (Game.valid(state)) {
      this.state = structuredClone(state);
    } else {
      this.state = {
        board: emptyBoard(), tray: [null, null, null],
        score: 0, gems: 0, lines: 0, combo: 0, idle: 0, best: 0, moves: 0, revives: 0,
      };
      if (level) {
        this.state.board = level.board.slice();
        this.state.goals = level.goals.map((g) => ({ ...g, n: 0 }));
        this.state.left = level.moves;
        this.state.moveLimit = level.moves;
        this.state.help = level.help;
      }
      this.deal();
    }
  }

  get adventure() { return !!this.state.goals; }

  /** Hedefleri ilerletir (yalnızca macerada). */
  score(type, amount) {
    for (const g of this.state.goals ?? []) if (g.type === type) g.n = Math.min(g.need, g.n + amount);
  }

  /** 'play' | 'win' | 'moves' (hamle bitti) | 'stuck' (parça sığmıyor) */
  status() {
    const { goals, left } = this.state;
    if (goals?.every((g) => g.n >= g.need)) return 'win';
    if (goals && left <= 0) return 'moves';
    return this.isOver() ? 'stuck' : 'play';
  }

  /** Kırılan hücrelerin hedeflere katkısı; açılan kilitlerin hücrelerini döndürür. */
  countBroken(before, cells) {
    const opened = before.map((v, i) => i).filter((i) => isLock(before[i]) && !isLock(this.state.board[i]));
    this.score('locks', opened.length);
    this.score('ice', cells.filter((i) => iceOf(before[i]) === 1).length);
    this.score('stars', cells.filter((i) => hasGem(before[i]) && iceOf(before[i]) < 2).length);
    return opened;
  }

  static valid(s) {
    return !!s && Array.isArray(s.board) && s.board.length === N * N
      && Array.isArray(s.tray) && s.tray.length === 3
      && s.tray.every((p) => p === null || SHAPES[p?.s]) && Number.isFinite(s.score)
      && (!s.goals || (Array.isArray(s.goals) && Number.isFinite(s.left)));
  }

  /** Zorluk: başta hep çözülebilir üçlü gelir, skor arttıkça garanti %55'e iner. */
  guarantee() {
    if (this.adventure) return 1; // zorluk hamle sınırından gelir, şanssızlıktan değil
    return Math.max(0.55, 1 - this.state.score / 12000);
  }

  /** Yardım: bu olasılıkla, birkaç aday üçlüden en çok çizgi açanı gelir. */
  help() {
    if (this.adventure) return this.state.help ?? 0.7;
    return Math.max(0.35, 0.9 - this.state.score / 20000);
  }

  deal() {
    const { board } = this.state;
    const free = board.filter((v) => !v).length;
    const maxCells = free < 26 ? 4 : free < 40 ? 5 : 9;
    const gemChance = !this.adventure ? GEM_CHANCE : this.state.goals.some((g) => g.type === 'stars') ? STAR_CHANCE : 0;
    const three = () => [0, 1, 2].map(() => randomPiece(this.rng, maxCells, gemChance));
    const sure = this.rng() < this.guarantee();
    // Garanti yoksa bile en az bir parça mutlaka sığmalı.
    const good = (t) => (sure ? solvable(board, t) : t.some((p) => fits(board, p)));
    const wanted = this.rng() < this.help() ? 5 : 1;
    let tray = three();
    let best = -1;
    for (let i = 0, found = 0; i < 40 && found < wanted; i++) {
      const t = i ? three() : tray;
      if (!good(t)) continue;
      found++;
      const v = wanted > 1 ? t.filter((p) => clearsLine(board, p)).length : 0;
      if (v > best) [tray, best] = [t, v];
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
      const line = (f) => Array.from({ length: N }, (_, j) => placed[f(j)]).filter((v) => v !== WALL).map(colorOf);
      const all = [...rows.map((y) => line((j) => y * N + j)), ...cols.map((x) => line((j) => j * N + x))];
      pure = all.filter((l) => l.every((v) => v === l[0])).length;
      gained += pure * PURE_SCORE;
      gems += pure * PURE_GEMS;
    } else if (s.combo && ++s.idle >= COMBO_GRACE) {
      s.combo = 0;
      s.idle = 0;
    }

    s.board = clearCells(placed, cells);
    const opened = this.countBroken(placed, cells);
    const clean = lines > 0 && s.board.every((v) => !v || v === WALL);
    if (clean) gained += CLEAN_SCORE;
    s.score += gained;
    s.gems += gems;
    s.lines += lines;
    this.score('lines', lines);
    this.score('score', gained);
    if (this.adventure) s.left--;
    s.moves++;
    s.best = Math.max(s.best, s.combo);
    s.tray[slot] = null;
    if (s.tray.every((p) => !p)) this.deal();
    return {
      placed, cells, rows, cols, lines, gained, gems, pure, clean, opened, combo: s.combo, color: piece.c, status: this.status(),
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
        if (y >= 0 && x >= 0 && y < N && x < N && this.state.board[y * N + x] && !solid(this.state.board[y * N + x])) cells.push(y * N + x);
      }
    }
    if (!cells.length) return null;
    this.prev = null;
    const before = this.state.board;
    this.state.board = clearCells(before, cells);
    return { placed: before, cells, opened: this.countBroken(before, cells) };
  }

  /** Macerada devam: ek hamle verir, sıkışmışsa yer de açar. */
  extend() {
    this.state.left += EXTRA_MOVES;
    if (this.isOver()) return this.revive();
    this.prev = null;
    this.state.revives++;
    return null;
  }

  /** 3 yıldız: hamlenin %25'i arttı, 2 yıldız: %8'i. Devam eden en çok 1 yıldız alır. */
  stars() {
    const { left, moveLimit, revives } = this.state;
    return revives ? 1 : left >= moveLimit * 0.25 ? 3 : left >= moveLimit * 0.08 ? 2 : 1;
  }

  /** Devam et: en dolu 3 satır ve 1 sütunu boşaltır, yeni parçalar verir. */
  revive() {
    const before = this.state.board;
    const count = (f) => Array.from({ length: N }, (_, i) => i)
      .map((i) => [i, Array.from({ length: N }, (_, j) => before[f(i, j)]).filter((v) => v && !solid(v)).length])
      .sort((a, b) => b[1] - a[1]).map(([i]) => i);
    const rows = count((i, j) => i * N + j).slice(0, 3);
    const cols = count((i, j) => j * N + i).slice(0, 1);
    const cells = before.map((v, i) => i)
      .filter((i) => before[i] && !solid(before[i]) && (rows.includes(Math.floor(i / N)) || cols.includes(i % N)));
    this.prev = null;
    this.state.board = clearCells(before, cells);
    const opened = this.countBroken(before, cells);
    this.state.revives++;
    this.deal();
    return { placed: before, cells, opened };
  }
}
