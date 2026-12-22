// Çizim ve animasyon. Kuralları core.js verir; burada olaylar zamana yayılıp oynatılır.
import { cellsOf, cap } from './core.js';

export const COLORS = [null, '#e5383b', '#2176e0', '#ffb703', '#2a9d4a', '#8e44c9', '#ff7aa8'];
const SHOWN = 6; // bantta görünen koli sayısı
const LANE_H = 5; // hücre cinsinden bant yüksekliği
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

function tint(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export class View {
  constructor(canvas, onTap, sound) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.sound = sound;
    this.events = [];
    this.bits = [];
    this.last = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    canvas.addEventListener('pointerdown', (e) => {
      const b = canvas.getBoundingClientRect();
      const x = (e.clientX - b.left - this.lotX) / this.S;
      const y = (e.clientY - b.top - this.lotY) / this.S;
      if (!this.sim) return;
      const i = this.sim.level.trucks.findIndex((t, k) => !this.sim.gone[k]
        && cellsOf(t).some(([cx, cy]) => x >= cx && x < cx + 1 && y >= cy && y < cy + 1));
      if (i >= 0) onTap(i);
    });
    new ResizeObserver(() => this.layout()).observe(canvas.parentElement);
    requestAnimationFrame((t) => this.loop(t));
  }

  load(sim) {
    this.sim = sim;
    this.events = [];
    this.bits = [];
    this.flying = [];
    this.cursor = 0;
    this.docks = sim.docks.length;
    this.dockFree = new Array(6).fill(0);
    this.lanes = sim.lanes.map((l) => l.map((item) => ({ item })));
    this.trucks = sim.level.trucks.map((t) => ({ ...t, count: 0, state: 'lot', bump: 0, crane: false }));
    this.layout();
  }

  layout() {
    const { clientWidth: W, clientHeight: H } = this.canvas.parentElement;
    if (!W || !H || !this.sim) return;
    const { cols, rows } = this.sim.level;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;
    this.dpr = dpr;
    this.W = W;
    this.H = H;
    this.S = Math.min(W / (cols + 1), H / (LANE_H + 3.9 + rows + 0.35), 62);
    const used = this.S * (LANE_H + 3.9 + rows + 0.35);
    this.top = Math.max(0, (H - used) / 2);
    this.frontY = this.top + this.S * (LANE_H - 0.5);
    this.dockY = this.top + this.S * (LANE_H + 1.45);
    this.roadY = this.top + this.S * (LANE_H + 3.25);
    this.lotX = (W - cols * this.S) / 2;
    this.lotY = this.top + this.S * (LANE_H + 3.9);
    for (const lane of this.lanes) for (const b of lane) delete b.x;
    this.trucks.forEach((t, i) => {
      if (t.state === 'lot') Object.assign(t, this.lotPose(i));
      if (t.state === 'dock') Object.assign(t, { px: this.dockX(t.dock), py: this.dockY, a: 1 });
    });
  }

  lotPose(i) {
    const c = cellsOf(this.sim.level.trucks[i]);
    const [a, b] = [c[0], c.at(-1)];
    return {
      px: this.lotX + ((a[0] + b[0]) / 2 + 0.5) * this.S, py: this.lotY + ((a[1] + b[1]) / 2 + 0.5) * this.S,
      a: this.sim.level.trucks[i].d,
    };
  }

  dockX(d) {
    const gap = Math.min(this.S * 1.55, (this.W - 8) / this.docks);
    return this.W / 2 + (d - (this.docks - 1) / 2) * gap;
  }

  laneX(l) { return this.W / 2 + (l - 1) * this.S * 1.75; }
  boxPos(l, i) { return [this.laneX(l), this.frontY - Math.min(i, SHOWN + 1) * this.S * 0.86]; }

  setDocks(n) {
    this.docks = n;
    for (const t of this.trucks) if (t.state === 'dock') t.px = this.dockX(t.dock);
  }

  bump(i, k) {
    this.trucks[i].bump = performance.now();
    if (k >= 0) this.trucks[k].bump = performance.now() + 90;
    this.sound('bump');
  }

  /** core olaylarını zaman çizelgesine yerleştirir. Aracın hareketi hemen başlar. */
  play(events, crane = false) {
    const now = performance.now();
    let t = Math.max(now, this.cursor);
    const at = (time, fn) => this.events.push({ time, fn });
    for (const e of events) {
      if (e.type === 'park') {
        const arrive = Math.max(now + 620, this.dockFree[e.dock] + 60);
        this.drive(e.truck, e.dock, now, arrive, crane);
        t = Math.max(t, arrive);
      } else if (e.type === 'load') {
        at(t, () => this.loadBox(e));
        t += 115;
      } else if (e.type === 'open') {
        t += 160;
        at(t, () => this.openBox(e));
        t += 420;
      } else {
        t += 210;
        this.dockFree[e.dock] = t + 300;
        at(t, () => this.leave(e.truck));
        t += 40;
      }
    }
    this.cursor = t;
    return new Promise((resolve) => at(t + 260, resolve));
  }

  drive(i, dock, from, to, crane) {
    const t = this.trucks[i];
    const S = this.S;
    const [x, y] = [t.px, t.py];
    const dx = this.dockX(dock);
    const pts = [[x, y]];
    if (!crane) {
      const right = this.lotX + this.sim.level.cols * S + S * 0.5;
      const left = this.lotX - S * 0.5;
      const bottom = this.lotY + this.sim.level.rows * S + S * 0.7;
      const side = x > this.W / 2 ? right : left;
      if (t.d === 0) pts.push([right, y], [right, this.roadY]);
      if (t.d === 2) pts.push([left, y], [left, this.roadY]);
      if (t.d === 3) pts.push([x, this.roadY]);
      if (t.d === 1) pts.push([x, bottom], [side, bottom], [side, this.roadY]);
      pts.push([dx, this.roadY]);
    }
    pts.push([dx, this.dockY]);
    Object.assign(t, { state: 'move', dock, crane, move: { pts, from, to, park: true } });
    this.sound('go');
  }

  leave(i) {
    const t = this.trucks[i];
    const now = performance.now();
    t.state = 'move';
    t.move = { pts: [[t.px, t.py], [t.px, this.roadY], [this.W + this.S * 2, this.roadY]], from: now, to: now + 620, park: false };
    this.sound('full');
    this.puff(t.px, t.py, COLORS[t.c], 10);
  }

  loadBox({ lane, truck }) {
    const box = this.lanes[lane].shift();
    const [x, y] = [box.x ?? this.boxPos(lane, 0)[0], box.y ?? this.frontY];
    const n = this.trucks[truck].count++;
    this.flying.push({ c: box.item, x, y, truck, n, t: performance.now() });
    this.sound('load', n);
  }

  openBox({ lane, items }) {
    const box = this.lanes[lane].shift();
    const [x, y] = [box.x ?? this.laneX(lane), box.y ?? this.frontY];
    items.forEach((c, l) => this.lanes[l].unshift({ item: c, x, y, pop: performance.now() }));
    this.puff(x, y, '#c98f52', 18);
    this.sound('open');
  }

  puff(x, y, color, n) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = this.S * (1.5 + Math.random() * 3);
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.S * 2, color, t: performance.now(), d: 500 + Math.random() * 350, s: this.S * (0.08 + Math.random() * 0.1), g: 9 });
    }
  }

  party() {
    if (this.calm) return;
    for (let i = 0; i < 90; i++) {
      this.bits.push({ x: Math.random() * this.W, y: -20 - Math.random() * this.H * 0.4, vx: (Math.random() - 0.5) * 60, vy: this.H * 0.35, color: COLORS[1 + (i % 6)], t: performance.now(), d: 2600, s: 7 + Math.random() * 6, g: 0.6 });
    }
  }

  // --- çizim ---
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.sim && this.S) {
      this.events.sort((a, b) => a.time - b.time);
      while (this.events.length && this.events[0].time <= performance.now()) this.events.shift().fn();
      this.draw(performance.now(), dt);
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  rr(x, y, w, h, r, fill) {
    this.g.fillStyle = fill;
    this.g.beginPath();
    this.g.roundRect(x, y, w, h, r);
    this.g.fill();
  }

  draw(now, dt) {
    const { g, S, W, H } = this;
    const { cols, rows } = this.sim.level;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    // Yol ve otopark
    const lw = cols * S;
    this.rr(0, this.top + S * (LANE_H + 0.05), W, H, 0, '#59636e');
    g.strokeStyle = '#ffffff55';
    g.lineWidth = 2;
    g.setLineDash([S * 0.3, S * 0.25]);
    g.beginPath();
    g.moveTo(0, this.roadY);
    g.lineTo(W, this.roadY);
    g.stroke();
    g.setLineDash([]);
    this.rr(this.lotX - 3, this.lotY - 3, lw + 6, rows * S + 6, 10, '#6d7884');
    g.fillStyle = '#7d8893';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      g.beginPath();
      g.arc(this.lotX + (x + 0.5) * S, this.lotY + (y + 0.5) * S, S * 0.06, 0, 7);
      g.fill();
    }

    // Depo zemini ve bantlar
    this.rr(0, 0, W, this.top + S * (LANE_H + 0.05), 0, '#f3dfc1');
    this.rr(0, this.top + S * (LANE_H - 0.02), W, S * 0.14, 0, '#d9402e');
    for (let l = 0; l < 3; l++) {
      const x = this.laneX(l);
      this.rr(x - S * 0.58, -20, S * 1.16, this.top + S * (LANE_H + 0.02) + 20, 6, '#8d99a6');
      this.rr(x - S * 0.5, -20, S, this.top + S * LANE_H + 20, 4, '#39424c');
      g.fillStyle = '#46515c';
      for (let y = this.frontY + S * 0.3; y > 0; y -= S * 0.43) g.fillRect(x - S * 0.5, y, S, 2);
    }

    // Yükleme yerleri
    for (let d = 0; d < this.docks; d++) {
      const x = this.dockX(d);
      const w = Math.min(S * 1.3, (W - 8) / this.docks - 6);
      this.rr(x - w / 2, this.dockY - S * 1.2, w, S * 2.45, 8, '#ffffff1f');
      g.strokeStyle = '#ffd166';
      g.lineWidth = 2.5;
      g.beginPath();
      g.roundRect(x - w / 2, this.dockY - S * 1.2, w, S * 2.45, 8);
      g.stroke();
    }

    for (const t of this.trucks) if (t.state !== 'move' && t.state !== 'gone') this.truck(t, now, dt);
    const k = 1 - Math.exp(-dt * 13);
    this.lanes.forEach((lane, l) => {
      for (let i = Math.min(lane.length - 1, SHOWN); i >= 0; i--) {
        const b = lane[i];
        const [x, y] = this.boxPos(l, i);
        b.x = b.x === undefined ? x : b.x + (x - b.x) * k;
        b.y = b.y === undefined ? y : b.y + (y - b.y) * k;
        const pop = b.pop ? Math.min(1, (now - b.pop) / 260) : 1;
        this.box(b.item, b.x, b.y - Math.sin(pop * Math.PI) * S * 0.5, S * 0.74 * (0.55 + 0.45 * pop), i === 0);
      }
      const more = lane.length - Math.floor(this.frontY / (S * 0.86)) - 1;
      if (more > 0) this.label(`+${more}`, this.laneX(l), 13, 15);
    });
    for (const t of this.trucks) if (t.state === 'move') this.truck(t, now, dt);

    this.flying = this.flying.filter((f) => now - f.t < 230);
    for (const f of this.flying) {
      const p = (now - f.t) / 230;
      const [tx, ty] = this.slot(this.trucks[f.truck], f.n);
      const e = ease(p);
      this.box(f.c, f.x + (tx - f.x) * e, f.y + (ty - f.y) * e - Math.sin(p * Math.PI) * S * 0.7, S * (0.74 - 0.36 * e), true);
    }

    this.bits = this.bits.filter((b) => now - b.t < b.d);
    for (const b of this.bits) {
      const s = (now - b.t) / 1000;
      const p = (now - b.t) / b.d;
      g.save();
      g.globalAlpha = Math.min(1, (1 - p) * 2);
      g.translate(b.x + b.vx * s, b.y + b.vy * s + b.g * S * s * s);
      g.rotate(s * 6 + b.vx);
      g.fillStyle = b.color;
      g.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * 0.7);
      g.restore();
    }
  }

  label(text, x, y, size) {
    const { g } = this;
    g.font = `800 ${size}px Nunito, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const w = g.measureText(text).width + 14;
    this.rr(x - w / 2, y - size * 0.7, w, size * 1.4, size * 0.7, '#1f2933');
    g.fillStyle = '#fff';
    g.fillText(text, x, y + 1);
  }

  box(item, x, y, s, front) {
    const { g } = this;
    const big = Array.isArray(item);
    const color = big ? '#d9a566' : COLORS[item];
    const w = big ? this.S * 0.98 : s;
    const h = big ? this.S * 0.8 : s;
    const r = s * 0.13;
    this.rr(x - w / 2 + 1, y - h / 2 + 4, w, h, r, '#00000040');
    this.rr(x - w / 2, y - h / 2, w, h, r, tint(color, -0.3));
    this.rr(x - w / 2, y - h / 2, w, h * 0.8, r, color);
    this.rr(x - w / 2 + 2, y - h / 2 + 2, w - 4, h * 0.13, r, tint(color, 0.35));
    if (big) {
      // Yarı saydam pencere: içindekiler, düşecekleri bant sırasıyla
      this.rr(x - w * 0.45, y - h * 0.25, w * 0.9, h * 0.46, 5, '#fff3dccc');
      item.forEach((c, i) => this.rr(x + (i - 1) * w * 0.28 - w * 0.115, y - h * 0.18, w * 0.23, w * 0.25, 4, COLORS[c]));
    } else {
      g.fillStyle = tint(color, 0.55);
      g.fillRect(x - w * 0.09, y - h / 2, w * 0.18, h * 0.8);
    }
    if (front) {
      g.strokeStyle = '#ffffffcc';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, r);
      g.stroke();
    }
  }

  /** Kasadaki n. kolinin yeri (araç yerleşmişken, önü aşağı bakar). */
  slot(t, n) {
    const S = this.S * this.scaleOf(t);
    const L = t.len * S - 6;
    const row = Math.floor(n / 2);
    return [t.px + (n % 2 ? 1 : -1) * S * 0.19, t.py - L / 2 + S * 0.3 + row * ((L * 0.7) / t.len)];
  }

  scaleOf(t) { return t.state === 'lot' ? 1 : t.len === 3 ? 0.8 : 0.98; }

  truck(t, now, dt) {
    const { g } = this;
    if (t.state === 'move') {
      const p = (now - t.move.from) / (t.move.to - t.move.from);
      if (p >= 1) {
        t.state = t.move.park ? 'dock' : 'gone';
        if (t.state === 'gone') return;
        Object.assign(t, { px: this.dockX(t.dock), py: this.dockY, a: 1, crane: false });
      } else this.along(t, ease(Math.max(0, p)), dt);
    }
    const S = this.S * this.scaleOf(t) * (t.crane ? 1.12 : 1);
    const L = t.len * S - 6;
    const B = S - 8;
    const shake = now - t.bump;
    const off = shake > 0 && shake < 260 ? Math.sin(shake / 260 * Math.PI * 3) * S * 0.08 : 0;
    const color = COLORS[t.c];
    g.save();
    g.translate(t.px, t.py);
    g.rotate(t.a * Math.PI / 2);
    g.translate(off, 0);
    // tekerlekler, gölge, kasa
    this.rr(-L / 2 + 3, -B / 2 + (t.crane ? 14 : 5), L, B, 8, '#00000045');
    for (const wx of [-L * 0.3, L * 0.3]) for (const wy of [-B / 2 - 2, B / 2 - 3]) this.rr(wx - S * 0.11, wy, S * 0.22, 5, 2, '#20262c');
    const cab = S * 0.42;
    this.rr(L / 2 - cab - 3, -B / 2 + 2, cab + 3, B - 4, 7, tint(color, -0.28));
    this.rr(L / 2 - cab * 0.62, -B / 2 + 5, cab * 0.34, B - 10, 3, '#cdeafc');
    this.rr(L / 2 - 4, -B / 2 + 5, 4, 6, 2, '#fff2a8');
    this.rr(L / 2 - 4, B / 2 - 11, 4, 6, 2, '#fff2a8');
    const body = L - cab - 2;
    this.rr(-L / 2, -B / 2, body, B, 6, color);
    if (t.state === 'lot') {
      this.rr(-L / 2 + 3, -B / 2 + 3, body - 6, B * 0.2, 4, tint(color, 0.25));
      // yön oku
      const c = -L / 2 + body / 2;
      const q = S * 0.2;
      g.fillStyle = '#fff';
      g.beginPath();
      [[-1.3, -0.42], [0, -0.42], [0, -1.05], [1.3, 0], [0, 1.05], [0, 0.42], [-1.3, 0.42]].forEach(([a, b]) => g.lineTo(c + a * q, b * q));
      g.fill();
    } else this.rr(-L / 2 + 3, -B / 2 + 4, body - 6, B - 8, 4, tint(color, -0.5));
    g.restore();
    if (t.state === 'dock') {
      const flying = this.flying.filter((f) => this.trucks[f.truck] === t).length;
      for (let n = 0; n < cap(t); n++) {
        const [x, y] = this.slot(t, n);
        const s = S * 0.33;
        if (n < t.count - flying) this.box(t.c, x, y, s, false);
        else this.rr(x - s / 2, y - s / 2, s, s, 3, '#ffffff26');
      }
    }
  }

  along(t, p, dt) {
    const { pts, park } = t.move;
    const seg = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]));
    let d = p * seg.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const k = seg[i] ? d / seg[i] : 1;
    t.px = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k;
    t.py = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k;
    const back = park && i === seg.length - 1; // son parçada geri geri yanaşır
    let want = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]) / (Math.PI / 2);
    if (back) want = 1;
    const diff = ((want - t.a + 2) % 4 + 4) % 4 - 2;
    t.a += diff * (1 - Math.exp(-dt * 22));
  }
}
