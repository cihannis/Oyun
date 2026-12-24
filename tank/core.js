// Oyun kuralları. Çizim ve ses içermez; aynı tohum + aynı girdi = aynı oyun (ileride çevrimiçi için).
export const W = 22; // yarım kare cinsinden
export const H = 26;
export const EMPTY = 0, BRICK = 1, STEEL = 2, WATER = 3, BUSH = 4, CHEST = 5;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const DT = 1 / 60;
const R = 0.93; // tank yarı genişliği
const CODE = { '.': EMPTY, '#': BRICK, S: STEEL, '~': WATER, '*': BUSH };
/** a: er, b: hızlı, c: ağır */
export const KINDS = {
  a: { speed: 3, hp: 1, fire: [1.2, 2.6], shell: 10, points: 100 },
  b: { speed: 5.2, hp: 1, fire: [1.1, 2.3], shell: 11.5, points: 200 },
  c: { speed: 2.7, hp: 3, fire: [1, 2], shell: 11.5, points: 400 },
};
export const POWERS = ['star', 'shield', 'bomb', 'clock', 'fort', 'life'];
const FORT = [];
for (let y = 23; y < 26; y++) for (let x = 9; x < 13; x++) if (y === 23 || x === 9 || x === 12) FORT.push([x, y]);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  /** opts: { map, duel, players: 1|2, n, alive, mix, seed, target } */
  constructor(opts) {
    this.o = opts;
    this.rng = mulberry32(opts.seed ?? 1);
    this.grid = new Uint8Array(W * H);
    opts.map.forEach((row, ty) => [...row].forEach((ch, tx) => {
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.grid[(ty * 2 + dy) * W + tx * 2 + dx] = CODE[ch];
    }));
    this.time = 0;
    this.status = 'play'; // play | win | lose | p0 | p1
    this.events = [];
    this.changed = []; // çizimin yenileyeceği kareler
    this.tanks = [];
    this.shells = [];
    this.power = null; // { kind, x, y, t }
    this.nextPower = 6;
    this.freeze = 0;
    this.fortT = 0;
    this.spawned = 0;
    this.spawnT = 0.6;
    this.killed = 0;
    this.ids = 0;
    if (!opts.duel) {
      this.fort(BRICK);
      for (const [x, y] of [[10, 24], [11, 24], [10, 25], [11, 25]]) this.set(x, y, CHEST);
    }
    this.players = Array.from({ length: opts.duel ? 2 : opts.players ?? 1 }, (_, i) => {
      const home = opts.duel ? [[11, 25], [11, 1]][i] : [[7, 25], [15, 25]][i];
      const p = this.tank({ team: opts.duel ? i : 0, player: i, kind: 'p', dir: opts.duel && i ? 2 : 0, home, stars: 0, lives: opts.duel ? Infinity : 3 + (opts.help ?? 0), score: 0 });
      this.enter(p);
      return p;
    });
  }

  tank(t) {
    const full = { id: this.ids++, x: 0, y: 0, hp: 1, cool: 0, shield: 0, on: false, wait: 0, moving: false, think: 0, fireT: 1, ...t };
    this.tanks.push(full);
    return full;
  }

  enter(p) {
    [p.x, p.y] = p.home;
    Object.assign(p, { on: true, hp: 1, shield: 3, wait: 0, dir: this.o.duel && p.player ? 2 : 0 });
    this.emit('spawn', p.x, p.y, { tank: p });
  }

  emit(type, x, y, extra = {}) { this.events.push({ type, x, y, ...extra }); }
  at(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? STEEL : this.grid[y * W + x]; }
  set(x, y, v) { this.grid[y * W + x] = v; this.changed.push([x, y]); }
  fort(v) { for (const [x, y] of FORT) this.set(x, y, v); }
  get left() { return (this.o.n ?? 0) - this.killed; }
  enemies() { return this.tanks.filter((t) => t.team === 1 && t.on); }

  /** Zemin tankın geçmesine izin veriyor mu? */
  clear(x, y) {
    if (x < 1 || y < 1 || x > W - 1 || y > H - 1) return false;
    for (let cy = Math.floor(y - R); cy <= Math.floor(y + R); cy++) {
      for (let cx = Math.floor(x - R); cx <= Math.floor(x + R); cx++) {
        const v = this.at(cx, cy);
        if (v !== EMPTY && v !== BUSH) return false;
      }
    }
    return true;
  }

  blockedByTank(t, x, y) {
    return this.tanks.some((o) => {
      if (o === t || !o.on) return false;
      const near = Math.max(Math.abs(o.x - x), Math.abs(o.y - y));
      return near < 2 * R && near < Math.max(Math.abs(o.x - t.x), Math.abs(o.y - t.y)); // uzaklaşmak serbest
    });
  }

  /** Tankı yürütür; engele takıldıysa false. */
  drive(t, dir, dist) {
    const [dx, dy] = DIRS[dir];
    if (dir % 2 !== t.dir % 2) {
      // Dönüşte en yakın şeride oturt; önü kapalıysa komşu şeridi dene (köşelerde takılmayı önler).
      const v = dx ? t.y : t.x;
      const near = Math.round(v);
      const other = near + (v > near ? 1 : -1);
      const at = (lane, k) => (dx ? [t.x + dx * k, lane] : [lane, t.y + dy * k]);
      const good = (lane, k) => this.clear(...at(lane, k)) && !this.blockedByTank(t, ...at(lane, 0));
      const lane = good(near, 0.3) || Math.abs(other - v) > 0.9 || !good(other, 0.3) ? near : other;
      if (this.clear(...at(lane, 0)) && !this.blockedByTank(t, ...at(lane, 0))) [t.x, t.y] = at(lane, 0);
    }
    t.dir = dir;
    const x = t.x + dx * dist;
    const y = t.y + dy * dist;
    if (this.blockedByTank(t, x, y)) return false;
    if (this.clear(x, y)) {
      t.x = x;
      t.y = y;
      return true;
    }
    // Duvara tam yanaş
    const ex = dx ? Math.round(t.x) : t.x;
    const ey = dy ? Math.round(t.y) : t.y;
    if (Math.abs(ex - t.x) + Math.abs(ey - t.y) <= dist && this.clear(ex, ey)) {
      t.x = ex;
      t.y = ey;
    }
    return false;
  }

  shoot(t) {
    const mine = this.shells.filter((s) => s.owner === t).length;
    if (t.cool > 0 || mine >= (t.kind === 'p' && t.stars >= 2 ? 2 : 1)) return false;
    const [dx, dy] = DIRS[t.dir];
    t.cool = t.kind === 'p' ? 0.24 : 0.35;
    this.shells.push({ x: t.x + dx * 0.9, y: t.y + dy * 0.9, dir: t.dir, owner: t, team: t.team, v: t.kind === 'p' ? (t.stars ? 22 : 17) : KINDS[t.kind].shell, steel: t.kind === 'p' && t.stars >= 3 });
    this.emit('shot', t.x + dx * 1.2, t.y + dy * 1.2, { dir: t.dir, player: t.player });
    return true;
  }

  /** inputs[i] = { dir: -1..3, fire } */
  step(inputs) {
    if (this.status !== 'play') return;
    this.time += DT;
    this.freeze = Math.max(0, this.freeze - DT);
    if (this.fortT > 0 && (this.fortT -= DT) <= 0) this.fort(BRICK);
    for (const t of this.tanks) {
      t.cool = Math.max(0, t.cool - DT);
      t.shield = Math.max(0, t.shield - DT);
    }
    this.players.forEach((p, i) => {
      if (!p.on) {
        if (p.wait > 0 && (p.wait -= DT) <= 0) this.enter(p);
        return;
      }
      const { dir = -1, fire = false } = inputs[i] ?? {};
      p.moving = dir >= 0;
      if (dir >= 0) this.drive(p, dir, (p.stars ? 6.6 : 6) * DT);
      if (fire) this.shoot(p);
      this.collect(p);
    });
    if (!this.o.duel) this.runEnemies();
    this.runShells();
    this.runPower();
    this.tanks = this.tanks.filter((t) => t.kind === 'p' || t.on || t.wait > 0);
  }

  // --- düşmanlar ---
  runEnemies() {
    const list = this.tanks.filter((t) => t.team === 1);
    this.spawnT -= DT;
    if (this.spawnT <= 0 && this.spawned < this.o.n && list.length < this.o.alive + (this.players.length - 1)) {
      const x = [1, 11, 21][this.spawned % 3];
      if (!this.tanks.some((t) => Math.abs(t.x - x) < 2.4 && t.y < 3.4 && (t.on || t.wait > 0))) {
        const kind = this.o.mix[this.spawned % this.o.mix.length];
        const t = this.tank({ team: 1, kind, x, y: 1, dir: 2, hp: KINDS[kind].hp, wait: 1.1, gift: this.spawned % 4 === 2 });
        this.spawned++;
        this.spawnT = 2.1;
        this.emit('arrive', x, 1, { tank: t });
      }
    }
    for (const t of list) {
      if (!t.on) {
        if ((t.wait -= DT) <= 0) {
          if (this.blockedAt(t)) t.wait = 0.2;
          else t.on = true;
        }
        continue;
      }
      if (this.freeze > 0) { t.moving = false; continue; }
      this.think(t);
    }
  }

  blockedAt(t) { return this.tanks.some((o) => o !== t && o.on && Math.max(Math.abs(o.x - t.x), Math.abs(o.y - t.y)) < 2 * R); }

  think(t) {
    const k = KINDS[t.kind];
    const goal = this.goalOf(t);
    t.think -= DT;
    t.moving = true;
    const free = this.drive(t, t.dir, k.speed * DT);
    if (!free || t.think <= 0) {
      const pick = [];
      DIRS.forEach(([dx, dy], d) => {
        let w = 1 + (dx * Math.sign(goal.x - t.x) + dy * Math.sign(goal.y - t.y) > 0 ? 3.2 : 0);
        if (d === (t.dir + 2) % 4) w *= 0.25;
        if (!free && d === t.dir) w *= this.at(Math.floor(t.x + dx * 1.5 - 0.5), Math.floor(t.y + dy * 1.5 - 0.5)) === BRICK ? 1.2 : 0.05;
        pick.push(w);
      });
      let roll = this.rng() * pick.reduce((a, b) => a + b);
      const d = pick.findIndex((w) => (roll -= w) < 0);
      this.drive(t, d < 0 ? t.dir : d, 0.001);
      t.think = 0.5 + this.rng() * 1.7;
    }
    t.fireT -= DT;
    const [dx, dy] = DIRS[t.dir];
    const facing = [goal, ...this.players.filter((p) => p.on)].some((g) => (dx ? Math.abs(g.y - t.y) < 1 && (g.x - t.x) * dx > 0 : Math.abs(g.x - t.x) < 1 && (g.y - t.y) * dy > 0));
    if (t.fireT <= 0) {
      this.shoot(t);
      t.fireT = (k.fire[0] + this.rng() * (k.fire[1] - k.fire[0])) * (facing ? 0.55 : 1);
    }
  }

  goalOf(t) {
    if (t.id % 3) return { x: 11, y: 25 };
    const on = this.players.filter((p) => p.on);
    return on[t.id % (on.length || 1)] ?? { x: 11, y: 25 };
  }

  // --- mermiler ---
  runShells() {
    for (const s of this.shells) {
      const n = Math.ceil(s.v * DT / 0.22);
      for (let i = 0; i < n && !s.dead; i++) {
        s.x += DIRS[s.dir][0] * s.v * DT / n;
        s.y += DIRS[s.dir][1] * s.v * DT / n;
        this.hit(s);
      }
    }
    this.shells = this.shells.filter((s) => !s.dead);
  }

  hit(s) {
    const [dx] = DIRS[s.dir];
    const other = this.shells.find((o) => o !== s && !o.dead && o.team !== s.team && Math.abs(o.x - s.x) < 0.7 && Math.abs(o.y - s.y) < 0.7);
    if (other) {
      s.dead = other.dead = true;
      return this.emit('clash', s.x, s.y);
    }
    const t = this.tanks.find((o) => o.on && o !== s.owner && o.team !== s.team && Math.abs(o.x - s.x) < 1 && Math.abs(o.y - s.y) < 1);
    if (t) {
      s.dead = true;
      if (t.shield > 0) return this.emit('ping', s.x, s.y);
      if (--t.hp > 0) return this.emit('dent', s.x, s.y, { tank: t });
      return this.destroy(t, s.owner);
    }
    const cells = dx ? [[s.x, s.y - 0.5], [s.x, s.y + 0.5]] : [[s.x - 0.5, s.y], [s.x + 0.5, s.y]];
    let what = '';
    for (const [cx, cy] of cells.map((c) => c.map(Math.floor))) {
      const v = this.at(cx, cy);
      const inside = cx >= 0 && cy >= 0 && cx < W && cy < H;
      if (v === BRICK || (v === STEEL && inside && s.steel)) {
        this.set(cx, cy, EMPTY);
        what = 'brick';
        this.emit('chip', cx + 0.5, cy + 0.5, { steel: v === STEEL });
      } else if (v === STEEL) what ||= 'ping';
      else if (v === CHEST) what = s.team === 1 ? 'chest' : what || 'ping'; // kendi mermin hazineyi kırmaz
    }
    if (!what) return;
    s.dead = true;
    this.emit(what, s.x, s.y, { dir: s.dir });
    if (what === 'chest') this.status = 'lose';
  }

  destroy(t, by) {
    t.on = false;
    this.emit('boom', t.x, t.y, { tank: t });
    if (t.kind !== 'p') {
      this.killed++;
      if (by?.kind === 'p') by.score += KINDS[t.kind].points;
      if (t.gift) this.drop();
      if (this.killed >= this.o.n) this.status = 'win';
      return;
    }
    t.stars = Math.max(0, t.stars - 1);
    if (this.o.duel) {
      if (by) by.score++;
      if (by?.score >= this.o.target) this.status = `p${by.player}`;
      t.wait = 1.4;
      return;
    }
    t.lives--;
    if (t.lives > 0) t.wait = 1.4;
    else if (this.players.every((p) => p.lives <= 0)) this.status = 'lose';
  }

  // --- hediyeler ---
  drop() {
    const kinds = this.o.duel ? ['star', 'star', 'shield'] : POWERS;
    for (let i = 0; i < 80; i++) {
      const x = 2 + Math.floor(this.rng() * (W - 3));
      const y = this.o.duel ? 9 + Math.floor(this.rng() * 9) : 5 + Math.floor(this.rng() * (H - 8));
      if (!this.clear(x, y)) continue;
      this.power = { kind: kinds[Math.floor(this.rng() * kinds.length)], x, y, t: 13 };
      return this.emit('gift', x, y);
    }
  }

  runPower() {
    if (this.power && (this.power.t -= DT) <= 0) this.power = null;
    if (this.o.duel && !this.power && (this.nextPower -= DT) <= 0) {
      this.nextPower = 9;
      this.drop();
    }
  }

  collect(p) {
    const g = this.power;
    if (!g || Math.abs(g.x - p.x) > 1.5 || Math.abs(g.y - p.y) > 1.5) return;
    this.power = null;
    p.score += this.o.duel ? 0 : 300;
    if (g.kind === 'star') p.stars = Math.min(3, p.stars + 1);
    if (g.kind === 'shield') p.shield = 9;
    if (g.kind === 'life') p.lives++;
    if (g.kind === 'clock') this.freeze = 7;
    if (g.kind === 'fort') { this.fort(STEEL); this.fortT = 14; }
    this.emit('take', g.x, g.y, { kind: g.kind, player: p.player });
    if (g.kind === 'bomb') for (const t of this.enemies()) { t.gift = false; this.destroy(t, p); }
  }
}
