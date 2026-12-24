// Dosyasız sesler (WebAudio).
let ctx = null;
let out = null;
let engine = null;
export const audio = { on: true };

export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = 0.8;
      out.connect(comp).connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* sessiz oyna */ }
}

function tone(f, { to = f, d = 0.12, v = 0.15, type = 'square', at = 0 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + d + 0.02);
}
let noiseBuf = null;
function noise({ d = 0.2, v = 0.3, f = 1200, to = f, type = 'lowpass', at = 0 } = {}) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const a = noiseBuf.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource();
  const q = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noiseBuf;
  q.type = type;
  q.frequency.setValueAtTime(f, t);
  q.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(q).connect(g).connect(out);
  s.start(t, Math.random() * 0.5, d + 0.05);
}
const tune = (notes, step = 0.11, v = 0.12) => notes.forEach((n, i) => n && tone(262 * 2 ** (n / 12), { at: i * step, d: step * 1.5, v, type: 'triangle' }));

const S = {
  shot: () => { tone(420, { to: 110, d: 0.11, v: 0.14 }); noise({ d: 0.07, v: 0.16, f: 2600 }); },
  foeShot: () => tone(260, { to: 90, d: 0.09, v: 0.05 }),
  brick: () => { noise({ d: 0.13, v: 0.26, f: 1500, to: 400 }); tone(150, { to: 70, d: 0.08, v: 0.1, type: 'triangle' }); },
  ping: () => { tone(1900, { to: 1500, d: 0.1, v: 0.06, type: 'triangle' }); tone(2850, { d: 0.06, v: 0.03, type: 'sine' }); },
  clash: () => { tone(1300, { to: 2400, d: 0.08, v: 0.08, type: 'triangle' }); noise({ d: 0.08, v: 0.14, f: 5000 }); },
  dent: () => { tone(620, { to: 380, d: 0.14, v: 0.13, type: 'triangle' }); tone(930, { d: 0.1, v: 0.05, type: 'triangle' }); },
  boom: () => { noise({ d: 0.42, v: 0.5, f: 1400, to: 120 }); tone(120, { to: 38, d: 0.36, v: 0.34, type: 'triangle' }); [0, 1, 2].forEach((i) => tone(700 + Math.random() * 900, { at: 0.12 + i * 0.09, d: 0.07, v: 0.05, type: 'triangle' })); },
  chest: () => { S.boom(); tune([12, 11, 9, 7, 4, 0], 0.15, 0.13); },
  gift: () => tune([12, 16, 19], 0.06, 0.08),
  take: () => tune([7, 12, 16, 19, 24], 0.055, 0.12),
  coin: () => { tone(1568, { at: 0.16, d: 0.07, v: 0.07, type: 'triangle' }); tone(2093, { at: 0.23, d: 0.2, v: 0.07, type: 'triangle' }); },
  start: () => { // gemi çanı, ardından denizci ezgisi
    for (const at of [0, 0.24]) { tone(1046, { at, d: 0.7, v: 0.1, type: 'sine' }); tone(2512, { at, d: 0.4, v: 0.04, type: 'sine' }); }
    [[7, 0.6], [12, 0.75], [12, 0.9], [14, 1], [16, 1.1], [12, 1.25], [19, 1.4]].forEach(([n, at]) => tone(262 * 2 ** (n / 12), { at, d: 0.16, v: 0.1, type: 'triangle' }));
  },
  win: () => tune([12, 16, 19, 0, 16, 19, 24, 0, 24], 0.12, 0.13),
  tap: () => tone(520, { to: 640, d: 0.05, v: 0.08, type: 'triangle' }),
};
export function play(name) {
  if (!audio.on || !ctx || ctx.state !== 'running') return;
  S[name]?.();
}

/** Tekne motoru pıtırtısı: hareket ederken hızlanır. */
export function motor(level) {
  if (!ctx || ctx.state !== 'running') return;
  if (!engine) {
    const o = ctx.createOscillator();
    const m = ctx.createOscillator();
    const mg = ctx.createGain();
    const q = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    m.type = 'square';
    mg.gain.value = 16;
    q.type = 'lowpass';
    q.frequency.value = 380;
    g.gain.value = 0;
    m.connect(mg).connect(o.frequency);
    o.connect(q).connect(g).connect(out);
    o.start();
    m.start();
    engine = { o, m, g };
  }
  const t = ctx.currentTime;
  const on = audio.on ? level : 0;
  engine.g.gain.setTargetAtTime(on * 0.05, t, 0.06);
  engine.o.frequency.setTargetAtTime(level > 0.5 ? 74 : 52, t, 0.08);
  engine.m.frequency.setTargetAtTime(level > 0.5 ? 27 : 13, t, 0.08);
}
