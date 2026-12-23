import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, mulberry32, randomPiece } from '../src/core/pieces.js';
import { N, GEM, ICE, THICK, KEY, LOCK, WALL, iceOf, emptyBoard, canPlace, fits, fullLines, solvable } from '../src/core/board.js';
import { Game, COMBO_GRACE } from '../src/core/game.js';

const shape = (h, wd, n) => SHAPES.findIndex((s) => s.h === h && s.wd === wd && s.cells.length === n);
const DOT = shape(1, 1, 1);
const P = (s, c = 1, g = -1) => ({ s, c, g });
const game = (board, tray) => {
  const g = new Game(null, mulberry32(1));
  g.state.board = board;
  g.state.tray = tray;
  return g;
};
const rowBoard = (color = 1, gap = 7) => emptyBoard().map((_, i) => (i < N && i !== gap ? color : 0));

test('şekiller geçerli ve tekrarsız', () => {
  assert.equal(new Set(SHAPES.map((s) => JSON.stringify(s.cells))).size, SHAPES.length);
  for (const s of SHAPES) assert.ok(s.h <= 5 && s.wd <= 5 && s.cells.length >= 1);
});

test('sınır dışına ve dolu hücreye konamaz', () => {
  const b = emptyBoard();
  b[0] = 1;
  assert.equal(canPlace(b, P(DOT), 0, 0), false);
  assert.equal(canPlace(b, P(DOT), 0, 1), true);
  assert.equal(canPlace(b, P(DOT), 0, 8), false);
  assert.equal(canPlace(b, P(shape(1, 5, 5)), 0, 4), false);
  assert.equal(canPlace(b, P(DOT), -1, 0), false);
});

test('satır dolunca temizlenir, elmas toplanır', () => {
  const b = rowBoard(2);
  b[3] = 2 + GEM;
  const g = game(b, [P(DOT, 1), P(DOT), P(DOT)]);
  assert.equal(g.preview(0, 0, 7).length, 8);
  const r = g.place(0, 0, 7);
  assert.equal(r.lines, 1);
  assert.equal(r.gems, 1);
  assert.equal(r.pure, 0);
  assert.equal(r.clean, true);
  assert.equal(r.gained, 1 + 10 + 300);
  assert.ok(g.state.board.every((v) => v === 0));
});

test('tek renk çizgi bonus verir', () => {
  const r = game(rowBoard(3), [P(DOT, 3), P(DOT), P(DOT)]).place(0, 0, 7);
  assert.equal(r.pure, 1);
  assert.equal(r.gems, 3);
});

test('satır ve sütun birlikte: kesişim bir kez sayılır', () => {
  const b = emptyBoard().map((_, i) => ((i < N || i % N === 7) && i !== 7 ? 1 : 0));
  const f = game(b, [P(DOT, 2), P(DOT), null]).place(0, 0, 7);
  assert.equal(f.lines, 2);
  assert.equal(f.cells.length, 15);
});

test('kombo artar, tolerans bitince sıfırlanır', () => {
  const g = game(rowBoard(), [P(DOT, 2), P(DOT), P(DOT)]);
  assert.equal(g.place(0, 0, 7).combo, 1);
  for (let i = 0; i < COMBO_GRACE; i++) {
    assert.equal(g.state.combo, 1);
    g.state.tray = [P(DOT), P(DOT), P(DOT)];
    g.place(0, 4, i * 2);
  }
  assert.equal(g.state.combo, 0);
});

test('geçersiz hamle durumu değiştirmez', () => {
  const g = new Game(null, mulberry32(3));
  const before = JSON.stringify(g.state);
  assert.equal(g.place(0, 9, 9), null);
  assert.equal(JSON.stringify(g.state), before);
});

test('geri alma önceki durumu birebir getirir, bir kez çalışır', () => {
  const g = new Game(null, mulberry32(5));
  const before = JSON.stringify(g.state);
  g.place(0, 0, 0);
  assert.notEqual(JSON.stringify(g.state), before);
  assert.equal(g.undo(), true);
  assert.equal(JSON.stringify(g.state), before);
  assert.equal(g.undo(), false);
});

test('hamle kalmayınca oyun biter; devam et oyunu açar', () => {
  const b = emptyBoard().map((_, i) => ((Math.floor(i / N) + i) % 2 ? 1 : 0));
  const g = game(b, [P(shape(2, 2, 4)), null, null]);
  assert.equal(g.isOver(), true);
  g.revive();
  assert.equal(g.isOver(), false);
  assert.equal(g.state.revives, 1);
});

test('çekiç 3x3 temizler, boş alanda çalışmaz', () => {
  const g = game(emptyBoard().fill(1), [P(DOT), null, null]);
  assert.equal(g.hammer(0, 0).cells.length, 4);
  assert.equal(g.hammer(4, 4).cells.length, 9);
  assert.equal(g.hammer(4, 4), null);
});

test('kayıttan devam ve bozuk kayıt', () => {
  const g = new Game(null, mulberry32(9));
  g.place(0, 0, 0);
  assert.deepEqual(new Game(JSON.parse(JSON.stringify(g.state))).state, g.state);
  assert.equal(new Game({ board: [1] }).state.score, 0);
});

test('dağıtım her zaman en az bir hamle bırakır (300 rastgele oyun)', () => {
  let total = 0;
  for (let seed = 0; seed < 300; seed++) {
    const rng = mulberry32(seed);
    const g = new Game(null, rng);
    for (let m = 0; m < 400 && !g.isOver(); m++) {
      const slot = g.state.tray.findIndex((p) => p && fits(g.state.board, p));
      const opts = [];
      for (let i = 0; i < 64; i++) if (g.canPlace(slot, i >> 3, i & 7)) opts.push(i);
      const at = opts[Math.floor(rng() * opts.length)];
      const r = g.place(slot, at >> 3, at & 7);
      assert.equal(fullLines(g.state.board).cells.length, 0);
      if (g.state.tray.every(Boolean)) assert.equal(r.status, 'play');
      total++;
    }
  }
  assert.ok(total > 3000, `${total} hamle`);
});

test('boş tahtada üçlü hep çözülebilir', () => {
  const rng = mulberry32(7);
  for (let i = 0; i < 100; i++) assert.ok(solvable(emptyBoard(), [0, 1, 2].map(() => randomPiece(rng))));
});

const level = (board, goals, moves = 10) => ({ board, goals, moves });
const adv = (lv, tray) => {
  const g = new Game(null, mulberry32(4), lv);
  g.state.tray = tray;
  return g;
};

test('macera: kalın buz iki kez, ince buz bir kez kırılır', () => {
  const b = rowBoard(2);
  b[0] |= THICK;
  b[1] |= ICE;
  const g = adv(level(b, [{ type: 'ice', need: 2 }]), [P(DOT, 1), P(DOT, 1), P(DOT)]);
  g.place(0, 0, 7);
  assert.equal(g.state.goals[0].n, 1);
  assert.equal(iceOf(g.state.board[0]), 1);
  assert.equal(g.state.board[1], 0);
  for (let i = 1; i < 7; i++) g.state.board[i] = 1;
  const r = g.place(1, 0, 7);
  assert.equal(g.state.goals[0].n, 2);
  assert.equal(r.status, 'win');
});

test('macera: hamle biter, +5 hamleyle sürer, yıldız en çok 1 olur', () => {
  const g = adv(level(emptyBoard(), [{ type: 'lines', need: 5 }], 1), [P(DOT), P(DOT), P(DOT)]);
  assert.equal(g.place(0, 0, 0).status, 'moves');
  g.extend();
  assert.equal(g.state.left, 5);
  assert.equal(g.status(), 'play');
  assert.equal(g.stars(), 1);
});

test('macera: geri alma hamleyi ve hedefi de geri verir', () => {
  const g = adv(level(rowBoard(2), [{ type: 'lines', need: 2 }], 9), [P(DOT), P(DOT), P(DOT)]);
  g.place(0, 0, 7);
  assert.equal(g.state.goals[0].n, 1);
  g.undo();
  assert.deepEqual([g.state.goals[0].n, g.state.left], [0, 9]);
});

test('taş duvar dolu sayılır ama kırılmaz; yalnızca taşlı çizgi sayılmaz', () => {
  const b = emptyBoard();
  b[0] = WALL;
  for (let i = 1; i < 7; i++) b[i] = 2;
  const g = game(b, [P(DOT, 2), P(DOT), P(DOT)]);
  const res = g.place(0, 0, 7);
  assert.equal(res.lines, 1);
  assert.equal(res.pure, 1, 'taş rengi bozmaz');
  assert.equal(res.clean, true);
  assert.equal(g.state.board[0], WALL);
  assert.equal(g.hammer(0, 0), null, 'çekiç taşı kırmaz');
  assert.equal(fullLines(new Array(64).fill(WALL)).rows.length, 0);
});

test('kilitler son anahtar kırılınca açılır ve hedefe sayılır', () => {
  const board = emptyBoard();
  for (let i = 0; i < 7; i++) board[i] = 1;
  board[1] = 1 | KEY;
  board[2] = 3 | LOCK;
  board[60] = 4 | LOCK;
  board[40] = 2 | KEY;
  const g = new Game(null, mulberry32(1), { board, goals: [{ type: 'locks', need: 2 }], moves: 9, help: 1 });
  g.state.tray = [P(DOT), P(DOT), P(DOT)];
  let res = g.place(0, 0, 7);
  assert.equal(g.state.board[2], 3 | LOCK, 'çizgi kırılır, kilit kalır');
  assert.deepEqual(res.opened, []);
  g.state.board[40] = 0;
  for (let i = 8; i < 15; i++) g.state.board[i] = 1;
  g.state.board[9] = 1 | KEY;
  res = g.place(1, 1, 7);
  assert.deepEqual(res.opened, [2, 60]);
  assert.equal(g.state.board[60], 4);
  assert.equal(res.status, 'win');
});

test('kilit ve taş kırılmadan canlandırma yer açar', () => {
  const board = Array.from({ length: 64 }, (_, i) => (i % 9 === 0 ? 1 | LOCK : i % 7 === 0 ? WALL : (i >> 3) % 2 ? 2 : 1 | KEY));
  const g = new Game(null, mulberry32(3), { board, goals: [{ type: 'locks', need: 8 }], moves: 5, help: 1 });
  g.revive();
  assert.ok(!g.isOver());
  board.forEach((v, i) => v === WALL && assert.equal(g.state.board[i], WALL));
});
