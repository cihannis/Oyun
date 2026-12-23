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
  p.games = 4;
  assert.equal(P.shouldShowInterstitial(p, now), false);
  p.games = 5;
  assert.equal(P.shouldShowInterstitial(p, now), true);
  p.gamesAtLastAd = 5; p.lastAdAt = now; p.games = 7;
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

test('bölüm ödülü bir kez verilir, resim 6 bölümde tamamlanır', () => {
  const p = P.newProfile();
  p.gems = 0;
  assert.deepEqual(P.winLevel(p, 0, 3), { gems: 11, picture: -1 });
  assert.deepEqual(P.winLevel(p, 0, 2), { gems: 0, picture: -1 });
  assert.equal(p.levelStars[0], 3);
  for (let i = 1; i < 5; i++) P.winLevel(p, i, 1);
  assert.deepEqual(P.winLevel(p, 5, 1), { gems: 47, picture: 0 });
  assert.equal(P.nextLevel(p), 6);
});

test('haftalık etkinlik sırayla alınır, pazartesi sıfırlanır', () => {
  const p = P.newProfile();
  const sunday = new Date(2027, 0, 3, 23);
  P.ensureWeek(p, sunday);
  p.weekly.n = 80;
  assert.deepEqual([P.claimWeekly(p), P.claimWeekly(p), P.claimWeekly(p)], [15, 25, 0]);
  P.ensureWeek(p, sunday);
  assert.equal(p.weekly.n, 80);
  P.ensureWeek(p, new Date(2027, 0, 4, 0, 5));
  assert.deepEqual([p.weekly.n, p.weekly.claimed], [0, 0]);
});

test('takılan oyuncuya yardım yalnızca sıradaki bölümde ve sınırlı', () => {
  const p = P.loadProfile(null);
  const level = { board: [], goals: [], moves: 10, help: 0.8 };
  assert.equal(P.easedLevel(p, 0, level), level);
  p.fails = 1;
  assert.equal(P.easedLevel(p, 0, level).moves, 12);
  p.fails = 9;
  assert.equal(P.easedLevel(p, 0, level).moves, 16);
  assert.equal(P.easedLevel(p, 1, level), level);
});

test('hatırlatma yalnızca izin varsa, hep gelecekte ve akşam 19:00', () => {
  const p = P.newProfile();
  const now = new Date(2027, 0, 31, 22, 15);
  assert.deepEqual(P.reminderPlan(p, now), []);
  p.reminders = true;
  const plan = P.reminderPlan(p, now);
  assert.deepEqual(plan.map((r) => [r.at.getMonth(), r.at.getDate(), r.at.getHours()]), [[1, 1, 19], [1, 3, 19], [1, 7, 19]]);
});

test('puan isteme: iki pencere sonra ve 60 günde bir', () => {
  const p = P.newProfile();
  const now = Date.now();
  p.levelStars = Array(6).fill(3);
  assert.equal(P.shouldAskReview(p, now), false);
  p.levelStars = Array(12).fill(3);
  assert.equal(P.shouldAskReview(p, now), true);
  p.reviewAt = now - 86_400_000;
  assert.equal(P.shouldAskReview(p, now), false);
});
