// Ses (dosyasız, WebAudio ile üretilir) ve titreşim.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export const prefs = { sound: true, music: true, haptics: true };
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
  unlock: () => { tone(900, { to: 1500, dur: 0.12, type: 'triangle', vol: 0.16, at: 0.2 }); tone(note(7), { at: 0.32, dur: 0.4, vol: 0.14 }); },
  over: () => [4, 2, 0].forEach((n, i) => tone(note(n) / 2, { at: i * 0.16, dur: 0.4, type: 'triangle', vol: 0.2 })),
};

// ---------- müzik: müzik kutusu gibi, dosyasız ve hep biraz farklı ----------
const CHORDS = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]]; // Do, La minör, Fa, Sol
export const BAR = 3.6; // bir akorun süresi (sn)
/** Bir ölçüyü t anına yazar. rnd sabit verilirse aynı sonuç çıkar. */
export function writeBar(c, dest, bar, t, rnd = Math.random) {
  const chord = CHORDS[bar % 4];
  const voice = (semi, at, dur, vol, type = 'sine') => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.value = 261.63 * 2 ** (semi / 12);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + Math.min(0.9, dur * 0.3) * (dur > 2 ? 1 : 0.03));
    gain.gain.linearRampToValueAtTime(0, at + dur);
    osc.connect(gain).connect(dest);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  };
  chord.forEach((n) => voice(n - 12, t, BAR * 1.25, 0.022, 'triangle'));
  voice(chord[0] - 24, t, BAR * 1.1, 0.05);
  for (let i = 0; i < 8; i++) {
    if (i && rnd() < 0.42) continue;
    const n = chord[Math.floor(rnd() * 4)] + (rnd() < 0.5 ? 12 : 24);
    voice(n, t + i * BAR / 8, 1.3, 0.034);
    voice(n + 12, t + i * BAR / 8, 0.5, 0.008);
  }
}

let music = null; // { gain, bar, next, timer }
let quiet = false; // reklam ya da arka plan
function syncMusic() {
  if (!ctx) return;
  if (prefs.music && !quiet && !music) {
    const gain = ctx.createGain();
    gain.connect(out);
    music = { gain, bar: 0, next: ctx.currentTime + 0.1 };
    const pump = () => {
      while (music.next < ctx.currentTime + 1.5) {
        writeBar(ctx, music.gain, music.bar++, Math.max(music.next, ctx.currentTime));
        music.next = Math.max(music.next, ctx.currentTime) + BAR;
      }
    };
    pump();
    music.timer = setInterval(pump, 700);
  } else if (music && (!prefs.music || quiet)) {
    const old = music;
    music = null;
    clearInterval(old.timer);
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => old.gain.disconnect(), 700);
  }
}
/** İlk dokunuşta ve ayar değişince çağrılır (tarayıcı kuralı: ses dokunuşla başlar). */
export function startAudio() {
  if (!prefs.music && !prefs.sound) return syncMusic();
  try {
    if (!ctx) setup();
    if (!quiet && ctx.state !== 'running') ctx.resume();
    syncMusic();
  } catch { /* ses yoksa oyun sürer */ }
}
/** Reklam açıkken ya da oyun arka plandayken bütün sesler susar. */
export function hush(on) {
  quiet = on;
  if (!ctx) return;
  if (on) {
    syncMusic();
    setTimeout(() => quiet && ctx.suspend(), 400);
  } else {
    ctx.resume();
    syncMusic();
  }
}

export function sound(name, ...args) {
  if (!prefs.sound || quiet) return;
  try {
    if (!ctx) setup();
    if (ctx.state !== 'running') ctx.resume();
    SOUNDS[name](...args);
  } catch { /* ses yoksa oyun sürer */ }
}

export function buzz(kind = 'Light') {
  if (prefs.haptics && Capacitor.isNativePlatform()) Haptics.impact({ style: ImpactStyle[kind] }).catch(() => {});
}
