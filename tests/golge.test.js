import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../golge/index.html', import.meta.url), 'utf8');
(0, eval)(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1]);
const { Sim, LEVEL, W, H, HEAR_STONE, SPOT_TIME, dist, inRect } = globalThis.GolgeCore;
const run = (s, sec) => { for (let t = 0; t < sec - 1e-9; t += 0.05) s.update(0.05); return s; };
const idle = (s) => s.units.every((u) => !u.cur && !u.queue.length);
const finish = (s, max = 40) => { for (let t = 0; t < max && !idle(s) && s.s.status === 'play'; t += 0.05) s.update(0.05); return s; };
const only = (s, ...keep) => { for (const g of s.guards) if (!keep.includes(g.id)) g.down = true; return s; };
const put = (o, x, y, a = o.a) => Object.assign(o, { x, y, a });

test('tek dosya: dış bağlantı yok, dokunma hareketleri kapalı', () => {
  assert.ok(!/(src|href)="https?:|@import|url\(["']?https?:|fetch\(/.test(html));
  assert.match(html, /touch-action: none/);
  assert.match(html, /user-select: none/);
  assert.match(html, /100dvh/);
});
test('bütün simgeler dosyanın içinde', () => {
  const have = new Set([...html.matchAll(/<symbol id="lu-([a-z0-9-]+)"/g)].map((m) => m[1]));
  for (const [, n] of [...html.matchAll(/#lu-([a-z0-9-]+)/g), ...html.matchAll(/ICON\('([a-z0-9-]+)'\)/g)]) assert.ok(have.has(n), n);
  for (const n of ['hand-fist', 'hand-grab', 'gem', 'crosshair', 'zap', 'circle-stop', 'volume-2', 'volume-x', 'check', 'eye']) assert.ok(have.has(n), n);
});
test('altı nöbetçi: sabit, dönen ve devriye', () => {
  assert.equal(LEVEL.guards.length, 6);
  assert.deepEqual([...new Set(LEVEL.guards.map((g) => g.type))].sort(), ['patrol', 'post', 'sentry']);
});
test('yollar duvardan geçmez; radara ve çıkışa ulaşılır', () => {
  const s = new Sim();
  for (const u of s.units) for (const to of [s.radarSpot(u), { x: 18, y: 3 }, { x: 1, y: 24 }]) {
    const path = s.findPath(u, to);
    let at = u;
    assert.ok(path?.length);
    for (const p of path) { assert.ok(s.walkable(at, p)); at = p; }
    assert.ok(dist(at, to) < 1);
  }
});
test('duvarın içine dokununca en yakın boş yere gider', () => {
  const s = only(new Sim());
  s.command('beret', { type: 'move', x: 8, y: 24 });
  finish(s);
  const u = s.unit('beret');
  assert.ok(s.clear(u.x, u.y) && dist(u, { x: 8, y: 24 }) < 5);
});
test('koşmak daha hızlı ama ses çıkarır', () => {
  const time = (sprint) => { const s = only(new Sim()); s.command('beret', { type: 'move', x: 4.5, y: 30, sprint }); finish(s); return [s.s.time, s.events.some((e) => e.type === 'noise')]; };
  const [slow, q] = time(false), [fast, l] = time(true);
  assert.ok(fast < slow * 0.75); assert.equal(q, false); assert.equal(l, true);
});
test('görüş konisi duvarda kesilir, tel örgüden geçer', () => {
  const s = new Sim();
  assert.ok(s.ray(6, 30, -Math.PI / 2, 9) < 1.1);
  assert.equal(s.ray(20, 10, -Math.PI / 2, 5), 5);
});
test('çalı uzaktan gizler, yakından gizlemez', () => {
  const s = new Sim(), u = s.unit('beret'), g = s.guards[1];
  put(u, 1, 24); put(g, 5.2, 21.2, Math.atan2(24 - 21.2, 1 - 5.2));
  assert.equal(s.sees(g, u), false);
  put(g, 2.8, 24, Math.PI);
  assert.equal(s.sees(g, u), true);
});
test('görülen asker 1,2 saniyede yakalanır; kaçarsa yakalanmaz', () => {
  const s = only(new Sim(), 0);
  put(s.unit('beret'), 15.5, 30.5);
  run(s, SPOT_TIME - 0.15); assert.equal(s.s.status, 'play'); assert.equal(s.guards[0].state, 'spot');
  run(s, 0.3); assert.equal(s.s.status, 'lost'); assert.equal(s.s.lost.unit, 'beret');
  const k = only(new Sim(), 0);
  put(k.unit('beret'), 15.5, 30.5); run(k, 0.6); put(k.unit('beret'), 9, 32); run(k, 1.3);
  assert.equal(k.s.status, 'play'); assert.equal(k.guards[0].state, 'alert');
});
test('taş sesi yakındakini çeker, uzaktakini çekmez, sonra görevine döner', () => {
  const s = new Sim(), u = s.unit('beret');
  put(u, 3, 30);
  s.command('beret', { type: 'throw', x: 3, y: 23 });
  run(s, 1.1);
  const near = s.guards.filter((g) => Math.hypot(g.x - 3, g.y - 23) < HEAR_STONE);
  assert.ok(near.length); for (const g of s.guards) assert.equal(g.state === 'alert', near.includes(g));
  run(s, 14); assert.equal(s.guards[1].state, 'calm');
});
test('yakından etkisizleştirme; kule nöbetçisine ulaşılamaz', () => {
  const s = only(new Sim(), 0, 4), u = s.unit('beret');
  put(u, 14, 26.4); s.command('beret', { type: 'melee', guard: 0 }); run(s, 0.6);
  assert.ok(s.guards[0].down); assert.equal(u.hp, 3); assert.equal(s.s.bodies.length, 1);
  s.command('beret', { type: 'melee', guard: 4 }); run(s, 1); assert.ok(!s.guards[4].down);
});
test('ilk beden de yavaşlatır, koşturmaz ve bırakılır', () => {
  const s = only(new Sim(), 0), u = s.unit('beret');
  put(u, 14, 26.4); s.command('beret', { type: 'melee', guard: 0 }); finish(s);
  s.command('beret', { type: 'grab', body: 0 }); finish(s);
  assert.equal(u.carrying, 0);
  const x = u.x; s.command('beret', { type: 'move', x: 8, y: 27, sprint: true }); run(s, 1);
  assert.ok(x - u.x < 2.6, `${x - u.x}`); assert.equal(u.running, false);
  finish(s); s.command('beret', { type: 'drop' }); run(s, 0.1);
  assert.equal(u.carrying, null); assert.ok(dist(s.s.bodies[0], u) < 1.3);
});
test('ortada kalan beden bulunur, çalıdaki bulunmaz', () => {
  const go = (x, y) => { const s = only(new Sim(), 1); s.s.bodies.push({ x, y, a: 0, guard: 0, how: 'melee', by: null, found: false }); run(s, 30); return s.s.found; };
  assert.equal(go(3, 24.5), 1); assert.equal(go(0.8, 24.5), 0);
});
test('üç mermi, görüş hattı şart, planda pusuda bekler', () => {
  const s = new Sim(), u = s.unit('sniper');
  put(u, 14, 23);
  assert.ok(s.canShoot(u, s.guards[3])); assert.ok(!s.canShoot(u, s.guards[5]));
  s.command('sniper', { type: 'snipe', guard: 3 }); run(s, 0.8);
  assert.ok(s.guards[3].down); assert.equal(u.ammo, 2);
  s.command('sniper', { type: 'snipe', guard: 5, patience: 1 }); run(s, 0.6); assert.equal(u.note, 'Pusuda');
  run(s, 1); assert.equal(u.cur, null); assert.equal(u.ammo, 2);
});
test('radarı yalnız nişancı bozar; çıkış iki asker ister', () => {
  const s = only(new Sim()), [b, n] = s.units;
  put(b, 9, 18); s.command('beret', { type: 'sabotage' }); run(s, 4); assert.equal(s.s.radar, false);
  put(b, 18, 3); put(n, 19, 3); run(s, 0.2); assert.equal(s.s.status, 'play');
  put(n, 9, 18); s.command('sniper', { type: 'sabotage' }); run(s, 4); assert.ok(s.s.radar); assert.equal(s.s.status, 'play');
  s.command('sniper', { type: 'move', x: 19, y: 3 }); finish(s); run(s, 0.2); assert.equal(s.s.status, 'won');
});
test('kayıttan aynen sürer; hızlı ve yavaş cihazda aynı sonuç', () => {
  const a = run(new Sim(), 7), b = run(new Sim(JSON.parse(JSON.stringify(a.s))), 9); run(a, 9);
  assert.deepEqual(a.s, b.s);
  const slow = new Sim(), fast = new Sim();
  for (let i = 0; i < 200; i++) slow.update(1 / 20); for (let i = 0; i < 1200; i++) fast.update(1 / 120);
  slow.guards.forEach((g, i) => assert.ok(dist(g, fast.guards[i]) < 0.6, `${i} ${dist(g, fast.guards[i])}`));
});
test('devriyeler beş dakika takılmadan döner', () => {
  const s = new Sim();
  for (const i of [1, 2]) s.guards[i].seen = new Set();
  for (let t = 0; t < 300; t += 0.05) { s.update(0.05); for (const i of [1, 2]) s.guards[i].route.forEach(([x, y], k) => dist(s.guards[i], { x, y }) < 0.1 && s.guards[i].seen.add(k)); }
  assert.equal(s.guards[1].seen.size, 2); assert.equal(s.guards[2].seen.size, 4); assert.equal(s.s.status, 'play');
});
test('görev hiç görülmeden bitirilebilir', () => {
  const mv = (id, x, y) => (s) => s.command(id, { type: 'move', x, y });
  const hit = (id, type, guard) => (s) => s.command(id, { type, guard, patience: 6 });
  const steps = [
    (s) => { mv('beret', 2.6, 30)(s); mv('sniper', 4.2, 30)(s); }, hit('beret', 'melee', 1),
    (s) => { s.command('beret', { type: 'grab', body: 0 }); s.command('beret', { type: 'move', x: 1, y: 24 }, true); s.command('beret', { type: 'drop' }, true); },
    mv('beret', 11, 27), hit('beret', 'melee', 0), mv('sniper', 12, 27), mv('beret', 12, 23.2), hit('beret', 'melee', 2),
    mv('sniper', 14, 23), hit('sniper', 'snipe', 3), (s) => s.command('sniper', { type: 'sabotage' }),
    (s) => { mv('beret', 6.5, 9)(s); mv('sniper', 6.5, 11)(s); }, hit('beret', 'melee', 5),
    (s) => { mv('beret', 18, 3)(s); mv('sniper', 19.6, 3)(s); },
  ];
  let state = JSON.stringify(new Sim().s), downs = 0;
  steps.forEach((act, i) => {
    let next = null;
    for (let w = 0; w <= 30 && !next; w += 0.75) {
      const s = run(new Sim(JSON.parse(state)), w); act(s);
      const kill = s.units.some((u) => ['melee', 'snipe'].includes(u.queue[0]?.type));
      finish(s); run(s, 1.5);
      if (s.s.status !== 'lost' && !s.s.everSpotted && s.s.downs === downs + (kill ? 1 : 0)) { next = JSON.stringify(s.s); if (kill) downs++; }
    }
    assert.ok(next, `adım ${i + 1}`); state = next;
  });
  const end = JSON.parse(state);
  assert.equal(end.status, 'won'); assert.equal(end.found, 0);
});
