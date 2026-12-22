import { Preferences } from '@capacitor/preferences';

const KEY = 'lumablok.profile';

export async function read() {
  try {
    return (await Preferences.get({ key: KEY })).value;
  } catch {
    return null; // ör. depolamaya izin vermeyen tarayıcı
  }
}

// Yazmalar sıraya girer; eski bir kayıt yenisinin üzerine yazamaz.
let queue = Promise.resolve();
export function write(profile) {
  const value = JSON.stringify(profile);
  queue = queue.then(() => Preferences.set({ key: KEY, value })).catch(() => {});
  return queue;
}
