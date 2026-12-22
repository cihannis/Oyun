import { Capacitor } from '@capacitor/core';
import config from '../../monetization.json';

export const products = config.products;
const native = Capacitor.isNativePlatform();
let store = null;
let platform = null;

/**
 * deliver(product, transactionId, alreadyAcknowledged) teslimatı yapıp KAYDETMELİ;
 * ancak ondan sonra işlem kapatılır. Araya çökme girerse Google işlemi yeniden iletir.
 */
export async function initIap(deliver, onChange) {
  if (!native) return;
  const lib = await import('capacitor-plugin-cdv-purchase');
  store = lib.store;
  platform = lib.Platform.GOOGLE_PLAY;
  store.register(products.map((p) => ({
    id: p.id,
    platform,
    type: p.type === 'consumable' ? lib.ProductType.CONSUMABLE : lib.ProductType.NON_CONSUMABLE,
  })));
  store.when()
    .productUpdated(onChange)
    .approved(async (tx) => {
      for (const { id } of tx.products) {
        const product = products.find((p) => p.id === id);
        if (product) await deliver(product, tx.transactionId || tx.purchaseId, tx.isAcknowledged === true);
      }
      await tx.finish();
      onChange();
    });
  await store.initialize([platform]);
}

export function price(id) {
  return store?.get(id, platform)?.pricing?.price ?? null;
}

/** @returns {Promise<'started'|'unavailable'|'cancelled'>} teslimat approved olayında yapılır */
export async function buy(id) {
  const offer = store?.get(id, platform)?.getOffer();
  if (!offer) return 'unavailable';
  return (await offer.order()) ? 'cancelled' : 'started';
}

export async function restore() {
  if (!store) return false;
  return !(await store.restorePurchases());
}
