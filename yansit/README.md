# Araca Yansıt

Telefon ekranını Android Auto üzerinden araç ekranında gösteren Android uygulaması (Android 8+).

- Android Auto'da `NavigationTemplate` yüzeyi açar, `MediaProjection` görüntüsünü bu yüzeye verir.
- İki çeşidi var: `sade` (Erişilebilirlik izni istemez) ve `dokunmatik` (araçtan dokunma).
- İsteğe bağlı: telefonu yatay tutma (diğer uygulamaların üzerinde gösterme izni), araçtan dokunma (Erişilebilirlik izni). Hiçbir veri toplanmaz; uygulamanın internet izni yoktur.
- `ANDROID_HOME` ayarlıyken: `./gradlew testSadeDebugUnitTest testDokunmatikDebugUnitTest lintSadeDebug assembleRelease bundleRelease`
- Sürüm dosyası deneme anahtarıyla imzalanır. Mağaza sürümü için ayrı anahtar gerekir.

## Araca kurma

Google, Android for Cars uygulamalarını gerçek araçta yalnızca Play gibi güvenilir kaynaktan kurulunca gösterir; "Bilinmeyen kaynaklar" ayarı bu türe uygulanmaz ([kaynak](https://developer.android.com/training/cars/testing)). İncelemesiz iki yol: dahili uygulama paylaşımı ve dahili test ([kaynak](https://developer.android.com/training/cars/distribute)).

1. Play Console'da "Araca Yansıt" adıyla uygulama oluştur (paket: `app.aracayansit`).
2. Gelişmiş ayarlar > Form faktörleri > Android Auto ekle.
3. Dahili uygulama paylaşımına dosyayı yükle, çıkan bağlantıyı telefonda aç ve Play'den kur.
4. Android Auto > Uygulama başlatıcıyı özelleştir bölümünde Araca Yansıt'ı işaretle.
