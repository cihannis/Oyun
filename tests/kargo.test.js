import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, cap, cellsOf } from '../kargo/core.js';
import levels from '../kargo/levels.js';

const T = (x, y, d, c, len = 2) => ({ x, y, d, c, len });
const L = (trucks, lanes, docks = 2) => ({ cols: 5, rows: 5, docks, trucks, lanes });

test('önü kapalı araç çıkamaz, vinçle çıkar', () => {
  const lv = L([T(0, 0, 0, 1), T(3, 0, 1, 2)], [[], [], []]);
  const s = new Sim(lv);
  assert.equal(s.blocker(0), 1);
  assert.equal(s.send(0), null);
  assert.ok(s.send(0, true));
});

test('yalnız öndeki eşleşen koli yüklenir, dolan araç gider', () => {
  const s = new Sim(L([T(0, 0, 3, 1), T(1, 0, 3, 2)], [[1, 1, 2, 1], [2, 1], [2, 2]]));
  assert.deepEqual(s.send(0).map((e) => e.type), ['park', 'load', 'load']);
  assert.equal(s.status, 'play');
  const ev = s.send(1).map((e) => e.type);
  assert.equal(ev.filter((e) => e === 'leave').length, 2);
  assert.equal(s.status, 'win');
});

test('büyük koli öne gelince üç banda birer koli bırakır', () => {
  const s = new Sim(L([T(0, 0, 3, 1), T(1, 0, 3, 2)], [[1, [2, 1, 2], 2], [1], [2, 1]]));
  const ev = s.send(0);
  const open = ev.find((e) => e.type === 'open');
  assert.deepEqual(open.items, [2, 1, 2]);
  assert.equal(s.lanes[0][0], 2);
  s.send(1);
  assert.equal(s.status, 'win');
});

test('yerler dolup koli yüklenemeyince kaybedilir; ek yer oyunu sürdürür', () => {
  const s = new Sim(L([T(0, 0, 3, 1), T(1, 0, 3, 2), T(2, 0, 3, 3)], [[3, 3, 3, 3, 1, 1, 1, 1, 2, 2, 2, 2], [], []]));
  s.send(0);
  s.send(1);
  assert.equal(s.status, 'lose');
  assert.equal(s.send(2), null);
  s.addDock();
  s.send(2);
  assert.equal(s.status, 'win');
});

levels.forEach((lv, i) => test(`bölüm ${i + 1} geçerli ve çözülebilir`, () => {
  const cells = lv.trucks.flatMap(cellsOf).map(([x, y]) => {
    assert.ok(x >= 0 && y >= 0 && x < lv.cols && y < lv.rows);
    return `${x},${y}`;
  });
  assert.equal(new Set(cells).size, cells.length, 'araçlar üst üste değil');
  for (let c = 1; c <= 6; c++) {
    const need = lv.trucks.filter((t) => t.c === c).reduce((n, t) => n + cap(t), 0);
    assert.equal(lv.lanes.flat(2).filter((x) => x === c).length, need, `renk ${c}`);
  }
  assert.ok(lv.lanes.every((l) => !Array.isArray(l[0])));
  const s = new Sim(lv);
  lv.solution.forEach((t) => assert.ok(s.send(t)));
  assert.equal(s.status, 'win');
}));
