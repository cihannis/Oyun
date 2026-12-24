import test from 'node:test';
import assert from 'node:assert/strict';
import { World, W, H, DT, BRICK, STEEL, EMPTY, CHEST, WATER, mulberry32 } from '../tank/core.js';
import { LEVELS, ARENAS } from '../tank/levels.js';
import { makeBot } from '../tank/bot.js';

const BLANK = Array(13).fill('...........');
const quiet = (o = {}) => new World({ map: BLANK, players: 1, n: 0, alive: 0, mix: 'a', seed: 1, ...o });
const run = (w, sec, input = {}) => { for (let i = 0; i < sec / DT; i++) w.step([input]); };

test('haritalar 11x13, doğuş yerleri ve hazine boş', () => {
  for (const { name, map, n, mix } of [...LEVELS, ...ARENAS]) {
    assert.equal(map.length, 13, name);
    map.forEach((r) => assert.match(r, /^[.#S~*]{11}$/, name));
    for (const [x, y] of n ? [[0, 0], [5, 0], [10, 0], [3, 12], [5, 12], [7, 12]] : [[5, 0], [5, 12]]) assert.equal(map[y][x], '.', name);
    if (n) assert.equal(mix.length, n, name);
    else assert.deepEqual([...map].reverse(), map, `${name} iki oyuncuya eşit`);
  }
});

test('tank duvara yanaşır, içinden geçmez; iki atış tuğlayı deler', () => {
  const w = quiet();
  const p = w.players[0];
  for (const x of [6, 7]) for (const y of [16, 17]) w.set(x, y, BRICK);
  run(w, 3, { dir: 0 });
  assert.equal(p.y, 19);
  w.shoot(p); run(w, 0.4);
  assert.equal(w.at(6, 17), EMPTY);
  assert.equal(w.at(7, 17), EMPTY);
  assert.equal(w.at(6, 16), BRICK);
  w.shoot(p); run(w, 0.4);
  assert.equal(w.at(6, 16), EMPTY);
});

test('köşe yardımı: şeride yakınken dönünce boşluğa girer', () => {
  const w = quiet();
  const p = w.players[0];
  for (let x = 0; x < W; x++) if (x !== 9 && x !== 10) w.set(x, 20, STEEL);
  Object.assign(p, { x: 9.3, y: 22, dir: 1 });
  run(w, 1, { dir: 0 });
  assert.equal(p.x, 10);
  assert.ok(p.y < 19);
});

test('hazine: düşman mermisi yıkar, oyuncununki yıkmaz', () => {
  const w = quiet();
  w.fort(EMPTY);
  const p = w.players[0];
  p.dir = 1;
  w.shoot(p); run(w, 1);
  assert.equal(w.status, 'play');
  assert.equal(w.at(10, 25), CHEST);
  const e = w.tank({ team: 1, kind: 'a', x: 11, y: 18, dir: 2, on: true });
  w.shoot(e); run(w, 1);
  assert.equal(w.status, 'lose');
});

test('can, kalkan ve yeniden doğuş', () => {
  const w = quiet();
  const p = w.players[0];
  const e = w.tank({ team: 1, kind: 'a', x: 7, y: 19, dir: 2, on: true });
  const at = () => w.shells.push({ x: 7, y: 21, dir: 2, owner: e, team: 1, v: 12 });
  at(); run(w, 0.5);
  assert.equal(p.lives, 3, 'doğuş kalkanı korur');
  e.on = false;
  p.shield = 0;
  at(); run(w, 0.5);
  assert.equal(p.lives, 2);
  assert.equal(p.on, false);
  run(w, 1.5);
  assert.equal(p.on, true);
  for (let i = 0; i < 2; i++) { p.on = true; p.shield = 0; at(); run(w, 0.5); }
  assert.equal(w.status, 'lose');
});

test('çelik yalnızca üç yıldızla kırılır, bomba herkesi yok eder', () => {
  const w = quiet({ n: 2, alive: 0 });
  const p = w.players[0];
  w.set(6, 20, STEEL); w.set(7, 20, STEEL);
  w.shoot(p); run(w, 0.6);
  assert.equal(w.at(6, 20), STEEL);
  p.stars = 3;
  w.shoot(p); run(w, 0.6);
  assert.equal(w.at(6, 20), EMPTY);
  for (const x of [3, 15]) w.tank({ team: 1, kind: 'c', hp: 3, x, y: 5, dir: 2, on: true });
  w.power = { kind: 'bomb', x: p.x, y: p.y, t: 5 };
  run(w, 0.1);
  assert.equal(w.status, 'win');
});

test('aynı tohum aynı oyunu verir; tanklar hiç duvara ya da birbirine girmez', () => {
  const play = () => {
    const w = new World({ ...LEVELS[4], players: 2, seed: 9 });
    const rng = mulberry32(4);
    const bots = [makeBot(0.8, rng), makeBot(0.5, rng)];
    for (let i = 0; i < 60 * 60 && w.status === 'play'; i++) {
      w.step(w.players.map((p, k) => bots[k](w, p)));
      for (const t of w.tanks) if (t.on) assert.ok(w.clear(t.x, t.y), `${t.kind} duvarda ${t.x},${t.y}`);
      const on = w.tanks.filter((t) => t.on);
      on.forEach((a, k) => on.slice(k + 1).forEach((b) => assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 0.9)));
    }
    return JSON.stringify(w.players.map((p) => [p.x, p.y, p.score])) + w.time;
  };
  assert.equal(play(), play());
});

test('düello biter ve puan doğru sayılır', () => {
  for (const arena of ARENAS) {
    const w = new World({ ...arena, duel: true, target: 5, seed: 3 });
    const bots = [makeBot(0.9, mulberry32(1)), makeBot(0.5, mulberry32(2))];
    for (let i = 0; i < 60 * 600 && w.status === 'play'; i++) w.step(w.players.map((p, k) => bots[k](w, p)));
    assert.match(w.status, /^p[01]$/, arena.name);
    assert.equal(w.players[Number(w.status[1])].score, 5);
  }
});
