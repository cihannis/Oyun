// Tahta + parça tepsisi: çizim, sürükle-bırak ve efektler. Oyun kuralı içermez.
import { N, colorOf, hasGem, fits } from '../core/board.js';
import { SHAPES } from '../core/pieces.js';

const TRAY = 0.52; // tepsideki parça ölçeği
const LIFT = 1.3; // parça parmağın kaç hücre üstünde dursun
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
    this.dealtAt = -1e9;
    this.shake = 0;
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
    this.sprites = this.p.colors.map((hex) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      const g = cv.getContext('2d');
      const m = px * 0.035;
      const s = px - 2 * m;
      const b = s * 0.2; // pah genişliği
      g.save();
      rounded(g, m, m, s, s, s * 0.16);
      g.clip();
      const face = (color, pts) => {
        g.fillStyle = color;
        g.beginPath();
        pts.forEach(([x, y]) => g.lineTo(m + x, m + y));
        g.fill();
      };
      g.fillStyle = hex;
      g.fillRect(0, 0, px, px);
      face(shade(hex, 0.5), [[0, 0], [s, 0], [s - b, b], [b, b]]);
      face(shade(hex, 0.22), [[0, 0], [b, b], [b, s - b], [0, s]]);
      face(shade(hex, -0.2), [[s, 0], [s, s], [s - b, s - b], [s - b, b]]);
      face(shade(hex, -0.38), [[0, s], [b, s - b], [s - b, s - b], [s, s]]);
      const grad = g.createLinearGradient(m + b, m + b, m + s - b, m + s - b);
      grad.addColorStop(0, shade(hex, 0.16));
      grad.addColorStop(1, shade(hex, -0.08));
      g.fillStyle = grad;
      g.fillRect(m + b, m + b, s - 2 * b, s - 2 * b);
      g.globalAlpha = 0.25;
      face('#fff', [[b, b], [s * 0.55, b], [b, s * 0.55]]);
      g.restore();
      return cv;
    });
  }

  block(v, x, y, size, alpha = 1) {
    const g = this.g;
    g.globalAlpha = alpha;
    g.drawImage(this.sprites[colorOf(v) - 1], x, y, size, size);
    if (hasGem(v)) {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const r = size * 0.27;
      const tri = (color, ...pts) => {
        g.fillStyle = color;
        g.beginPath();
        pts.forEach(([a, b]) => g.lineTo(cx + a * r, cy + b * r));
        g.fill();
      };
      tri('rgba(0,0,0,.28)', [0, -1.28], [1.28, 0], [0, 1.28], [-1.28, 0]);
      tri('#fff', [0, -1], [0, 0], [-1, 0]);
      tri('#c9f8ff', [0, -1], [1, 0], [0, 0]);
      tri('#9deefc', [-1, 0], [0, 0], [0, 1]);
      tri('#62cfe8', [1, 0], [0, 1], [0, 0]);
    }
    g.globalAlpha = 1;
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
    if (!this.state.tray[slot]) return;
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
  clearFx({ placed, cells }, origin, power = 1) {
    const now = performance.now();
    for (const i of cells) {
      const r = Math.floor(i / N);
      const c = i % N;
      const delay = Math.hypot(r - origin.r, c - origin.c) * 28;
      this.fx.push({ kind: 'pop', v: placed[i], r, c, t: now + delay, d: 260 });
      if (this.reduced) continue;
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.8 + Math.random() * 2) * this.cs * (1 + power * 0.15);
        this.fx.push({
          kind: 'bit', color: this.p.colors[colorOf(placed[i]) - 1], t: now + delay, d: 420 + Math.random() * 260,
          x: (c + 0.5) * this.cs, y: (r + 0.5) * this.cs, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.cs,
          s: this.cs * (0.1 + Math.random() * 0.12),
        });
      }
    }
    if (power > 1 && !this.reduced) this.shake = Math.min(8, power * 2);
    this.redraw();
  }

  text(lines, r, c) {
    const x = Math.min(this.size - this.cs * 1.8, Math.max(this.cs * 1.8, (c + 0.5) * this.cs));
    const y = Math.max(this.cs * 1.2, (r + 0.5) * this.cs);
    this.fx = this.fx.filter((f) => f.kind !== 'text'); // yazılar üst üste binmesin
    this.fx.push({ kind: 'text', lines, x, y, t: performance.now() + 60, d: 1150 });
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

    g.fillStyle = this.p.panel;
    rounded(g, -8, -8, size + 16, size + 16, 16);
    g.fill();
    g.strokeStyle = this.aiming ? this.p.accent : this.p.cell;
    g.lineWidth = this.aiming ? 3 : 2;
    g.stroke();

    const lit = new Set(this.drag?.cells);
    const popping = new Set();
    for (const f of this.fx) if (f.kind === 'pop') popping.add(f.r * N + f.c);
    for (let i = 0; i < N * N; i++) {
      const x = (i % N) * cs;
      const y = Math.floor(i / N) * cs;
      const v = state.board[i];
      if (!v) {
        g.fillStyle = this.p.cell;
        rounded(g, x + 1.5, y + 1.5, cs - 3, cs - 3, cs * 0.16);
        g.fill();
      } else if (!popping.has(i)) this.block(v, x, y, cs);
    }

    if (this.drag?.target) {
      const p = state.tray[this.drag.slot];
      this.piece(p, this.drag.target.c * cs, this.drag.target.r * cs, cs, 0.45);
      if (lit.size) {
        g.fillStyle = '#fff';
        g.globalAlpha = 0.34;
        for (const i of lit) {
          rounded(g, (i % N) * cs + 1, Math.floor(i / N) * cs + 1, cs - 2, cs - 2, cs * 0.16);
          g.fill();
        }
        g.globalAlpha = 1;
      }
    }

    this.fx = this.fx.filter((f) => now < f.t + f.d);
    for (const f of this.fx) this.drawFx(f, Math.max(0, (now - f.t) / f.d));
    busy ||= this.fx.length > 0;
    g.restore();

    const deal = Math.min(1, (now - this.dealtAt) / 260);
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
      const s = cs * TRAY * (0.4 + 0.6 * ease(Math.max(0, deal)));
      const at = this.slotPos(slot, s);
      this.piece(p, at.x, at.y, s, fits(state.board, p) ? 1 : 0.35);
    });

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

  drawFx(f, k) {
    const { g, cs } = this;
    if (f.kind === 'pop') {
      const s = cs * (k < 0.25 ? 1 + k * 0.6 : 1.15 * (1 - (k - 0.25) / 0.75));
      this.block(f.v, (f.c + 0.5) * cs - s / 2, (f.r + 0.5) * cs - s / 2, s);
    } else if (f.kind === 'bit') {
      if (!k) return;
      const sec = k * f.d / 1000;
      g.globalAlpha = 1 - k;
      g.fillStyle = f.color;
      g.save();
      g.translate(f.x + f.vx * sec, f.y + f.vy * sec + cs * 9 * sec * sec);
      g.rotate(k * 5 + f.vx);
      g.fillRect(-f.s / 2, -f.s / 2, f.s, f.s);
      g.restore();
      g.globalAlpha = 1;
    } else {
      const pop = this.reduced ? 1 : Math.min(1, k * 7);
      g.save();
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      g.translate(f.x, f.y - k * cs * 0.8);
      g.scale(0.6 + 0.4 * ease(pop), 0.6 + 0.4 * ease(pop));
      g.textAlign = 'center';
      g.lineJoin = 'round';
      f.lines.forEach((line, i) => {
        g.font = `800 ${Math.round(cs * (i ? 0.62 : 0.9))}px "Baloo 2", sans-serif`;
        g.lineWidth = cs * 0.18;
        g.strokeStyle = 'rgba(10,16,24,.75)';
        g.strokeText(line, 0, i * cs * 0.78);
        g.fillStyle = i ? '#fff' : '#ffd866';
        g.fillText(line, 0, i * cs * 0.78);
      });
      g.restore();
    }
  }
}
