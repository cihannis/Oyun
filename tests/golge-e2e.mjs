// Gölge Timi: gerçek dokunuşlarla baştan sona deneme.  node tests/golge-e2e.mjs [ekran görüntüsü klasörü]
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2], url = pathToFileURL('golge/index.html').href;
const browser = await chromium.launch();
let bad = 0;
const ok = (c, t, extra = '') => { console.log(`${c ? 'ok  ' : 'HATA'} ${t}${c ? '' : ' ' + JSON.stringify(extra)}`); if (!c) bad++; };

async function open(w, h, tag, scale = 1) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) asked.push(r.url()); });
  await page.goto(url);
  await page.waitForFunction(() => globalThis.__golge);
  const at = (x, y) => page.evaluate(([x, y]) => { const p = __golge.toScreen(x, y), b = document.querySelector('#app').getBoundingClientRect(); return [p.x + b.left, p.y + b.top]; }, [x, y]);
  const T = {
    page, errors, asked,
    tap: async (x, y) => page.touchscreen.tap(...await at(x, y)),
    twice: async (x, y) => { const p = await at(x, y); await page.touchscreen.tap(...p); await page.touchscreen.tap(...p); },
    btn: async (s) => { const b = await page.locator(s).boundingBox({ timeout: 3000 }); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); },
    at,
    s: (f, a) => page.evaluate(`(${f})(__golge.sim, ${JSON.stringify(a ?? null)})`),
    // oyunu hızlı ilerlet
    ff: (sec) => page.evaluate((sec) => { for (let t = 0; t < sec; t += 0.05) __golge.sim.update(0.05); }, sec),
    idle: () => page.evaluate(() => { const s = __golge.sim; for (let t = 0; t < 40 && s.s.status === 'play' && s.units.some((u) => u.cur || u.queue.length); t += 0.05) s.update(0.05); return s.s.status; }),
    // bu emrin başarılı olacağı en uygun ânı bekle (başarılı aralığın ortası)
    moment: (id, orders, need) => page.evaluate(([id, orders, need]) => {
      const { Sim } = GolgeCore, base = JSON.stringify(__golge.sim.s), good = [], check = new Function('s', `return ${need}`);
      for (let w = 0; w < 30; w += 0.25) {
        const s = new Sim(JSON.parse(base));
        for (let t = 0; t < w; t += 0.05) s.update(0.05);
        s.halt(s.unit(id));
        for (const o of orders) s.command(id, { ...o }, true);
        for (let t = 0; t < 40 && s.s.status === 'play' && (s.unit(id).cur || s.unit(id).queue.length); t += 0.05) s.update(0.05);
        for (let t = 0; t < 1.5; t += 0.05) s.update(0.05);
        good.push(s.s.status !== 'lost' && !s.s.everSpotted && check(s));
      }
      let best = [0, -1], run = 0;
      good.forEach((g, i) => { run = g ? run + 1 : 0; if (run > best[0]) best = [run, i - (run >> 1)]; });
      if (best[1] < 0) return -1;
      for (let t = 0; t < best[1] * 0.25; t += 0.05) __golge.sim.update(0.05);
      return best[1] * 0.25;
    }, [id, orders, need]),
    shot: async (n) => { if (out) await page.screenshot({ path: `${out}/${tag}-${n}.png` }); },
    sleep: (ms) => page.waitForTimeout(ms),
  };
  return T;
}

// ---- 1) Telefon, dik: kontroller ve görevin tamamı ----
async function portrait() {
  const t = await open(390, 844, 'p', out ? 2 : 1), { page } = t;
  ok(await page.innerText('h1') === 'Gölge Timi', 'açılış penceresi');
  await t.btn('[data-go]');
  await t.sleep(80);
  // hareket
  await t.tap(4.5, 30);
  let u = await t.s((s) => ({ ...s.unit('beret'), path: s.unit('beret').path.length }));
  await t.sleep(60);
  ok(await t.s((s) => s.unit('beret').cur?.type) === 'move', 'yere dokununca yürür', u);
  await t.shot('tap');
  await t.idle();
  u = await t.s((s) => s.unit('beret'));
  ok(Math.hypot(u.x - 4.5, u.y - 30) < 0.8, 'dokunulan yere varır', u);
  await t.sleep(400);
  await t.twice(7, 30.4);
  await t.sleep(60);
  ok(await t.s((s) => s.unit('beret').cur?.sprint) === true, 'çift dokunuş koşturur');
  await t.idle();
  // seçim
  const sn = await t.s((s) => s.unit('sniper'));
  await t.tap(sn.x, sn.y);
  await t.sleep(60);
  ok(await page.evaluate(() => __golge.sel) === 'sniper', 'askere dokununca seçilir');
  ok(await page.innerText('[data-k=snipe] i') === '3', 'mermi sayısı görünür');
  await t.btn('#card-beret'); await t.sleep(40); await t.btn('#card-sniper'); await t.sleep(60);
  ok(await page.innerText('[data-k=snipe] i') === '3', 'asker değişince mermi sayısı kaybolmaz');
  await t.btn('[data-k=sabotage]'); await t.sleep(60);
  ok(/radarın yanına/.test(await page.innerText('#tip')), 'uzaktan sabotaj olmaz, nedeni söylenir');
  await t.tap(12, 15); await t.sleep(60);
  ok(await t.s((s) => s.unit('sniper').cur?.type) === 'sabotage', 'nişancıyla radara dokununca sabotaja gider');
  await t.btn('[data-k=stop]'); await t.sleep(60);
  ok(await t.s((s) => !s.unit('sniper').cur), 'Dur düğmesi');

  // plan: zaman durur, iki asker birlikte
  await t.btn('#pause'); await t.sleep(60);
  const t0 = await t.s((s) => s.s.time);
  await t.btn('#card-beret'); await t.tap(4.5, 30.2); await t.sleep(400); await t.tap(3, 29.4);
  await t.btn('#card-sniper'); await t.tap(5.4, 32); await t.sleep(250);
  const plan = await t.s((s) => ({ time: s.s.time, n: s.units.map((x) => x.queue.length + (x.cur ? 1 : 0)) }));
  ok(plan.time === t0 && plan.n[0] === 2 && plan.n[1] === 1, 'duraklatınca iki askere emir sıralanır', plan);
  await t.btn('#undo'); await t.sleep(60);
  ok(await t.s((s) => s.unit('sniper').queue.length) === 0, 'son emir geri alınır');
  await t.tap(5.4, 32); await t.sleep(100);
  await t.shot('plan');
  await t.btn('#pause'); await t.sleep(120);
  ok(await t.s((s) => s.units.every((x) => x.moving)), 'Oynat deyince ikisi birden yürür');
  await t.idle();

  // taş: sürükleyerek nişan
  await t.btn('#card-beret'); await t.sleep(40); await t.btn('[data-k=throw]'); await t.sleep(40);
  const cdp = await page.context().newCDPSession(page), a = await t.at(4, 27), b = await t.at(3, 21.5);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await touch('touchStart', a); await touch('touchMove', b); await t.sleep(120);
  await t.shot('throw');
  await touch('touchEnd'); await t.sleep(60);
  await t.ff(1.0); await t.sleep(200);
  ok(await t.s((s) => s.guards[1].state) === 'alert', 'taş sesi devriyeyi şüphelendirir', await t.s((s) => s.guards[1]));
  await t.shot('lure');
  await t.ff(12);

  // görev: arkadan etkisizleştir, sakla
  const g = (i) => t.s((s, i) => ({ x: s.guards[i].x, y: s.guards[i].y }), i);
  let w = await t.moment('beret', [{ type: 'melee', guard: 1 }], 's.guards[1].down');
  ok(w >= 0, 'devriyeyi arkadan almak mümkün');
  let p = await g(1); await t.tap(p.x, p.y); await t.sleep(80);
  await t.shot('chase');
  await t.idle(); await t.sleep(80);
  ok(await t.s((s) => s.guards[1].down && s.s.status === 'play'), 'nöbetçiye dokununca sessizce etkisizleştirir');
  await t.shot('knock');
  await t.btn('[data-k=carry]'); await t.idle(); await t.sleep(60);
  ok(await t.s((s) => s.unit('beret').carrying) === 0 && await page.innerText('[data-k=carry] span') === 'Bırak', 'Taşı düğmesi');
  await t.sleep(350); await t.tap(1, 24); await t.sleep(300); await t.shot('carry');
  await t.idle(); await t.sleep(60); await t.btn('[data-k=carry]'); await t.idle();
  ok(await t.s((s) => s.unit('beret').carrying === null && s.inBush(s.s.bodies[0])), 'beden çalıya saklanır', await t.s((s) => s.s.bodies));

  // kapı nöbetçisi, sonra ikisi çalıya
  await t.sleep(350); await t.tap(11, 27); await t.idle();
  await t.moment('beret', [{ type: 'melee', guard: 0 }], 's.guards[0].down');
  p = await g(0); await t.tap(p.x, p.y); await t.idle(); await t.sleep(60);
  ok(await t.s((s) => s.guards[0].down), 'kapı nöbetçisi');
  await t.moment('beret', [{ type: 'move', x: 12, y: 23.2 }], 'true');
  await t.sleep(350); await t.tap(12, 23.2); await t.idle();
  await t.moment('beret', [{ type: 'melee', guard: 2 }], 's.guards[2].down');
  p = await g(2); await t.tap(p.x, p.y); await t.idle(); await t.sleep(60);
  ok(await t.s((s) => s.guards[2].down && !s.s.everSpotted), 'radar devriyesi, görülmeden', await t.s((s) => [s.s.status, s.s.lost, s.guards[2].down, s.s.everSpotted]));

  // nişancı: keskin atış ve sabotaj
  await t.btn('#card-sniper'); await t.sleep(350); await t.tap(13.5, 23.2); await t.idle();
  await t.moment('sniper', [{ type: 'snipe', guard: 3, patience: 1 }], 's.guards[3].down');
  await t.btn('[data-k=snipe]'); await t.sleep(150);
  await t.shot('snipe');
  p = await g(3); await t.tap(p.x, p.y); await t.sleep(620);
  await t.shot('shot');
  await t.idle(); await t.sleep(60);
  ok(await t.s((s) => s.guards[3].down && s.unit('sniper').ammo === 2), 'susturuculu atış', await t.s((s) => [s.guards[3].down, s.unit('sniper').ammo]));
  ok(await page.innerText('[data-k=snipe] i') === '2', 'mermi düşer');
  await t.moment('sniper', [{ type: 'sabotage' }], 's.s.radar');
  await t.tap(12, 15); await t.ff(2.4); await t.sleep(150);
  await t.shot('sabotage');
  await t.idle(); await t.sleep(250);
  ok(await t.s((s) => s.s.radar), 'radar sabote edildi');
  ok(/çıkışa/.test(await page.innerText('#goal')), 'hedef yazısı değişir');
  await t.shot('radar');

  // kuzey kapısı ve çıkış
  await t.moment('sniper', [{ type: 'move', x: 6.5, y: 11 }], 'true');
  await t.sleep(350); await t.tap(6.5, 11); await t.idle();
  await t.btn('#card-beret');
  await t.moment('beret', [{ type: 'move', x: 6.5, y: 9 }], 'true');
  await t.sleep(350); await t.tap(6.5, 8.8); await t.idle();
  w = await t.moment('beret', [{ type: 'melee', guard: 5 }], 's.guards[5].down');
  p = await g(5); await t.tap(p.x, p.y); await t.idle(); await t.sleep(60);
  ok(await t.s((s) => s.guards[5].down), 'kuzey nöbetçisi', w);
  await t.sleep(350); await t.tap(18, 2.6); await t.btn('#card-sniper'); await t.sleep(350); await t.tap(19.5, 4); await t.idle();
  await t.sleep(250); await t.shot('exit');
  await page.waitForSelector('.stars', { timeout: 6000 }).catch(() => {});
  await t.sleep(400);
  const end = await page.innerText('#panel');
  ok(/Görev tamam/.test(end) && await page.locator('.stars .full').count() === 3, 'görev tamamlanır, üç yıldız', end);
  await t.shot('won');
  await t.btn('[data-go]'); await t.sleep(80);
  ok(await t.s((s) => s.s.time < 1 && !s.s.radar && s.s.downs === 0), 'yeniden oyna anında sıfırlar');

  // kaybetme
  await t.tap(15.5, 32); await t.idle(); await t.sleep(40);
  await t.shot('spotted');
  await page.waitForSelector('.siren', { timeout: 8000 }).catch(() => {});
  await t.sleep(350);
  ok(/Alarm çaldı/.test(await page.innerText('#panel')), 'görülünce alarm çalar', await t.s((s) => s.s.status));
  await t.shot('lost');
  await t.btn('[data-go]'); await t.sleep(80);
  ok(await t.s((s) => s.s.status === 'play' && s.s.time < 1), 'görevi yeniden başlat');
  ok(await page.evaluate(() => JSON.parse(localStorage['golge-timi']).best > 0), 'en iyi süre saklanır');
  ok(!t.errors.length, 'hata yok', t.errors);
  ok(!t.asked.length, 'dışarıdan hiçbir dosya istemez', t.asked);
}

// ---- 2) Ekran boyları: taşma yok, düğmeler yeterince büyük, harita kapanmıyor ----
async function sizes() {
  for (const [w, h, n] of [[360, 640, 'kucuk'], [320, 568, 'mini'], [844, 390, 'yatay'], [667, 375, 'yatay-kucuk'], [820, 1180, 'tablet'], [1180, 820, 'tablet-yatay'], [720, 760, 'panel']]) {
    const t = await open(w, h, n), { page } = t;
    await t.sleep(150); await t.shot('brief');
    const fit = await page.evaluate(() => { const s = document.querySelector('#panel section').getBoundingClientRect(), b = document.querySelector('[data-go]').getBoundingClientRect(); return { top: s.top, bottom: b.bottom, h: innerHeight }; });
    ok(fit.top >= -1 && fit.bottom <= fit.h, `${n}: açılış sığar`, fit);
    await t.btn('[data-go]'); await t.sleep(200);
    const m = await page.evaluate(() => {
      const G = __golge, a = G.toScreen(0, 0), b = G.toScreen(24, 34), map = { l: Math.min(a.x, b.x), t: Math.min(a.y, b.y), r: Math.max(a.x, b.x), b: Math.max(a.y, b.y) };
      const out = [], els = [...document.querySelectorAll('#abil button, #pause, #squad button, #goal, .sq:not([hidden])')];
      for (const e of els) {
        const r = e.getBoundingClientRect(), name = e.id || e.dataset.k;
        if (r.width < 44 || r.height < 43.5) out.push(`${name} küçük ${r.width | 0}x${r.height | 0}`);
        if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${name} dışarıda`);
        if (r.left < map.r - 3 && r.right > map.l + 3 && r.top < map.b - 3 && r.bottom > map.t + 3) out.push(`${name} haritayı örtüyor`);
        for (const c of e.querySelectorAll('span, b, em')) { const q = c.getBoundingClientRect(); if (q.width && (q.right > r.right + 1 || q.left < r.left - 1 || q.bottom > r.bottom + 1 || q.top < r.top - 1)) out.push(`${name} yazısı taşıyor`); }
      }
      for (const e of document.querySelectorAll('#squad b, #abil span, #pause span, #goal span')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth || e.parentElement.scrollWidth > e.parentElement.clientWidth + 1) out.push(`${e.textContent} kesiliyor`);
      return { out, cell: G.V.S, scroll: document.documentElement.scrollWidth > innerWidth };
    });
    ok(!m.out.length && !m.scroll, `${n}: yerleşim (hücre ${m.cell.toFixed(1)} px)`, m);
    await t.tap(4.5, 30); await t.idle();
    const u = await t.s((s) => s.unit('beret'));
    ok(Math.hypot(u.x - 4.5, u.y - 30) < 0.8, `${n}: dokunuş doğru yere gider`, u);
    await t.btn('#pause'); await t.sleep(80); await t.tap(3, 25); await t.btn('#card-sniper'); await t.tap(8, 27); await t.sleep(120);
    await t.shot('plan');
    ok(await page.evaluate((c) => Math.abs(__golge.V.S - c) < 0.01 && document.querySelector('#top').getBoundingClientRect().bottom < (__golge.V.rot ? document.querySelector('#squad') : document.querySelector('#acts')).getBoundingClientRect().top, m.cell), `${n}: duraklatınca harita yerinden oynamaz`);
    ok(!t.errors.length, `${n}: hata yok`, t.errors);
    await page.context().close();
  }
}

// ---- 3) Tarayıcı hareketleri ve hız ----
async function rest() {
  const t = await open(390, 844, 'hiz', 2), { page } = t;
  const css = await page.evaluate(() => { const c = getComputedStyle(document.body); return [c.touchAction, c.userSelect, getComputedStyle(document.documentElement).overscrollBehaviorY]; });
  ok(css[0] === 'none' && css[1] === 'none' && css[2] === 'none', 'kaydırma, yakınlaştırma ve seçme kapalı', css);
  await t.btn('[data-go]'); await t.btn('#sound'); await t.sleep(60);
  ok(await page.evaluate(() => JSON.parse(localStorage['golge-timi']).sound === false), 'ses kapanır ve hatırlanır');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => { const a = []; for (let i = 0; i < 80; i++) { await new Promise(requestAnimationFrame); const t = performance.now(); __golge.sim.update(1 / 60); __golge.render(t, 1 / 60); document.querySelector('canvas').getContext('2d').getImageData(0, 0, 1, 1); a.push(performance.now() - t); } return a.sort((x, y) => x - y); });
  console.log(`     4 kat yavaşlatılmış kare: ortanca ${ms[40].toFixed(1)} ms, %95 ${ms[76].toFixed(1)} ms`);
  const js = await page.evaluate(async () => { const a = []; for (let i = 0; i < 80; i++) { await new Promise(requestAnimationFrame); const t = performance.now(); __golge.sim.update(1 / 60); __golge.render(t, 1 / 60); a.push(performance.now() - t); } return a.sort((x, y) => x - y); });
  ok(js[40] < 12, `kare hesabı hızlı (ortanca ${js[40].toFixed(1)} ms, %95 ${js[76].toFixed(1)} ms)`, js[40]);
}
await Promise.all([portrait(), sizes(), rest()].map((p) => p.catch((e) => ok(false, 'deneme yarıda kaldı', String(e.stack ?? e).slice(0, 500)))));
await browser.close();
console.log(bad ? `${bad} sorun` : 'hepsi tamam');
process.exit(bad ? 1 : 0);
