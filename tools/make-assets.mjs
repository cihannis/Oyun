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
const bg = 'position:fixed;inset:0;display:grid;place-items:center;background:linear-gradient(160deg,#173a5e,#0b1f38)';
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
  <div style="${bg};grid-auto-flow:column;justify-content:center;gap:56px">${mark(330)}<h1 style="font:800 116px/1 B;color:#f6f3ea;letter-spacing:-.02em">Vitrayo</h1></div>`));
await Promise.all(jobs);

// Mağaza ekran görüntüleri (1080x2160), gerçek oyundan
const server = await createServer({ server: { port: 5198 }, logLevel: 'error' });
await server.listen();
const LEVELS_DONE = (n) => Array.from({ length: n }, (_, i) => (i % 4 === 2 ? 2 : 3));
const shot = async (lang, name, extra, act) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 3, locale: lang });
  const profile = { v: 1, tutorial: true, gems: 320, best: 12850, themes: ['aurora', 'sunset', 'ocean', 'candy', 'gold'], ...extra };
  await ctx.addInitScript((p) => { localStorage['CapacitorStorage.vitrayo.profile'] = p; }, JSON.stringify(profile));
  const page = await ctx.newPage();
  await page.goto('http://localhost:5198/');
  await page.waitForSelector('.home');
  await act(page);
  await page.evaluate(() => document.querySelector('.toast')?.remove());
  const dir = `store/${lang.slice(0, 2)}`;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png` });
  await ctx.close();
};
const wait = (ms) => (page) => page.waitForTimeout(ms);
const open = (go) => async (page) => { await page.click(`.nav [data-go=${go}]`); await page.waitForTimeout(400); };
/** Bölümü hazır bir tahtayla açar; '.' boş, 1-5 renk, a-e yıldızlı, i ince buz, k kalın buz, A anahtar, L kilit, W taş. */
const staged = (rows, combo, drop) => async (page) => {
  await page.click('[data-go=level]');
  const p = await page.evaluate(([board, combo]) => {
    const { game, stage } = window.__game;
    const val = (ch, i) => (ch === '.' ? 0 : ch === 'i' ? 16 + 1 + (i % 5) : ch === 'k' ? 32 + 4 : ch === 'W' ? 256 : ch === 'A' ? 64 + 2 : ch === 'L' ? 128 + 1 + (i % 5) : ch >= 'a' ? 8 + ch.charCodeAt(0) - 96 : Number(ch));
    game.state.board = [...board].map(val);
    game.state.combo = combo;
    game.state.tray = [{ s: 9, c: 3, g: -1 }, { s: 0, c: 2, g: -1 }, { s: 25, c: 5, g: -1 }];
    stage.setState(game.state);
    const s = stage;
    const b = s.canvas.getBoundingClientRect();
    return [b.left + s.x0 + s.size / 2, b.top + s.trayY, b.left + s.x0 + 5.5 * s.cs, b.top + s.y0 + (6 + 1 + 1.3) * s.cs];
  }, [rows.join(''), combo]);
  await page.waitForTimeout(450);
  if (!drop) return;
  await page.mouse.move(p[0], p[1]);
  await page.mouse.down();
  await page.mouse.move(p[2], p[3], { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(210);
};
const mixed = ['11..2233', '1b3.223.', '..3.5e5.', '44i..i..', '44i..i11', '.3333.11', '2b222.22', '55.11444'];
await Promise.all(['tr-TR', 'en-US'].flatMap((l) => [
  shot(l, '1-window', { levelStars: LEVELS_DONE(17) }, wait(300)),
  shot(l, '2-combo', { levelStars: LEVELS_DONE(28) }, staged(mixed, 5, true)),
  shot(l, '3-locks', { levelStars: LEVELS_DONE(29), theme: 'ocean' }, staged(['W.i..i.W', '.L....L.', 'i..bb..i', '1A3..152', '231..3A1', 'i..bb..i', '.L....L.', 'W.i..i.W'], 0, false)),
  shot(l, '4-windows', { levelStars: LEVELS_DONE(112) }, open('collection')),
  shot(l, '5-endless', { levelStars: LEVELS_DONE(9), theme: 'candy', run: { board: [...mixed.join('')].map((c) => (c === '.' ? 0 : c === 'i' ? 5 : c >= 'a' ? c.charCodeAt(0) - 88 : Number(c))), tray: [{ s: 2, c: 3, g: -1 }, { s: 0, c: 2, g: 0 }, { s: 25, c: 5, g: -1 }], score: 8460, gems: 12, lines: 41, combo: 4, idle: 0, best: 7, moves: 96, revives: 0 } },
    async (page) => { await page.click('[data-go=endless]'); await page.waitForTimeout(500); }),
  shot(l, '6-daily', { levelStars: LEVELS_DONE(40), theme: 'gold' }, open('daily')),
]));
await server.close();
await browser.close();
