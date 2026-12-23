// Hatırlatma bildirimleri ve Play puan penceresi.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { InAppReview } from '@capacitor-community/in-app-review';

export const canRemind = Capacitor.isNativePlatform() || import.meta.env.DEV;

/** @returns {Promise<boolean>} kullanıcı bildirime izin verdi mi */
export async function askPermission() {
  try {
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch { return false; }
}

/** Eskileri siler, planı ({ id, title, body, at }) yeniden kurar. */
export async function setReminders(plan) {
  if (!canRemind) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });
    if (!plan.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
    await LocalNotifications.schedule({
      notifications: plan.map(({ id, title, body, at }) => ({
        id, title, body, schedule: { at },
        isExactNotification: false, // kesin alarm izni istenmez, oyuncu ayar sayfasına gönderilmez
      })),
    });
  } catch (e) { console.warn('reminders', e); }
}

/** Google pencereyi gösterip göstermeyeceğine kendi karar verir. */
export async function askReview() {
  if (Capacitor.isNativePlatform()) await InAppReview.requestReview().catch(() => {});
}
