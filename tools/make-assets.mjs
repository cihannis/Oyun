// Uygulama simgeleri ve Play Store görsellerini üretir: node tools/make-assets.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const res = 'android/app/src/main/res';
const logo = readFileSync('src/ui/logo.svg', 'utf8');
const browser = await chromium.launch();

async function render(path, w, h, body, transparent = false) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;display:grid;place-items:center;overflow:hidden}svg{display:block}</style>${body}`);
  await page.screenshot({ path, omitBackground: transparent });
  await page.close();
}
const bg = 'position:fixed;inset:0;display:grid;place-items:center;background:linear-gradient(160deg,#0b2230,#1b5a5c)';
const mark = (px) => logo.replace('<svg', `<svg width="${px}" height="${px}"`);

const jobs = [];
for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const dir = `${res}/mipmap-${d}`;
  const s = 48 * k;
  jobs.push(render(`${dir}/ic_launcher_foreground.png`, 108 * k, 108 * k, mark(50 * k), true));
  jobs.push(render(`${dir}/ic_launcher.png`, s, s, `<div style="${bg};border-radius:22%">${mark(s * 0.66)}</div>`, true));
  jobs.push(render(`${dir}/ic_launcher_round.png`, s, s, `<div style="${bg};border-radius:50%">${mark(s * 0.56)}</div>`, true));
}
mkdirSync('store', { recursive: true });
jobs.push(render('store/icon-512.png', 512, 512, `<div style="${bg}">${mark(350)}</div>`));
const font = readFileSync('node_modules/@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2').toString('base64');
jobs.push(render('store/feature-1024x500.png', 1024, 500, `<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font})}</style>
  <div style="${bg};grid-auto-flow:column;justify-content:center;gap:56px">${mark(290)}<h1 style="font:800 116px/1 B;color:#f6f3ea;letter-spacing:-.02em">Lumablok</h1></div>`));
await Promise.all(jobs);

// Mağaza ekran görüntüleri (1080x2160), gerçek oyundan
const server = await createServer({ server: { port: 5198 }, logLevel: 'error' });
await server.listen();
const row = (s) => [...s].map(Number);
const board = ['11002233', '11302230', '00305550', '44305000', '44005011', '03333011', '22222022', '55011444'].flatMap(row);
board[4 * 8 + 4] += 8;
board[7 * 8 + 1] += 8;
const run = { board, tray: [{ s: 10, c: 3, g: 2 }, { s: 0, c: 2, g: -1 }, { s: 25, c: 5, g: -1 }], score: 8460, gems: 12, lines: 41, combo: 4, idle: 0, best: 7, moves: 96, revives: 0 };
const shot = async (lang, name, theme, act) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 3, locale: lang });
  const profile = { v: 1, tutorial: true, gems: 320, best: 12850, theme, themes: ['aurora', 'sunset', 'ocean', 'candy', 'gold'], run };
  await ctx.addInitScript((p) => { localStorage['CapacitorStorage.lumablok.profile'] = p; }, JSON.stringify(profile));
  const page = await ctx.newPage();
  await page.goto('http://localhost:5198/');
  await page.waitForSelector('.home');
  await act(page);
  const dir = `store/${lang.slice(0, 2)}`;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
  await ctx.close();
};
const play = async (page) => { await page.click('[data-go=play]'); await page.waitForTimeout(500); };
const dragDot = async (page, drop) => {
  await play(page);
  const p = await page.evaluate(() => {
    const s = window.__luma.stage;
    const b = s.canvas.getBoundingClientRect();
    return [b.left + s.x0 + s.size / 2, b.top + s.trayY, b.left + s.x0 + 5.5 * s.cs, b.top + s.y0 + (6 + 1 + 1.3) * s.cs];
  });
  await page.mouse.move(p[0], p[1]);
  await page.mouse.down();
  await page.mouse.move(p[2], p[3], { steps: 4 });
  await page.waitForTimeout(150);
  if (drop) { await page.mouse.up(); await page.waitForTimeout(250); }
};
const open = (go) => async (page) => { await page.click(`.nav [data-go=${go}]`); await page.waitForTimeout(400); };
await Promise.all(['tr-TR', 'en-US'].flatMap((l) => [
  shot(l, '1-game', 'aurora', (p) => dragDot(p, false)),
  shot(l, '2-combo', 'sunset', (p) => dragDot(p, true)),
  shot(l, '3-ocean', 'ocean', play),
  shot(l, '4-candy', 'candy', play),
  shot(l, '5-themes', 'gold', open('themes')),
  shot(l, '6-daily', 'aurora', open('daily')),
]));
await server.close();
await browser.close();
