import { Sim } from './core.js';
import { View } from './view.js';
import levels from './levels.js';

const tr = (navigator.language || 'tr').toLowerCase().startsWith('tr');
const T = tr ? {
  level: 'Bölüm', dock: 'Ek yer', crane: 'Vinç', craneHint: 'Vinçle alınacak araca dokun',
  win: 'Yola çıktılar!', next: 'Sonraki bölüm', lose: 'Yükleme yerleri doldu', loseText: 'Bekleyen araçların hiçbiri öndeki kolileri alamıyor.',
  go: 'Ek yer aç, devam et', free: 'Denemede ücretsiz', retry: 'Baştan başla', done: '10 bölüm tamam!',
  doneText: 'Her bölümü kaçıncı denemede geçtin:', again: 'Yeniden oyna', full: 'Boş yer yok',
  hints: { 0: 'Araca dokun. Kendi rengindeki kolileri alıp yola çıkar.', 1: 'Önü kapalı araç çıkamaz. Önce yolunu aç.', 2: 'Yerler dolmasın! Öndeki kolilere uyan aracı seç.', 3: 'Büyük koli öne gelince açılır ve her banda bir koli bırakır. İçine bak, planını yap.' },
} : {
  level: 'Level', dock: 'Extra bay', crane: 'Crane', craneHint: 'Tap the truck to lift out',
  win: 'Delivered!', next: 'Next level', lose: 'Loading bays are full', loseText: 'None of the waiting trucks can take the front parcels.',
  go: 'Open a bay and continue', free: 'Free in this demo', retry: 'Start over', done: 'All 10 levels done!',
  doneText: 'Tries you needed per level:', again: 'Play again', full: 'No free bay',
  hints: { 0: 'Tap a truck. It takes parcels of its colour and drives off.', 1: 'A blocked truck cannot leave. Clear its way first.', 2: "Don't fill the bays! Pick trucks that match the front parcels.", 3: 'A big box opens at the front and drops one parcel on every belt. Look inside and plan.' },
};
document.documentElement.lang = tr ? 'tr' : 'en';
const $ = (s) => document.querySelector(s);

const KEY = 'kargo-deneme-1';
let saved = { level: 0, tries: [], mute: false };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* kayıtsız da çalışır */ }
if (!(saved.level >= 0 && saved.level < levels.length)) saved.level = 0;
if (!Array.isArray(saved.tries)) saved.tries = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* yok say */ } };

let audio;
function sound(name, n = 0) {
  if (saved.mute) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume();
    const tone = (f, to, at, d, type, v) => {
      const t = audio.currentTime + at;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + d);
    };
    if (name === 'go') tone(90, 170, 0, 0.25, 'triangle', 0.25);
    if (name === 'bump') tone(120, 70, 0, 0.14, 'square', 0.08);
    if (name === 'load') tone(420 * 2 ** (n * 2 / 12), 460 * 2 ** (n * 2 / 12), 0, 0.1, 'sine', 0.16);
    if (name === 'open') { tone(200, 700, 0, 0.18, 'triangle', 0.2); tone(700, 1000, 0.12, 0.15, 'sine', 0.12); }
    if (name === 'full') { tone(660, 660, 0, 0.12, 'sine', 0.15); tone(880, 880, 0.1, 0.2, 'sine', 0.15); }
    if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i * 0.1, 0.35, 'sine', 0.18));
    if (name === 'lose') [392, 330, 262].forEach((f, i) => tone(f, f, i * 0.16, 0.35, 'triangle', 0.2));
  } catch { /* ses yoksa oyun sürer */ }
}

let sim;
let used;
let aiming = false;
let run = 0;
const view = new View($('canvas'), tap, sound);

function start(count = true) {
  run++;
  aiming = false;
  used = { dock: false, crane: false };
  if (count) saved.tries[saved.level] = (saved.tries[saved.level] ?? 0) + 1;
  save();
  sim = new Sim(levels[saved.level]);
  view.load(sim);
  $('#panel').hidden = true;
  sync();
}

function sync() {
  $('#level').textContent = `${T.level} ${saved.level + 1}`;
  $('#bar i').style.width = `${sim.gone.filter(Boolean).length / sim.gone.length * 100}%`;
  $('#hint').textContent = aiming ? T.craneHint : T.hints[saved.level] ?? '';
  $('#dock').disabled = used.dock || sim.status !== 'play';
  $('#crane').disabled = used.crane || sim.status !== 'play';
  $('#crane').classList.toggle('on', aiming);
  $('#mute').setAttribute('aria-pressed', saved.mute);
}

async function tap(i) {
  if (sim.status !== 'play') return;
  const crane = aiming;
  if (!sim.canSend(i, crane)) return view.bump(i, sim.blocker(i));
  if (crane) {
    used.crane = true;
    aiming = false;
  }
  const current = run;
  const events = sim.send(i, crane);
  sync();
  const played = view.play(events, crane);
  const { status } = sim;
  if (status === 'play') return;
  await played;
  if (current !== run) return;
  if (status === 'win') win();
  else lose();
}

function panel(html, actions) {
  const el = $('#panel');
  el.innerHTML = `<section role="dialog" aria-modal="true">${html}</section>`;
  el.hidden = false;
  el.onclick = (e) => actions[e.target.closest('[data-a]')?.dataset.a]?.();
}

function win() {
  sound('win');
  view.party();
  if (saved.level === levels.length - 1) {
    const max = Math.max(...levels.map((_, i) => saved.tries[i] ?? 1));
    return panel(`<h2>${T.done}</h2><p>${T.doneText}</p><div class="tries">${levels.map((_, i) => {
      const n = saved.tries[i] ?? 1;
      return `<div><b>${n}</b><i style="height:${Math.round(8 + 72 * n / max)}px"></i><span>${i + 1}</span></div>`;
    }).join('')}</div><button class="main" data-a="again">${T.again}</button>`, {
      again: () => { saved.level = 0; saved.tries = []; start(); },
    });
  }
  panel(`<h2>${T.win}</h2><button class="main" data-a="next">${T.next}</button>`, {
    next: () => { saved.level++; start(); },
  });
}

function addDock() {
  used.dock = true;
  sim.addDock();
  view.setDocks(sim.docks.length);
  $('#panel').hidden = true;
  sync();
}

function lose() {
  sound('lose');
  sync();
  panel(`<h2>${T.lose}</h2><p>${T.loseText}</p>
    ${used.dock ? '' : `<button class="main" data-a="go">${T.go}<small>${T.free}</small></button>`}
    <button class="${used.dock ? 'main' : ''}" data-a="retry">${T.retry}</button>`, { go: addDock, retry: () => start() });
}

$('#dock span').textContent = T.dock;
$('#crane span').textContent = T.crane;
$('#retry').setAttribute('aria-label', T.retry);
$('#retry').onclick = () => start();
$('#dock').onclick = addDock;
$('#crane').onclick = () => {
  aiming = !aiming && sim.docks.includes(null);
  sync();
};
$('#mute').onclick = () => { saved.mute = !saved.mute; save(); sync(); };
document.addEventListener('contextmenu', (e) => e.preventDefault());
window.__kargo = { get sim() { return sim; }, get view() { return view; }, get levels() { return levels; }, jump(n) { saved.level = n; start(false); } };
start();
