// Oyun istatistikleri (Google Firebase Analytics). monetization.json > analytics: true olmadan hiçbir şey gönderilmez.
import { Capacitor, registerPlugin } from '@capacitor/core';
import config from '../../monetization.json';

const Firebase = registerPlugin('FirebaseAnalytics');
export const available = config.analytics === true && Capacitor.isNativePlatform();
let on = false;

export async function setStats(enabled) {
  on = available && enabled;
  if (available) await Firebase.setEnabled({ enabled: on }).catch(() => {});
}

export function log(name, params = {}) {
  if (import.meta.env.DEV) (window.__events ??= []).push([name, params]);
  if (on) Firebase.logEvent({ name, params }).catch(() => {});
}
