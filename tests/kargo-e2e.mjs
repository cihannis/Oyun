// Kargo denemesi uçtan uca testi: node tests/kargo-e2e.mjs  (SHOTS=klasör → ekran görüntüsü)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
const server = await createServer({ root: 'kargo', configFile: false, server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();

async function open(w = 390, h = 844) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'tr-TR' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route(/googleapis|gstatic/, (r) => r.abort());
  await page.goto('http://localhost:5197/');
  await page.waitForFunction(() => window.__kargo?.view.S);
  return page;
}
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/k-${name}.png` });
const tapTruck = async (page, i) => {
  const [x, y] = await page.evaluate((k) => {
    const { view, sim } = window.__kargo;
    const t = sim.level.trucks[k];
    const b = view.canvas.getBoundingClientRect();
    return [b.left + view.lotX + (t.x + 0.5) * view.S, b.top + view.lotY + (t.y + 0.5) * view.S];
  }, i);
  await page.mouse.click(x, y);
};
const jump = (page, n) => page.evaluate((k) => window.__kargo.jump(k), n);
/** Bekleme alanları dolana kadar koli alamayan araçları gönderir. */
const loseLevel = async (page) => {
  for (let k = 0; k < 40; k++) {
    const i = await page.evaluate(() => {
      const { sim } = window.__kargo;
      if (sim.status !== 'play') return -1;
      const open = sim.level.trucks.map((_, j) => j).filter((j) => sim.canSend(j));
      const f = sim.lanes.map((l) => l[0]);
      return open.find((j) => !f.includes(sim.level.trucks[j].c)) ?? open[0];
    });
    if (i < 0) return;
    await tapTruck(page, i);
  }
};

const tests = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`bölüm ${n + 1} dokunarak geçilir`, async () => {
  const page = await open();
  await jump(page, n);
  const solution = await page.evaluate((k) => window.__kargo.levels[k].solution, n);
  await page.waitForTimeout(150);
  if ([0, 3, 9].includes(n)) await shot(page, `l${n + 1}`);
  for (const [k, i] of solution.entries()) {
    await tapTruck(page, i);
    if (k === 5 && n === 9) { await page.waitForTimeout(1500); await shot(page, 'mid'); }
  }
  assert.equal(await page.evaluate(() => window.__kargo.sim.status), 'win');
  await page.waitForSelector('#panel:not([hidden])', { timeout: 40000 });
  assert.ok(await page.evaluate(() => window.__kargo.view.trucks.every((t) => t.count === t.len * 2)));
  if (n === 9) { await page.waitForTimeout(300); await shot(page, 'end'); }
  if (n < 9) {
    await page.click('[data-a=next]');
    assert.equal(await page.textContent('#level'), `Bölüm ${n + 2}`);
  }
  return page;
}]));

tests['önü kapalı araç kıpırdamaz, vinç alır'] = async () => {
  const page = await open();
  await jump(page, 4);
  const i = await page.evaluate(() => { const { sim } = window.__kargo; return sim.gone.findIndex((_, k) => sim.blocker(k) >= 0); });
  await tapTruck(page, i);
  assert.equal(await page.evaluate((k) => window.__kargo.sim.gone[k], i), false);
  await page.click('#crane');
  await tapTruck(page, i);
  assert.equal(await page.evaluate((k) => window.__kargo.sim.gone[k], i), true);
  assert.ok(await page.isDisabled('#crane'));
  return page;
};
tests['kaybetme, ek yerle devam, baştan başlama'] = async () => {
  const page = await open();
  await jump(page, 9);
  await loseLevel(page);
  await page.waitForSelector('[data-a=go]', { timeout: 30000 });
  await page.waitForTimeout(300);
  await shot(page, 'lose');
  await page.click('[data-a=go]');
  assert.deepEqual(await page.evaluate(() => [window.__kargo.sim.status, window.__kargo.sim.docks.length]), ['play', 5]);
  await page.waitForTimeout(200);
  await shot(page, 'five');
  await page.click('#retry');
  assert.equal(await page.evaluate(() => window.__kargo.sim.docks.length), 4);
  return page;
};
tests['küçük ve geniş ekrana sığar'] = async () => {
  for (const [w, h] of [[320, 568], [390, 620], [1024, 768]]) {
    const page = await open(w, h);
    await jump(page, 9);
    await page.waitForTimeout(200);
    await shot(page, `w${w}`);
    const ok = await page.evaluate(() => { const v = window.__kargo.view; return v.lotY + v.sim.level.rows * v.S <= v.H + 1 && v.S >= 24; });
    assert.ok(ok, `${w}x${h}`);
    await page.context().close();
  }
};

const results = await Promise.all(Object.entries(tests).map(async ([name, fn]) => {
  try {
    const page = await fn();
    if (page) assert.deepEqual(page.errors, []);
    return [true, name];
  } catch (e) { return [false, `${name}\n   ${e.message}`]; }
}));
results.forEach(([ok, name]) => console.log(ok ? 'ok  ' : 'FAIL', name));
await browser.close();
await server.close();
process.exit(results.every(([ok]) => ok) ? 0 : 1);
