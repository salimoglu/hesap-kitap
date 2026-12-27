# Hesap Kitap

Telefona ve bilgisayara kurulabilen kişisel finans uygulaması (PWA). İnternetsiz de açılır; girilen kayıtlar bağlantı gelince buluta gönderilir.

**Uygulama:** https://salimoglu.github.io/hesap-kitap/

## Modüller

| Sekme | Ne yapar | Dosya |
|---|---|---|
| İşlemler | Gelir/gider kaydı, arama, Excel; günlük, aylık, yıllık özet (birikim ayrı) | `js/modules/islemler.js`, `js/hk-islem-excel.js` |
| Bütçe (İşlemler içinde) | Aylık plan, gerçekleşen tutar ve Excel raporu | `js/modules/yukle.js`, `js/hk-butce.js` |
| Tekrarlayan işlemler (İşlemler içinde) | Her ay aynı olan kayıtları günü gelince sorar | `js/modules/tekrar.js` |
| Yaklaşan ödemeler (İşlemler içinde) | Önümüzdeki 30 günün kart, borç ve tekrarlayan ödemeleri | `js/modules/yaklasan.js` |
| Birikim | Para koyma ve çekme (İşlemler ile ortak), güncel değer ve kazanç, hedef, düzenli birikim (Tekrarlayan ile ortak), büyüme grafiği, dönem özeti, dönüştürme ve düzeltme, Excel, BES hatırlatması | `js/modules/birikim.js`, `js/hk-islem-excel.js` |
| Arabam | Km, bakım, muayene, sigorta ve kasko takibi; araç giderleri ve yıllık dökümü | `js/modules/arabam.js` |
| Kredi K. | Kart kart aylık ödemeler; taksit, her ay ödenenler, abonelik listesi | `js/modules/kredi.js` |
| Alac/Borc | Kişi kişi alacak ve borçlar; tek ödeme, taksit, kısmi ödeme, döviz ve altın | `js/modules/alacaklar.js` |
| Altın | Türüne göre eldeki altın, bugünkü değeri ve kârı; güncel gram fiyatı | `js/modules/altin.js` |
| Ürün * | Ürünlerin günlük kullanım maliyeti | `js/modules/urun.js` |
| Çocuğum * | Çocuk çocuk takılan altın ve verilen para, bugünkü değeri | `js/modules/cocugum.js` |
| V. Altın * | Başkalarına verilen altınlar | `js/modules/verilen-altinlar.js` |
| Vefa * | Grup birikimi, Excel ve PNG raporu | `js/modules/yukle.js` |
| Muhtaç * | Zekât hesabı ve yardım kayıtları | `js/modules/yukle.js` |

\* Yalnızca yöneticiye açık. Vefa, seçilen e-postalara salt okunur paylaşılabilir. Yetkiler `js/hk-erisim.js` içindedir.

Ayarlar menüsündeki **Yedekleme** bütün kayıtları tek dosyaya indirir ve geri yükler. Silinen kayıt bütün modüllerde birkaç saniye içinde **Geri al** ile döner.

## Teknik yapı

Düz HTML, CSS ve JavaScript; derleme adımı yok. Giriş ve bulut verisi için Firebase (Authentication ve Realtime Database) kullanılır.

| Dosya | Görevi |
|---|---|
| `index.html`, `css/style.css` | Tek sayfa ve bütün tasarım |
| `js/app.js` | Açılış, giriş/çıkış, sekmeler, yenileme |
| `js/firebase.js` | Oturum, bulut okuma, Vefa paylaşımı |
| `js/db.js` | Cihazdaki veritabanı (IndexedDB) |
| `js/hk-kuyruk.js` | Buluta gönderilmeyi bekleyen kayıtlar ve birleştirme |
| `js/hk-surum.js` | Yeni sürümü arar, boştayken kendiliğinden açar |
| `js/hk-gerial.js` | Silineni geri alma çubuğu |
| `js/hk-yedek.js` | Yedeği indirme ve geri yükleme |
| `js/hk-xlsx.js`, `js/hk-foto.js` | Excel ve PNG üretimi |
| `js/vendor/` | Firebase kütüphanesi |
| `sw.js`, `manifest.json` | İnternetsiz açılış ve kurulum |
| `database.rules.json` | Firebase güvenlik kuralları |
| `tools/` | Testler, ikon üretimi, kural yükleme |

### Veri nasıl saklanır

- Bulutta her kullanıcının verisi `users/{uid}/` altındadır.
- Cihazdaki veri hesap başına ayrıdır. Anahtar adları `hkYerelAnahtar()` ile üretilir.
- Buluta yazarken `fbRtdbRef(yol).set(...)`, okurken `fbRtdbOku(yol)` kullanılır. Böylece kayıt önce cihazdaki kuyruğa girer ve internetsizken kaybolmaz.
- Aynı listeyi iki cihaz değiştirirse kayıtlar `id` alanına göre birleştirilir. Bu yüzden listelerdeki her kaydın kalıcı bir `id` değeri olmalıdır.
- Service worker yalnızca girişten sonra kurulur. Telefonda çıkış yapınca kaldırılır, çünkü yönlendirmeli Google girişini bozuyordu.

## Bilgisayarda çalıştırma

Uygulama `/hesap-kitap/` adresi altında çalışır. Proje klasörünün adı `hesap-kitap` ise **bir üst klasörde**:

```
npx http-server -p 8080
```

Sonra `http://localhost:8080/hesap-kitap/` açılır.

> Yerel kopya da canlı Firebase veritabanına bağlanır. Denemelerde ayrı bir hesap kullanın.

## Testler

Node.js gerekir.

```
cd tools
npm install
cd ..
node tools/test-duzeltmeler.js
node tools/test-hesap-ayrimi.js
node tools/test-cevrimdisi.js
node tools/test-onbellek.js
node tools/test-yedek.js
node tools/test-butce.js
node tools/test-birikim.js
node tools/test-islemler.js
node tools/test-arabam.js
node tools/test-alacak.js
node tools/test-kredi.js
node tools/test-altin.js
node tools/test-cocugum.js
node tools/test-tekrar.js
node tools/test-yaklasan.js
node tools/test-vefa-excel.js
node tools/test-vefa-paylasim.js
```

Geçen test "tamam" yazar, hatalı olan `FAIL` yazar.

## Yeni sürüm çıkarma

`main` dalına giren her değişiklik GitHub Pages ile birkaç dakika içinde yayınlanır. Birleştirmeden önce:

1. Değişen dosyanın `?v=` etiketini hem `index.html` hem `sw.js` içinde aynı değerle güncelleyin.
2. `js/hk-version.js` içindeki sürümü artırın; bu dosyanın `?v=` etiketini de güncelleyin.
3. `sw.js` içindeki `CACHE` numarasını artırın, `SURUM` değerini `js/hk-version.js` ile aynı yapın.
4. Yeni eklenen dosyayı `sw.js` listesine de yazın.
5. Testleri çalıştırın. `test-onbellek.js` listedeki eksikleri yakalar; atlanan sürüm artışlarını yakalamaz.

Açık duran uygulamalar yeni sürümü kendiliğinden alır: açılışta, uygulamaya dönünce ve 5 dakikada bir bakılır. Kullanıcı 2 dakika dokunmadıysa (yeni açılan ekranda 3 saniye) sayfa yenilenir ve aynı sekme açılır. Açık pencere veya yarım yazı varsa yenilenmez, altta **Güncelle** çubuğu bekler. Bunun çalışması için 2. ve 3. adım şarttır.

### Firebase kuralları

`database.rules.json` siteyle birlikte yayınlanmaz, ayrıca yüklenir:

```
.\tools\deploy-database-rules.ps1
```

Aynı iş GitHub Actions'taki **Deploy Firebase DB rules** ile elle de başlatılabilir; bunun için `FIREBASE_TOKEN` gizli değeri gerekir.
