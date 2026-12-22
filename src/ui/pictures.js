// Vitray resimleri: 12x12. 6 harflik satırlar aynalanır, 12 harflikler olduğu gibi çizilir.
const P = (id, sky, colors, ...rows) => ({
  id, colors: { '.': sky, ...colors },
  rows: rows.map((r) => (r.length === 6 ? r + [...r].reverse().join('') : r)),
});

export const PICTURES = [
  P('heart', '#2b3f86', { r: '#ef3d55', l: '#ff8fa0', d: '#b81f45' },
    '......', '..rr..', '.rlrr.', 'rllrrr', 'rlrrrr', 'rrrrrr', 'drrrrr', '.drrrr', '..drrr', '...drr', '....dr', '.....d'),
  P('mushroom', '#2f7fb8', { r: '#e8433f', w: '#fff1d6', s: '#f5cf9a', k: '#4a2c2a', g: '#3fa657' },
    '......', '....rr', '..rrrr', '.rwwrr', '.rwwrr', 'rrrrrw', 'rwrrrw', 'rrrrrr', '...sss', '...sks', '...sss', 'gggsss'),
  P('cat', '#3c6e71', { o: '#f79a3e', d: '#d86c1f', w: '#fff0dc', k: '#2a2536', p: '#ff7f93' },
    '......', '.o....', '.oo...', '.opooo', '.ooood', 'oooood', 'ookooo', 'ookooo', 'owwwwp', 'oowwwk', '.ooooo', '..oooo'),
  P('tulip', '#8fd0e8', { p: '#f2498c', m: '#ffa3c7', d: '#b8246a', g: '#2f9a55', l: '#63c46d' },
    '......', '..p..p', '..pp.p', '..pmpp', '..pmpp', '..dppp', '...dpp', '.....g', '.g...g', '.lg..g', '..lggg', '....lg'),
  P('whale', '#ffcf8a', { s: '#ffffff', b: '#2f74d0', l: '#6fb0f2', w: '#dff1ff', k: '#14213d', v: '#1fa5a0' },
    '............', '...s.s......', '....s.......', '....s.....b.', '..bbbbb..bbb', '.bllllbb..b.', 'bblllbbbb.b.', 'bkbbbbbbbbb.', 'bbbbbbbbbb..', 'wwwwwbbbb...', '.wwwwwbb....', 'vvvvvvvvvvvv'),
  P('rocket', '#2a2a66', { r: '#ee4450', w: '#f4f1ff', b: '#4cc3f5', o: '#ff9a2e', y: '#ffe25a', s: '#cfd3f7' },
    '.y...r', '....rr', '....sw', 'y..sww', '...sbb', '...sbb', '...sww', '..rsww', '.rrsww', '.rr.oo', '.r..oy', '.....y'),
  P('owl', '#4b3b8f', { b: '#a9683b', d: '#7b4526', c: '#f6d9a8', y: '#ffd23f', k: '#231a2e', o: '#ff9130' },
    '.b....', '.bb...', '.bbbbb', 'bbcccb', 'bcyycb', 'bcykcb', 'bcyycb', 'bbccco', 'dbbbbo', 'dbcbcb', 'dbbcbc', '.boobb'),
  P('fox', '#1f7a6d', { o: '#f4742b', d: '#c9501a', w: '#fff3e2', k: '#2b2130' },
    'k.....', 'oo....', 'odo...', 'oddooo', 'oooooo', 'oooooo', 'ookooo', 'wokooo', 'wwwooo', '.wwwwo', '..wwwk', '....wk'),
  P('butterfly', '#bfe3a1', { k: '#35263f', p: '#8a4be0', v: '#c08cff', y: '#ffd84d', o: '#ff7a45' },
    '......', '....k.', 'ppp..k', 'pvvp.k', 'pvyvpk', 'pvyyvk', '.pvvpk', '..pppk', '.ooook', '.oyyok', '.ooo.k', '..o...'),
  P('penguin', '#7cc7f0', { k: '#27304f', w: '#ffffff', o: '#ff9d2b', e: '#0f1426', p: '#ffb3c1', i: '#e4f5ff' },
    '...kkk', '..kkkk', '..kwwk', '..kwek', '..kpwo', '.kkwwo', '.kkwww', 'kkwwww', 'kkwwww', 'k.kwww', '..kkww', 'iiooii'),
];

const PARTS = 6;
/** Hücrenin hangi bölümle aydınlanacağı (0..5): resim boyunca dağınık, bu yüzden merak uyandırır. */
export const partOf = (i) => (((i * 73) ^ (i >> 3) * 29) % 97) % PARTS;

const mix = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

/** Cam parçası: kurşun çerçeve içinde ışık geçiren cam. glow 0 karanlık, 1 aydınlık. */
function pane(g, x, y, s, hex, glow, seed) {
  const m = Math.max(0.6, s * 0.05);
  g.fillStyle = '#17151f';
  g.fillRect(x, y, s + 0.5, s + 0.5);
  if (glow > 0) {
    const grad = g.createRadialGradient(x + s * 0.38, y + s * 0.32, s * 0.05, x + s / 2, y + s / 2, s * 0.8);
    grad.addColorStop(0, mix(hex, 0.42));
    grad.addColorStop(0.45, hex);
    grad.addColorStop(1, mix(hex, -0.22 - (seed % 5) * 0.03));
    g.globalAlpha = glow;
    g.fillStyle = grad;
    g.fillRect(x + m, y + m, s - 2 * m, s - 2 * m);
    g.globalAlpha = glow * 0.22;
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(x + m, y + s * 0.62);
    g.lineTo(x + s * 0.62, y + m);
    g.lineTo(x + s * 0.8, y + m);
    g.lineTo(x + m, y + s * 0.8);
    g.fill();
    g.globalAlpha = 1;
  }
  if (glow < 1) {
    g.globalAlpha = 1 - glow;
    g.fillStyle = `hsl(228 18% ${18 + (seed * 7) % 5}%)`;
    g.fillRect(x + m, y + m, s - 2 * m, s - 2 * m);
    g.globalAlpha *= 0.26; // sönük cam, rengini belli belirsiz gösterir
    g.fillStyle = hex;
    g.fillRect(x + m, y + m, s - 2 * m, s - 2 * m);
    g.globalAlpha = 1;
  }
}

/** glow(part) → 0..1 */
export function paintPicture(canvas, pic, glow, size = canvas.clientWidth || 120) {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s = size / 12;
  pic.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const i = r * 12 + c;
    pane(g, c * s, r * s, s, pic.colors[ch], glow(partOf(i), i), i * 31 + r);
  }));
}
export const lit = (parts) => (part) => (part < parts ? 1 : 0);
