# Vitrayo'u Play Store'da yayınlama

## 1. Telefonda dene
GitHub'da **Actions > Android > son çalışma > Artifacts > vitrayo-test-apk** dosyasını indir, telefona kur. Test reklamları görünür; satın alma yalnızca Play'den kurulan sürümde çalışır.

## 2. Hesaplar
1. [Play Console](https://play.google.com/console) geliştirici hesabı aç (tek seferlik kayıt ücreti var) ve ödeme profilini oluştur.
2. [AdMob](https://admob.google.com) hesabı aç, Android uygulaması ekle, üç reklam birimi oluştur: **Banner, Geçiş, Ödüllü**.
3. AdMob > Gizlilik ve mesajlaşma bölümünde Avrupa (GDPR) onay mesajını yayınla. Oyun bu mesajı kendisi gösterir.

## 3. `monetization.json`
- `appId`, `banner`, `interstitial`, `rewarded`: AdMob'daki kendi kimliklerin
- `testMode`: `false`
- `privacyPolicyUrl`: gizlilik politikasının adresi

`docs/gizlilik-politikasi.html` içindeki köşeli parantezli alanları doldurup herkese açık bir adreste yayınla (ör. GitHub Pages, Google Sites).

> **Kendi gerçek reklamlarına asla tıklama.** AdMob hesabı kapatılabilir. Kendi telefonunu AdMob'da test cihazı olarak ekle.

## 3b. Oyuncu istatistikleri (ücretsiz, önerilir)
Oyuncuların hangi bölümde bıraktığını ve hangi reklamı izlediğini görmek için:
1. [Firebase konsolunda](https://console.firebase.google.com) proje oluştur, Google Analytics'i aç.
2. Android uygulaması ekle, paket adına `com.vitrayo.game` yaz.
3. Verdiği `google-services.json` dosyasını `android/app/` klasörüne koy.
4. `monetization.json` içinde `analytics` değerini `true` yap.
5. AdMob > Uygulama ayarları bölümünden uygulamayı Firebase'e bağla.

Bakılacak olaylar: `level_start`, `level_end` (`success`, `level`), `ad_reward` (`place`), `ad_interstitial`, `buy_tap`, `tutorial_complete`. Satın almaları Firebase kendisi kaydeder.

## 4. İmza anahtarı (bir kez)
```
keytool -genkeypair -v -keystore vitrayo.jks -alias vitrayo -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 vitrayo.jks
```
GitHub > Settings > Secrets and variables > Actions altına ekle: `KEYSTORE_BASE64` (ikinci komutun çıktısı), `KEYSTORE_PASSWORD`, `KEY_ALIAS` (`vitrayo`), `KEY_PASSWORD`. Sonraki derleme `vitrayo-play-aab` dosyasını da üretir. `.jks` dosyasını ve şifreyi yedekle, depoya koyma.

## 5. Play Console
1. Uygulamayı oluştur. Paket adı `com.vitrayo.game` ilk yüklemeden sonra **değiştirilemez**; adı değiştireceksen önce değiştir.
2. AAB'yi **dahili test** kanalına yükle.
3. Ürünleri bu kimliklerle birebir oluştur ve etkinleştir. Fiyatlar öneridir:

| Kimlik | İçerik | Öneri |
|---|---|---|
| `starter_pack` | 500 elmas + reklamsız | 3,99 $ |
| `remove_ads` | Reklamsız | 2,99 $ |
| `gems_200` | 200 elmas | 0,99 $ |
| `gems_700` | 700 elmas | 2,99 $ |
| `gems_2000` | 2000 elmas | 6,99 $ |

4. Lisans testi listesine kendi Google hesabını ekle; satın almaları ücretsiz dene.
5. Mağaza sayfası: metinler `store/magaza-metni.md`, görseller `store/` klasöründe.
6. Uygulama içeriği formları: **Reklam içerir: evet**. Hedef yaş: **13 ve üzeri** (altını seçersen Aileler politikası devreye girer). Veri güvenliği formunda AdMob'un işlediği verileri (reklam kimliği, yaklaşık konum, etkileşim, tanılama) bildir. İstatistiği açtıysan Firebase Analytics için uygulama etkileşimleri ve cihaz kimliğini de ekle.
7. 13 Kasım 2023'ten sonra açılmış **kişisel** hesaplarda üretime çıkmadan önce en az 12 kişiyle kesintisiz 14 gün kapalı test gerekir ([Google açıklaması](https://support.google.com/googleplay/android-developer/answer/14151465)).

## Ayar yapmak istersen
- Macera bölümleri: `tools/make-levels.mjs` (ardından `npm run levels`), resimler: `src/ui/pictures.js`
- Reklam sıklığı, elmas fiyatları, haftalık ödüller: `src/core/profile.js`
- Zorluk ve puanlar: `src/core/game.js`, parçalar: `src/core/pieces.js`
- Metinler: `src/ui/i18n.js`, temalar: `src/ui/themes.js`
- Yeni sürüm adı: `android/app/build.gradle` içindeki `versionName` (sürüm kodunu GitHub otomatik artırır)

Bilinmesi gereken: ilerleme ve elmaslar cihazda tutulur, satın almalar sunucuda doğrulanmaz. Başlangıç için yeterli; gelir büyürse sunucu doğrulaması ekle.
