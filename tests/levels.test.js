import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/core/levels.js';
import { fullLines, hasGem, iceOf } from '../src/core/board.js';

test('60 bölüm geçerli', () => {
  assert.equal(LEVELS.length, 60);
  LEVELS.forEach((l, i) => {
    assert.equal(l.board.length, 64);
    assert.equal(fullLines(l.board).cells.length, 0, `bölüm ${i + 1} dolu çizgiyle başlamaz`);
    assert.ok(l.moves >= 4 && l.goals.length);
    const ice = l.goals.find((g) => g.type === 'ice');
    assert.equal(l.board.filter(iceOf).length, ice?.need ?? 0);
    if (!l.goals.some((g) => g.type === 'stars')) assert.ok(!l.board.some(hasGem));
  });
});
