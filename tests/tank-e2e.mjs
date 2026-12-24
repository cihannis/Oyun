// Tenekito denemesi uçtan uca: node tests/tank-e2e.mjs  (SHOTS=klasör → ekran görüntüsü)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
const server = await createServer({ root: 'tank', configFile: false, server: { port: 5196 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
async function open(w = 390, h = 844, saved = null) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'tr-TR', hasTouch: w !== 720, isMobile: w !== 720 });
  if (saved) await ctx.addInitScript((s) => { localStorage['teneke-tank'] = s; }, JSON.stringify(saved));
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto('http://localhost:5196/');
  await page.waitForSelector('[data-a=solo]');
  return page;
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const begun = (page) => page.waitForFunction(() => window.__tank.world.time > 0.05);
const mid = async (page, sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

const tests = {
  async 'menü ve parmakla sürüş, ateş, mola'() {
    const page = await open();
    assert.equal(await page.textContent('h1'), 'Tenekito');
    await page.waitForTimeout(4000);
    await shot(page, 'menu');
    await page.click('[data-a=solo]');
    await begun(page);
    const [x, y] = await mid(page, '.near .stick');
    const p0 = await G(page, () => ({ x: window.__tank.world.players[0].x, y: window.__tank.world.players[0].y }));
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 40, y + 5, { steps: 3 });
    await page.waitForTimeout(500);
    await shot(page, 'drive');
    const p1 = await G(page, () => ({ x: window.__tank.world.players[0].x, dir: window.__tank.world.players[0].dir }));
    assert.ok(p1.x < p0.x - 1 && p1.dir === 3, JSON.stringify([p0, p1]));
    await page.mouse.up();
    assert.equal(await G(page, () => window.__tank.input[0].dir), -1);
    await page.mouse.move(...await mid(page, '.near .fire'));
    await page.mouse.down();
    await page.waitForFunction(() => window.__tank.world.shells.some((s) => s.owner.kind === 'p'));
    await page.mouse.up();
    await page.click('#pause');
    const t = await G(page, () => window.__tank.world.time);
    await page.waitForTimeout(200);
    assert.equal(await G(page, () => window.__tank.world.time), t);
    await shot(page, 'pause');
    await page.click('[data-a=on]');
    await page.waitForFunction((k) => window.__tank.world.time > k, t);
    return page;
  },
  async 'klavye, kazanma, sonraki bölüme can ve yıldız taşınır, kayıt kalır'() {
    const page = await open();
    await page.click('[data-a=solo]');
    await begun(page);
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => window.__tank.world.players[0].y < 24);
    await page.keyboard.up('ArrowUp');
    await G(page, () => { const w = window.__tank.world; w.players[0].stars = 2; w.killed = w.o.n - 1; const e = w.tank({ team: 1, kind: 'a', x: 3, y: 5, dir: 2, on: true }); w.destroy(e, w.players[0]); });
    await page.waitForSelector('[data-a=next]');
    await shot(page, 'win');
    await page.click('[data-a=next]');
    assert.deepEqual(await G(page, () => [window.__tank.world.players[0].stars, window.__tank.world.o.name, window.__tank.save.open]), [2, 'Dere', 2]);
    return page;
  },
  async 'kupa kırılınca oyun biter, yeniden denenir'() {
    const page = await open();
    await page.click('[data-a=solo]');
    await begun(page);
    await G(page, () => { const w = window.__tank.world; w.fort(0); const e = w.tank({ team: 1, kind: 'a', x: 11, y: 20, dir: 2, on: true }); w.shoot(e); });
    await page.waitForSelector('[data-a=again]');
    await shot(page, 'lose');
    await page.click('[data-a=again]');
    await page.waitForFunction(() => window.__tank.world.status === 'play' && document.querySelector('#panel').hidden);
    return page;
  },
  async 'iki oyuncu: karşı kumanda ters çalışır, düello biter, rövanş'() {
    const page = await open();
    await page.click('[data-a=duel]');
    await begun(page);
    const [x, y] = await mid(page, '.far .stick');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 40, { steps: 3 }); // karşıdaki için "ileri"
    assert.equal(await G(page, () => window.__tank.input[1].dir), 0);
    await page.mouse.up();
    await shot(page, 'duel');
    await G(page, () => { const w = window.__tank.world; w.players[1].score = 4; w.players[0].shield = 0; w.destroy(w.players[0], w.players[1]); });
    await page.waitForSelector('[data-a=next]');
    await shot(page, 'duelwin');
    await page.click('[data-a=again]');
    await page.waitForFunction(() => window.__tank.world.players[1].score === 0);
    return page;
  },
  async 'dört parmak aynı anda: iki tank da sürer ve ateş eder'() {
    const page = await open();
    await page.click('[data-a=duel]');
    await begun(page);
    const [a, fa, b, fb] = await Promise.all(['.near .stick', '.near .fire', '.far .stick', '.far .fire'].map((s) => mid(page, s)));
    const cdp = await page.context().newCDPSession(page);
    const pts = (d) => [[a[0] + d, a[1]], fa, [b[0] + d, b[1]], fb].map(([x, y], id) => ({ x, y, id }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(25) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(38) });
    await page.waitForTimeout(600);
    assert.deepEqual(await G(page, () => window.__tank.input.map((i) => [i.dir, i.fire])), [[1, true], [3, true]]);
    assert.ok(await G(page, () => window.__tank.world.players[0].x > 12 && window.__tank.world.players[1].x < 10));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.deepEqual(await G(page, () => window.__tank.input.map((i) => [i.dir, i.fire])), [[-1, false], [-1, false]]);
    return page;
  },
  async 'yavaş işlemcide çizim akıcı'() {
    const page = await open(390, 844, { open: 10 });
    await page.click('[data-a=solo]');
    await begun(page);
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const ms = await G(page, async () => {
      const { view, world: w } = window.__tank;
      const out = [];
      for (let i = 0; i < 90; i++) {
        await new Promise(requestAnimationFrame);
        if (i % 15 === 0) for (const e of ['boom', 'chip', 'brick']) view.react({ type: e, x: 8 + i / 20, y: 9, tank: { kind: 'a' } });
        if (i % 6 === 0) for (let k = 0; k < 2; k++) w.set(8 + k, 6 + i / 6, i % 12 ? 0 : 1);
        const t = performance.now();
        view.draw(t, 1 / 60);
        out.push(performance.now() - t);
      }
      return out.sort((a, b) => a - b);
    });
    console.log(`     çizim: orta ${ms[45].toFixed(1)} ms, p95 ${ms[85].toFixed(1)} ms`);
    assert.ok(ms[85] < 16);
    return page;
  },
  async 'bütün bölümler çizilir'() {
    const page = await open(390, 844, { open: 10 });
    await page.click('[data-a=levels]');
    await shot(page, 'levels');
    for (let i = 0; i < 10; i++) {
      await G(page, (k) => { window.__tank.start('solo', k); const w = window.__tank.world; for (let t = 0; t < 420; t++) w.step([{ dir: [0, 1, 0, 3][(t >> 5) % 4], fire: true }]); w.power = { kind: ['star', 'shield', 'bomb', 'clock', 'fort', 'life'][k % 6], x: 11, y: 20, t: 9 }; }, i);
      await page.waitForTimeout(shots ? 1650 : 60);
      if (shots) await page.locator('#stage').screenshot({ path: `${shots}/L${i + 1}.png` });
    }
    return page;
  },
  async 'küçük telefon, tablet, bilgisayar: taşma yok'() {
    let page;
    for (const [w, h, name] of [[360, 640, 'small'], [820, 1180, 'tablet'], [720, 760, 'pane']]) {
      page = await open(w, h);
      await shot(page, `${name}-menu`);
      await page.click('[data-a=coop]');
      await begun(page);
      await page.waitForTimeout(900);
      await shot(page, `${name}-coop`);
      if (w === 720) assert.ok(await page.isVisible('.hint') && !(await page.isVisible('.near')));
      const r = await G(page, () => ({ s: window.__tank.view.S, w: document.documentElement.scrollWidth <= innerWidth, b: [...document.querySelectorAll('.fire')].every((f) => { const q = f.getBoundingClientRect(); return !q.width || q.top >= 0 && q.bottom <= innerHeight; }) }));
      assert.ok(r.w && r.b && r.s > 9, `${name} ${JSON.stringify(r)}`);
    }
    return page;
  },
};
const results = await Promise.all(Object.entries(tests).map(async ([name, fn]) => {
  try {
    const page = await fn();
    assert.deepEqual(page.errors, []);
    return [true, name];
  } catch (e) { return [false, `${name}\n${e.message}`]; }
}));
results.forEach(([ok, name]) => console.log(ok ? 'ok  ' : 'HATA', name));
await browser.close();
await server.close();
process.exit(results.every(([ok]) => ok) ? 0 : 1);
