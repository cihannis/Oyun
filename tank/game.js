import { World, DT } from './core.js';
import { LEVELS, ARENAS } from './levels.js';
import { makeBot } from './bot.js';
import { View } from './view.js';
import { audio, wake, play, motor } from './sound.js';

const $ = (s) => document.querySelector(s);
const view = new View($('#stage canvas'));
const save = { open: 1, best: 0, sound: true };
try { Object.assign(save, JSON.parse(localStorage['teneke-tank'] ?? '{}')); } catch { /* kayıt yoksa baştan */ }
const store = () => { try { localStorage['teneke-tank'] = JSON.stringify(save); } catch { /* yok say */ } };
audio.on = save.sound;

let mode = 'demo'; // demo | solo | coop | duel | bot
let world = null;
let bots = [];
let level = 0;
let carry = null; // bölümler arası taşınan can, yıldız, puan
let paused = false;
let ended = 0;
let count = 0;
let fails = 0; // üst üste kaybedene ek can
const input = [{ dir: -1, fire: false }, { dir: -1, fire: false }];
const TARGET = 5;

function start(next, n = 0) {
  mode = next;
  level = n;
  const two = mode === 'coop' || mode === 'duel';
  document.body.className = `${mode} ${two ? 'two' : ''}`;
  const seed = Math.floor(Math.random() * 1e9);
  if (mode === 'duel' || mode === 'bot') world = new World({ ...ARENAS[n % ARENAS.length], duel: true, target: TARGET, seed });
  else world = new World({ ...LEVELS[n % LEVELS.length], players: mode === 'solo' ? 1 : 2, seed, help: Math.min(2, fails) });
  if (carry && (mode === 'solo' || mode === 'coop')) world.players.forEach((p, i) => { if (carry[i]) Object.assign(p, carry[i]); });
  bots = mode === 'demo' ? [makeBot(0.85), makeBot(0.75)] : mode === 'bot' ? [null, makeBot(0.5)] : [];
  input.forEach((i) => Object.assign(i, { dir: -1, fire: false }));
  paused = false;
  ended = 0;
  count = mode === 'demo' ? 0 : 1.4;
  $('#panel').hidden = mode !== 'demo';
  view.reset(world);
  resize();
  if (mode !== 'demo') {
    banner(mode === 'duel' || mode === 'bot' ? `${TARGET} vuran kazanır` : `Bölüm ${n + 1}: ${LEVELS[n].name}`);
    play('start');
  }
  hud();
}

function banner(text) {
  const b = $('#banner');
  b.textContent = text;
  b.hidden = false;
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
}

// ---------- gösterge ----------
const tin = (c) => `<svg class="mini" viewBox="0 0 24 24"><path fill="#2b2622" d="M2 5h5v17H2zM17 5h5v17h-5z"/><path fill="${c}" d="M6 7h12v13H6z"/><path fill="${c}" stroke="#2b2622" d="M10.500 1h3v9h-3z"/><circle cx="12" cy="13" r="3.600" fill="#fff" fill-opacity=".75"/></svg>`;
const COL = ['#f7b71d', '#1fa6b8'];
function hud() {
  if (mode === 'demo') return;
  const [a, b] = world.players;
  const duel = world.o.duel;
  const who = (p) => (duel ? `${tin(COL[p.player])}<b>${p.score}</b>` : `${tin(COL[p.player])}<b>${Math.max(0, p.lives)}</b>`);
  $('#left').innerHTML = who(a);
  $('#right').innerHTML = b ? who(b) : `<b>${a.score}</b>`;
  $('#mid').innerHTML = duel ? `<span>${ARENAS[level % ARENAS.length].name}</span>` : `<span class="foes" aria-label="Kalan düşman ${world.left}">${tin('#d5402f')}<b>${world.left}</b></span>`;
}

// ---------- pencereler ----------
const ICON = { play: '<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>' };
function panel(html, actions) {
  const p = $('#panel');
  p.hidden = false;
  p.innerHTML = `<section>${html}</section>`;
  p.onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    wake();
    play('tap');
    actions[b.dataset.a](b.dataset.v);
  };
}

function menu() {
  carry = null;
  fails = 0;
  if (mode !== 'demo' || !world) start('demo', Math.floor(Math.random() * 6));
  panel(`<h1>Teneke Tank</h1><p>Kupayı koru, düşman tenekeleri hurdaya çevir.</p>
    <button class="main" data-a="solo">${save.open > 1 ? `Devam et<small>Bölüm ${save.open}</small>` : 'Oyna<small>Tek kişilik, 10 bölüm</small>'}</button>
    <div class="row"><button data-a="coop">Birlikte<small>2 kişi, bir telefon</small></button>
    <button data-a="duel">Düello<small>2 kişi, bir telefon</small></button></div>
    <button data-a="bot">Bilgisayara karşı düello</button>
    ${save.open > 1 ? '<button class="plain" data-a="levels">Bölüm seç</button>' : ''}`, {
    solo: () => start('solo', save.open - 1),
    coop: () => start('coop', 0),
    duel: () => start('duel', 0),
    bot: () => start('bot', 0),
    levels,
  });
}

function levels() {
  panel(`<h2>Bölüm seç</h2><div class="grid">${LEVELS.map((l, i) => `<button data-a="go" data-v="${i}" ${i < save.open ? '' : 'disabled'}><b>${i + 1}</b><small>${l.name}</small></button>`).join('')}</div>
    <button class="plain" data-a="back">Geri</button>`, { go: (v) => start('solo', Number(v)), back: menu });
}

function pause() {
  if (mode === 'demo' || ended || paused) return;
  paused = true;
  motor(0);
  panel(`<h2>Mola</h2><button class="main" data-a="on">Devam et</button>
    <button data-a="again">Baştan başla</button>
    <button data-a="sound">${audio.on ? 'Sesi kapat' : 'Sesi aç'}</button>
    <button class="plain" data-a="menu">Ana menü</button>`, {
    on: () => { paused = false; $('#panel').hidden = true; },
    again: () => start(mode, level),
    sound: () => { audio.on = save.sound = !audio.on; store(); paused = false; pause(); },
    menu,
  });
}

function finish() {
  motor(0);
  const again = () => start(mode, level);
  if (world.o.duel) {
    const w = Number(world.status[1]);
    const you = mode === 'bot';
    play(you && w ? 'cup' : 'win');
    return panel(`<h2 style="color:${w ? '#0d7f90' : '#b9770a'}">${you ? (w ? 'Bilgisayar kazandı' : 'Kazandın!') : w ? 'Turkuaz kazandı!' : 'Sarı kazandı!'}</h2>
      <p class="score">${world.players[0].score} : ${world.players[1].score}</p>
      <button class="main" data-a="again">Rövanş</button><button data-a="next">Başka saha: ${ARENAS[(level + 1) % ARENAS.length].name}</button>
      <button class="plain" data-a="menu">Ana menü</button>`, { again, next: () => start(mode, level + 1), menu });
  }
  const score = world.players.reduce((s, p) => s + p.score, 0);
  const record = score > save.best;
  save.best = Math.max(save.best, score);
  if (world.status === 'win') {
    play('win');
    fails = 0;
    const last = level + 1 >= LEVELS.length;
    if (mode === 'solo') save.open = Math.max(save.open, Math.min(LEVELS.length, level + 2));
    carry = world.players.map((p) => ({ lives: Math.max(3, p.lives), stars: p.stars, score: p.score }));
    store();
    return panel(`<h2>${last ? 'Bütün bölümler bitti!' : `${LEVELS[level].name} temizlendi!`}</h2><p class="score">${score}</p>${record ? '<p>Yeni rekor</p>' : `<p>Rekor ${save.best}</p>`}
      ${last ? '' : `<button class="main" data-a="next">Sonraki: ${LEVELS[level + 1].name}</button>`}<button class="${last ? 'main' : 'plain'}" data-a="menu">Ana menü</button>`, { next: () => start(mode, level + 1), menu });
  }
  store();
  const cup = world.players.some((p) => p.lives > 0);
  carry = null;
  fails++;
  panel(`<h2>${cup ? 'Kupa kırıldı!' : 'Tankların bitti'}</h2><p class="score">${score}</p><p>${cup ? 'Düşman mermisi kupaya değince oyun biter. Önündeki tuğlaları koru.' : `Kalan düşman: ${world.left}`}</p>
    <button class="main" data-a="again">Yeniden dene</button><button class="plain" data-a="menu">Ana menü</button>`, { again, menu });
}

// ---------- kumandalar ----------
['.near', '.far'].map($).forEach((pad, i) => {
  const flip = i ? -1 : 1; // karşıdaki oyuncunun kumandası ters durur
  const zone = pad.querySelector('.stick');
  const base = zone.querySelector('i');
  const knob = zone.querySelector('b');
  let id = null;
  let ox = 0;
  let oy = 0;
  const show = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
  const move = (e) => {
    let dx = (e.clientX - ox) * flip;
    let dy = (e.clientY - oy) * flip;
    const far = Math.hypot(dx, dy);
    if (far > 46) { // parmak uzaklaşırsa kol peşinden gelir
      ox += (dx - dx / far * 46) * flip;
      oy += (dy - dy / far * 46) * flip;
      dx = dx / far * 46;
      dy = dy / far * 46;
    }
    if (far > 9) {
      const now = input[i].dir;
      const bias = now < 0 ? 1 : now % 2 ? 1.2 : 1 / 1.2; // eksen değişimi titremesin
      input[i].dir = Math.abs(dx) * bias > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    }
    show(dx, dy);
  };
  zone.addEventListener('pointerdown', (e) => {
    wake();
    if (id !== null) return;
    id = e.pointerId;
    zone.setPointerCapture(id);
    const r = zone.getBoundingClientRect();
    ox = e.clientX;
    oy = e.clientY;
    const lx = flip > 0 ? ox - r.left : r.right - ox;
    const ly = flip > 0 ? oy - r.top : r.bottom - oy;
    base.style.left = `${Math.min(r.width - 58, Math.max(58, lx))}px`;
    base.style.top = `${Math.min(r.height - 58, Math.max(58, ly))}px`;
    zone.classList.add('on');
  });
  zone.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
  const stop = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    input[i].dir = -1;
    base.style.left = base.style.top = '';
    zone.classList.remove('on');
    show(0, 0);
  };
  zone.addEventListener('pointerup', stop);
  zone.addEventListener('pointercancel', stop);
  const fire = pad.querySelector('.fire');
  const press = (on) => (e) => {
    if (on) { wake(); fire.setPointerCapture(e.pointerId); input[i].tap = true; }
    input[i].fire = on;
    fire.classList.toggle('on', on);
  };
  fire.addEventListener('pointerdown', press(true));
  fire.addEventListener('pointerup', press(false));
  fire.addEventListener('pointercancel', press(false));
});

// Bilgisayarda dokunmatik kol yerine tuş ipucu; ekrana dokunulursa kollar geri gelir
const useKeys = (on) => { $('main').classList.toggle('keys', on); };
useKeys(matchMedia('(hover: hover) and (pointer: fine)').matches);
addEventListener('pointerdown', (e) => e.pointerType === 'touch' && useKeys(false), true);

const held = new Set();
const KEYS = [
  { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, Enter: 'f', ControlRight: 'f' },
  { KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3, Space: 'f' },
];
function keys() {
  KEYS.forEach((map, k) => {
    const i = document.body.classList.contains('two') ? k : 0;
    let any = false;
    for (const c of held) {
      if (map[c] === undefined) continue;
      any = true;
      if (map[c] === 'f') input[i].fire = input[i].tap = true;
      else input[i].dir = map[c];
    }
    if (any) input[i].keyed = true;
  });
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') return paused ? $('#panel [data-a=on]')?.click() : pause();
  if (!KEYS.some((m) => e.code in m) || !$('#panel').hidden) return;
  e.preventDefault();
  wake();
  held.delete(e.code);
  held.add(e.code); // en son basılan yön geçerli
});
addEventListener('keyup', (e) => {
  if (!held.delete(e.code)) return;
  input.forEach((i) => { if (i.keyed) Object.assign(i, { dir: -1, fire: false, keyed: false }); });
});
$('#pause').addEventListener('click', () => { wake(); pause(); });
document.addEventListener('visibilitychange', () => document.hidden && pause());
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- döngü ----------
const LOUD = { shot: 1, brick: 1, ping: 1, clash: 1, dent: 1, boom: 1, cup: 1, gift: 1, take: 1 };
function resize() {
  const s = $('#stage');
  view.layout(s.clientWidth, s.clientHeight);
}
const ro = new ResizeObserver(resize);
ro.observe($('#stage'));

let last = performance.now();
let acc = 0;
function tick(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); // ilk karede zaman geriye düşebilir
  last = now;
  if (!paused) {
    if (count > 0) count -= dt;
    else acc += dt;
    while (acc >= DT) {
      acc -= DT;
      keys();
      const feed = world.players.map((p, i) => bots[i]?.(world, p) ?? { dir: input[i].dir, fire: input[i].fire || input[i].tap });
      input.forEach((i) => { i.tap = false; });
      world.step(feed);
    }
    for (const e of world.events.splice(0)) {
      view.react(e);
      if (mode !== 'demo' && LOUD[e.type]) play(e.type === 'shot' && e.player === undefined ? 'foeShot' : e.type);
      if (mode !== 'demo' && e.tank?.kind === 'p' && e.type === 'boom') navigator.vibrate?.(60);
      hud();
    }
    if (mode !== 'demo' && world.status === 'play') motor(world.players.some((p) => p.on && p.moving) ? 1 : 0.35);
    if (world.status !== 'play' && !ended) {
      ended = now;
      motor(0);
    }
    if (ended && now - ended > (mode === 'demo' ? 1500 : 1300)) {
      ended = Infinity;
      if (mode === 'demo') { start('demo', (level + 1) % 8); menu(); } else finish();
    }
  }
  view.draw(now, paused ? 0 : dt);
  requestAnimationFrame(tick);
}
const back = window.claude?.hot?.data; // sayfa yenilenirse aynı bölümden devam
if (back?.mode && back.mode !== 'demo') start(back.mode, back.level);
else menu();
window.claude?.hot?.snapshot?.(() => ({ mode, level }));
document.fonts?.ready.then(resize);
requestAnimationFrame(tick);
window.__tank = { get world() { return world; }, get mode() { return mode; }, get input() { return input; }, start, view, save };
