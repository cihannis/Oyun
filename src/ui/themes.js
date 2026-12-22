// colors: 5 blok rengi. bg/panel/cell: arka plan, panel ve boş hücre.
export const PALETTES = {
  aurora: { bg: ['#0b2230', '#123c42'], panel: '#0f2d3a', cell: '#16404c', accent: '#ffc247', colors: ['#ff6b5e', '#ffc247', '#35d6a0', '#3fa9f5', '#b07cff'] },
  sunset: { bg: ['#3a1530', '#7a2f3c'], panel: '#45203a', cell: '#5d2d47', accent: '#ffb45c', colors: ['#ff5f7a', '#ffb13d', '#ffe9a8', '#7fd1c7', '#a06bff'] },
  ocean: { bg: ['#052a4f', '#0a5f82'], panel: '#083a63', cell: '#0f4d78', accent: '#7df0e0', colors: ['#ff8a70', '#ffe066', '#4fe3c1', '#58b8ff', '#e79bff'] },
  candy: { bg: ['#ffd9e6', '#ffeccf'], panel: '#ffffff', cell: '#f7dfe8', accent: '#e23e78', ink: '#4c2036', colors: ['#ff4f86', '#ff9d2e', '#27c08a', '#3d9df2', '#9a63f0'] },
  gold: { bg: ['#14110c', '#2e2413'], panel: '#211a10', cell: '#33291a', accent: '#f2c14e', colors: ['#d9483b', '#f2c14e', '#3fae7c', '#4c8fd6', '#efe6d2'] },
};

export function applyTheme(id) {
  const p = PALETTES[id];
  const s = document.documentElement.style;
  s.setProperty('--bg1', p.bg[0]);
  s.setProperty('--bg2', p.bg[1]);
  s.setProperty('--panel', p.panel);
  s.setProperty('--cell', p.cell);
  s.setProperty('--accent', p.accent);
  s.setProperty('--ink', p.ink ?? '#f6f3ea');
  s.setProperty('--on-accent', p.ink ? '#ffffff' : '#2a1c06');
  return p;
}
