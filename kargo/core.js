// Kargo bulmacası kuralları. Çizim ve zaman bilmez; her hamle bir olay listesi döndürür.
// Yönler: 0 sağ, 1 aşağı, 2 sol, 3 yukarı. (x,y) aracın sol üst hücresidir.
// Koli: 1..6 renk numarası ya da [a,b,c] = açılınca 1., 2., 3. bandın önüne düşen büyük koli.
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const cap = (t) => t.len * 2;

export function cellsOf(t) {
  const h = t.d % 2 === 0;
  return Array.from({ length: t.len }, (_, i) => (h ? [t.x + i, t.y] : [t.x, t.y + i]));
}

/** Aracın önünden otoparkın kenarına kadar olan hücreler. */
export function pathOf(t, cols, rows) {
  const [dx, dy] = DIRS[t.d];
  const cells = cellsOf(t);
  let [x, y] = dx + dy > 0 ? cells.at(-1) : cells[0];
  const out = [];
  for (x += dx, y += dy; x >= 0 && y >= 0 && x < cols && y < rows; x += dx, y += dy) out.push([x, y]);
  return out;
}

export class Sim {
  constructor(level) {
    this.level = level;
    this.gone = level.trucks.map(() => false); // otoparktan çıktı mı
    this.fill = level.trucks.map(() => 0);
    this.docks = new Array(level.docks).fill(null);
    this.lanes = level.lanes.map((l) => l.slice());
    this.status = 'play';
  }

  /** Yolu kapatan ilk aracın numarası, yoksa -1 */
  blocker(i) {
    const { trucks, cols, rows } = this.level;
    for (const [x, y] of pathOf(trucks[i], cols, rows)) {
      const k = trucks.findIndex((t, j) => !this.gone[j] && j !== i && cellsOf(t).some(([a, b]) => a === x && b === y));
      if (k >= 0) return k;
    }
    return -1;
  }

  canSend(i, crane = false) {
    return this.status === 'play' && !this.gone[i] && this.docks.includes(null) && (crane || this.blocker(i) < 0);
  }

  send(i, crane = false) {
    if (!this.canSend(i, crane)) return null;
    const dock = this.docks.indexOf(null);
    this.gone[i] = true;
    this.docks[dock] = i;
    return [{ type: 'park', truck: i, dock }, ...this.resolve()];
  }

  addDock() {
    this.docks.push(null);
    if (this.status === 'lose') this.status = 'play';
  }

  resolve() {
    const events = [];
    const { trucks } = this.level;
    for (let again = true; again;) {
      again = false;
      const big = this.lanes.findIndex((l) => Array.isArray(l[0]));
      if (big >= 0) {
        const items = this.lanes[big].shift();
        items.forEach((c, l) => this.lanes[l].unshift(c));
        events.push({ type: 'open', lane: big, items });
        again = true;
        continue;
      }
      for (let l = 0; l < this.lanes.length && !again; l++) {
        // Aynı renkten iki araç varsa dolmaya en yakın olan önce dolar.
        let best = -1;
        this.docks.forEach((t, d) => {
          if (t === null || trucks[t].c !== this.lanes[l][0]) return;
          const left = (k) => cap(trucks[this.docks[k]]) - this.fill[this.docks[k]];
          if (best < 0 || left(d) < left(best)) best = d;
        });
        if (best < 0) continue;
        const truck = this.docks[best];
        this.lanes[l].shift();
        this.fill[truck]++;
        events.push({ type: 'load', lane: l, dock: best, truck });
        if (this.fill[truck] === cap(trucks[truck])) {
          this.docks[best] = null;
          events.push({ type: 'leave', dock: best, truck });
        }
        again = true;
      }
    }
    if (this.lanes.every((l) => !l.length) && this.gone.every(Boolean)) this.status = 'win';
    else if (!this.docks.includes(null)) this.status = 'lose';
    return events;
  }
}
