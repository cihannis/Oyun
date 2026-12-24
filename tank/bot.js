// Bilgisayar oyuncusu: düelloda rakip, açılışta gösteri, testlerde deneme oyuncusu.
import { W, H, DIRS, BRICK, STEEL, CHEST, EMPTY, BUSH } from './core.js';

const cols = W - 1;
const key = (x, y) => (y - 1) * cols + x - 1;

/** Hedefi vurabileceği en yakın yere giden yol: ilk adımın yönü ya da -1 (yerindeyim). */
function route(world, me, target) {
  const sx = Math.round(me.x);
  const sy = Math.round(me.y);
  const cost = new Float32Array(cols * (H - 1)).fill(1e9);
  const first = new Int8Array(cost.length).fill(-1);
  const buckets = [[[sx, sy]]];
  cost[key(sx, sy)] = 0;
  const cell = (x, y) => {
    let c = 0;
    for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const v = world.at(x + a, y + b);
      if (v === BRICK) c = Math.max(c, 4);
      else if (v !== EMPTY && v !== BUSH) return -1;
    }
    return c;
  };
  const sees = (x, y) => {
    const dx = target.x - x;
    const dy = target.y - y;
    if (Math.min(Math.abs(dx), Math.abs(dy)) > 0.6 || Math.max(Math.abs(dx), Math.abs(dy)) > 15) return -1;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const s = Math.sign(horizontal ? dx : dy);
    for (let k = 1; k < Math.abs(horizontal ? dx : dy); k++) {
      for (const o of [-1, 0]) {
        const v = horizontal ? world.at(x + s * k + (s < 0 ? 0 : -1), y + o) : world.at(x + o, y + s * k + (s < 0 ? 0 : -1));
        if (v === STEEL || v === CHEST) return -1;
      }
    }
    return horizontal ? (s > 0 ? 1 : 3) : s > 0 ? 2 : 0;
  };
  for (let d = 0; d < buckets.length; d++) {
    for (const [x, y] of buckets[d] ?? []) {
      if (cost[key(x, y)] < d) continue;
      const aim = sees(x, y);
      if (aim >= 0) return { dir: first[key(x, y)], aim: first[key(x, y)] < 0 ? aim : -1 };
      DIRS.forEach(([dx, dy], dir) => {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 1 || ny < 1 || nx > W - 1 || ny > H - 1) return;
        const c = cell(nx, ny);
        const total = d + 1 + c;
        if (c < 0 || total >= cost[key(nx, ny)]) return;
        cost[key(nx, ny)] = total;
        first[key(nx, ny)] = first[key(x, y)] < 0 ? dir : first[key(x, y)];
        (buckets[total] ??= []).push([nx, ny]);
      });
    }
  }
  return { dir: -1, aim: -1 };
}

/** skill 0..1: düşükse geç düşünür, bazen kaçırır. */
export function makeBot(skill = 0.7, rng = Math.random) {
  let wait = 0;
  let out = { dir: -1, fire: false };
  let last = null;
  let stuck = 0;
  return (world, me) => {
    if (!me.on) return { dir: -1, fire: false };
    stuck = last && out.dir >= 0 && Math.hypot(me.x - last.x, me.y - last.y) < 0.01 ? stuck + 1 : 0;
    last = { x: me.x, y: me.y };
    if (--wait > 0) return out;
    wait = Math.round(4 + (1 - skill) * 22 * rng());
    // Üstüne gelen mermiye dön ve ateş et
    const threat = world.shells.find((s) => s.team !== me.team && (DIRS[s.dir][0]
      ? Math.abs(s.y - me.y) < 1 && (me.x - s.x) * DIRS[s.dir][0] > 0 && Math.abs(me.x - s.x) < 8
      : Math.abs(s.x - me.x) < 1 && (me.y - s.y) * DIRS[s.dir][1] > 0 && Math.abs(me.y - s.y) < 8));
    if (threat && rng() < skill) return (out = { dir: (threat.dir + 2) % 4, fire: true });
    const foes = world.tanks.filter((t) => t.team !== me.team && t.on);
    const near = (t) => Math.abs(t.x - me.x) + Math.abs(t.y - me.y) - (world.o.duel ? 0 : t.y * 0.8);
    const target = foes.sort((a, b) => near(a) - near(b))[0];
    if (stuck > 25) {
      stuck = 0;
      wait = 14;
      return (out = { dir: Math.floor(rng() * 4), fire: true });
    }
    if (!target) return (out = world.power ? { dir: route(world, me, world.power).dir, fire: false } : { dir: -1, fire: false });
    const r = route(world, me, target);
    if (r.aim >= 0) return (out = { dir: r.aim, fire: rng() < 0.45 + skill * 0.55 });
    const [dx, dy] = DIRS[Math.max(0, r.dir)];
    const wall = [0, -1].some((o) => world.at(Math.floor(me.x + (dx ? dx * 1.5 : o)), Math.floor(me.y + (dy ? dy * 1.5 : o))) === BRICK);
    return (out = { dir: r.dir, fire: wall });
  };
}
