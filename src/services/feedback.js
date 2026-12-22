// Ses (dosyasız, WebAudio ile üretilir) ve titreşim.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export const prefs = { sound: true, haptics: true };
let ctx = null;
let out = null; // hafif yankılı ana çıkış

function setup() {
  ctx = new AudioContext();
  const comp = ctx.createDynamicsCompressor();
  const echo = ctx.createDelay(0.5);
  const back = ctx.createGain();
  echo.delayTime.value = 0.17;
  back.gain.value = 0.24;
  out = ctx.createGain();
  out.connect(comp).connect(ctx.destination);
  out.connect(back).connect(echo).connect(comp);
}

/** Cam kırılması: tiz süzgeçli gürültü ve çınlayan ince parçalar */
function glass(vol, at = 0) {
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = buf;
  filter.type = 'highpass';
  filter.frequency.value = 3200;
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(out);
  src.start(t);
  for (let i = 0; i < 4; i++) tone(2300 + Math.random() * 3200, { at: at + i * 0.028, dur: 0.16, vol: vol * 0.28 });
}

function tone(freq, { at = 0, dur = 0.16, type = 'sine', vol = 0.16, to = freq } = {}) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const PENTA = [0, 2, 4, 7, 9];
const note = (i) => 392 * 2 ** ((PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12);

const SOUNDS = {
  tap: () => tone(520, { dur: 0.07, vol: 0.08 }),
  pick: () => tone(300, { to: 420, dur: 0.07, vol: 0.08 }),
  place: () => { tone(210, { to: 120, dur: 0.11, type: 'triangle', vol: 0.32 }); tone(1500, { dur: 0.05, vol: 0.04 }); },
  bad: () => tone(170, { to: 130, dur: 0.14, type: 'triangle', vol: 0.14 }),
  clear: (combo = 1, lines = 1) => {
    const base = Math.min(combo - 1, 8);
    glass(Math.min(0.32, 0.14 + lines * 0.05), 0.05);
    tone(110, { to: 52, dur: 0.28, vol: 0.2 + Math.min(combo, 6) * 0.02 });
    for (let i = 0; i < 3 + lines; i++) {
      tone(note(base + i), { at: i * 0.055, dur: 0.32, vol: 0.13 });
      tone(note(base + i) * 2, { at: i * 0.055, dur: 0.18, vol: 0.04, type: 'triangle' });
    }
  },
  gem: () => { tone(1320, { dur: 0.12, vol: 0.08 }); tone(1760, { at: 0.07, dur: 0.22, vol: 0.08 }); },
  boom: () => { glass(0.34); tone(150, { to: 45, dur: 0.35, type: 'sawtooth', vol: 0.16 }); },
  reward: () => [0, 2, 4, 5, 7].forEach((n, i) => tone(note(n), { at: i * 0.07, dur: 0.3, vol: 0.12 })),
  crack: () => glass(0.12),
  star: (i = 0) => { tone(note(4 + i * 2), { dur: 0.35, vol: 0.16 }); glass(0.05); },
  over: () => [4, 2, 0].forEach((n, i) => tone(note(n) / 2, { at: i * 0.16, dur: 0.4, type: 'triangle', vol: 0.2 })),
};

export function sound(name, ...args) {
  if (!prefs.sound) return;
  try {
    if (!ctx) setup();
    if (ctx.state !== 'running') ctx.resume();
    SOUNDS[name](...args);
  } catch { /* ses yoksa oyun sürer */ }
}

export function buzz(kind = 'Light') {
  if (prefs.haptics && Capacitor.isNativePlatform()) Haptics.impact({ style: ImpactStyle[kind] }).catch(() => {});
}
