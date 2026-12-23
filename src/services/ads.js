import { Capacitor } from '@capacitor/core';
import {
  AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize,
  InterstitialAdPluginEvents, MaxAdContentRating, RewardAdPluginEvents,
} from '@capacitor-community/admob';
import config from '../../monetization.json';

const ids = config.admob;
const native = Capacitor.isNativePlatform();
let ready = false;
let starting = null;
let consentStatus = null;
/** Bölge onay istemiyorsa true; bilinmiyorsa false. */
export const consentFree = () => consentStatus === AdmobConsentStatus.NOT_REQUIRED;
const loaded = { interstitial: false, rewarded: false };
let bannerMade = false;
let bannerWanted = false;

const options = (adId) => ({ adId, isTesting: ids.testMode });

/** Onay (GDPR/UMP) alınmadan hiçbir reklam istenmez. */
export function initAds() {
  if (!native || ready) return Promise.resolve();
  starting ??= start().catch((e) => console.warn('ads', e)).finally(() => { starting = null; });
  return starting;
}

async function start() {
  let consent = await AdMob.requestConsentInfo();
  if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
    consent = await AdMob.showConsentForm();
  }
  consentStatus = consent.status;
  if (!consent.canRequestAds) return;
  await AdMob.initialize({ maxAdContentRating: MaxAdContentRating.General });
  await AdMob.addListener(BannerAdPluginEvents.SizeChanged, ({ height }) => {
    document.documentElement.style.setProperty('--banner', `${bannerWanted ? height : 0}px`);
  });
  ready = true;
  preload('interstitial');
  preload('rewarded');
  if (bannerWanted) showBanner();
}

async function preload(kind) {
  if (!ready || loaded[kind]) return loaded[kind];
  try {
    if (kind === 'rewarded') await AdMob.prepareRewardVideoAd(options(ids.rewarded));
    else await AdMob.prepareInterstitial(options(ids.interstitial));
    loaded[kind] = true;
  } catch { /* reklam yok/çevrimdışı: bir sonraki istekte yeniden denenir */ }
  return loaded[kind];
}

/** Tam ekran reklamı gösterir; kapandığında çözülür. */
async function play(kind, events, show) {
  const handles = [];
  let earned = false;
  try {
    return await new Promise((resolve) => {
      const on = (event, fn) => AdMob.addListener(event, fn).then((h) => handles.push(h));
      Promise.all([
        ...(events.Rewarded ? [on(events.Rewarded, () => { earned = true; })] : []),
        on(events.Dismissed, () => resolve({ shown: true, earned })),
        on(events.FailedToShow, () => resolve({ shown: false, earned: false })),
      ]).then(() => { show().catch(() => resolve({ shown: false, earned: false })); });
    });
  } finally {
    handles.forEach((h) => h.remove());
    loaded[kind] = false;
    preload(kind);
  }
}

/** @returns {Promise<boolean>} reklam gösterildi mi */
export async function showInterstitial() {
  if (!native) return demoAd();
  if (!loaded.interstitial) {
    initAds().then(() => preload('interstitial')); // oyuncuyu bekletme
    return false;
  }
  return (await play('interstitial', InterstitialAdPluginEvents, () => AdMob.showInterstitial())).shown;
}

/** @returns {Promise<boolean>} ödül kazanıldı mı */
export async function showRewarded() {
  if (!native) return demoAd();
  await initAds();
  if (!(await preload('rewarded'))) return false;
  return (await play('rewarded', RewardAdPluginEvents, () => AdMob.showRewardVideoAd())).earned;
}

export async function showBanner() {
  bannerWanted = true;
  if (!ready) return;
  try {
    if (bannerMade) await AdMob.resumeBanner();
    else {
      bannerMade = true;
      await AdMob.showBanner({
        ...options(ids.banner), adSize: BannerAdSize.ADAPTIVE_BANNER, position: BannerAdPosition.BOTTOM_CENTER,
      });
    }
  } catch { bannerMade = false; }
}

export async function hideBanner() {
  bannerWanted = false;
  document.documentElement.style.setProperty('--banner', '0px');
  if (bannerMade) await AdMob.hideBanner().catch(() => {});
}

export async function privacyOptions() {
  if (native) await AdMob.showPrivacyOptionsForm();
}

/** Tarayıcıda gerçek reklam yerine kısa bir yer tutucu. */
function demoAd() {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'demo-ad';
    el.textContent = 'DEMO REKLAM';
    document.body.append(el);
    setTimeout(() => { el.remove(); resolve(true); }, 1200);
  });
}
