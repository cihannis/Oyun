import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-ext-600.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/latin-ext-800.css';
import './ui/style.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import config from '../monetization.json';
import logo from './ui/logo.svg?raw';
import { Game } from './core/game.js';
import * as P from './core/profile.js';
import * as store from './services/storage.js';
import * as ads from './services/ads.js';
import * as iap from './services/iap.js';
import { prefs, sound, buzz } from './services/feedback.js';
import { Stage } from './ui/stage.js';
import { PALETTES, applyTheme } from './ui/themes.js';
import { icon } from './ui/icons.js';
import { t, num, lang } from './ui/i18n.js';

const native = Capacitor.isNativePlatform();
const $ = (sel, root = document) => root.querySelector(sel);
let profile;
let game = null;
let stage = null;
let screen = 'home';
let modal = null; // { el, name, onBack }
let busy = false; // reklam açıkken ikinci eylemi engeller

const save = () => store.write(profile);
const saveRun = () => { profile.run = game ? game.state : null; return save(); };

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

async function watchAd() {
  if (busy) return false;
  busy = true;
  try {
    const ok = await ads.showRewarded();
    if (ok) profile.lastAdAt = Date.now(); // ödüllü reklamdan hemen sonra ara reklam çıkmasın
    else toast(t('adFail'));
    return ok;
  } finally { busy = false; }
}

// ---------- ana ekran ----------
function showHome() {
  screen = 'home';
  stage = null;
  ads.hideBanner();
  P.ensureMissions(profile);
  const claimable = profile.missions.list.some((m) => m.n >= m.goal && !m.claimed);
  $('#app').innerHTML = `<main class="screen home">
    <div class="bar"><button class="round" data-go="settings" aria-label="${t('settings')}">${icon.gear}</button>
      <button class="wallet" data-go="shop" aria-label="${t('shop')}">${icon.gem}<span data-gems></span></button></div>
    <div class="hero">${logo.replace('<svg', '<svg class="logo" aria-hidden="true"')}
      <h1>Lumablok</h1><p>${t('tagline')}</p>
      ${profile.best ? `<div class="record">${t('best')}: ${num(profile.best)}</div>` : ''}</div>
    <button class="btn main big" data-go="play">${t(profile.run ? 'resume' : 'play')}</button>
    <nav class="nav">
      <button data-go="daily" class="${P.dailyStatus(profile).ready ? 'dot' : ''}">${icon.gift}${t('daily')}</button>
      <button data-go="missions" class="${claimable ? 'dot' : ''}">${icon.target}${t('missions')}</button>
      <button data-go="themes">${icon.palette}${t('themes')}</button>
      <button data-go="shop">${icon.shop}${t('shop')}</button>
    </nav></main>`;
  syncGems();
}

const go = {
  play: () => startGame(true), settings: showSettings, shop: showShop, themes: showThemes,
  missions: showMissions, daily: showDaily, home: () => showHome(),
};
const refreshHome = () => { if (screen === 'home') showHome(); };

function syncGems() {
  document.querySelectorAll('[data-gems]').forEach((el) => { el.textContent = num(profile.gems); });
}

// ---------- oyun ----------
function startGame(resume) {
  closeModal();
  screen = 'game';
  game = new Game(resume ? profile.run : null);
  const tool = (id) => `<button class="tool" data-tool="${id}">${icon[id]}${t(id)}<span>${icon.gem}${P.PRICES[id]}</span></button>`;
  $('#app').innerHTML = `<main class="screen">
    <div class="bar"><button class="round" data-go="home" aria-label="${t('home')}">${icon.home}</button>
      <div class="scores"><b data-score></b><small>${t('best')} <span data-best></span></small></div>
      <button class="wallet" data-go="shop" aria-label="${t('shop')}">${icon.gem}<span data-gems></span></button></div>
    <div class="combo" data-combo></div>
    <div class="stage"><canvas></canvas></div>
    <div class="tools">${['undo', 'refresh', 'hammer'].map(tool).join('')}</div></main>`;
  stage = new Stage($('canvas'), {
    onPick: () => { sound('pick'); buzz(); },
    canPlace: (...a) => game.canPlace(...a),
    preview: (...a) => game.preview(...a),
    onDrop: drop,
    onTap: hammerAt,
  });
  stage.setTheme(PALETTES[profile.theme]);
  stage.setState(game.state, true);
  syncGame();
  saveRun();
  if (!profile.removeAds) ads.showBanner();
  if (!profile.tutorial) showHow();
  else if (game.isOver()) gameOver();
}

function syncGame() {
  if (screen !== 'game') return;
  const s = game.state;
  $('[data-score]').textContent = num(s.score);
  $('[data-best]').textContent = num(Math.max(profile.best, s.score));
  $('[data-combo]').textContent = stage.aiming ? t('hammerHint') : s.combo > 1 ? `${t('combo')} x${s.combo}` : '';
  $('[data-tool=undo]').disabled = !game.prev;
  $('[data-tool=hammer]').classList.toggle('on', stage.aiming);
  syncGems();
}

function track(kind, amount) {
  if (P.progress(profile, kind, amount)) toast(t('missionDone'));
}

function drop(slot, r, c) {
  const res = game.place(slot, r, c);
  if (!res) return false;
  stage.setState(game.state, game.state.tray.every(Boolean));
  sound('place');
  buzz(res.lines ? 'Medium' : 'Light');
  if (res.lines) {
    stage.clearFx(res, { r, c }, Math.max(res.combo - 1, res.lines));
    sound('clear', res.combo, res.lines);
    if (res.lines > 1 || res.combo > 2) buzz('Heavy');
    const word = res.clean ? t('clean') : res.pure ? t('pure')
      : res.lines > 3 ? t('mega') : res.lines === 3 ? t('triple') : res.lines === 2 ? t('double')
        : res.combo > 1 ? `${t('combo')} x${res.combo}` : null;
    stage.text([`+${num(res.gained)}`, ...(word ? [word] : [])], r, c);
    track('lines', res.lines);
    track('combo', res.combo);
  }
  if (res.gems) {
    profile.gems += res.gems;
    sound('gem');
    track('gems', res.gems);
  }
  track('score', game.state.score);
  syncGame();
  saveRun();
  if (res.over) gameOver();
  return true;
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
    profile.gems = Math.max(0, profile.gems - (gems - game.state.gems)); // geri alınan hamlenin elması
  } else if (id === 'refresh') {
    P.spend(profile, P.PRICES.refresh);
    game.refresh();
  }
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
  buzz('Heavy');
  syncGame();
  saveRun();
}

function gameOver() {
  stage.locked = true;
  stage.aiming = false;
  sound('over');
  const current = game;
  setTimeout(() => {
    if (screen !== 'game' || game !== current) return;
    if (game.state.revives > 0) finish();
    else showRevive();
  }, 900);
}

function showRevive() {
  const revive = () => {
    closeModal();
    const res = game.revive();
    stage.locked = false;
    stage.setState(game.state, true);
    stage.clearFx(res, { r: 4, c: 4 }, 3);
    sound('reward');
    syncGame();
    saveRun();
  };
  openModal('revive', `<p>${t('reviveText')}</p>
    <button class="btn main" data-a="ad">${icon.video}${t('reviveAd')}</button>
    <button class="btn" data-a="gems" ${profile.gems < P.PRICES.revive ? 'disabled' : ''}>${icon.gem}${t('reviveGems', P.PRICES.revive)}</button>
    <button class="btn plain" data-a="end">${t('giveUp')}</button>`, {
    title: t('noMoves'), onBack: null,
    actions: {
      ad: async () => { if (await watchAd()) revive(); },
      gems: () => { if (P.spend(profile, P.PRICES.revive)) revive(); },
      end: finish,
    },
  });
}

function finish() {
  const s = game.state;
  const record = s.score > profile.best;
  profile.best = Math.max(profile.best, s.score);
  profile.games++;
  profile.run = null;
  track('games', 1);
  save();
  if (record) sound('reward');
  let doubled = false;
  const leave = async (next) => {
    if (busy) return;
    if (P.shouldShowInterstitial(profile)) {
      busy = true;
      try {
        if (await ads.showInterstitial()) {
          profile.lastAdAt = Date.now();
          profile.gamesAtLastAd = profile.games;
          save();
        }
      } finally { busy = false; }
    }
    closeModal();
    next();
  };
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
      again: () => leave(() => startGame(false)),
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
    if (game?.isOver() && screen === 'game') gameOver();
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
    <button class="btn main" data-a="claim" ${st.ready ? '' : 'disabled'}>${t(st.ready ? 'claim' : 'tomorrow')}</button>`, {
    title: t('daily'),
    actions: {
      claim: () => {
        if (!P.claimDaily(profile)) return;
        sound('reward');
        save();
        refreshHome();
        showDaily();
      },
    },
  });
}

function showMissions() {
  P.ensureMissions(profile);
  const list = profile.missions.list.map((m, i) => {
    const done = m.n >= m.goal;
    return `<div class="item"><div><b>${t(`m_${m.id}`, num(m.goal))}</b><small>${num(m.n)} / ${num(m.goal)}</small>
      <div class="track"><i style="width:${m.n / m.goal * 100}%"></i></div></div>
      <button class="act ${m.claimed ? 'off' : ''}" data-a="claim" data-v="${i}" ${done && !m.claimed ? '' : 'disabled'}>
      ${m.claimed ? t('claimed') : `${icon.gem}${m.reward}`}</button></div>`;
  }).join('');
  openModal('missions', `<p>${t('missionsText')}</p>${list}`, {
    title: t('missions'),
    actions: {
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

function showShop() {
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
    title: t('shop'),
    actions: {
      free: async () => {
        if (!P.freeGemsLeft(profile) || !(await watchAd())) return;
        P.claimFreeGems(profile);
        sound('reward');
        save();
        syncGems();
        scrollKeep(showShop);
      },
      buy: async (id, btn) => {
        btn.disabled = true;
        const res = await iap.buy(id).catch(() => 'unavailable');
        if (res === 'unavailable') toast(t('unavailable'));
        btn.disabled = false;
      },
    },
  });
}

function showSettings() {
  const toggle = (id) => `<div class="item"><div><b>${t(id)}</b></div>
    <button class="switch" role="switch" aria-checked="${profile[id]}" aria-label="${t(id)}" data-a="toggle" data-v="${id}"></button></div>`;
  openModal('settings', `${toggle('sound')}${toggle('haptics')}
    <button class="btn" data-a="how">${t('howTo')}</button>
    ${native ? `<button class="btn" data-a="restore">${t('restore')}</button><button class="btn" data-a="options">${t('privacyOptions')}</button>` : ''}
    ${config.privacyPolicyUrl ? `<button class="btn plain" data-a="privacy">${t('privacy')}</button>` : ''}`, {
    title: t('settings'),
    actions: {
      toggle: (id, el) => {
        profile[id] = prefs[id] = !profile[id];
        el.setAttribute('aria-checked', profile[id]);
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
  }
}

// ---------- başlangıç ----------
async function boot() {
  profile = P.loadProfile(await store.read());
  if (!PALETTES[profile.theme]) profile.theme = 'aurora';
  Object.assign(prefs, { sound: profile.sound, haptics: profile.haptics });
  document.documentElement.lang = lang;
  P.ensureMissions(profile);
  applyTheme(profile.theme);
  await Promise.race([document.fonts.ready, new Promise((r) => { setTimeout(r, 800); })]);
  showHome();
  document.addEventListener('contextmenu', (e) => e.preventDefault());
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
    iap.initIap(deliver, () => { if (modal?.name === 'shop' && !busy) scrollKeep(showShop); })
      .catch((e) => console.warn('iap', e));
    ads.initAds();
  }
  if (import.meta.env.DEV) window.__luma = { get profile() { return profile; }, get game() { return game; }, get stage() { return stage; }, deliver, save };
}
boot();
