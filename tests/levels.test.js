import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/core/levels.js';
import { PICTURES, partOf } from '../src/ui/pictures.js';
import { LEVELS_PER_PICTURE } from '../src/core/profile.js';
import { fullLines, hasGem, iceOf, isKey, isLock } from '../src/core/board.js';

test('bütün bölümler geçerli ve her pencerenin altı bölümü var', () => {
  assert.equal(LEVELS.length, PICTURES.length * LEVELS_PER_PICTURE);
  LEVELS.forEach((l, i) => {
    const at = `bölüm ${i + 1}`;
    assert.equal(l.board.length, 64, at);
    assert.equal(fullLines(l.board).cells.length, 0, `${at} dolu çizgiyle başlamaz`);
    assert.ok(l.moves >= 4 && l.goals.length && l.help > 0, at);
    const need = (type) => l.goals.find((g) => g.type === type)?.need ?? 0;
    assert.equal(l.board.filter(iceOf).length, need('ice'), at);
    assert.equal(l.board.filter(isLock).length, need('locks'), at);
    assert.equal(l.board.some(isKey), need('locks') > 0, `${at} kilit varsa anahtar da var`);
    if (!need('stars')) assert.ok(!l.board.some(hasGem), at);
  });
});

test('resimler 12x12, renkleri tanımlı, adları tekrarsız', () => {
  assert.equal(new Set(PICTURES.map((p) => p.id)).size, PICTURES.length);
  for (const p of PICTURES) {
    assert.equal(p.rows.length, 12, p.id);
    for (const row of p.rows) {
      assert.equal(row.length, 12, `${p.id}: ${row}`);
      for (const ch of row) assert.ok(p.colors[ch], `${p.id}: ${ch}`);
    }
  }
  const parts = new Array(LEVELS_PER_PICTURE).fill(0);
  for (let i = 0; i < 144; i++) parts[partOf(i)]++;
  assert.ok(Math.min(...parts) > 12);
});
