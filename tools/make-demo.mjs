// Tarayıcıda açılabilen tek dosyalık demo üretir: node tools/make-demo.mjs → dist-demo/index.html
import { build } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const out = await build({
  base: './', logLevel: 'error',
  build: { write: false, target: 'es2022', assetsInlineLimit: 1e7, rollupOptions: { output: { codeSplitting: false } } },
});
const files = out.output;
const js = files.find((f) => f.type === 'chunk').code.replaceAll('</script', '<\\/script');
const css = files.find((f) => f.fileName.endsWith('.css')).source
  .replace(/,\s*url\(["']?data:font\/woff;[^)]*\)\s*format\(["']woff["']\)/g, '');
mkdirSync('dist-demo', { recursive: true });
writeFileSync('dist-demo/index.html', `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><title>Vitrayo</title>
<meta name="claude:search" content="Vitrayo, 8x8 tahtada oynanan vitray temalı bir blok bulmacası. Renkli camları sürükleyip çizgi doldurur, 204 bölümde karanlık pencereleri aydınlatırsın. Macera ve sonsuz mod, koyu zeminde parlayan camlar. Stained glass block puzzle demo.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<style>${css}</style></head><body><div id="app"></div><script type="module">${js}</script></body></html>`);
