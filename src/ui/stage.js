// Tahta + parça tepsisi: çizim, sürükle-bırak ve efektler. Oyun kuralı içermez.
import { N, colorOf, hasGem, iceOf, isKey, isLock, WALL, fits } from '../core/board.js';
import { SHAPES } from '../core/pieces.js';

const TRAY = 0.52; // tepsideki parça ölçeği
const LIFT = 1.3; // parça parmağın kaç hücre üstünde dursun
const HAND = new Path2D('M4 2c2.600 0 4.200 1.800 4.200 4.200V18l1.300-.2c.6-2.200 4.600-2.300 5.600.1 1.200-1.700 4.800-1.400 5.600 1 1.600-1.100 4.800-.3 4.800 2.700v7c0 7.400-4.300 12.400-11.500 12.400-5.300 0-8.300-2.200-11-6.400L-3.400 25.400c-2-3.200 1.500-6 4.100-3.700L-.2 24V6.200C-.2 3.800 1.400 2 4 2z');
const ease = (t) => 1 - (1 - t) ** 3;

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

export class Stage {
  /** hooks: { onPick, onDrop(slot,r,c)->bool, onTap(r,c), preview(slot,r,c)->cells } */
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.hooks = hooks;
    this.state = null;
    this.drag = null;
    this.back = null;
    this.fx = [];
    this.locked = false;
    this.aiming = false;
    this.guide = null; // eğitim: { slot, r, c }
    this.dealtAt = -1e9;
    this.shake = 0;
    this.heat = 0;
    this.dimAt = 0;
    this.landed = new Map();
    this.frame = 0;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.layout()).observe(canvas.parentElement);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', () => this.cancel());
  }

  setTheme(palette) {
    this.p = palette;
    this.sprites = null;
    this.redraw();
  }

  setState(state, dealt = false) {
    this.state = state;
    if (dealt) this.dealtAt = performance.now();
    this.redraw();
  }

  layout() {
    const { clientWidth: W, clientHeight: H } = this.canvas.parentElement;
    if (!W || !H) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    Object.assign(this.canvas, { width: W * dpr, height: H * dpr });
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;
    this.dpr = dpr;
    this.W = W;
    this.H = H;
    this.cs = Math.floor(Math.min((W - 28) / N, (H - 24) / (N + 3.5)));
    this.size = this.cs * N;
    const used = this.size + this.cs * 3.5;
    this.x0 = Math.round((W - this.size) / 2);
    this.y0 = Math.round(Math.max(10, (H - used) / 2.6));
    this.trayY = this.y0 + this.size + this.cs * 2.1; // LIFT + mıknatıs mesafesi: duran parça tahtaya yapışmaz
    this.sprites = null;
    this.redraw();
  }

  makeSprites() {
    const px = Math.ceil(this.cs * this.dpr);
    const make = (size, fn) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      fn(cv.getContext('2d'), size);
      return cv;
    };
    const m = px * 0.025;
    const s = px - 2 * m;
    // Işık geçiren cam: koyu kurşun kenar, içeriden aydınlanan yüz, çapraz parıltı
    this.sprites = this.p.colors.map((hex) => make(px, (g) => {
      rounded(g, m, m, s, s, s * 0.15);
      g.fillStyle = shade(hex, -0.55);
      g.fill();
      const b = s * 0.055;
      const r = s - 2 * b;
      g.save();
      rounded(g, m + b, m + b, r, r, s * 0.12);
      g.clip();
      const face = g.createRadialGradient(px * 0.4, px * 0.34, 0, px * 0.5, px * 0.5, px * 0.72);
      face.addColorStop(0, shade(hex, 0.5));
      face.addColorStop(0.4, shade(hex, 0.08));
      face.addColorStop(1, shade(hex, -0.3));
      g.fillStyle = face;
      g.fillRect(0, 0, px, px);
      g.fillStyle = 'rgba(255,255,255,.26)';
      g.beginPath();
      [[0, 0.62], [0.62, 0], [0.86, 0], [0, 0.86]].forEach(([x, y]) => g.lineTo(m + x * s, m + y * s));
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(0, m + b, px, s * 0.055);
      g.fillStyle = 'rgba(255,255,255,.28)';
      g.fillRect(m + b, 0, s * 0.045, px);
      g.fillStyle = 'rgba(0,0,0,.22)';
      g.fillRect(0, m + s - b - s * 0.075, px, s * 0.075);
      g.restore();
    }));
    this.glows = this.p.colors.map((hex) => make(64, (g) => {
      const n = parseInt(hex.slice(1), 16);
      const rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, `rgba(${rgb},.75)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }));
    // Kurşun taş: mat, perçinli
    this.wall = make(px, (g) => {
      const base = this.p.edge;
      rounded(g, m, m, s, s, s * 0.1);
      g.fillStyle = shade(base, -0.35);
      g.fill();
      rounded(g, m + s * 0.09, m + s * 0.09, s * 0.82, s * 0.82, s * 0.07);
      const top = g.createLinearGradient(0, 0, px, px);
      top.addColorStop(0, shade(base, 0.24));
      top.addColorStop(1, shade(base, -0.16));
      g.fillStyle = top;
      g.fill();
      for (const [x, y] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]]) {
        g.fillStyle = shade(base, -0.45);
        g.beginPath();
        g.arc(px * x, px * y, px * 0.06, 0, 7);
        g.fill();
      }
    });
    // Zincir ve asma kilit
    this.chain = make(px, (g) => {
      rounded(g, m, m, s, s, s * 0.15);
      g.fillStyle = 'rgba(18,16,30,.5)';
      g.fill();
      g.lineCap = 'round';
      for (const [w, color] of [[0.13, '#20222e'], [0.075, '#aeb6c8']]) {
        g.strokeStyle = color;
        g.lineWidth = px * w;
        g.beginPath();
        g.moveTo(px * 0.12, px * 0.12);
        g.lineTo(px * 0.88, px * 0.88);
        g.moveTo(px * 0.88, px * 0.12);
        g.lineTo(px * 0.12, px * 0.88);
        g.stroke();
      }
      g.strokeStyle = '#f2f4fa';
      g.lineWidth = px * 0.07;
      g.beginPath();
      g.arc(px * 0.5, px * 0.42, px * 0.13, Math.PI, 0);
      g.stroke();
      rounded(g, px * 0.29, px * 0.42, px * 0.42, px * 0.33, px * 0.06);
      g.fillStyle = '#f4b52a';
      g.fill();
      g.lineWidth = px * 0.03;
      g.strokeStyle = '#6e4700';
      g.stroke();
      g.fillStyle = '#6e4700';
      g.beginPath();
      g.arc(px * 0.5, px * 0.56, px * 0.05, 0, 7);
      g.fill();
      g.fillRect(px * 0.48, px * 0.56, px * 0.04, px * 0.12);
    });
    this.keyMark = make(px, (g) => {
      g.translate(px / 2, px / 2);
      g.rotate(-Math.PI / 4);
      g.lineCap = 'round';
      for (const [w, color] of [[0.19, 'rgba(50,28,0,.85)'], [0.1, '#ffd94a']]) {
        g.strokeStyle = color;
        g.lineWidth = px * w;
        g.beginPath();
        g.arc(-px * 0.17, 0, px * 0.12, 0, 7);
        g.moveTo(-px * 0.05, 0);
        g.lineTo(px * 0.3, 0);
        g.moveTo(px * 0.28, 0);
        g.lineTo(px * 0.28, px * 0.12);
        g.moveTo(px * 0.14, 0);
        g.lineTo(px * 0.14, px * 0.09);
        g.stroke();
      }
    });
    this.ices = [1, 2].map((level) => make(px, (g) => {
      rounded(g, m, m, s, s, s * 0.15);
      g.save();
      g.clip();
      const frost = g.createLinearGradient(0, 0, px, px);
      frost.addColorStop(0, `rgba(240,252,255,${level === 2 ? 0.97 : 0.82})`);
      frost.addColorStop(0.5, `rgba(170,222,246,${level === 2 ? 0.86 : 0.42})`);
      frost.addColorStop(1, `rgba(214,242,255,${level === 2 ? 0.95 : 0.7})`);
      g.fillStyle = frost;
      g.fillRect(0, 0, px, px);
      g.strokeStyle = level === 2 ? '#5fb4d8' : '#ffffff';
      g.lineWidth = Math.max(1, px * 0.035);
      g.lineCap = 'round';
      const line = (...pts) => {
        g.beginPath();
        pts.forEach(([x, y]) => g.lineTo(x * px, y * px));
        g.stroke();
      };
      if (level === 1) {
        line([0.2, 0], [0.42, 0.34], [0.34, 0.6], [0.55, 1]);
        line([0.42, 0.34], [0.72, 0.42], [1, 0.3]);
        line([0.72, 0.42], [0.8, 0.72]);
      } else {
        for (let k = 0; k < 3; k++) {
          const a = k * Math.PI / 3;
          line([0.5 - Math.cos(a) * 0.27, 0.5 - Math.sin(a) * 0.27], [0.5 + Math.cos(a) * 0.27, 0.5 + Math.sin(a) * 0.27]);
        }
      }
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,.95)';
      g.lineWidth = Math.max(1, px * 0.04);
      rounded(g, m * 2, m * 2, s - 2 * m, s - 2 * m, s * 0.14);
      g.stroke();
    }));
  }

  block(v, x, y, size, alpha = 1) {
    const { g } = this;
    g.globalAlpha = alpha;
    if (v & WALL) {
      g.drawImage(this.wall, x, y, size, size);
      g.globalAlpha = 1;
      return;
    }
    g.drawImage(this.sprites[colorOf(v) - 1], x, y, size, size);
    if (isKey(v)) g.drawImage(this.keyMark, x, y, size, size);
    if (isLock(v)) g.drawImage(this.chain, x, y, size, size);
    if (hasGem(v)) this.token(x + size / 2, y + size / 2, size * 0.29);
    if (iceOf(v)) g.drawImage(this.ices[iceOf(v) - 1], x, y, size, size);
    g.globalAlpha = 1;
  }

  /** Macerada yıldız, sonsuz modda elmas */
  token(x, y, r) {
    const { g } = this;
    const shape = (color, pts) => {
      g.fillStyle = color;
      g.beginPath();
      pts.forEach(([a, b]) => g.lineTo(x + a * r, y + b * r));
      g.fill();
    };
    if (this.state?.goals) {
      const star = (k) => Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        return [Math.cos(a) * (i % 2 ? 0.5 : 1.1) * k, Math.sin(a) * (i % 2 ? 0.5 : 1.1) * k];
      });
      shape('rgba(40,22,0,.6)', star(1.28));
      shape('#ffd23f', star(1));
      shape('#fff3b8', star(0.5));
      return;
    }
    shape('rgba(0,0,0,.32)', [[0, -1.28], [1.28, 0], [0, 1.28], [-1.28, 0]]);
    shape('#fff', [[0, -1], [0, 0], [-1, 0]]);
    shape('#c9f8ff', [[0, -1], [1, 0], [0, 0]]);
    shape('#9deefc', [[-1, 0], [0, 0], [0, 1]]);
    shape('#62cfe8', [[1, 0], [0, 1], [0, 0]]);
  }

  piece(p, x, y, cs, alpha) {
    SHAPES[p.s].cells.forEach(([r, c], i) => this.block(p.c + (p.g === i ? 8 : 0), x + c * cs, y + r * cs, cs, alpha));
  }

  slotPos(slot, cs = this.cs * TRAY) {
    const s = SHAPES[this.state.tray[slot].s];
    return { x: this.x0 + this.size * (slot + 0.5) / 3 - s.wd * cs / 2, y: this.trayY - s.h * cs / 2 };
  }

  // --- giriş ---
  point(e) {
    const b = this.canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }

  down(e) {
    if (this.locked || this.drag || !this.state) return;
    const { x, y } = this.point(e);
    if (this.aiming) {
      const c = Math.floor((x - this.x0) / this.cs);
      const r = Math.floor((y - this.y0) / this.cs);
      if (r >= 0 && c >= 0 && r < N && c < N) this.hooks.onTap(r, c);
      return;
    }
    if (Math.abs(y - this.trayY) > this.cs * 1.7) return;
    const slot = Math.floor((x - this.x0) / (this.size / 3));
    if (!this.state.tray[slot] || (this.guide && this.guide.slot !== slot)) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.back = null;
    this.drag = { slot, id: e.pointerId, x, y, sx: x, sy: y, moved: false, t: performance.now(), target: null, cells: [] };
    this.hooks.onPick();
    this.aim();
  }

  move(e) {
    if (this.drag?.id !== e.pointerId) return;
    Object.assign(this.drag, this.point(e));
    this.aim();
  }

  up(e) {
    if (this.drag?.id !== e.pointerId) return;
    const { slot, target } = this.drag;
    const from = this.dragPos();
    this.drag = null;
    if (!target || !this.hooks.onDrop(slot, target.r, target.c)) {
      this.back = { slot, ...from, t: performance.now() };
    }
    this.redraw();
  }

  cancel() {
    this.drag = null;
    this.redraw();
  }

  dragPos() {
    const { slot, x, y } = this.drag;
    const s = SHAPES[this.state.tray[slot].s];
    return { x: x - s.wd * this.cs / 2, y: y - (s.h + LIFT) * this.cs };
  }

  /** Bırakılacak yere en yakın geçerli hücreyi bulur (hafif mıknatıs). */
  aim() {
    const d = this.drag;
    // Yalnızca dokunup bırakmak parçayı yerleştirmesin.
    d.moved ||= Math.hypot(d.x - d.sx, d.y - d.sy) > this.cs * 0.3;
    if (!d.moved) return this.redraw();
    const pos = this.dragPos();
    const fx = (pos.x - this.x0) / this.cs;
    const fy = (pos.y - this.y0) / this.cs;
    let best = null;
    let min = 0.8;
    for (let r = Math.floor(fy); r <= Math.ceil(fy); r++) {
      for (let c = Math.floor(fx); c <= Math.ceil(fx); c++) {
        const dist = Math.hypot(r - fy, c - fx);
        if (dist < min && this.hooks.canPlace(d.slot, r, c)) {
          min = dist;
          best = { r, c };
        }
      }
    }
    if (best?.r !== d.target?.r || best?.c !== d.target?.c) {
      d.target = best;
      d.cells = best ? this.hooks.preview(d.slot, best.r, best.c) : [];
    }
    this.redraw();
  }

  // --- efektler ---
  /** Temizlenen hücreler: ışın, cam kırıkları, halka. power komboyla büyür. */
  clearFx({ placed, cells, rows = [], cols = [], opened = [] }, origin, power = 1) {
    const now = performance.now();
    const calm = this.reduced;
    for (const i of opened) this.fx.push({ kind: 'ring', x: (i % N + 0.5) * this.cs, y: (Math.floor(i / N) + 0.5) * this.cs, t: now + 260, d: 620, s: this.cs * 1.3 });
    for (const r of rows) this.fx.push({ kind: 'beam', r, t: now, d: 420, o: origin.c });
    for (const c of cols) this.fx.push({ kind: 'beam', c, t: now, d: 420, o: origin.r });
    if (!calm) this.fx.push({ kind: 'ring', x: (origin.c + 0.5) * this.cs, y: (origin.r + 0.5) * this.cs, t: now, d: 520, s: this.cs * (2.5 + power) });
    const shards = calm ? 0 : cells.length > 30 ? 4 : 7;
    for (const i of cells) {
      const r = Math.floor(i / N);
      const c = i % N;
      const delay = 60 + Math.hypot(r - origin.r, c - origin.c) * 26;
      const color = this.p.colors[colorOf(placed[i]) - 1];
      const x = (c + 0.5) * this.cs;
      const y = (r + 0.5) * this.cs;
      const cracked = iceOf(placed[i]) === 2;
      if (!cracked) this.fx.push({ kind: 'pop', v: placed[i], r, c, t: now + delay, d: 230 });
      for (let k = 0; k < shards; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = (1.2 + Math.random() * 3.2) * this.cs * (1 + power * 0.12);
        this.fx.push({
          kind: 'shard', color: iceOf(placed[i]) && k % 2 ? '#e6f8ff' : k % 3 ? color : shade(color, 0.6), t: now + delay, d: 480 + Math.random() * 420,
          x: x + (Math.random() - 0.5) * this.cs * 0.5, y: y + (Math.random() - 0.5) * this.cs * 0.5,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.cs * 1.6, s: this.cs * (0.1 + Math.random() * 0.17), spin: (Math.random() - 0.5) * 16,
        });
      }
      if (hasGem(placed[i]) && !cracked) this.fx.push({ kind: 'fly', x, y, t: now + delay, d: 560 });
    }
    if (power > 1 && !calm) this.shake = Math.min(9, 1.5 + power * 1.3);
    if (power > 3 && !calm) this.fx.push({ kind: 'flash', t: now, d: 240, a: Math.min(0.32, power * 0.045) });
    this.redraw();
  }

  /** Yerleşen parça hafifçe esner. */
  landFx(cells) {
    const t = performance.now();
    for (const i of cells) this.landed.set(i, t);
    this.redraw();
  }

  text(lines, r, c, power = 1) {
    const x = Math.min(this.size - this.cs * 2.3, Math.max(this.cs * 2.3, (c + 0.5) * this.cs));
    const y = Math.min(this.size - this.cs, Math.max(this.cs * 1.4, (r + 0.5) * this.cs));
    this.fx = this.fx.filter((f) => f.kind !== 'text'); // yazılar üst üste binmesin
    this.fx.push({ kind: 'text', lines, x, y, t: performance.now() + 60, d: 1150, big: Math.min(1.45, 1 + power * 0.07) });
    this.redraw();
  }

  /** Oyun bitince camlar yukarıdan aşağı söner. */
  dim(on) {
    this.dimAt = on ? performance.now() : 0;
    this.redraw();
  }

  // --- çizim: yalnızca bir şey değiştiğinde ya da animasyon sürerken ---
  redraw() {
    this.frame ||= requestAnimationFrame((now) => {
      this.frame = 0;
      if (this.draw(now)) this.redraw();
    });
  }

  draw(now) {
    if (!this.state || !this.cs || !this.p) return false;
    if (!this.sprites) this.makeSprites();
    const { g, cs, size, state } = this;
    let busy = false;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    g.save();
    if (this.shake > 0.3) {
      g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
      busy = true;
    }
    g.translate(this.x0, this.y0);

    // Kombo ısındıkça çerçeve ışıldar
    const want = Math.min(1, Math.max(0, state.combo - 1) / 6);
    this.heat += (want - this.heat) * 0.12;
    if (Math.abs(want - this.heat) > 0.01) busy = true;
    g.save();
    if (this.heat > 0.02) {
      g.shadowColor = this.p.accent;
      g.shadowBlur = 34 * this.heat;
    }
    g.fillStyle = this.p.panel;
    rounded(g, -8, -8, size + 16, size + 16, 14);
    g.fill();
    g.restore();
    g.strokeStyle = this.aiming || this.heat > 0.3 ? this.p.accent : this.p.edge;
    g.lineWidth = 3;
    g.stroke();

    const lit = new Set(this.drag?.cells);
    const popping = new Set();
    for (const f of this.fx) if (f.kind === 'pop') popping.add(f.r * N + f.c);
    for (let i = 0; i < N * N; i++) {
      if (state.board[i]) continue;
      g.fillStyle = this.p.cell;
      rounded(g, (i % N) * cs + 1.2, Math.floor(i / N) * cs + 1.2, cs - 2.4, cs - 2.4, cs * 0.1);
      g.fill();
    }
    if (!this.p.light) {
      // Camdan süzülen ışık komşu boşluklara vurur
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.3;
      state.board.forEach((v, i) => {
        if (colorOf(v)) g.drawImage(this.glows[colorOf(v) - 1], (i % N - 0.6) * cs, (Math.floor(i / N) - 0.6) * cs, cs * 2.2, cs * 2.2);
      });
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    for (let i = 0; i < N * N; i++) {
      const v = state.board[i];
      if (!v || popping.has(i)) continue;
      let s = cs;
      if (this.landed.has(i)) {
        const k = (now - this.landed.get(i)) / 240;
        if (k >= 1) this.landed.delete(i);
        else {
          s = cs * (1 + Math.sin(k * Math.PI * 2) * 0.13 * (1 - k));
          busy = true;
        }
      }
      const x = (i % N + 0.5) * cs - s / 2;
      const y = (Math.floor(i / N) + 0.5) * cs - s / 2;
      this.block(v, x, y, s);
      if (this.dimAt && v !== WALL) {
        const k = Math.min(1, Math.max(0, (now - this.dimAt - Math.floor(i / N) * 70) / 260));
        g.fillStyle = `rgba(14,16,26,${0.68 * k})`;
        rounded(g, x + 1, y + 1, s - 2, s - 2, cs * 0.12);
        g.fill();
        if (k < 1) busy = true;
      }
    }

    if (this.guide && !this.drag && state.tray[this.guide.slot]) {
      this.drawTarget(now);
      busy = true;
    }

    if (this.drag?.target) {
      const p = state.tray[this.drag.slot];
      this.piece(p, this.drag.target.c * cs, this.drag.target.r * cs, cs, 0.5);
      if (lit.size) {
        const pulse = 0.36 + Math.sin(now / 90) * 0.12;
        g.fillStyle = `rgba(255,255,255,${pulse})`;
        for (const i of lit) {
          rounded(g, (i % N) * cs + 1, Math.floor(i / N) * cs + 1, cs - 2, cs - 2, cs * 0.12);
          g.fill();
        }
        busy = true;
      }
    }

    this.fx = this.fx.filter((f) => now < f.t + f.d);
    for (const layer of [false, true]) {
      for (const f of this.fx) if ((f.kind === 'text') === layer) this.drawFx(f, Math.max(0, (now - f.t) / f.d), now >= f.t);
    }
    busy ||= this.fx.length > 0;
    g.restore();

    const deal = Math.min(1, (now - this.dealtAt) / 300);
    if (deal < 1) busy = true;
    state.tray.forEach((p, slot) => {
      if (!p || this.drag?.slot === slot) return;
      if (this.back?.slot === slot) {
        const k = ease(Math.min(1, (now - this.back.t) / 170));
        const to = this.slotPos(slot);
        const s = cs * (1 + (TRAY - 1) * k);
        this.piece(p, this.back.x + (to.x - this.back.x) * k, this.back.y + (to.y - this.back.y) * k, s, 1);
        if (k < 1) busy = true;
        else this.back = null;
        return;
      }
      const k = Math.min(1, Math.max(0, (now - this.dealtAt - slot * 50) / 200));
      const s = cs * TRAY * (0.4 + 0.6 * ease(k));
      const at = this.slotPos(slot, s);
      this.piece(p, at.x, at.y, s, fits(state.board, p) ? 1 : 0.3);
    });

    if (this.guide && !this.drag && state.tray[this.guide.slot]) this.drawHand(now);
    if (this.drag) {
      const p = state.tray[this.drag.slot];
      const k = ease(Math.min(1, (now - this.drag.t) / 90));
      const to = this.dragPos();
      const from = this.slotPos(this.drag.slot);
      this.piece(p, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, cs * (TRAY + (1 - TRAY) * k), 1);
      if (k < 1) busy = true;
    }
    return busy;
  }

  /** Eğitim: parçanın gideceği yer nabız gibi parlar. */
  drawTarget(now) {
    const { g, cs, guide } = this;
    const pulse = this.reduced ? 0.6 : 0.5 + Math.sin(now / 260) * 0.28;
    for (const [y, x] of SHAPES[this.state.tray[guide.slot].s].cells) {
      rounded(g, (guide.c + x) * cs + 2, (guide.r + y) * cs + 2, cs - 4, cs - 4, cs * 0.12);
      g.fillStyle = `rgba(255,255,255,${pulse * 0.34})`;
      g.fill();
      g.strokeStyle = `rgba(255,236,170,${pulse + 0.2})`;
      g.lineWidth = 3;
      g.stroke();
    }
  }

  /** Eğitim: el, parçayı tepsiden hedefe taşır gibi yapar. */
  drawHand(now) {
    const { g, cs, guide } = this;
    const p = this.state.tray[guide.slot];
    const s = SHAPES[p.s];
    const k = this.reduced ? 0 : (now % 2100) / 2100;
    const go = Math.min(1, Math.max(0, (k - 0.18) / 0.5));
    const e = go * go * (3 - 2 * go);
    const from = { x: this.x0 + this.size * (guide.slot + 0.5) / 3, y: this.trayY };
    const to = { x: this.x0 + (guide.c + s.wd / 2) * cs, y: this.y0 + (guide.r + s.h / 2) * cs };
    const x = from.x + (to.x - from.x) * e;
    const y = from.y + (to.y - from.y) * e;
    const fade = k > 0.86 ? (1 - k) / 0.14 : Math.min(1, k * 9);
    const z = cs * (TRAY + (1 - TRAY) * e);
    if (e > 0) this.piece(p, x - s.wd * z / 2, y - s.h * z / 2, z, 0.75 * fade);
    const u = cs * 0.034 * (k < 0.18 || k > 0.7 ? 1.08 : 1);
    g.save();
    g.globalAlpha = this.reduced ? 1 : fade;
    g.translate(x - 3 * u, y - 2 * u);
    g.scale(u, u);
    g.fillStyle = '#fff';
    g.strokeStyle = '#1b1a2a';
    g.lineWidth = 2.4;
    g.lineJoin = 'round';
    g.fill(HAND);
    g.stroke(HAND);
    g.restore();
  }

  drawFx(f, k, begun) {
    const { g, cs, size } = this;
    if (f.kind === 'pop') {
      const s = cs * (k < 0.3 ? 1 + k * 0.7 : 1.21 * (1 - (k - 0.3) / 0.7));
      this.block(f.v, (f.c + 0.5) * cs - s / 2, (f.r + 0.5) * cs - s / 2, s);
      if (k < 0.45) {
        g.fillStyle = `rgba(255,255,255,${0.75 * (k / 0.45)})`;
        rounded(g, (f.c + 0.5) * cs - s / 2, (f.r + 0.5) * cs - s / 2, s, s, cs * 0.12);
        g.fill();
      }
      return;
    }
    if (!begun) return;
    if (f.kind === 'shard') {
      const sec = k * f.d / 1000;
      g.save();
      g.globalAlpha = Math.min(1, (1 - k) * 1.6);
      g.fillStyle = f.color;
      g.translate(f.x + f.vx * sec, f.y + f.vy * sec + cs * 11 * sec * sec);
      g.rotate(sec * f.spin);
      g.beginPath();
      g.moveTo(-f.s, -f.s * 0.6);
      g.lineTo(f.s, -f.s * 0.2);
      g.lineTo(-f.s * 0.2, f.s);
      g.fill();
      g.restore();
    } else if (f.kind === 'beam') {
      const w = cs * (1 - k) * 0.9;
      const from = (f.o + 0.5) * cs;
      const reach = ease(Math.min(1, k * 2.2));
      const a = from - from * reach - 8;
      const b = from + (size - from) * reach + 8;
      g.save();
      g.globalCompositeOperation = this.p.light ? 'source-over' : 'lighter';
      g.fillStyle = `rgba(255,246,214,${0.8 * (1 - k)})`;
      if (f.r !== undefined) g.fillRect(a, (f.r + 0.5) * cs - w / 2, b - a, w);
      else g.fillRect((f.c + 0.5) * cs - w / 2, a, w, b - a);
      g.restore();
    } else if (f.kind === 'ring') {
      g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
      g.lineWidth = cs * 0.22 * (1 - k) + 1;
      g.beginPath();
      g.arc(f.x, f.y, f.s * ease(k), 0, 7);
      g.stroke();
    } else if (f.kind === 'flash') {
      g.fillStyle = `rgba(255,250,235,${f.a * (1 - k)})`;
      g.fillRect(-this.x0, -this.y0, this.W, this.H);
    } else if (f.kind === 'fly') {
      const e = k * k;
      const s = cs * (0.75 - 0.3 * k);
      this.token(f.x + (size / 2 - f.x) * e, f.y + (-this.y0 - cs * 0.4 - f.y) * e - Math.sin(k * Math.PI) * cs * 0.4, s * 0.42);
    } else if (f.kind === 'text') {
      const pop = this.reduced ? 1 : Math.min(1, k * 7);
      const over = 1 + Math.sin(Math.min(1, k * 5) * Math.PI) * 0.18;
      g.save();
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      g.translate(f.x, f.y - k * cs * 0.8);
      const z = (0.5 + 0.5 * ease(pop)) * (this.reduced ? 1 : over) * f.big;
      g.scale(z, z);
      g.textAlign = 'center';
      g.lineJoin = 'round';
      f.lines.forEach((line, i) => {
        g.font = `800 ${Math.round(cs * (i ? 0.62 : 0.9))}px "Baloo 2", sans-serif`;
        g.lineWidth = cs * 0.2;
        g.strokeStyle = 'rgba(16,14,28,.88)';
        g.strokeText(line, 0, i * cs * 0.78);
        g.fillStyle = i ? '#fff' : '#ffd866';
        g.fillText(line, 0, i * cs * 0.78);
      });
      g.restore();
    }
  }
}
