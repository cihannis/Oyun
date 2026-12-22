// Ses (dosyasız, WebAudio ile üretilir) ve titreşim.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export const prefs = { sound: true, haptics: true };
let ctx = null;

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
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const PENTA = [0, 2, 4, 7, 9];
const note = (i) => 392 * 2 ** ((PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12);

const SOUNDS = {
  tap: () => tone(520, { dur: 0.07, vol: 0.08 }),
  pick: () => tone(300, { to: 420, dur: 0.07, vol: 0.08 }),
  place: () => { tone(190, { to: 110, dur: 0.12, type: 'triangle', vol: 0.3 }); },
  bad: () => tone(170, { to: 130, dur: 0.14, type: 'triangle', vol: 0.14 }),
  clear: (combo = 1, lines = 1) => {
    const base = Math.min(combo - 1, 8);
    for (let i = 0; i < 3 + lines; i++) {
      tone(note(base + i), { at: i * 0.055, dur: 0.32, vol: 0.13 });
      tone(note(base + i) * 2, { at: i * 0.055, dur: 0.18, vol: 0.04, type: 'triangle' });
    }
  },
  gem: () => { tone(1320, { dur: 0.12, vol: 0.08 }); tone(1760, { at: 0.07, dur: 0.22, vol: 0.08 }); },
  boom: () => { tone(150, { to: 45, dur: 0.35, type: 'sawtooth', vol: 0.16 }); },
  reward: () => [0, 2, 4, 5, 7].forEach((n, i) => tone(note(n), { at: i * 0.07, dur: 0.3, vol: 0.12 })),
  over: () => [4, 2, 0].forEach((n, i) => tone(note(n) / 2, { at: i * 0.16, dur: 0.4, type: 'triangle', vol: 0.2 })),
};

export function sound(name, ...args) {
  if (!prefs.sound) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') ctx.resume();
    SOUNDS[name](...args);
  } catch { /* ses yoksa oyun sürer */ }
}

export function buzz(kind = 'Light') {
  if (prefs.haptics && Capacitor.isNativePlatform()) Haptics.impact({ style: ImpactStyle[kind] }).catch(() => {});
}
