import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-ext-600.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/latin-ext-800.css';
import './ui/style.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import config from '../monetization.json';
import { Game } from './core/game.js';
import { WALL } from './core/board.js';
import { LEVELS } from './core/levels.js';
import * as P from './core/profile.js';
import * as store from './services/storage.js';
import * as ads from './services/ads.js';
import * as iap from './services/iap.js';
import * as stats from './services/analytics.js';
import * as engage from './services/engage.js';
import { prefs, sound, buzz, hush, startAudio } from './services/feedback.js';
import { Stage } from './ui/stage.js';
import { PALETTES, applyTheme } from './ui/themes.js';
import { PICTURES, paintPicture, lit } from './ui/pictures.js';
import { icon } from './ui/icons.js';
import { t, num, lang } from './ui/i18n.js';

const native = Capacitor.isNativePlatform();
const $ = (sel, root = document) => root.querySelector(sel);
let profile;
let game = null;
let stage = null;
let level = -1; // oynanan macera bölümü, sonsuz modda -1
let screen = 'home';
let modal = null; // { el, name, onBack }
let busy = false; // reklam açıkken ikinci eylemi engeller

const save = () => store.write(profile);
const saveRun = () => {
  if (level < 0) profile.run = game.state;
  else profile.levelRun = { index: level, state: game.state };
  return save();
};
/** Resmin aydınlanmış bölüm sayısı (0..6) */
const litParts = (pic) => Math.max(0, Math.min(P.LEVELS_PER_PICTURE, P.nextLevel(profile) - pic * P.LEVELS_PER_PICTURE));

function toast(text) {
  $('.toast')?.remove();
  const el = Object.assign(document.createElement('div'), { className: 'toast', textContent: text });
  el.setAttribute('role', 'status');
  document.body.append(el);
  setTimeout(() => el.remove(), 2200);
}

// ---------- modal ----------
function openModal(name, html, { actions = {}, onBack = closeModal, title } = {}) {
  closeModal();
  const el = document.createElement('div');
  el.className = 'shade';
  const head = title
    ? `<header><h2>${title}</h2>${onBack ? `<button class="round" data-a="back" aria-label="${t('close')}">${icon.close}</button>` : ''}</header>` : '';
  el.innerHTML = `<section class="modal" role="dialog" aria-modal="true">${head}${html}</section>`;
  el.addEventListener('click', (e) => {
    if (e.target === el && onBack) return onBack();
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || busy) return;
    sound('tap');
    if (b.dataset.a === 'back') onBack();
    else actions[b.dataset.a]?.(b.dataset.v, b);
  });
  document.body.append(el);
  modal = { el, name, onBack };
  el.querySelectorAll('canvas[data-pic]').forEach((c) => paintPicture(c, PICTURES[c.dataset.pic], lit(litParts(Number(c.dataset.pic)))));
}
function closeModal() {
  modal?.el.remove();
  modal = null;
}
const scrollKeep = (fn) => {
  const top = $('.modal')?.scrollTop ?? 0;
  fn();
  $('.modal').scrollTop = top;
};

async function watchAd(place) {
  if (busy) return false;
  busy = true;
  hush(true);
  try {
    const ok = await ads.showRewarded();
    stats.log(ok ? 'ad_reward' : 'ad_reward_missing', { place });
    if (ok) profile.lastAdAt = Date.now(); // ödüllü reklamdan hemen sonra ara reklam çıkmasın
    else toast(t('adFail'));
    return ok;
  } finally { busy = false; hush(false); }
}

// ---------- ana ekran ----------
function showHome() {
  screen = 'home';
  stage = null;
  game = null;
  ads.hideBanner();
  P.ensureMissions(profile);
  P.ensureWeek(profile);
  const claimable = P.weeklyReady(profile) || profile.missions.list.some((m) => m.n >= m.goal && !m.claimed);
  const next = P.nextLevel(profile);
  const finished = next >= LEVELS.length;
  const pic = Math.min(PICTURES.length - 1, Math.floor(next / P.LEVELS_PER_PICTURE));
  const nav = (id, ic, label, dot) => `<button data-go="${id}" class="${dot ? 'dot' : ''}">${icon[ic]}${t(label)}</button>`;
  $('#app').innerHTML = `<main class="screen home">
    <div class="bar"><button class="round" data-go="settings" aria-label="${t('settings')}">${icon.gear}</button>
      <button class="wallet" data-go="shop" aria-label="${t('shop')}">${icon.gem}<span data-gems></span></button></div>
    <h1>Vitrayo</h1><p class="tag">${finished ? t('allDone', LEVELS.length) : t('tagline')}</p>
    <button class="window" data-go="collection" aria-label="${t('collection')}"><canvas></canvas></button>
    <div class="parts">${Array.from({ length: P.LEVELS_PER_PICTURE }, (_, i) => `<i class="${i < litParts(pic) ? 'on' : ''}"></i>`).join('')}</div>
    <button class="btn main big" data-go="${finished ? 'collection' : 'level'}">${finished ? t('allDoneBtn') : t('level', next + 1)}</button>
    <button class="btn" data-go="endless">${icon.infinity}${t('endless')}${profile.best ? `<small>${t('best')} ${num(profile.best)}</small>` : ''}</button>
    <nav class="nav">${nav('daily', 'gift', 'dailyNav', P.dailyStatus(profile).ready)}${nav('missions', 'target', 'missions', claimable)}
      ${nav('collection', 'window', 'collection')}${nav('themes', 'palette', 'themes')}${nav('shop', 'shop', 'shop')}</nav></main>`;
  const box = $('.window');
  const size = Math.min(box.clientWidth, box.clientHeight) - 16;
  const canvas = $('canvas', box);
  canvas.style.width = canvas.style.height = `${size}px`;
  paintPicture(canvas, PICTURES[pic], lit(litParts(pic)), size);
  syncGems();
}

const go = {
  endless: () => startGame(-1, true), level: () => startGame(P.nextLevel(profile), true),
  settings: showSettings, shop: showShop, themes: showThemes, collection: showCollection,
  missions: showMissions, daily: showDaily, home: () => showHome(),
};
const refreshHome = () => { if (screen === 'home') showHome(); };

function syncGems() {
  document.querySelectorAll('[data-gems]').forEach((el) => { el.textContent = num(profile.gems); });
}

// ---------- oyun ----------
/** İlk bölümün eğitimi: önce bir satır, sonra bir sütun el işaretiyle doldurulur. */
const GUIDE = [{ slot: 0, r: 5, c: 5 }, { slot: 1, r: 5, c: 2 }];
function setupGuide(state) {
  state.board = state.board.map(() => 0);
  [2, 4, 1, 3, 5].forEach((v, i) => { state.board[40 + i] = v; });
  [3, 1, 5, 2, 4].forEach((v, i) => { state.board[i * 8 + 2] = v; });
  state.tray = [{ s: 3, c: 4, g: -1 }, { s: 4, c: 2, g: -1 }, { s: 9, c: 3, g: -1 }];
  state.guided = true;
}
const guideNow = () => (level === 0 && game.state.guided ? GUIDE[game.state.moves] ?? null : null);

/** index -1: sonsuz mod, 0..203: macera bölümü */
function startGame(index, resume) {
  closeModal();
  screen = 'game';
  level = index;
  const saved = index < 0 ? profile.run : profile.levelRun?.index === index ? profile.levelRun.state : null;
  game = new Game(resume ? saved : null, Math.random, index < 0 ? null : P.easedLevel(profile, index, LEVELS[index]));
  const first = index === 0 && P.nextLevel(profile) === 0 && !profile.fails;
  if (first && !profile.tutorial && !game.state.moves) setupGuide(game.state);
  if (!game.state.moves) stats.log('level_start', { level: index + 1, fails: profile.fails });
  const extra = index < 0 || game.state.moves ? 0 : game.state.moveLimit - LEVELS[index].moves;
  const tool = (id) => `<button class="tool" data-tool="${id}">${icon[id]}${t(id)}<span>${icon.gem}${P.PRICES[id]}</span></button>`;
  const head = index < 0
    ? `<b data-score></b><small>${t('best')} <span data-best></span></small>`
    : `<small>${t('level', index + 1)}</small><b data-left></b><small>${t('moves')}</small>`;
  $('#app').innerHTML = `<main class="screen">
    <div class="bar"><button class="round" data-go="home" aria-label="${t('home')}">${icon.home}</button>
      <div class="scores">${head}</div>
      <button class="wallet" data-go="shop" aria-label="${t('shop')}">${icon.gem}<span data-gems></span></button></div>
    ${index < 0 ? '' : `<div class="goals">${game.state.goals.map((g, i) => `<div data-goal="${i}">${icon[GOAL_ICON[g.type]]}<b></b></div>`).join('')}</div>`}
    <div class="combo" data-combo></div>
    <div class="stage"><canvas></canvas></div>
    <div class="tools">${['undo', 'refresh', 'hammer'].map(tool).join('')}</div></main>`;
  stage = new Stage($('canvas'), {
    onPick: () => { sound('pick'); buzz(); },
    canPlace: (s, r, c) => {
      const g = guideNow();
      return g ? g.slot === s && g.r === r && g.c === c : game.canPlace(s, r, c);
    },
    preview: (...a) => game.preview(...a),
    onDrop: drop,
    onTap: hammerAt,
  });
  stage.setTheme(PALETTES[profile.theme]);
  stage.setState(game.state, true);
  syncGame();
  saveRun();
  if (!profile.removeAds) ads.showBanner();
  if (extra > 0) toast(t('eased', extra));
  if (!profile.tutorial && !guideNow()) showHow();
  else settle();
}
const GOAL_ICON = { locks: 'locks', lines: 'lines', stars: 'star', ice: 'ice', score: 'score' };

function hint() {
  const g = game.state.goals?.find((x) => x.n < x.need);
  const has = (bit) => game.state.board.some((v) => v & bit);
  if (guideNow()) return t(`guide${game.state.moves + 1}`);
  if (!g || level >= 48) return '';
  if (level >= 12 && level < 18 && has(WALL)) return t('h_wall');
  if (level >= 24 && g.type !== 'locks' && !has(32)) return '';
  return t(g.type === 'ice' && has(32) ? 'h_thick' : `h_${g.type}`);
}

function syncGame() {
  if (screen !== 'game') return;
  const s = game.state;
  if (level < 0) {
    countUp($('[data-score]'), s.score);
    $('[data-best]').textContent = num(Math.max(profile.best, s.score));
  } else {
    $('[data-left]').textContent = s.left;
    $('.scores').classList.toggle('low', s.left <= 3);
    s.goals.forEach((g, i) => {
      const el = $(`[data-goal="${i}"]`);
      const text = g.n >= g.need ? '' : num(g.need - g.n);
      const b = $('b', el);
      if (b.textContent !== text || !text) {
        b.textContent = text;
        if (g.n) el.animate?.([{ transform: 'scale(1.22)' }, { transform: 'none' }], 260);
      }
      if (g.n >= g.need && !el.classList.contains('ok')) {
        el.classList.add('ok');
        b.innerHTML = icon.check;
      } else if (g.n < g.need) el.classList.remove('ok');
    });
  }
  const combo = $('[data-combo]');
  stage.guide = guideNow();
  combo.textContent = stage.aiming ? t('hammerHint') : stage.guide ? hint() : s.combo > 1 ? `${t('combo')} x${s.combo}` : hint();
  combo.classList.toggle('hot', !stage.aiming && (s.combo > 1 || !!stage.guide));
  $('[data-tool=refresh]').disabled = $('[data-tool=hammer]').disabled = !!stage.guide;
  $('[data-tool=undo]').disabled = !game.prev || !!s.guided;
  $('[data-tool=hammer]').classList.toggle('on', stage.aiming);
  syncGems();
}

/** Skor yeni değerine hızla sayar. */
function countUp(el, to) {
  const from = Number(el.dataset.v ?? to);
  el.dataset.v = to;
  const t0 = performance.now();
  const step = (now) => {
    if (Number(el.dataset.v) !== to) return;
    const k = Math.min(1, (now - t0) / 350);
    el.textContent = num(Math.round(from + (to - from) * k));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  step(from === to ? t0 + 350 : t0);
}

function track(kind, amount) {
  if (P.progress(profile, kind, amount)) toast(t('missionDone'));
}

function drop(slot, r, c) {
  const before = game.state.board;
  const res = game.place(slot, r, c);
  if (!res) return false;
  stage.setState(game.state, game.state.tray.every(Boolean));
  stage.landFx(res.placed.map((v, i) => i).filter((i) => res.placed[i] && !before[i]));
  sound('place');
  buzz(res.lines ? 'Medium' : 'Light');
  if (res.lines) {
    const power = Math.max(res.combo - 1, res.lines);
    stage.clearFx(res, { r, c }, power);
    sound('clear', res.combo, res.lines);
    if (res.lines > 1 || res.combo > 2) buzz('Heavy');
    const word = res.clean ? t('clean') : res.pure ? t('pure')
      : res.lines > 3 ? t('mega') : res.lines === 3 ? t('triple') : res.lines === 2 ? t('double')
        : res.combo > 7 ? t('epic') : res.combo > 4 ? t('great') : res.combo > 2 ? t('good') : null;
    stage.text([`+${num(res.gained)}`, ...(word ? [word] : [])], r, c, power);
    P.ensureWeek(profile);
    const wasReady = P.weeklyReady(profile);
    profile.weekly.n += res.lines;
    if (!wasReady && P.weeklyReady(profile)) toast(t('missionDone'));
    track('lines', res.lines);
    track('combo', res.combo);
  }
  // Macerada toplananlar yıldızdır; elmas yalnızca sonsuz modda cüzdana girer.
  if (res.gems) {
    sound('gem');
    if (level < 0) {
      profile.gems += res.gems;
      track('gems', res.gems);
    }
  }
  if (res.opened.length) {
    sound('unlock');
    buzz('Heavy');
  }
  if (level < 0) track('score', game.state.score);
  if (game.state.guided && game.state.moves >= GUIDE.length) {
    game.state.guided = false;
    profile.tutorial = true;
    stats.log('tutorial_complete');
    toast(t('guide3'));
  }
  syncGame();
  saveRun();
  settle();
  return true;
}

/** Hamle sonrası: kazandı mı, bitti mi? */
function settle() {
  const status = game.status();
  if (status === 'win') winLevel();
  else if (status !== 'play') gameOver(status);
}

function useTool(id) {
  if (stage.locked) return;
  if (id === 'hammer' && stage.aiming) {
    stage.aiming = false;
    stage.redraw();
    return syncGame();
  }
  if (profile.gems < P.PRICES[id]) {
    toast(t('needGems'));
    return showShop();
  }
  stage.aiming = id === 'hammer'; // çekiç ancak isabet edince ücretlenir
  if (id === 'undo') {
    const gems = game.state.gems;
    if (!game.undo()) return syncGame();
    P.spend(profile, P.PRICES.undo);
    if (level < 0) profile.gems = Math.max(0, profile.gems - (gems - game.state.gems)); // geri alınan hamlenin elması
  } else if (id === 'refresh') {
    P.spend(profile, P.PRICES.refresh);
    game.refresh();
  }
  if (id !== 'hammer') stats.log('tool', { id, level: level + 1 });
  sound('tap');
  stage.setState(game.state, id !== 'hammer');
  syncGame();
  saveRun();
}

function hammerAt(r, c) {
  const res = game.hammer(r, c);
  if (!res) return toast(t('nothingHere'));
  P.spend(profile, P.PRICES.hammer);
  stage.aiming = false;
  stage.setState(game.state);
  stage.clearFx(res, { r, c }, 3);
  sound('boom');
  if (res.opened.length) sound('unlock');
  stats.log('tool', { id: 'hammer', level: level + 1 });
  buzz('Heavy');
  syncGame();
  saveRun();
  settle();
}

function gameOver(status) {
  stage.locked = true;
  stage.aiming = false;
  stage.dim(true);
  sound('over');
  const current = game;
  setTimeout(() => {
    if (screen !== 'game' || game !== current) return;
    if (level >= 0) showLevelFail(status);
    else if (game.state.revives > 0) finish();
    else showRevive();
  }, 1000);
}

/** Oyunu sürdürür: change() durumu değiştirir ve varsa kırılan hücreleri döndürür. */
function resumeWith(change) {
  closeModal();
  const res = change();
  stage.locked = false;
  stage.dim(false);
  stage.setState(game.state, true);
  if (res) stage.clearFx(res, { r: 4, c: 4 }, 3);
  sound('reward');
  syncGame();
  saveRun();
  settle();
}

/** Bölüm/oyun bittikten sonra başka ekrana geçiş; gerekiyorsa ara reklam gösterir. */
async function leave(next) {
  if (busy) return;
  if (P.shouldShowInterstitial(profile)) {
    busy = true;
    hush(true);
    try {
      if (await ads.showInterstitial()) {
        profile.lastAdAt = Date.now();
        profile.gamesAtLastAd = profile.games;
        save();
        stats.log('ad_interstitial', {});
      }
    } finally { busy = false; hush(false); }
  }
  closeModal();
  next();
}

function countGame() {
  profile.games++;
  track('games', 1);
}

// ---------- macera sonuçları ----------
function winLevel() {
  stage.locked = true;
  const index = level;
  const stars = game.stars();
  const pic = Math.floor(index / P.LEVELS_PER_PICTURE);
  const before = litParts(pic);
  const reward = P.winLevel(profile, index, stars);
  profile.levelRun = null;
  countGame();
  save();
  stats.log('level_end', { level: index + 1, success: 1, stars, left: game.state.left, continues: game.state.revives });
  if (reward.picture >= 0) stats.log('picture_done', { id: PICTURES[pic].id });
  const board = game.state.board;
  const current = game;
  setTimeout(() => {
    if (game !== current) return;
    const cells = board.map((v, i) => i).filter((i) => board[i] && board[i] !== WALL);
    stage.setState({ ...game.state, board: board.map((v) => (v === WALL ? v : 0)), tray: [null, null, null] });
    stage.clearFx({ placed: board, cells }, { r: 4, c: 4 }, 4);
    sound('reward');
  }, 550);
  setTimeout(() => { if (screen === 'game' && game === current) showWin(index, stars, pic, before, reward); }, 1450);
}

function showWin(index, stars, pic, before, { gems, picture }) {
  let doubled = false;
  const last = index + 1 >= LEVELS.length;
  // Pencere yeni tamamlandıysa ara reklam yerine Play puan penceresi istenir.
  const done = async (next) => {
    if (picture < 0 || busy || !P.shouldAskReview(profile)) return leave(next);
    busy = true;
    profile.reviewAt = Date.now();
    save();
    stats.log('review_asked');
    try { await engage.askReview(); } finally { busy = false; }
    closeModal();
    next();
  };
  const render = (animate) => {
    openModal('win', `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="animation-delay:${i * 0.18}s">${icon.star}</span>`).join('')}</div>
      <canvas class="reveal"></canvas>
      ${picture >= 0 ? `<p class="center"><b>${t(PICTURES[pic].id)}</b></p>` : ''}
      ${gems ? `<div class="prize">${icon.gem}<b>+${gems * (doubled ? 2 : 1)}</b></div>` : ''}
      ${gems && !doubled ? `<button class="btn" data-a="double">${icon.video}${t('rewardAd')}</button>` : ''}
      <button class="btn main" data-a="next">${last ? t('allDoneBtn') : t('next')}</button>
      <button class="btn plain" data-a="home">${t('home')}</button>`, {
      title: picture >= 0 ? t('pictureDone') : t('winTitle', index + 1), onBack: null,
      actions: {
        next: () => done(() => { if (last) { showHome(); showCollection(); } else startGame(index + 1, true); }),
        home: () => done(showHome),
        double: async () => {
          if (doubled || !(await watchAd('level_double'))) return;
          doubled = true;
          profile.gems += gems;
          sound('reward');
          save();
          syncGems();
          render(false);
        },
      },
    });
    reveal($('.reveal'), PICTURES[pic], animate ? before : litParts(pic), litParts(pic));
    if (animate) for (let i = 0; i < stars; i++) setTimeout(() => modal?.name === 'win' && sound('star', i), 150 + i * 180);
  };
  render(true);
}

/** Yeni kazanılan camlar tek tek aydınlanır. */
function reveal(canvas, picture, from, to) {
  const t0 = performance.now() + 450;
  const step = (now) => {
    if (!canvas.isConnected) return;
    paintPicture(canvas, picture, (part, i) => (part < from ? 1 : part >= to ? 0
      : Math.max(0, Math.min(1, (now - t0 - (i % 12 + Math.floor(i / 12)) * 38) / 260))));
    if (from < to && now < t0 + 1200) requestAnimationFrame(step);
  };
  step(performance.now());
}

function showLevelFail(status) {
  const goals = game.state.goals.filter((g) => g.n < g.need);
  // Aynı bölümde ikinci kez takılana, fiyatı gelmişse reklamsız paketi öner.
  const offer = profile.fails >= 1 && !profile.removeAds && iap.price('starter_pack');
  const giveUp = (next) => {
    stats.log('level_end', { level: index + 1, success: 0, reason: status, continues: game.state.revives });
    profile.fails++;
    profile.levelRun = null;
    countGame();
    save();
    leave(next);
  };
  const index = level;
  openModal('fail', `<div class="goals big">${goals.map((g) => `<div>${icon[GOAL_ICON[g.type]]}<b>${t(`g_${g.type}`, num(g.need - g.n))}</b></div>`).join('')}</div>
    ${game.state.revives ? '' : `<button class="btn main" data-a="ad">${icon.video}${t('moreAd')}</button>`}
    <button class="btn ${game.state.revives ? 'main' : ''}" data-a="gems">${icon.gem}${t('moreGems', P.PRICES.revive)}</button>
    ${offer ? `<div class="item star">${icon.gem}<div><b>${t('offer')}</b><small>${t('starter_pack_d')}</small></div><button class="act" data-a="buy">${offer}</button></div>` : ''}
    <button class="btn" data-a="retry">${t('retry')}</button>
    <button class="btn plain" data-a="home">${t('home')}</button>`, {
    title: t(status === 'moves' ? 'outOfMoves' : 'noMoves'), onBack: null,
    actions: {
      ad: async () => { if (await watchAd('level_continue')) resumeWith(() => game.extend()); },
      gems: () => (P.spend(profile, P.PRICES.revive) ? resumeWith(() => game.extend()) : needGems(() => showLevelFail(status))),
      buy: async () => { if (await iap.buy('starter_pack').catch(() => 'unavailable') === 'unavailable') toast(t('unavailable')); },
      retry: () => giveUp(() => startGame(index, false)),
      home: () => giveUp(showHome),
    },
  });
}

// ---------- sonsuz mod sonuçları ----------
function needGems(back) {
  toast(t('needGems'));
  showShop(back);
}

function showRevive() {
  const revive = () => resumeWith(() => game.revive());
  openModal('revive', `<p>${t('reviveText')}</p>
    <button class="btn main" data-a="ad">${icon.video}${t('reviveAd')}</button>
    <button class="btn" data-a="gems">${icon.gem}${t('reviveGems', P.PRICES.revive)}</button>
    <button class="btn plain" data-a="end">${t('giveUp')}</button>`, {
    title: t('noMoves'), onBack: null,
    actions: {
      ad: async () => { if (await watchAd('endless_continue')) revive(); },
      gems: () => (P.spend(profile, P.PRICES.revive) ? revive() : needGems(showRevive)),
      end: finish,
    },
  });
}

function finish() {
  const s = game.state;
  const record = s.score > profile.best;
  profile.best = Math.max(profile.best, s.score);
  profile.run = null;
  countGame();
  save();
  if (record) sound('reward');
  let doubled = false;
  const render = () => openModal('result', `<div class="final">${num(s.score)}</div>
    <div class="stats"><div><b>${s.lines}</b>${t('lines')}</div><div><b>x${s.best}</b>${t('bestCombo')}</div>
      <div><b>${s.gems * (doubled ? 2 : 1)}</b>${t('earned')}</div></div>
    ${s.gems && !doubled ? `<button class="btn" data-a="double">${icon.video}${t('doubleAd')}</button>` : ''}
    <button class="btn main" data-a="again">${t('again')}</button>
    <button class="btn plain" data-a="home">${t('home')}</button>`, {
    title: record ? t('newBest') : t('result'), onBack: null,
    actions: {
      double: async () => {
        if (doubled || !(await watchAd())) return;
        doubled = true;
        profile.gems += s.gems;
        sound('reward');
        save();
        syncGems();
        render();
      },
      again: () => leave(() => startGame(-1, false)),
      home: () => leave(showHome),
    },
  });
  render();
}

// ---------- menüler ----------
function showHow() {
  const done = () => {
    profile.tutorial = true;
    save();
    closeModal();
    if (screen === 'game' && !stage.locked) settle();
  };
  openModal('how', `<ol class="how">${[1, 2, 3, 4].map((i) => `<li>${t(`how${i}`)}</li>`).join('')}</ol>
    <button class="btn main" data-a="ok">${t('gotIt')}</button>`, { title: t('howTo'), onBack: done, actions: { ok: done } });
}

function showDaily() {
  const st = P.dailyStatus(profile);
  const days = P.DAILY_REWARDS.map((n, i) => {
    const got = i < st.index || (!st.ready && i === st.index);
    return `<div class="${got ? 'got' : i === st.index ? 'now' : ''}">${t('day', i + 1)}${icon.gem}<b>${n}</b></div>`;
  }).join('');
  openModal('daily', `<p>${t('dailyText')}</p><div class="days">${days}</div>
    <button class="btn main" data-a="claim" ${st.ready ? '' : 'disabled'}>${t(st.ready ? 'claim' : 'tomorrow')}</button>
    ${!st.ready && engage.canRemind && !profile.reminders ? `<button class="btn" data-a="remind">${icon.gift}${t('remindMe')}</button>` : ''}`, {
    title: t('daily'),
    actions: {
      claim: () => {
        if (!P.claimDaily(profile)) return;
        sound('reward');
        save();
        planReminders();
        refreshHome();
        showDaily();
      },
      remind: async () => {
        await enableReminders();
        if (modal?.name === 'daily') showDaily();
      },
    },
  });
}

function showCollection() {
  const grid = PICTURES.map((p, i) => {
    const n = litParts(i);
    return `<button data-a="open" data-v="${i}" ${n || i === 0 || litParts(i - 1) === 6 ? '' : 'disabled'}><canvas data-pic="${i}"></canvas>
      <b>${n === 6 ? t(p.id) : `${n} / 6`}</b></button>`;
  }).join('');
  openModal('collection', `<div class="gallery">${grid}</div>`, {
    title: t('collection'), actions: { open: (v) => showPicture(Number(v)) },
  });
}

function showPicture(pic) {
  const next = P.nextLevel(profile);
  const cells = Array.from({ length: P.LEVELS_PER_PICTURE }, (_, k) => {
    const i = pic * P.LEVELS_PER_PICTURE + k;
    const got = profile.levelStars[i] ?? 0;
    return `<button data-a="play" data-v="${i}" ${i > next ? 'disabled' : ''} class="${i === next ? 'now' : ''}"><b>${i + 1}</b>
      <span>${[1, 2, 3].map((k2) => `<i class="${k2 <= got ? 'on' : ''}">${icon.star}</i>`).join('')}</span></button>`;
  }).join('');
  openModal('picture', `<canvas class="reveal" data-pic="${pic}"></canvas><div class="levels">${cells}</div>`, {
    title: litParts(pic) === 6 ? t(PICTURES[pic].id) : t('lockedPic'), onBack: showCollection,
    actions: { play: (v) => startGame(Number(v), true) },
  });
}

function weeklyHtml() {
  const { n, claimed } = profile.weekly;
  const step = P.WEEKLY[claimed];
  if (!step) return `<div class="item star">${icon.lines}<div><b>${t('weekly')}</b><small>${t('weeklyDone')}</small></div></div>`;
  return `<div class="item star">${icon.lines}<div><b>${t('weekly')}</b><small>${t('weeklyText')}</small><small>${num(Math.min(n, step.need))} / ${num(step.need)}</small>
    <div class="track"><i style="width:${Math.min(100, n / step.need * 100)}%"></i></div></div>
    <button class="act" data-a="week" ${P.weeklyReady(profile) ? '' : 'disabled'}>${icon.gem}${step.reward}</button></div>`;
}

function showMissions() {
  P.ensureMissions(profile);
  P.ensureWeek(profile);
  const list = profile.missions.list.map((m, i) => {
    const done = m.n >= m.goal;
    return `<div class="item"><div><b>${t(`m_${m.id}`, num(m.goal))}</b><small>${num(m.n)} / ${num(m.goal)}</small>
      <div class="track"><i style="width:${m.n / m.goal * 100}%"></i></div></div>
      <button class="act ${m.claimed ? 'off' : ''}" data-a="claim" data-v="${i}" ${done && !m.claimed ? '' : 'disabled'}>
      ${m.claimed ? t('claimed') : `${icon.gem}${m.reward}`}</button></div>`;
  }).join('');
  openModal('missions', `${weeklyHtml()}<p>${t('missionsText')}</p>${list}`, {
    title: t('missions'),
    actions: {
      week: () => {
        if (!P.claimWeekly(profile)) return;
        sound('reward');
        save();
        refreshHome();
        showMissions();
      },
      claim: (v) => {
        if (!P.claimMission(profile, Number(v))) return;
        sound('reward');
        save();
        refreshHome();
        showMissions();
      },
    },
  });
}

function showThemes() {
  const list = P.THEMES.map(({ id, price }) => {
    const owned = profile.themes.includes(id);
    const active = profile.theme === id;
    const pal = PALETTES[id];
    return `<div class="item"><div><b>${t(id)}</b><div class="swatch">${pal.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</div></div>
      <button class="act ${active ? 'off' : ''}" data-a="pick" data-v="${id}" ${active ? 'disabled' : ''}>
      ${active ? t('inUse') : owned ? t('use') : `${icon.gem}${price}`}</button></div>`;
  }).join('');
  openModal('themes', list, {
    title: t('themes'),
    actions: {
      pick: (id) => {
        if (!profile.themes.includes(id)) {
          if (!P.spend(profile, P.THEMES.find((x) => x.id === id).price)) return toast(t('needGems'));
          profile.themes.push(id);
          sound('reward');
        }
        profile.theme = id;
        applyTheme(id);
        save();
        refreshHome();
        scrollKeep(showThemes);
      },
    },
  });
}

/** Fiyat ya da sahiplik değişince açık mağazayı, dönüş yerini koruyarak tazeler. */
function refreshShop() {
  if (modal?.name !== 'shop' || busy) return;
  const back = modal.onBack;
  scrollKeep(() => showShop(back));
}

/** back: mağaza bir sonuç ekranından açıldıysa kapanınca oraya döner. */
function showShop(back) {
  const onBack = typeof back === 'function' ? back : closeModal;
  const left = P.freeGemsLeft(profile);
  const rows = iap.products.map((p) => {
    // Reklamsız sürüm alınmışsa ikisi de anlamsız: aynı hakkı ikinci kez satma.
    const owned = p.removeAds && profile.removeAds;
    const price = iap.price(p.id);
    const desc = p.removeAds ? `<small>${t(`${p.id}_d`)}</small>` : '';
    return `<div class="item ${p.id === 'starter_pack' && !owned ? 'star' : ''}">${p.gems ? icon.gem : icon.video}<div><b>${t(p.id)}</b>${desc}</div>
      <button class="act ${owned ? 'off' : ''}" data-a="buy" data-v="${p.id}" ${owned || !price ? 'disabled' : ''}>${owned ? t('owned') : price ?? '—'}</button></div>`;
  }).join('');
  openModal('shop', `<div class="item">${icon.video}<div><b>${t('freeGems', P.AD_RULES.freeGems)}</b><small>${t('freeGems_d', left)}</small></div>
      <button class="act" data-a="free" ${left ? '' : 'disabled'}>${t('watch')}</button></div>
    ${rows}${native ? '' : `<p><small>${t('storeOffline')}</small></p>`}`, {
    title: t('shop'), onBack,
    actions: {
      free: async () => {
        if (!P.freeGemsLeft(profile) || !(await watchAd('free_gems'))) return;
        P.claimFreeGems(profile);
        sound('reward');
        save();
        syncGems();
        scrollKeep(() => showShop(back));
      },
      buy: async (id, btn) => {
        stats.log('buy_tap', { id });
        btn.disabled = true;
        const res = await iap.buy(id).catch(() => 'unavailable');
        if (res === 'unavailable') toast(t('unavailable'));
        btn.disabled = false;
      },
    },
  });
}

// ---------- hatırlatmalar ----------
const planReminders = () => engage.setReminders(P.reminderPlan(profile).map((r) => ({ ...r, title: 'Vitrayo', body: t(r.text) })));

async function enableReminders() {
  profile.reminders = await engage.askPermission();
  stats.log('reminders', { on: profile.reminders ? 1 : 0 });
  toast(t(profile.reminders ? 'remindOn' : 'remindOff'));
  save();
  planReminders();
}

function showSettings() {
  const toggle = (id) => `<div class="item"><div><b>${t(id)}</b>${id === 'stats' ? `<small>${t('stats_d')}</small>` : ''}</div>
    <button class="switch" role="switch" aria-checked="${!!profile[id]}" aria-label="${t(id)}" data-a="toggle" data-v="${id}"></button></div>`;
  openModal('settings', `${toggle('sound')}${toggle('music')}${toggle('haptics')}${engage.canRemind ? toggle('reminders') : ''}${stats.available ? toggle('stats') : ''}
    <button class="btn" data-a="how">${t('howTo')}</button>
    ${native ? `<button class="btn" data-a="restore">${t('restore')}</button><button class="btn" data-a="options">${t('privacyOptions')}</button>` : ''}
    ${config.privacyPolicyUrl ? `<button class="btn plain" data-a="privacy">${t('privacy')}</button>` : ''}`, {
    title: t('settings'),
    actions: {
      toggle: async (id, el) => {
        if (id === 'reminders' && !profile.reminders) await enableReminders();
        else profile[id] = !profile[id];
        if (id in prefs) prefs[id] = profile[id];
        startAudio();
        if (id === 'reminders') planReminders();
        if (id === 'stats') stats.setStats(profile.stats);
        el.setAttribute('aria-checked', !!profile[id]);
        save();
      },
      how: showHow,
      restore: async () => toast(t(await iap.restore().catch(() => false) ? 'restored' : 'restoreFail')),
      options: () => ads.privacyOptions().catch(() => toast(t('adFail'))),
      privacy: () => window.open(config.privacyPolicyUrl, '_blank'),
    },
  });
}

// ---------- satın alma teslimatı ----------
async function deliver(product, id, acknowledged) {
  // Onaylanmış işlem = önceki kurulumda teslim edildi: yalnızca kalıcı hakkı geri ver.
  const fresh = acknowledged
    ? (product.removeAds && (profile.removeAds = true), false)
    : P.grantPurchase(profile, product, id);
  await save();
  if (profile.removeAds) ads.hideBanner();
  syncGems();
  if (fresh) {
    sound('reward');
    toast(t('thanks'));
    if (modal?.name === 'fail') showLevelFail(game.status()); // paket alındı: teklif kalksın
  }
}

// ---------- başlangıç ----------
async function boot() {
  profile = P.loadProfile(await store.read());
  if (!PALETTES[profile.theme]) profile.theme = 'aurora';
  Object.assign(prefs, { sound: profile.sound, music: profile.music, haptics: profile.haptics });
  document.documentElement.lang = lang;
  P.ensureMissions(profile);
  applyTheme(profile.theme);
  await Promise.race([document.fonts.ready, new Promise((r) => { setTimeout(r, 800); })]);
  showHome();
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerdown', startAudio);
  document.addEventListener('visibilitychange', () => { if (!busy) hush(document.hidden); });
  planReminders(); // oyuna girince sayaç baştan başlar
  $('#app').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go],[data-tool]');
    if (!b || b.disabled || busy) return;
    if (b.dataset.tool) return useTool(b.dataset.tool);
    if (stage?.locked) return; // oyun sonu penceresi gelmek üzere
    sound('tap');
    go[b.dataset.go]();
  });
  if (native) {
    SplashScreen.hide();
    App.addListener('backButton', () => {
      if (busy) return;
      if (modal) return modal.onBack?.();
      if (screen === 'game') return stage.locked || showHome();
      App.exitApp();
    });
    iap.initIap(deliver, refreshShop)
      .catch((e) => console.warn('iap', e));
    ads.initAds().then(() => {
      // Avrupa gibi onay istenen bölgelerde istatistik kapalı başlar, oyuncu ayarlardan açabilir.
      profile.stats ??= ads.consentFree() ? true : null;
      return stats.setStats(profile.stats === true);
    });
  }
  if (import.meta.env.DEV) window.__game = { get profile() { return profile; }, get game() { return game; }, get stage() { return stage; }, settle, startGame, refreshShop, LEVELS, deliver, save };
}
boot();
