// Zorluk ölçümü: node tank/tools/measure.mjs
import { World, mulberry32 } from '../core.js';
import { LEVELS } from '../levels.js';
import { makeBot } from '../bot.js';
for (const [i, l] of LEVELS.entries()) {
  const row = [0.35, 0.8].map((skill) => {
    let win = 0, cup = 0, time = 0;
    for (let k = 0; k < 24; k++) {
      const w = new World({ ...l, players: 1, seed: k + 1 });
      const bot = makeBot(skill, mulberry32(k + 50));
      while (w.status === 'play' && w.time < 300) w.step([bot(w, w.players[0])]);
      win += w.status === 'win'; cup += w.status === 'lose' && w.players[0].lives > 0; time += w.time;
    }
    return `%${Math.round(win / 24 * 100)} (kupa kaybı ${cup}, ${Math.round(time / 24)} sn)`;
  });
  console.log(String(i + 1).padStart(2), l.name.padEnd(10), 'acemi', row[0], '| iyi', row[1]);
}
