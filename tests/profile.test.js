import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/core/profile.js';

const day = (n) => new Date(2027, 0, n, 12);

test('günlük ödül: günde bir, seri artar, kaçırınca sıfırlanır', () => {
  const p = P.newProfile();
  p.gems = 0;
  assert.equal(P.claimDaily(p, day(1)), 10);
  assert.equal(P.claimDaily(p, day(1)), 0);
  assert.equal(P.claimDaily(p, day(2)), 15);
  assert.equal(P.claimDaily(p, day(4)), 10);
  assert.equal(p.gems, 35);
});

test('7. gün büyük ödül, 8. gün başa döner', () => {
  const p = P.newProfile();
  const got = Array.from({ length: 8 }, (_, i) => P.claimDaily(p, day(i + 1)));
  assert.deepEqual(got, [...P.DAILY_REWARDS, 10]);
});

test('görevler: günde 3 farklı, ilerler, bir kez alınır', () => {
  const p = P.newProfile();
  P.ensureMissions(p, () => 0, day(1));
  assert.equal(new Set(p.missions.list.map((m) => m.id)).size, 3);
  assert.equal(P.claimMission(p, 0), 0);
  P.progress(p, 'lines', 10);
  assert.equal(P.progress(p, 'lines', 10), true);
  assert.equal(P.claimMission(p, 0), 10);
  assert.equal(P.claimMission(p, 0), 0);
  const list = p.missions.list;
  P.ensureMissions(p, () => 0, day(1));
  assert.equal(p.missions.list, list);
  P.ensureMissions(p, () => 0, day(2));
  assert.equal(p.missions.list[0].n, 0);
});

test('geçiş reklamı sıklık sınırları', () => {
  const p = P.newProfile();
  const now = 1e12;
  p.games = 2;
  assert.equal(P.shouldShowInterstitial(p, now), false);
  p.games = 3;
  assert.equal(P.shouldShowInterstitial(p, now), true);
  p.gamesAtLastAd = 3; p.lastAdAt = now; p.games = 5;
  assert.equal(P.shouldShowInterstitial(p, now + 60_000), false);
  assert.equal(P.shouldShowInterstitial(p, now + 200_000), true);
  p.removeAds = true;
  assert.equal(P.shouldShowInterstitial(p, now + 200_000), false);
});

test('satın alma aynı işlem için bir kez teslim edilir', () => {
  const p = P.newProfile();
  p.gems = 0;
  assert.equal(P.grantPurchase(p, { gems: 200 }, 'GPA.1'), true);
  assert.equal(P.grantPurchase(p, { gems: 200 }, 'GPA.1'), false);
  assert.equal(p.gems, 200);
  P.grantPurchase(p, { gems: 500, removeAds: true }, 'GPA.2');
  assert.equal(p.gems, 700);
  assert.equal(p.removeAds, true);
});

test('ücretsiz elmas günlük sınırlı; bakiye eksiye düşmez', () => {
  const p = P.newProfile();
  p.gems = 0;
  for (let i = 0; i < 5; i++) assert.equal(P.claimFreeGems(p, day(1)), 15);
  assert.equal(P.claimFreeGems(p, day(1)), 0);
  assert.equal(P.claimFreeGems(p, day(2)), 15);
  assert.equal(P.spend(p, 1000), false);
  assert.equal(p.gems, 90);
});

test('bozuk kayıt sıfırdan başlatır, eski kayıt tamamlanır', () => {
  assert.equal(P.loadProfile('{bozuk').gems, 50);
  assert.equal(P.loadProfile(null).gems, 50);
  const p = P.loadProfile('{"gems":7}');
  assert.equal(p.gems, 7);
  assert.equal(p.theme, 'aurora');
});
