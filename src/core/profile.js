// Oyuncu ilerlemesi: elmas, temalar, günlük ödül, görevler, reklam sıklığı kuralları.
export const PRICES = { undo: 15, refresh: 30, hammer: 40, revive: 60 };
export const DAILY_REWARDS = [10, 15, 20, 25, 30, 40, 75];
export const THEMES = [
  { id: 'aurora', price: 0 },
  { id: 'sunset', price: 150 },
  { id: 'ocean', price: 250 },
  { id: 'candy', price: 400 },
  { id: 'gold', price: 700 },
];
export const AD_RULES = {
  graceGames: 2, // ilk 2 oyunda geçiş reklamı yok
  everyGames: 2, // en fazla 2 oyunda bir
  minGapMs: 150_000, // iki geçiş reklamı arası en az 2,5 dk
  freeGemsPerDay: 5,
  freeGems: 15,
};

export const MISSION_TYPES = [
  { id: 'lines', goals: [15, 25, 40], reward: [10, 15, 20] },
  { id: 'score', goals: [1000, 2500, 4000], reward: [10, 15, 25] },
  { id: 'combo', goals: [3, 4, 6], reward: [10, 15, 25] },
  { id: 'gems', goals: [3, 6, 10], reward: [10, 15, 20] },
  { id: 'games', goals: [2, 3, 4], reward: [10, 10, 15] },
];

export const newProfile = () => ({
  v: 1, gems: 50, best: 0, games: 0, lastAdAt: 0, gamesAtLastAd: 0,
  themes: ['aurora'], theme: 'aurora', removeAds: false,
  daily: { last: '', streak: 0 }, missions: { day: '', list: [] }, freeGems: { day: '', used: 0 },
  sound: true, haptics: true, tutorial: false, run: null, ledger: [],
});

export function loadProfile(raw) {
  const base = newProfile();
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return base;
    const p = { ...base, ...data };
    if (!Number.isFinite(p.gems) || p.gems < 0) p.gems = base.gems;
    return p;
  } catch {
    return base;
  }
}

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function yesterdayOf(d) {
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
}

/** Bugünkü ödül: { ready, index } — bir gün kaçırılırsa seri başa döner. */
export function dailyStatus(p, now = new Date()) {
  const today = dayKey(now);
  if (p.daily.last === today) return { ready: false, index: (p.daily.streak - 1) % 7 };
  const streak = p.daily.last === yesterdayOf(now) ? p.daily.streak : 0;
  return { ready: true, index: streak % 7, streak };
}

export function claimDaily(p, now = new Date()) {
  const st = dailyStatus(p, now);
  if (!st.ready) return 0;
  p.daily = { last: dayKey(now), streak: st.streak + 1 };
  p.gems += DAILY_REWARDS[st.index];
  return DAILY_REWARDS[st.index];
}

export function ensureMissions(p, rng = Math.random, now = new Date()) {
  const day = dayKey(now);
  if (p.missions.day === day) return;
  const pool = [...MISSION_TYPES];
  const list = [0, 1, 2].map((tier) => {
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    return { id: t.id, goal: t.goals[tier], reward: t.reward[tier], n: 0, claimed: false };
  });
  p.missions = { day, list };
}

/** kind 'combo' ve 'score' en yükseği tutar, diğerleri birikir. */
export function progress(p, kind, amount) {
  let done = false;
  for (const m of p.missions.list) {
    if (m.id !== kind || m.n >= m.goal) continue;
    m.n = Math.min(m.goal, kind === 'combo' || kind === 'score' ? Math.max(m.n, amount) : m.n + amount);
    done ||= m.n >= m.goal;
  }
  return done;
}

export function claimMission(p, i) {
  const m = p.missions.list[i];
  if (!m || m.claimed || m.n < m.goal) return 0;
  m.claimed = true;
  p.gems += m.reward;
  return m.reward;
}

export function spend(p, amount) {
  if (p.gems < amount) return false;
  p.gems -= amount;
  return true;
}

export function shouldShowInterstitial(p, now = Date.now()) {
  return !p.removeAds && p.games > AD_RULES.graceGames
    && p.games - p.gamesAtLastAd >= AD_RULES.everyGames
    && now - p.lastAdAt >= AD_RULES.minGapMs;
}

export function freeGemsLeft(p, now = new Date()) {
  return AD_RULES.freeGemsPerDay - (p.freeGems.day === dayKey(now) ? p.freeGems.used : 0);
}

export function claimFreeGems(p, now = new Date()) {
  const left = freeGemsLeft(p, now);
  if (left <= 0) return 0;
  p.freeGems = { day: dayKey(now), used: AD_RULES.freeGemsPerDay - left + 1 };
  p.gems += AD_RULES.freeGems;
  return AD_RULES.freeGems;
}

/** Satın almayı teslim eder; aynı işlem iki kez gelirse ikinciyi yok sayar. */
export function grantPurchase(p, product, transactionId) {
  if (transactionId && p.ledger.includes(transactionId)) return false;
  if (product.gems) p.gems += product.gems;
  if (product.removeAds) p.removeAds = true;
  if (transactionId) p.ledger = [...p.ledger, transactionId].slice(-200);
  return true;
}
