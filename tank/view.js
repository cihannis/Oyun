// Çizim: kilimin üstünde teneke oyuncak tanklar. Işık sol üstten gelir.
import { W, H, DIRS, BRICK, STEEL, WATER, BUSH, CUP } from './core.js';

export const TINS = {
  p0: { hull: '#f7b71d', trim: '#c8361f', dome: '#fff0c4' },
  p1: { hull: '#1fa6b8', trim: '#f4efe0', dome: '#c9f4f2' },
  a: { hull: '#d5402f', trim: '#f3d9b0', dome: '#f0806a' },
  b: { hull: '#8f58c9', trim: '#ffd35c', dome: '#c79bf0' },
  c: { hull: '#4d5a63', trim: '#e0573a', dome: '#93a4ae' },
};
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return v - Math.floor(v); };
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset(null);
  }

  reset(world) {
    this.world = world;
    this.bits = [];
    this.rings = [];
    this.words = [];
    this.shake = 0;
    this.flash = 0;
    this.pos = new Map();
    if (this.S) this.makeLayers();
  }

  layout(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2.5);
    const S = Math.floor(Math.min((w - 18) / W, (h - 18) / H) * dpr) / dpr; // yarım kare
    if (!(S > 2)) return;
    Object.assign(this, { S, dpr, w, h, ox: Math.round((w - S * W) / 2), oy: Math.round((h - S * H) / 2) });
    Object.assign(this.canvas, { width: w * dpr, height: h * dpr });
    this.canvas.style.cssText = `width:${w}px;height:${h}px`;
    this.sprites = new Map();
    this.makeLayers();
  }

  layer(fn) {
    const c = document.createElement('canvas');
    c.width = this.S * W * this.dpr;
    c.height = this.S * H * this.dpr;
    const g = c.getContext('2d');
    g.scale(this.dpr, this.dpr);
    fn?.(g);
    c.g = g;
    return c;
  }

  makeLayers() {
    const { S } = this;
    // Ahşap döşeme
    this.floor = this.layer((g) => {
      const tones = ['#e0bd8a', '#d9b27c', '#e4c496', '#d4ab74', '#dcb884'];
      for (let y = 0; y < H; y += 2) {
        let x = -Math.floor(hash(1, y) * 8);
        for (let k = 0; x < W; k++) {
          const len = 6 + Math.floor(hash(k, y) * 5);
          g.fillStyle = tones[Math.floor(hash(k + 3, y) * 5)];
          g.fillRect(x * S, y * S, len * S, 2 * S);
          g.strokeStyle = 'rgba(120,72,30,.13)';
          g.lineWidth = 1;
          for (let i = 0; i < 4; i++) {
            const yy = (y + 0.3 + i * 0.46 + hash(k, y + i) * 0.2) * S;
            g.beginPath();
            g.moveTo(x * S, yy);
            g.bezierCurveTo((x + len * 0.3) * S, yy + S * 0.16, (x + len * 0.6) * S, yy - S * 0.16, (x + len) * S, yy);
            g.stroke();
          }
          g.fillStyle = 'rgba(92,50,18,.42)';
          g.fillRect(x * S, y * S, 1.4, 2 * S);
          x += len;
        }
        g.fillStyle = 'rgba(92,50,18,.34)';
        g.fillRect(0, y * S, W * S, 1.4);
        g.fillStyle = 'rgba(255,240,210,.35)';
        g.fillRect(0, y * S + 1.4, W * S, 1);
      }
      const light = g.createLinearGradient(0, 0, W * S, H * S);
      light.addColorStop(0, 'rgba(255,238,190,.3)');
      light.addColorStop(0.5, 'rgba(255,238,190,0)');
      light.addColorStop(1, 'rgba(80,30,20,.28)');
      g.fillStyle = light;
      g.fillRect(0, 0, W * S, H * S);
    });
    this.marks = this.layer(); // palet izi ve is
    this.walls = this.layer();
    this.bush = this.layer();
    if (!this.world) return;
    this.makeWalls(0, 0, W, H);
    this.makeBush();
  }

  /** Duvarların yalnızca verilen bölgesini yeniden çizer. */
  makeWalls(x0, y0, x1, y1) {
    const { S, world } = this;
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : world.at(x, y));
    const L = Math.max(0, x0 - 2);
    const R = Math.min(W, x1 + 2);
    const T = Math.max(0, y0 - 2);
    const B = Math.min(H, y1 + 2);
    const tall = (v) => v === BRICK || v === STEEL;
    const lift = S * 0.34;
    const g = this.walls.g;
    const px0 = Math.round((x0 - 1) * S * this.dpr) / this.dpr; // piksele oturt ki ek yeri kalmasın
    const py0 = Math.round((y0 - 1) * S * this.dpr) / this.dpr;
    const pw = Math.round((x1 - x0 + 2) * S * this.dpr) / this.dpr;
    const ph = Math.round((y1 - y0 + 2) * S * this.dpr) / this.dpr;
    g.save();
    g.beginPath();
    g.rect(px0, py0, pw, ph);
    g.clip();
    g.clearRect(px0, py0, pw, ph);
    g.fillStyle = 'rgba(58,26,14,.32)';
    for (let y = T; y < B; y++) for (let x = L; x < R; x++) if (tall(at(x, y))) g.fillRect((x + 0.24) * S, (y + 0.1) * S, S * 1.02, S * 1.16);
    for (let y = T; y < B; y++) {
      for (let x = L; x < R; x++) {
        const v = at(x, y);
        if (!tall(v)) continue;
        const px = x * S;
        const py = y * S;
        const steel = v === STEEL;
        // ön yüz
        g.fillStyle = steel ? '#5c7484' : '#8b3a22';
        g.fillRect(px, py + S - lift, S + 0.4, lift);
        g.fillStyle = steel ? '#42586a' : '#6d2a17';
        g.fillRect(px, py + S - lift * 0.42, S + 0.4, lift * 0.42);
        // üst yüz
        const top = py - lift;
        if (steel) {
          const m = g.createLinearGradient(px, top, px + S, top + S);
          m.addColorStop(0, '#e8f1f4');
          m.addColorStop(0.5, '#a9c0cc');
          m.addColorStop(1, '#86a2b2');
          g.fillStyle = m;
          g.fillRect(px, top, S + 0.4, S + 0.4);
          g.strokeStyle = 'rgba(52,76,92,.5)';
          g.lineWidth = 1;
          g.strokeRect(px + S * 0.16, top + S * 0.16, S * 0.68, S * 0.68);
          g.fillStyle = '#5f7a8a';
          g.beginPath();
          g.arc(px + S * 0.5, top + S * 0.5, S * 0.12, 0, 7);
          g.fill();
          g.fillStyle = '#fff';
          g.fillRect(px + S * 0.43, top + S * 0.4, S * 0.09, S * 0.07);
        } else {
          g.fillStyle = '#7a3320'; // derz
          g.fillRect(px, top, S + 0.4, S + 0.4);
          for (let r = 0; r < 2; r++) {
            const off = (r + x) % 2 ? 0.5 : 0;
            for (const [a, b] of off ? [[0, 0.46], [0.54, 1]] : [[0.04, 0.96]]) {
              const k = hash(x * 2 + r + a, y);
              const bx = px + a * S + 0.5;
              const by = top + r * S / 2 + 0.6;
              const bw = (b - a) * S - 1;
              const bh = S / 2 - 1.3;
              g.fillStyle = ['#d96a3c', '#cf5d33', '#e07a48', '#c95630'][Math.floor(k * 4)];
              box(g, bx, by, bw, bh, S * 0.07);
              g.fill();
              g.fillStyle = 'rgba(255,214,170,.5)';
              g.fillRect(bx + 1, by, bw - 2, 1.1);
            }
          }
        }
        if (!tall(at(x - 1, y))) { g.fillStyle = 'rgba(255,240,214,.4)'; g.fillRect(px, top, 1.3, S); }
        if (!tall(at(x + 1, y))) { g.fillStyle = 'rgba(40,14,8,.3)'; g.fillRect(px + S - 1.5, top, 1.5, S + lift); }
      }
    }
    g.restore();
  }

  makeBush() {
    const { S, world } = this;
    const at = (x, y) => world.at(x, y);
    const b = this.bush.g;
    b.clearRect(0, 0, W * S, H * S);
    const puffs = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === BUSH) for (let i = 0; i < 3; i++) puffs.push([(x + 0.2 + hash(x, y + i * 9) * 0.6) * S, (y + 0.15 + i * 0.3) * S, S * (0.42 + hash(i, x + y) * 0.16), hash(x + i, y)]);
    b.fillStyle = 'rgba(30,40,14,.3)';
    for (const [x, y, r] of puffs) { b.beginPath(); b.arc(x + S * 0.2, y + S * 0.26, r, 0, 7); b.fill(); }
    puffs.sort((p, q) => p[1] - q[1]);
    for (const [x, y, r, k] of puffs) {
      b.fillStyle = '#2d6b2c';
      b.beginPath(); b.arc(x, y, r, 0, 7); b.fill();
      b.fillStyle = k > 0.5 ? '#4d9a3a' : '#5bab42';
      b.beginPath(); b.arc(x - r * 0.12, y - r * 0.16, r * 0.78, 0, 7); b.fill();
      b.fillStyle = '#8ccf5a';
      b.beginPath(); b.arc(x - r * 0.3, y - r * 0.38, r * 0.3, 0, 7); b.fill();
      if (k > 0.93) { b.fillStyle = '#ffe9f0'; b.beginPath(); b.arc(x + r * 0.2, y, r * 0.24, 0, 7); b.fill(); }
    }
  }

  /** Tank resmi: renk, yön, palet karesi. Gölge yönü sabit kalsın diye yöne göre ayrı çizilir. */
  sprite(name, dir, frame) {
    const id = `${name}${dir}${frame}`;
    if (this.sprites.has(id)) return this.sprites.get(id);
    const tin = TINS[name];
    const u = this.S * this.dpr;
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(u * 3);
    const g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2);
    g.save();
    g.rotate(dir * Math.PI / 2);
    g.scale(u, u);
    const heavy = name === 'c';
    const slim = name === 'b';
    // paletler
    for (const s of [-1, 1]) {
      const x = s < 0 ? -0.95 : 0.55;
      g.fillStyle = '#2b2622';
      box(g, x, -0.95, 0.4, 1.9, 0.14);
      g.fill();
      for (let i = 0; i < 7; i++) {
        g.fillStyle = i % 2 ? '#5b5148' : '#75695c';
        const y = -0.9 + ((i + frame * 0.5) % 7) * 0.27;
        box(g, x + 0.04, y, 0.32, 0.14, 0.04);
        g.fill();
      }
    }
    // gövde
    g.fillStyle = shade(tin.hull, -0.45);
    box(g, -0.64, -0.82, 1.28, 1.66, 0.2);
    g.fill();
    g.fillStyle = tin.hull;
    box(g, -0.58, -0.77, 1.16, 1.54, 0.16);
    g.fill();
    // baskı süsleri: teneke oyuncak şeritleri
    g.fillStyle = tin.trim;
    g.fillRect(-0.58, 0.42, 1.16, 0.09);
    g.fillRect(-0.58, 0.58, 1.16, 0.05);
    g.beginPath();
    g.moveTo(-0.58, -0.44); g.lineTo(0, -0.7); g.lineTo(0.58, -0.44); g.lineTo(0.58, -0.32); g.lineTo(0, -0.58); g.lineTo(-0.58, -0.32);
    g.fill();
    g.fillStyle = shade(tin.hull, -0.35);
    for (const [x, y] of [[-0.48, -0.66], [0.48, -0.66], [-0.48, 0.68], [0.48, 0.68]]) { g.beginPath(); g.arc(x, y, 0.05, 0, 7); g.fill(); }
    // namlu
    const bw = heavy ? 0.36 : slim ? 0.2 : 0.27;
    g.fillStyle = '#3a332e';
    g.fillRect(-bw / 2 - 0.04, -1.24, bw + 0.08, 1.2);
    const pipe = g.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    pipe.addColorStop(0, shade(tin.dome, 0.5));
    pipe.addColorStop(1, shade(tin.dome, -0.35));
    g.fillStyle = pipe;
    g.fillRect(-bw / 2, -1.2, bw, 1.1);
    g.fillStyle = tin.trim;
    box(g, -bw / 2 - 0.07, -1.26, bw + 0.14, 0.2, 0.05);
    g.fill();
    g.restore();
    // kubbe ışığı yöne göre dönmez
    g.scale(u, u);
    const r = heavy ? 0.5 : slim ? 0.38 : 0.44;
    g.fillStyle = 'rgba(30,14,8,.35)';
    g.beginPath(); g.arc(0.08, 0.1, r + 0.04, 0, 7); g.fill();
    g.fillStyle = shade(tin.trim, -0.2);
    g.beginPath(); g.arc(0, 0, r + 0.05, 0, 7); g.fill();
    const d = g.createRadialGradient(-r * 0.4, -r * 0.45, 0.02, 0, 0, r);
    d.addColorStop(0, '#fff');
    d.addColorStop(0.3, tin.dome);
    d.addColorStop(1, shade(tin.hull, -0.12));
    g.fillStyle = d;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-atop';
    const lit = g.createLinearGradient(-1, -1, 1, 1);
    lit.addColorStop(0, 'rgba(255,255,255,.34)');
    lit.addColorStop(0.45, 'rgba(255,255,255,0)');
    lit.addColorStop(1, 'rgba(40,10,20,.36)');
    g.fillStyle = lit;
    g.fillRect(-1.5, -1.5, 3, 3);
    this.sprites.set(id, c);
    return c;
  }

  drawTank(g, t, x, y, now, size = 1) {
    const { S } = this;
    const name = t.kind === 'p' ? `p${t.player}` : t.kind;
    const frame = t.moving && !this.calm ? Math.floor(now / 60) % 2 : 0;
    const wob = t.moving && !this.calm ? Math.sin(now / 45 + t.id) * S * 0.025 : 0;
    g.fillStyle = 'rgba(52,22,12,.36)';
    box(g, x - 0.8 * S, y - 0.72 * S, 1.95 * S, 1.92 * S, S * 0.3);
    g.fill();
    // kurma kolu arkada döner
    const [dx, dy] = DIRS[t.dir];
    const spin = this.calm ? 0.9 : Math.cos(now / (t.moving ? 70 : 420) + t.id);
    g.save();
    g.translate(x - dx * S * 0.98, y - dy * S * 0.98);
    g.rotate(t.dir * Math.PI / 2);
    g.fillStyle = '#7d6a2c';
    g.fillRect(-S * 0.06, -S * 0.2, S * 0.12, S * 0.3);
    g.strokeStyle = '#ffdf7e';
    g.lineWidth = S * 0.1;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * S * 0.17 * spin, S * 0.17, Math.abs(S * 0.15 * spin) + 0.6, S * 0.13, 0, 0, 7); g.stroke(); }
    g.restore();
    const kick = t.cool > 0.12 ? S * 0.1 : 0;
    const z = S * 3 * size;
    g.drawImage(this.sprite(name, t.dir, frame), x - z / 2 - dx * kick + (dy ? wob : 0), y - z / 2 - dy * kick + (dx ? wob : 0), z, z);
    if (t.gift && Math.sin(now / 110) > 0) {
      g.globalAlpha = 0.45;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(this.sprite(name, t.dir, frame), x - z / 2, y - z / 2, z, z);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    if (t.kind === 'p') for (let i = 0; i < t.stars; i++) this.star(g, x + (i - (t.stars - 1) / 2) * S * 0.46, y - S * 1.42, S * 0.24, '#ffd23f');
    if (t.shield > 0 && (t.shield > 1.5 || Math.sin(now / 50) > 0)) {
      const p = S * (1.5 + Math.sin(now / 120) * 0.05);
      const b = g.createRadialGradient(x, y, p * 0.6, x, y, p);
      b.addColorStop(0, 'rgba(150,235,255,0)');
      b.addColorStop(1, 'rgba(150,235,255,.5)');
      g.fillStyle = b;
      g.beginPath(); g.arc(x, y, p, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.9)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, p, now / 200, now / 200 + 1.4); g.stroke();
      g.beginPath(); g.arc(x, y, p, now / 200 + 3.1, now / 200 + 4.2); g.stroke();
    }
  }

  star(g, x, y, r, color) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      g.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.48 : 1), y + Math.sin(a) * r * (i % 2 ? 0.48 : 1));
    }
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = r * 0.5;
    g.strokeStyle = '#5a2b0c';
    g.stroke();
    g.fillStyle = color;
    g.fill();
  }

  cup(g, x, y, broken) {
    const { S } = this;
    g.fillStyle = 'rgba(52,22,12,.34)';
    g.beginPath(); g.ellipse(x + S * 0.25, y + S * 0.85, S * 0.95, S * 0.32, 0, 0, 7); g.fill();
    g.fillStyle = '#5d2f1a';
    box(g, x - S * 0.6, y + S * 0.5, S * 1.2, S * 0.42, S * 0.08); g.fill();
    if (broken) {
      g.fillStyle = '#6d5a35';
      box(g, x - S * 0.45, y + S * 0.28, S * 0.9, S * 0.26, S * 0.1); g.fill();
      return;
    }
    g.fillStyle = '#ffdf7e';
    g.fillRect(x - S * 0.24, y + S * 0.6, S * 0.48, S * 0.14);
    const gold = g.createLinearGradient(x - S * 0.7, 0, x + S * 0.7, 0);
    [[0, '#d9921c'], [0.25, '#fff3b0'], [0.55, '#f8bf2d'], [1, '#a9650f']].forEach((c) => gold.addColorStop(...c));
    g.strokeStyle = '#d9971f';
    g.lineWidth = S * 0.15;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * S * 0.62, y - S * 0.42, S * 0.24, S * 0.3, 0, 0, 7); g.stroke(); }
    g.fillStyle = gold;
    g.beginPath();
    g.moveTo(x - S * 0.64, y - S * 0.86);
    g.lineTo(x + S * 0.64, y - S * 0.86);
    g.bezierCurveTo(x + S * 0.6, y + S * 0.05, x + S * 0.2, y + S * 0.1, x + S * 0.13, y + S * 0.3);
    g.lineTo(x + S * 0.32, y + S * 0.52);
    g.lineTo(x - S * 0.32, y + S * 0.52);
    g.lineTo(x - S * 0.13, y + S * 0.3);
    g.bezierCurveTo(x - S * 0.2, y + S * 0.1, x - S * 0.6, y + S * 0.05, x - S * 0.64, y - S * 0.86);
    g.fill();
    g.fillStyle = '#9a5c0e';
    g.beginPath(); g.ellipse(x, y - S * 0.86, S * 0.62, S * 0.15, 0, 0, 7); g.fill();
    this.star(g, x, y - S * 0.32, S * 0.24, '#d8371f');
  }

  gift(g, p, now) {
    const { S } = this;
    if (p.t < 3 && Math.sin(now / 70) < 0) return;
    const x = p.x * S;
    const y = p.y * S - (this.calm ? 0 : Math.abs(Math.sin(now / 260)) * S * 0.28);
    g.fillStyle = 'rgba(52,22,12,.3)';
    g.beginPath(); g.ellipse(p.x * S + S * 0.2, p.y * S + S * 0.95, S * 0.85, S * 0.26, 0, 0, 7); g.fill();
    const c = { star: '#f0b41c', shield: '#2a9fc4', bomb: '#3b3b46', clock: '#8a55c4', fort: '#7f98a6', life: '#e2453a' }[p.kind];
    g.fillStyle = shade(c, -0.4);
    box(g, x - S * 0.92, y - S * 0.86, S * 1.84, S * 1.84, S * 0.4); g.fill();
    const f = g.createLinearGradient(x, y - S, x, y + S);
    f.addColorStop(0, shade(c, 0.35));
    f.addColorStop(1, c);
    g.fillStyle = f;
    box(g, x - S * 0.92, y - S * 0.95, S * 1.84, S * 1.8, S * 0.4); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = S * 0.09;
    box(g, x - S * 0.78, y - S * 0.81, S * 1.56, S * 1.52, S * 0.3); g.stroke();
    g.fillStyle = '#fff';
    g.strokeStyle = '#fff';
    g.lineCap = g.lineJoin = 'round';
    const q = S * 0.5;
    g.beginPath();
    if (p.kind === 'star') return this.star(g, x, y, q * 1.05, '#fff6c9');
    if (p.kind === 'shield') { g.moveTo(x, y - q); g.lineTo(x + q * 0.85, y - q * 0.6); g.bezierCurveTo(x + q * 0.85, y + q * 0.4, x + q * 0.4, y + q * 0.8, x, y + q); g.bezierCurveTo(x - q * 0.4, y + q * 0.8, x - q * 0.85, y + q * 0.4, x - q * 0.85, y - q * 0.6); g.fill(); }
    if (p.kind === 'bomb') { g.arc(x - q * 0.1, y + q * 0.2, q * 0.72, 0, 7); g.fill(); g.lineWidth = q * 0.26; g.beginPath(); g.moveTo(x + q * 0.35, y - q * 0.4); g.quadraticCurveTo(x + q * 0.6, y - q, x + q, y - q * 0.75); g.stroke(); g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(x + q, y - q * 0.75, q * 0.25, 0, 7); g.fill(); }
    if (p.kind === 'clock') { g.arc(x, y, q * 0.92, 0, 7); g.fill(); g.strokeStyle = c; g.lineWidth = q * 0.24; g.beginPath(); g.moveTo(x, y - q * 0.55); g.lineTo(x, y); g.lineTo(x + q * 0.42, y + q * 0.2); g.stroke(); }
    if (p.kind === 'fort') { g.rect(x - q, y - q * 0.35, q * 2, q * 1.25); for (const k of [-1, -0.3, 0.4]) g.rect(x + k * q, y - q * 0.95, q * 0.6, q * 0.7); g.fill(); }
    if (p.kind === 'life') { g.moveTo(x, y + q * 0.95); g.bezierCurveTo(x - q * 1.6, y - q * 0.1, x - q * 0.75, y - q * 1.25, x, y - q * 0.4); g.bezierCurveTo(x + q * 0.75, y - q * 1.25, x + q * 1.6, y - q * 0.1, x, y + q * 0.95); g.fill(); }
  }

  // --- olaylardan efekt ---
  burst(x, y, n, make) { for (let i = 0; i < (this.calm ? Math.ceil(n / 3) : n); i++) this.bits.push({ x, y, t: 0, rot: Math.random() * 7, spin: (Math.random() - 0.5) * 14, ...make(Math.random() * 7, Math.random()) }); }

  react(e) {
    const spread = (v) => (a, k) => ({ vx: Math.cos(a) * v * (0.3 + k), vy: Math.sin(a) * v * (0.3 + k) - v * 0.25 });
    const { x, y } = e;
    if (e.type === 'shot') {
      const [dx, dy] = DIRS[e.dir];
      this.rings.push({ kind: 'muzzle', x: x + dx * 0.2, y: y + dy * 0.2, d: 0.09, t: 0 });
      this.burst(x, y, 4, (a, k) => ({ kind: 'smoke', vx: dx * 3 * k + Math.cos(a), vy: dy * 3 * k + Math.sin(a), d: 0.4 + k * 0.2, s: 0.22 + k * 0.2, c: '#fff4de' }));
    }
    if (e.type === 'chip') this.burst(x, y, 7, (a, k) => ({ kind: 'chunk', ...spread(6)(a, k), d: 0.35 + k * 0.3, s: 0.13 + k * 0.15, c: e.steel ? '#a9c0cc' : ['#d96a3c', '#a84626', '#f0a06c'][Math.floor(k * 3)] }));
    if (e.type === 'brick') this.burst(x, y, 4, (a, k) => ({ kind: 'smoke', ...spread(2)(a, k), d: 0.4, s: 0.4 + k * 0.3, c: '#e8b48c' }));
    if (e.type === 'ping' || e.type === 'clash' || e.type === 'dent') {
      this.burst(x, y, e.type === 'clash' ? 12 : 7, (a, k) => ({ kind: 'spark', ...spread(9)(a, k), d: 0.18 + k * 0.16, s: 0.1, c: k > 0.5 ? '#fff' : '#ffd766' }));
      this.rings.push({ kind: 'ring', x, y, d: 0.16, t: 0, r: 0.8 });
    }
    if (e.type === 'boom' || e.type === 'cup') {
      const tin = TINS[e.tank ? (e.tank.kind === 'p' ? `p${e.tank.player}` : e.tank.kind) : 'p0'];
      const big = e.type === 'cup' ? 1.8 : 1;
      this.rings.push({ kind: 'flash', x, y, d: 0.16, t: 0, r: 2.6 * big }, { kind: 'ring', x, y, d: 0.42, t: 0, r: 3.4 * big });
      this.burst(x, y, 12 * big, (a, k) => ({ kind: 'fire', ...spread(5 * big)(a, k), d: 0.35 + k * 0.4, s: 0.5 + k * 0.5 }));
      this.burst(x, y, 9 * big, (a, k) => ({ kind: 'smoke', ...spread(2.6)(a, k), d: 0.8 + k * 0.6, s: 0.6 + k * 0.7, c: '#6b5a50' }));
      this.burst(x, y, 12 * big, (a, k) => ({ kind: 'chunk', ...spread(10)(a, k), d: 0.6 + k * 0.5, s: 0.16 + k * 0.24, c: [tin.hull, tin.trim, tin.dome, '#4a423c'][Math.floor(k * 4)] }));
      this.burst(x, y, 3, (a, k) => ({ kind: 'coil', ...spread(9)(a, k), d: 1 + k * 0.4, s: 0.5 }));
      this.shake = Math.max(this.shake, e.tank?.kind === 'p' || e.type === 'cup' ? 9 : 5);
      this.scorch(x, y, 1.5 * big);
      if (e.tank && e.tank.kind !== 'p') this.words.push({ x, y, t: 0, text: `+${{ a: 100, b: 200, c: 400 }[e.tank.kind]}` });
    }
    if (e.type === 'take') {
      this.rings.push({ kind: 'ring', x, y, d: 0.4, t: 0, r: 3 });
      this.burst(x, y, 14, (a, k) => ({ kind: 'spark', ...spread(8)(a, k), d: 0.35 + k * 0.3, s: 0.14, c: k > 0.5 ? '#fff' : '#ffd23f' }));
      if (e.kind === 'bomb') this.flash = 0.6;
    }
    if (e.type === 'gift' || e.type === 'spawn') this.rings.push({ kind: 'ring', x, y, d: 0.4, t: 0, r: 2.4 });
  }

  scorch(x, y, r) {
    const { S } = this;
    const g = this.marks.g;
    const s = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S);
    s.addColorStop(0, 'rgba(44,22,12,.5)');
    s.addColorStop(0.6, 'rgba(44,22,12,.22)');
    s.addColorStop(1, 'rgba(44,22,12,0)');
    g.fillStyle = s;
    g.fillRect((x - r) * S, (y - r) * S, 2 * r * S, 2 * r * S);
  }

  tracks(t, x, y) {
    const { S } = this;
    const g = this.marks.g;
    g.fillStyle = 'rgba(96,54,24,.13)';
    for (const s of [-0.75, 0.75]) t.dir % 2 ? g.fillRect(x - S * 0.06, y + s * S - S * 0.16, S * 0.12, S * 0.32) : g.fillRect(x + s * S - S * 0.16, y - S * 0.06, S * 0.32, S * 0.12);
  }

  draw(now, dt) {
    const { g, S, world } = this;
    if (!world || !S) return;
    for (const [x, y] of world.changed.splice(0)) this.makeWalls(x, y, x + 1, y + 1);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    this.shake *= 0.86;
    const sh = this.calm || this.shake < 0.3 ? 0 : this.shake;
    g.translate(this.ox + (Math.random() - 0.5) * sh, this.oy + (Math.random() - 0.5) * sh);
    const AW = W * S;
    const AH = H * S;
    // çerçeve: pirinç kenarlı ahşap tepsi
    g.fillStyle = 'rgba(40,6,8,.45)';
    box(g, -5, -2, AW + 14, AH + 14, 12); g.fill();
    g.fillStyle = '#6a3318';
    box(g, -8, -8, AW + 16, AH + 16, 10); g.fill();
    g.strokeStyle = '#e9b64c';
    g.lineWidth = 2;
    box(g, -6, -6, AW + 12, AH + 12, 8); g.stroke();
    g.drawImage(this.floor, 0, 0, AW, AH);
    g.drawImage(this.marks, 0, 0, AW, AH);
    this.water(g, now);
    g.save();
    g.beginPath();
    g.rect(-2, -6, AW + 4, AH + 8);
    g.clip();
    if (!world.o.duel) this.cup(g, 11 * S, 25 * S, world.status === 'lose' && world.players.some((p) => p.lives > 0));

    // yarım saydam geliş işareti
    for (const t of world.tanks) {
      if (t.on || t.kind === 'p' || t.wait <= 0) continue;
      const k = 1 - Math.min(1, t.wait / 1.1);
      g.globalAlpha = 0.35 + 0.35 * Math.sin(now / 60);
      this.drawTank(g, t, t.x * S, t.y * S, now, 0.5 + k * 0.5);
      g.globalAlpha = 1;
    }
    for (const t of world.tanks) {
      if (!t.on) { this.pos.delete(t.id); continue; }
      let p = this.pos.get(t.id);
      if (!p) this.pos.set(t.id, p = { x: t.x, y: t.y, run: 0 });
      const k = 1 - Math.exp(-dt * 38); // şeride oturma yumuşak görünsün
      const mx = (t.x - p.x) * k;
      const my = (t.y - p.y) * k;
      p.x += mx;
      p.y += my;
      p.run += Math.abs(mx) + Math.abs(my);
      if (p.run > 0.24) { p.run = 0; this.tracks(t, p.x * S, p.y * S); }
      this.drawTank(g, t, p.x * S, p.y * S, now);
      if (world.freeze > 0 && t.team === 1 && !world.o.duel) {
        g.fillStyle = 'rgba(150,205,255,.42)';
        box(g, (p.x - 0.95) * S, (p.y - 0.95) * S, 1.9 * S, 1.9 * S, S * 0.25); g.fill();
      }
    }
    g.drawImage(this.walls, 0, 0, AW, AH);
    if (world.power) this.gift(g, world.power, now);
    for (const s of world.shells) this.shell(g, s);
    g.globalAlpha = 0.93;
    g.drawImage(this.bush, 0, 0, AW, AH);
    g.globalAlpha = 1;
    this.effects(g, dt);
    g.restore();
    if (this.flash > 0) {
      g.fillStyle = `rgba(255,246,220,${this.flash})`;
      g.fillRect(0, 0, AW, AH);
      this.flash -= dt * 2.4;
    }
  }

  water(g, now) {
    const { S, world } = this;
    const t = this.calm ? 0 : now / 900;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (world.at(x, y) !== WATER) continue;
        g.fillStyle = (x + y) % 2 ? '#2b93bd' : '#2f9bc4';
        g.fillRect(x * S, y * S, S + 0.5, S + 0.5);
        g.strokeStyle = 'rgba(214,246,255,.55)';
        g.lineWidth = 1.4;
        const o = Math.sin(t * 2 + x * 0.9 + y * 1.7) * S * 0.16;
        g.beginPath();
        g.moveTo((x + 0.1) * S, (y + 0.5) * S + o);
        g.quadraticCurveTo((x + 0.5) * S, (y + 0.25) * S + o, (x + 0.9) * S, (y + 0.5) * S + o);
        g.stroke();
        if (world.at(x, y - 1) !== WATER) { g.fillStyle = 'rgba(20,52,80,.5)'; g.fillRect(x * S, y * S, S + 0.5, S * 0.26); }
        if (world.at(x - 1, y) !== WATER) { g.fillStyle = 'rgba(20,52,80,.32)'; g.fillRect(x * S, y * S, S * 0.18, S + 0.5); }
        if (world.at(x, y + 1) !== WATER) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x * S, (y + 1) * S - 2, S + 0.5, 2); }
      }
    }
  }

  shell(g, s) {
    const { S } = this;
    const [dx, dy] = DIRS[s.dir];
    const x = s.x * S;
    const y = s.y * S;
    const c = s.owner.kind === 'p' ? TINS[`p${s.owner.player}`].hull : '#ff6a4a';
    const tail = g.createLinearGradient(x, y, x - dx * S * 1.7, y - dy * S * 1.7);
    tail.addColorStop(0, 'rgba(255,240,190,.85)');
    tail.addColorStop(1, 'rgba(255,240,190,0)');
    g.strokeStyle = tail;
    g.lineCap = 'butt';
    g.lineWidth = S * 0.26;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx * S * 1.7, y - dy * S * 1.7); g.stroke();
    g.fillStyle = '#4a1c10';
    g.beginPath(); g.arc(x, y, S * 0.31, 0, 7); g.fill();
    g.fillStyle = c;
    g.beginPath(); g.arc(x, y, S * 0.24, 0, 7); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x - S * 0.07, y - S * 0.08, S * 0.1, 0, 7); g.fill();
  }

  effects(g, dt) {
    const { S } = this;
    for (const r of this.rings) {
      r.t += dt;
      const k = Math.min(1, r.t / r.d);
      const e = 1 - (1 - k) ** 3;
      const x = r.x * S;
      const y = r.y * S;
      if (r.kind === 'ring') {
        g.strokeStyle = `rgba(255,250,232,${0.9 * (1 - k)})`;
        g.lineWidth = S * 0.32 * (1 - k) + 0.5;
        g.beginPath(); g.arc(x, y, r.r * S * e, 0, 7); g.stroke();
      } else {
        const rad = (r.r ?? 0.8) * S * (0.6 + 0.4 * e);
        const f = g.createRadialGradient(x, y, 0, x, y, rad);
        f.addColorStop(0, `rgba(255,255,240,${1 - k * 0.6})`);
        f.addColorStop(0.4, `rgba(255,214,102,${0.9 * (1 - k)})`);
        f.addColorStop(1, 'rgba(255,140,40,0)');
        g.fillStyle = f;
        g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
      }
    }
    this.rings = this.rings.filter((r) => r.t < r.d);
    for (const b of this.bits) {
      b.t += dt;
      const k = Math.min(1, b.t / b.d);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const drag = Math.exp(-dt * (b.kind === 'chunk' || b.kind === 'coil' ? 1.6 : 4));
      b.vx *= drag;
      b.vy = b.vy * drag + (b.kind === 'chunk' || b.kind === 'coil' ? 13 * dt : 0);
      b.rot += b.spin * dt;
      const x = b.x * S;
      const y = b.y * S;
      const s = b.s * S;
      if (b.kind === 'smoke') {
        g.globalAlpha = 0.5 * (1 - k);
        g.fillStyle = b.c;
        g.beginPath(); g.arc(x, y, s * (0.6 + k), 0, 7); g.fill();
      } else if (b.kind === 'fire') {
        g.globalAlpha = 1 - k * k;
        g.fillStyle = k < 0.25 ? '#fff3bf' : k < 0.55 ? '#ffb52e' : '#e8502a';
        g.beginPath(); g.arc(x, y, s * (1 - k * 0.6), 0, 7); g.fill();
      } else if (b.kind === 'spark') {
        g.globalAlpha = 1 - k;
        g.strokeStyle = b.c;
        g.lineWidth = s;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - b.vx * S * 0.05, y - b.vy * S * 0.05); g.stroke();
      } else {
        g.globalAlpha = Math.min(1, (1 - k) * 2.5);
        g.save();
        g.translate(x, y);
        g.rotate(b.rot);
        if (b.kind === 'coil') {
          g.strokeStyle = '#e9d9a8';
          g.lineWidth = S * 0.08;
          g.beginPath();
          for (let i = 0; i <= 24; i++) g.lineTo((i / 24 - 0.5) * s * 2.4, Math.sin(i * 1.3) * s * 0.4);
          g.stroke();
        } else {
          g.fillStyle = b.c;
          g.beginPath(); g.moveTo(-s, -s * 0.5); g.lineTo(s * 0.8, -s * 0.7); g.lineTo(s * 0.5, s * 0.8); g.lineTo(-s * 0.7, s * 0.5); g.fill();
        }
        g.restore();
      }
    }
    g.globalAlpha = 1;
    this.bits = this.bits.filter((b) => b.t < b.d).slice(-260);
    g.textAlign = 'center';
    for (const w of this.words) {
      w.t += dt;
      g.globalAlpha = Math.min(1, (0.9 - w.t) * 4);
      g.font = `800 ${Math.round(S * 1.15)}px "Baloo 2", sans-serif`;
      g.lineWidth = S * 0.26;
      g.lineJoin = 'round';
      g.strokeStyle = '#4a1c10';
      const x = Math.min(W - 2, Math.max(2, w.x)) * S;
      const y = Math.max(1.6, w.y - w.t * 1.8) * S;
      g.strokeText(w.text, x, y);
      g.fillStyle = '#ffe27a';
      g.fillText(w.text, x, y);
    }
    g.globalAlpha = 1;
    this.words = this.words.filter((w) => w.t < 0.88);
  }
}
