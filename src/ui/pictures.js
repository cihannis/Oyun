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
  P('sun', '#5cbdf0', { y: '#ffd43b', o: '#ff9a2e', k: '#4a2c1a', p: '#ff8a6b', r: '#d9482b' },
    '.....o', '.o...o', '..o.yy', '...yyy', '..yyyy', 'ooykyy', 'ooypyy', '..yyyr', '...yyy', '..o.yy', '.o...o', '.....o'),
  P('frog', '#2c6fa8', { g: '#4fbf4a', d: '#2b8a3a', w: '#ffffff', k: '#1b2a1f', p: '#ff9aa8', r: '#a8323f', l: '#c9f09a' },
    '......', '.ggg..', 'gwwgg.', 'gwkggg', 'gggggg', 'gggggg', 'gpgggg', 'grrrrr', '.ggggg', '.gllll', 'ggglll', 'ddgggg'),
  P('strawberry', '#ffe3b3', { r: '#ee3b4b', s: '#ffe27a', g: '#36a24f' },
    '.....g', '..gg.g', '.ggggg', '.rrggg', 'rrrrgr', 'rsrrrr', 'rrrsrr', '.rrrrs', '.rsrrr', '..rrsr', '...rrr', '....rr'),
  P('duck', '#9fdcf6', { y: '#ffd53d', d: '#f0a91f', o: '#ff7f2a', k: '#2a2030', b: '#2f8fd0' },
    '............', '......yyy...', '.....yyyyy..', '.....yykyyoo', '.....yyyyyoo', 'y.....yyyy..', 'yy..yyyyyy..', 'yyyyyyyyyyy.', 'yyydddddyyy.', '.yyyddddyyy.', 'bbbyyyyyybbb', 'bbbbbbbbbbbb'),
  P('cactus', '#ffb56b', { g: '#2f9e5b', l: '#6fd07f', p: '#ff4f93', t: '#c1552f', s: '#f0d08a', d: '#8c3a20' },
    '.....p', '....gg', '....gl', '.g..gl', '.g..gl', '.gg.gl', '.ggggl', '..gggl', '....gl', '..dddd', '...ttt', 'ssstts'),
  P('icecream', '#7fd6c2', { p: '#ff7fb0', m: '#ffc1da', v: '#fff0c9', w: '#ffffff', c: '#e0a05a', d: '#b87434', r: '#e02c45' },
    '.....r', '....rr', '...ppp', '..pppp', '..pmpp', '.vvvvv', '.vwvvv', '..cdcd', '..dcdc', '...cdc', '....cd', '.....c'),
  P('sailboat', '#a9dcf5', { k: '#5b3a24', w: '#ffffff', r: '#f0483e', h: '#9c5a30', b: '#2273b9' },
    '.....k......', '....wkr.....', '...wwkrr....', '...wwkrrr...', '..wwwkrrrr..', '..wwwkrrrrr.', '.wwwwkrrrrr.', '.....k......', 'hhhhhhhhhhhh', '.hhhhhhhhhh.', 'bbhhhhhhhhbb', 'bbbbbbbbbbbb'),
  P('ladybug', '#86cf5f', { r: '#ea3434', k: '#241c26', w: '#ffffff' },
    '..k...', '...k..', '...kkk', '..kwkk', '.rrrrk', 'rrkrrk', 'rkkrrk', 'rrrrrk', 'rrrkrk', '.rkkrk', '.rrrrk', '...rrk'),
  P('house', '#ffc99a', { r: '#d8433b', w: '#fff3df', b: '#58b7ec', d: '#8a4f2c', g: '#4caf50' },
    '......', '.....r', '....rr', '...rrr', '..rrrr', '.rrrrr', '.wwwww', '.wbbww', '.wbbwd', '.wwwwd', '.wwwwd', 'gggggg'),
  P('panda', '#8fd06f', { w: '#ffffff', k: '#24222e', e: '#ffffff', p: '#ffb0bd' },
    'kk....', 'kkkwww', 'kkwwww', '.wwwww', 'wwwwww', 'wkkkww', 'wkekww', 'wkkwwk', 'wpwwww', '.wwwwk', '..wwww', '...kkk'),
  P('cherry', '#ffe4ec', { r: '#e3263f', l: '#ff8f9d', d: '#a81430', g: '#43a853', t: '#6f8a34' },
    '.....g', '.ggggt', '..gggt', '....t.', '...t..', '..t...', '.rrr..', 'rrlrr.', 'rlrrr.', 'rrrrr.', 'drrrd.', '.ddd..'),
  P('fish', '#1d64a6', { o: '#ff8b2b', w: '#ffffff', k: '#1c1a24', y: '#ffd23f', c: '#ff5d7a' },
    '.....yyy....', '...ooooo....', '..ooowooo..o', '.oooowooo.oo', '.okoowoowooo', 'ooooowoowooo', '.oooowoowooo', '.oooowooo.oo', '..ooowooo..o', '...ooooo....', 'c....yyy..c.', 'cc.c.....cc.'),
  P('snowman', '#2a4a90', { k: '#1b1b2a', w: '#ffffff', o: '#ff8a2b', r: '#e63946', s: '#bfe0ff' },
    '....kk', '.s..kk', '...kkk', '....ww', '...wkw', 's..wwo', '...rrr', '..wwww', '.wwwwk', '.wwwww', '.wwwwk', 'ssswww'),
  P('balloon', '#7cc8f5', { r: '#ef4444', o: '#ff9330', y: '#ffd84a', t: '#8a5a34', b: '#a86a3a', c: '#ffffff' },
    '...ryy', '..rryy', '.orryy', '.orryy', '.orryy', '..rryy', '...ryy', '....ry', '....t.', 'cc..bb', 'ccc.bb', '......'),
  P('turtle', '#9fe0e6', { g: '#3aa65a', d: '#1f7340', l: '#a9dc6a', k: '#22301f', s: '#f0cf86' },
    '............', '...gggg.....', '..gdggdgg...', '.ggddgddggll', '.gdgggggdlkl', 'ggddgggddlll', 'gggdgdgggll.', 'dddddddddl..', '.lll...lll..', '.ll.....ll..', 'ssssssssssss', 'ssssssssssss'),
  P('robot', '#45378a', { s: '#cfd6e6', c: '#3fe0ff', r: '#ff5252', d: '#6b7590', y: '#ffd23f' },
    '.....r', '.....s', '..ssss', '..sccs', '.rsccs', '..ssss', '..sddd', '....ss', '.sssss', 's.ssyy', 's.ssss', '..dd..'),
  P('moon', '#1f2860', { y: '#ffe066', o: '#e8b52e', s: '#ffffff' },
    '....yyyy..s.', '..yyyy......', '.yyyy....s..', '.yyy........', 'yyyy...s....', 'yyyy......s.', 'yoyy........', 'yyyyy....s..', '.yoyyy.....y', '.yyyyyyyyyy.', '..yyyyoyyy..', '....yyyy....'),
  P('bee', '#a6e08a', { y: '#ffd02e', k: '#2a2230', w: '#eaf7ff', f: '#ff6fa3' },
    '............', '...www.www..', '..wwwwwwww..', '..wwwwwwww..', '...wwwwww.k.', '..ykyykyyyk.', '.yykyykyyyy.', 'kyykyykyykyy', '.yykyykyyyy.', '..ykyykyyy..', '............', '.f..f....f..'),
  P('crown', '#7a2358', { y: '#ffcc33', d: '#d9971a', r: '#ff3b57', b: '#4aa8ff' },
    '......', '.....r', 'b....y', 'y...yy', 'yy..yy', 'yyyyyy', 'yyyyyr', 'ybyyrr', 'yyyyyr', 'dddddd', 'yryyby', 'dddddd'),
  P('dino', '#ffd9a0', { g: '#4db35a', d: '#ff7d3b', k: '#1f2a1c', l: '#c8ec9c', s: '#c98b4e' },
    '......gggg..', '.....ggkggg.', '....dgggggg.', '....dggg....', '...dggggl...', 'd..dggglll..', 'gd.dggglg...', 'ggddggglll..', '.ggggggll...', '..gggggll...', '...gg.gg....', 'sssggsggssss'),
  P('watermelon', '#ffdf8e', { g: '#2e9b4b', w: '#d8f5c0', r: '#f4425a', k: '#2b1a20' },
    '......', '......', 'gwrrrr', 'gwrkrr', 'gwrrrr', 'ggwrrk', '.gwrrr', '.ggwkr', '..ggwr', '...ggw', '....gg', '......'),
  P('lighthouse', '#283a7a', { w: '#ffffff', r: '#ea3e3e', y: '#ffe36b', k: '#1a1f3d', h: '#7d6a5a', b: '#1f8ac0' },
    '.....r', '....rr', 'yyyyyy', '.yy.yy', '...kkk', '....ww', '....rr', '...www', '...rrr', '...www', 'bbhhhh', 'bbbbbb'),
  P('koala', '#74c27a', { g: '#a3adc0', p: '#ffb8c8', k: '#2a2c3a', w: '#eef1f7' },
    '......', '.gg...', 'gppggg', 'gppggg', 'gggggg', '.ggkgg', '.ggggk', '.gpggk', '.ggggk', '..gggg', '..gwww', '.ggwww'),
  P('rainbow', '#6aa9ee', { r: '#f04444', o: '#ff9430', y: '#ffe04a', g: '#46c065', b: '#2f6fe0', v: '#9b5cf0', w: '#ffffff' },
    '..rrrr', '.rrooo', 'rrooyy', 'rooyyg', 'royygg', 'royggb', 'roygbb', 'roygbv', 'roygbv', 'wwwwbv', 'wwwww.', '.www..'),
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
