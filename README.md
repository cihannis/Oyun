# Vitrayo
Vitray temalı 8x8 blok bulmacası: 204 macera bölümü, sonsuz mod, 34 pencere. Android (Capacitor), AdMob ve Google Play Billing.

- `npm install`, `npm run dev`: tarayıcıda çalıştır
- `npm test`, `npm run test:e2e`: testler (e2e için Playwright gerekir)
- `npm run sync`: Android projesine aktar
- `npm run assets`: simge ve mağaza görsellerini üret
- `npm run levels`: macera bölümlerini bot ölçümüyle yeniden üret
- `node tools/measure.mjs`: acemi ve iyi oyuncu botuyla zorluk ölçümü
- `npm run demo`: tek dosyalık web demosu

Yayınlama adımları: [YAYINLAMA.md](YAYINLAMA.md)

## Kaptank (deneme)

`tank/` klasöründe, eski ev konsolu tank oyunlarının tarzında, çizimi, sesleri ve haritaları özgün bir deneme. Kaptan tanklar adadaki hazineyi korsan tanklardan korur. Tek kişilik 10 bölüm, aynı telefonda iki kişilik birlikte savunma ve düello.

- `npm run tank`: tarayıcıda açar
- `npm run test:tank`: uçtan uca test
- `node tank/tools/measure.mjs`: bölümlerin zorluk ölçümü

## Gölge Timi (deneme)

`golge/index.html`: tek dosyalık, dokunmatik gizlilik ve taktik oyunu. Yeşil Bere ve Nişancı gece bir üsse sızar, radarı sabote eder, çıkışa ulaşır. Çizim, ses ve harita kodla üretilir; dışarıdan dosya istemez. Kurallar `<script id="core">` içindedir ve ekrandan bağımsız test edilir. "Gölge Timi" çalışma adıdır.

- `npm run golge`: tarayıcıda açar (dosyaya çift tıklamak da yeter)
- `npm run test:golge`: gerçek dokunuşlarla uçtan uca test (Playwright gerekir)

Simgeler Lucide (ISC); yazı tipleri Saira Stencil One ve Barlow Condensed (SIL OFL).

## Araca Yansıt

`yansit/`: telefon ekranını Android Auto üzerinden araca yansıtan ayrı Android uygulaması. Ayrıntılar: [yansit/README.md](yansit/README.md)
