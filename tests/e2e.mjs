// Gerçek tarayıcıda uçtan uca test. Çalıştır: npm run test:e2e  (SHOTS=klasör → ekran görüntüsü)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();

async function open(viewport = { width: 390, height: 844 }, locale = 'tr-TR', seed = null) {
  const ctx = await browser.newContext({ viewport, locale, hasTouch: true, isMobile: true });
  if (seed) await ctx.addInitScript((s) => { localStorage['CapacitorStorage.vitrayo.profile'] ??= s; }, JSON.stringify(seed));
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  await page.goto('http://localhost:5199/');
  await page.waitForSelector('.home');
  return page;
}
const shot = async (page, name) => {
  if (!shots) return;
  await page.waitForTimeout(name === 'game' ? 1300 : 350); // giriş animasyonları bitsin
  await page.screenshot({ path: `${shots}/${name}.png` });
};
const G = (page, fn, arg) => page.evaluate(fn, arg);

/** Tepsideki parçayı gerçek işaretçi olaylarıyla tahtaya sürükler. */
async function drag(page, slot, r, c, release = true) {
  const p = await G(page, async ([s, y, x]) => {
    const { SHAPES } = await import('/src/core/pieces.js');
    const st = window.__game.stage;
    const sh = SHAPES[st.state.tray[s].s];
    const b = st.canvas.getBoundingClientRect();
    return {
      fx: b.left + st.x0 + st.size * (s + 0.5) / 3, fy: b.top + st.trayY,
      tx: b.left + st.x0 + (x + sh.wd / 2) * st.cs, ty: b.top + st.y0 + (y + sh.h + 1.3) * st.cs,
    };
  }, [slot, r, c]);
  await page.mouse.move(p.fx, p.fy);
  await page.mouse.down();
  await page.mouse.move(p.tx, p.ty, { steps: 3 });
  if (release) await page.mouse.up();
}
/** Basit oyuncu: en çok temizleyen, yoksa ilk geçerli hamle. */
const pick = (page) => G(page, () => {
  const g = window.__game.game;
  let best = null;
  for (let s = 0; s < 3; s++) for (let i = 0; i < 64; i++) {
    const r = i >> 3; const c = i & 7;
    if (!g.canPlace(s, r, c)) continue;
    const n = g.preview(s, r, c).length;
    if (!best || n > best.n) best = { s, r, c, n };
  }
  return best;
});
const base = { v: 1, tutorial: true, gems: 500 };
const checker = (tray) => ({
  board: Array.from({ length: 64 }, (_, i) => (((i >> 3) + i) % 2 ? 1 + (i % 5) : 0)),
  tray, score: 1234, gems: 4, lines: 6, combo: 0, idle: 0, best: 3, moves: 9, revives: 0,
});
const SQUARE = { s: 9, c: 1, g: -1 };

const tests = {
  async 'ilk açılış, eğitim ve sürükleyerek oynama'() {
    const page = await open();
    await shot(page, 'home');
    await page.click('[data-go=level]');
    await page.waitForFunction(() => window.__game.stage.guide?.slot === 0);
    if (shots) { await page.waitForTimeout(900); await shot(page, 'guide'); }
    assert.ok(await page.isDisabled('[data-tool=refresh]'));
    await drag(page, 0, 0, 0); // eğitimde yalnızca gösterilen yer kabul edilir
    await drag(page, 2, 0, 4);
    assert.equal(await G(page, () => window.__game.game.state.moves), 0);
    await drag(page, 0, 5, 5);
    await page.reload(); // yarıda kesilen eğitim kaldığı yerden sürer
    await page.click('[data-go=level]');
    await page.waitForFunction(() => window.__game.stage.guide?.slot === 1);
    await shot(page, 'guide2');
    await drag(page, 1, 5, 2);
    assert.deepEqual(await G(page, () => [window.__game.game.state.goals[0].n, window.__game.profile.tutorial, window.__game.stage.guide]), [2, true, null]);
    assert.ok(!(await page.isDisabled('[data-tool=refresh]')));
    assert.ok(await G(page, () => window.__events.some(([n]) => n === 'tutorial_complete')));
    await page.click('[data-go=home]');
    await page.click('[data-go=endless]');
    for (let i = 0; i < 25; i++) {
      const m = await pick(page);
      if (!m) break;
      const before = await G(page, () => window.__game.game.state.moves);
      await drag(page, m.s, m.r, m.c);
      assert.equal(await G(page, () => window.__game.game.state.moves), before + 1, 'hamle işlendi');
    }
    const m = await pick(page);
    if (m) await drag(page, m.s, m.r, m.c, false);
    await shot(page, 'game');
    await page.mouse.up();
    const score = await G(page, () => window.__game.game.state.score);
    assert.ok(score > 25);
    await page.reload();
    await page.waitForSelector('.home');
    await page.click('[data-go=endless]');
    assert.equal(await G(page, () => window.__game.game.state.score), score, 'oyun kaldığı yerden sürer');
    return page;
  },

  async 'geçersiz bırakma parçayı geri verir'() {
    const page = await open(undefined, undefined, base);
    await page.click('[data-go=endless]');
    await page.mouse.move(100, 700);
    const from = await G(page, () => {
      const s = window.__game.stage; const b = s.canvas.getBoundingClientRect();
      return [b.left + s.x0 + s.size / 6, b.top + s.trayY];
    });
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 20, from[1] + 10);
    await page.mouse.up();
    assert.equal(await G(page, () => window.__game.game.state.moves), 0);
    assert.ok(await G(page, () => window.__game.game.state.tray[0]));
    return page;
  },

  async 'geri al, yenile, çekiç ve ücretleri'() {
    const page = await open(undefined, undefined, base);
    const gems = () => G(page, () => window.__game.profile.gems);
    await page.click('[data-go=endless]');
    assert.ok(await page.isDisabled('[data-tool=undo]'));
    await drag(page, 0, 0, 0);
    await page.click('[data-tool=undo]');
    assert.equal(await gems(), 485);
    assert.equal(await G(page, () => window.__game.game.state.moves), 0);
    await page.click('[data-tool=refresh]');
    assert.equal(await gems(), 455);
    await page.click('[data-tool=hammer]');
    const at = await G(page, () => {
      const s = window.__game.stage; const b = s.canvas.getBoundingClientRect();
      return [b.left + s.x0 + s.cs / 2, b.top + s.y0 + s.cs / 2];
    });
    await page.mouse.click(...at);
    assert.equal(await gems(), 455, 'boşa vuruş ücretsiz');
    await page.click('[data-tool=hammer]');
    await drag(page, 0, 0, 0);
    const g0 = await gems();
    await page.click('[data-tool=hammer]');
    await G(page, () => { const g = window.__game.game; g.state.board[0] = 1; });
    await page.mouse.click(...at);
    assert.equal(await gems(), g0 - 40);
    assert.equal(await G(page, () => window.__game.game.state.board[0]), 0);
    return page;
  },

  async 'oyun sonu: reklamla devam, sonra sonuç, ikiye katlama, tekrar'() {
    const page = await open(undefined, undefined, { ...base, run: checker([SQUARE, SQUARE, null]) });
    await page.click('[data-go=endless]');
    await page.waitForSelector('[data-a=ad]');
    await shot(page, 'revive');
    await page.click('[data-a=ad]');
    await page.waitForSelector('.shade', { state: 'detached' });
    assert.equal(await G(page, () => window.__game.game.isOver()), false);
    // Tahtayı yeniden kilitle: tek hamle kalsın, o da oyunu bitirsin.
    await G(page, () => {
      const g = window.__game.game;
      g.state.board = g.state.board.map((_, i) => (((i >> 3) + i) % 2 ? 2 : 0));
      g.state.tray = [{ s: 0, c: 1, g: -1 }, { s: 9, c: 2, g: -1 }, null];
      window.__game.stage.setState(g.state);
    });
    await drag(page, 0, 0, 0);
    await page.waitForSelector('[data-a=double]');
    await shot(page, 'result');
    const before = await G(page, () => window.__game.profile.gems);
    await page.click('[data-a=double]');
    await page.waitForSelector('[data-a=double]', { state: 'detached' });
    assert.equal(await G(page, () => window.__game.profile.gems), before + 4);
    assert.equal(await G(page, () => window.__game.profile.run), null);
    assert.equal(await G(page, () => window.__game.profile.games), 1);
    await page.click('[data-a=again]');
    await page.waitForFunction(() => window.__game.game.state.score === 0);
    return page;
  },

  async 'ara reklam: kurallara göre çıkar, satın alınca çıkmaz'() {
    for (const removeAds of [false, true]) {
      const page = await open(undefined, undefined, { ...base, removeAds, games: 6, run: checker([SQUARE, null, null]) });
      await page.click('[data-go=endless]');
      await page.waitForSelector('[data-a=end]');
      await page.click('[data-a=end]');
      await page.click('[data-a=home]');
      assert.equal(await page.locator('.demo-ad').count(), removeAds ? 0 : 1);
      await page.waitForSelector('.home');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  },

  async 'menüler, tema ve satın alma teslimatı'() {
    const page = await open(undefined, undefined, base);
    await page.click('[data-go=daily]');
    await shot(page, 'daily');
    await page.click('[data-a=claim]');
    assert.equal(await G(page, () => window.__game.profile.gems), 510);
    assert.ok(await page.isDisabled('[data-a=claim]'));
    await page.click('[data-a=back]');
    await page.click('.nav [data-go=missions]');
    await shot(page, 'missions');
    await page.click('[data-a=back]');
    await page.click('[data-go=themes]');
    await page.click('[data-v=candy]');
    assert.equal(await G(page, () => window.__game.profile.gems), 110);
    await shot(page, 'themes');
    await page.click('[data-a=back]');
    await page.click('.nav [data-go=shop]');
    await shot(page, 'shop');
    await page.click('[data-a=free]');
    await page.waitForFunction(() => window.__game.profile.gems === 125);
    await page.click('[data-a=back]');
    await page.click('[data-go=settings]');
    await page.click('[data-v=sound]');
    await shot(page, 'settings');
    const r = await G(page, async () => {
      const { deliver, profile } = window.__game;
      const pack = { id: 'gems_200', gems: 200 };
      await deliver(pack, 'GPA.1', false);
      await deliver(pack, 'GPA.1', false);
      const once = profile.gems;
      await deliver({ id: 'starter_pack', gems: 500, removeAds: true }, 'GPA.2', true);
      return { once, after: profile.gems, ads: profile.removeAds };
    });
    assert.deepEqual(r, { once: 325, after: 325, ads: true });
    await page.reload();
    await page.waitForSelector('.home');
    assert.equal(await G(page, () => window.__game.profile.sound), false);
    assert.equal(await G(page, () => window.__game.profile.gems), 325);
    return page;
  },

  async 'macera: bölüm oynanır, kazanılır, resim aydınlanır, ilerleme kalır'() {
    const page = await open(undefined, undefined, { ...base, levelStars: [3, 2] });
    await page.click('[data-go=level]');
    assert.equal(await G(page, () => window.__game.game.state.goals[0].type), 'ice');
    await shot(page, 'ice');
    const m = await pick(page);
    await drag(page, m.s, m.r, m.c);
    const left = await G(page, () => window.__game.game.state.left);
    assert.equal(Number(await page.textContent('[data-left]')), left);
    await page.reload();
    await page.waitForSelector('.home');
    await page.click('[data-go=level]');
    assert.equal(await G(page, () => window.__game.game.state.left), left, 'yarım bölüm sürer');
    // Tek hamlede bitecek duruma getir
    await G(page, () => {
      const { game: g, stage } = window.__game;
      g.state.board = g.state.board.map((_, i) => (i < 7 ? 18 : i > 50 ? 3 : 0));
      g.state.goals[0].n = 0;
      g.state.goals[0].need = 7;
      g.state.tray = [{ s: 0, c: 1, g: -1 }, null, null];
      stage.setState(g.state);
    });
    await drag(page, 0, 0, 7);
    await page.waitForTimeout(170);
    if (shots) await page.screenshot({ path: `${shots}/burst.png` });
    await page.waitForSelector('[data-a=next]');
    if (shots) { await page.waitForTimeout(1700); await shot(page, 'win'); }
    const p = await G(page, () => ({ s: window.__game.profile.levelStars, g: window.__game.profile.gems }));
    assert.equal(p.s.length, 3);
    assert.equal(p.g, 500 + 5 + p.s[2] * 2);
    await page.click('[data-a=double]');
    await page.waitForSelector('[data-a=double]', { state: 'detached' });
    assert.equal(await G(page, () => window.__game.profile.gems), 500 + 2 * (5 + p.s[2] * 2));
    await page.click('[data-a=next]');
    await page.waitForFunction(() => window.__game.game.state.goals[0].type === 'score');
    return page;
  },

  async 'macera: hamle biter, reklamla +5, sonra elmasla, sonra yeniden dene'() {
    const page = await open(undefined, undefined, { ...base, levelStars: [3] });
    await page.click('[data-go=level]');
    const last = async () => {
      await G(page, () => { const g = window.__game.game; g.state.left = 1; g.state.board.fill(0); g.state.tray = [{ s: 0, c: 1, g: -1 }, { s: 0, c: 1, g: -1 }, { s: 0, c: 1, g: -1 }]; });
      await drag(page, 0, 3, 3);
      await page.waitForSelector('[data-a=retry]');
    };
    await last();
    await shot(page, 'fail');
    await page.click('[data-a=ad]');
    await page.waitForSelector('.shade', { state: 'detached' });
    assert.equal(await G(page, () => window.__game.game.state.left), 5);
    await last();
    assert.equal(await page.locator('[data-a=ad]').count(), 0, 'reklamla devam bölümde bir kez');
    await page.click('[data-a=gems]');
    assert.equal(await G(page, () => window.__game.profile.gems), 440);
    await last();
    await page.click('[data-a=retry]');
    await page.waitForFunction(() => window.__game.game.state.moves === 0);
    assert.equal(await G(page, () => window.__game.profile.fails), 1);
    assert.equal(await G(page, () => window.__game.game.state.left - window.__game.LEVELS[1].moves), 2, 'takılana +2 hamle');
    assert.equal(await G(page, () => window.__game.profile.levelStars.length), 1);
    return page;
  },

  async 'elmas yetmezse mağaza açılır, satın alınca devam edilir'() {
    const page = await open(undefined, undefined, { ...base, gems: 5, levelStars: [3] });
    await page.click('[data-go=level]');
    await G(page, () => { const g = window.__game.game; g.state.left = 0; window.__game.settle(); });
    await page.click('[data-a=gems]');
    await page.waitForSelector('[data-a=buy]');
    await G(page, () => window.__game.deliver({ id: 'gems_small', gems: 500 }, 'tx-1', false));
    await G(page, () => window.__game.refreshShop()); // satın alma sonrası fiyat tazelenmesi
    await page.click('[data-a=back]');
    await page.click('[data-a=gems]');
    await page.waitForSelector('.shade', { state: 'detached' });
    assert.deepEqual(await G(page, () => [window.__game.game.state.left, window.__game.profile.gems]), [5, 445]);
    return page;
  },

  async 'koleksiyon, bölüm seçme ve haftalık ödül'() {
    const d = new Date();
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    const week = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const page = await open(undefined, undefined, { ...base, levelStars: Array(22).fill(3), weekly: { week, n: 30, claimed: 0 } });
    await shot(page, 'home22');
    await page.click('.nav [data-go=collection]');
    await shot(page, 'collection');
    assert.equal(await page.locator('.gallery button:disabled').count(), 30);
    await page.click('[data-a=open][data-v="3"]');
    await shot(page, 'picture');
    assert.ok(await page.isDisabled('[data-a=play][data-v="23"]'));
    await page.click('[data-a=play][data-v="20"]');
    await page.waitForSelector('[data-left]');
    await shot(page, 'thick');
    await page.click('[data-go=home]');
    await page.click('.nav [data-go=missions]');
    await page.click('[data-a=week]');
    assert.equal(await G(page, () => window.__game.profile.gems), 515);
    assert.ok(await page.isDisabled('[data-a=week]'));
    return page;
  },

  async 'taş, anahtar ve kilit: çizilir, kırılır, açılır'() {
    const page = await open(undefined, undefined, { ...base, levelStars: Array(27).fill(3) });
    await page.click('[data-go=level]');
    await G(page, () => {
      const { game: g, stage } = window.__game;
      const b = g.state.board.map(() => 0);
      [0, 7, 56, 63].forEach((i) => { b[i] = 256; });
      for (let i = 24; i < 31; i++) b[i] = 1 + (i % 5);
      b[26] = 3 | 64;
      b[28] = 128 | 2;
      [10, 13, 50, 53].forEach((i) => { b[i] = 128 | 4; });
      g.state.board = b;
      g.state.goals = [{ type: 'locks', need: 5, n: 0 }, { type: 'lines', need: 9, n: 0 }];
      g.state.tray = [{ s: 0, c: 1, g: -1 }, { s: 9, c: 3, g: -1 }, { s: 9, c: 5, g: -1 }];
      window.__game.startGame(27, true);
      window.__game.stage.setState(window.__game.game.state);
    });
    await shot(page, 'locks');
    await drag(page, 0, 3, 7);
    await page.waitForTimeout(330);
    if (shots) await page.screenshot({ path: `${shots}/unlock.png` });
    assert.deepEqual(await G(page, () => [window.__game.game.state.goals[0].n, window.__game.game.state.board[10], window.__game.game.state.board[0]]), [5, 4, 256]);
    return page;
  },

  async 'pencere bitince puan istenir ve ara reklam çıkmaz'() {
    const page = await open(undefined, undefined, { ...base, games: 20, levelStars: Array(11).fill(3) });
    await page.click('[data-go=level]');
    await G(page, () => { const g = window.__game.game; g.state.goals.forEach((x) => { x.n = x.need; }); window.__game.settle(); });
    await page.click('[data-a=next]');
    await page.waitForFunction(() => window.__game.game?.state.moves === 0 && !document.querySelector('.shade'));
    const ev = await G(page, () => window.__events.map(([n]) => n));
    assert.ok(ev.includes('review_asked') && ev.includes('picture_done') && !ev.includes('ad_interstitial'), ev.join());
    assert.equal(await page.locator('.demo-ad').count(), 0);
    return page;
  },

  async 'müzik ve hatırlatma ayarları'() {
    const page = await open(undefined, undefined, base);
    await page.context().grantPermissions(['notifications']);
    await page.click('.nav [data-go=daily]');
    await page.click('[data-a=claim]');
    await page.click('[data-a=remind]');
    await page.waitForFunction(() => window.__game.profile.reminders === true);
    assert.equal(await page.locator('[data-a=remind]').count(), 0);
    await page.click('[data-a=back]');
    await page.click('[data-go=settings]');
    await shot(page, 'settings');
    for (const id of ['music', 'reminders']) {
      await page.click(`[data-a=toggle][data-v=${id}]`);
      await page.waitForFunction((k) => window.__game.profile[k] === false, id);
    }
    return page;
  },

  async 'son bölümden sonra oyun sorunsuz'() {
    const page = await open(undefined, undefined, { ...base, levelStars: Array(204).fill(2) });
    await page.click('.btn.main');
    await page.waitForSelector('.gallery');
    return page;
  },

  async 'küçük telefon ve tablet: taşma yok'() {
    for (const [name, w, h] of [['small', 320, 568], ['tablet', 800, 1280]]) {
      const page = await open({ width: w, height: h }, 'en-US', { ...base, levelStars: Array(10).fill(2) });
      assert.ok(await G(page, () => { const w = document.querySelector('.window canvas'); return w.clientWidth >= 90 && document.querySelector('.home').scrollHeight <= innerHeight + 1; }), `${name} ana ekran`);
      await shot(page, `${name}-home`);
      await page.click('[data-go=level]');
      await page.waitForTimeout(400);
      await shot(page, `${name}-game`);
      const fit = await G(page, () => {
        const s = window.__game.stage;
        const over = [...document.querySelectorAll('button')].filter((b) => {
          const q = b.getBoundingClientRect();
          return q.left < -1 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1 || b.scrollWidth > b.clientWidth + 1;
        }).map((b) => b.textContent);
        return { over, tray: s.trayY + s.cs * 1.3 <= s.H, cs: s.cs, home: innerHeight };
      });
      assert.deepEqual(fit.over, []);
      assert.ok(fit.tray && fit.cs >= 28, JSON.stringify(fit));
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  },
};

const results = await Promise.all(Object.entries(tests).map(async ([name, fn]) => {
  try {
    const page = await fn();
    if (page) assert.deepEqual(page.errors, []);
    return [true, name];
  } catch (e) {
    return [false, `${name}\n   ${e.message}`];
  }
}));
results.forEach(([ok, name]) => console.log(ok ? 'ok  ' : 'FAIL', name));
await browser.close();
await server.close();
process.exit(results.every(([ok]) => ok) ? 0 : 1);
