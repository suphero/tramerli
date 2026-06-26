# Hero Araç Seçim Formu — Tasarım

**Tarih:** 2026-06-26
**Durum:** Onaylandı (implementasyon planı bekleniyor)

## Problem

Landing sayfasındaki hero ([components/landing/Hero.tsx](../../../components/landing/Hero.tsx)) tek
sütunlu, ortalanmış, yalnızca metin + tek bir "Ücretsiz Hesapla →" link butonu içeriyor. Ekran boş
duruyor ve değer önerisini eyleme dönüştüren bir form yok.

## Amaç

Hero'yu iki sütunlu yapıp sağ tarafa araç seçim formu eklemek; böylece kullanıcı landing'de aracını
seçip doğrudan sonucu görebilsin ve ekran dolu hissettirsin. Tramer ekleme ve hesaplama akışı **zaten
mevcut** ([app/hesapla/page.tsx](../../../app/hesapla/page.tsx) ve araç-özel sayfa) — bu iş yeni bir
hesaplama sistemi kurmaz, var olanı hero'dan tetikler.

## Kapsam dışı (YAGNI)

- Genel `/hesapla` sayfası **dokunulmadan kalır** (header linki / doğrudan ziyaretçiler için ikincil
  giriş noktası).
- Hero formunda tramer satırları **yer almaz** — tramer bir sonraki (araç-özel) sayfada eklenir.
- Araç-özel sayfada inline araç seçimi yok; "Başka bir araç hesapla" sadece mevcut `/hesapla`
  sayfasına link verir (o sayfa zaten boş seçim formudur).

## Akış

1. Kullanıcı hero formunda yıl → marka → model seçer.
2. "Hesapla" butonuna basar.
3. Araç-özel sayfaya gider: `/hesapla/{yıl}/{markaSlug}/{modelSlug}`.
4. Araç-özel sayfada aracın güncel değeri **anında** görünür; kullanıcı orada tramer ekler veya
   "Başka bir araç hesapla →" linkiyle `/hesapla` boş seçim formuna geçer.

## Bileşen mimarisi

Tek bir yeni "akıllı" form bileşeni yazılıp **iki yerde** kullanılır (kod tekrarı sıfır).

### Yeni: `VehicleQuickForm` (client)
- Mevcut [VehicleSelect](../../../components/VehicleSelect.tsx)'i (yıl→marka→model kademeli; `brandSlug`
  ve `modelSlug` zaten üretir) + bir "Hesapla" butonu sarmalar.
- Üçü de (yıl + marka + model) seçilince buton aktifleşir.
- Tıklanınca `useRouter().push("/hesapla/{yıl}/{markaSlug}/{modelSlug}")` ile araç-özel sayfaya gider.
- Eksik seçimde buton pasif + "Önce aracınızı seçin" ipucu (mevcut `/hesapla` davranışıyla birebir).
- Navigasyon sırasında kısa "Hesaplanıyor…" / pasif durum (çift tıklamayı önler).
- Ekstra API çağrısı gerektirmez — URL doğrudan `VehicleSelect`'in döndürdüğü slug'lardan kurulur.

### Değişecek: `Hero.tsx`
- Tek sütun yerine iki sütunlu yerleşim.
- **Masaüstü:** Sol (~%55) rozetler + "Aracınız bugün kaç para eder?" başlığı + açıklama + "30 saniyede
  · kayıt yok" güven satırı. Sağ (~%45) `VehicleQuickForm` kartı (mevcut cream / `Card` estetiği).
- **Mobil:** Alt alta — **önce başlık bloğu, sonra form kartı**.
- Mevcut "Ücretsiz Hesapla →" link butonu **kaldırılır** (asıl aksiyon artık formun "Hesapla"
  butonu; çift CTA olmaz).
- `VehicleQuickForm`'un **altına** küçük, soluk (muted) bir not: "Tramer kaydınızı açılan sayfada
  ekleyebilirsiniz." Bu not hero'ya özgü metindir; `VehicleQuickForm` bileşeninin içinde değil,
  hero'da formun altında yer alır (form bileşeni jenerik kalır).

### Değişecek: `app/hesapla/[year]/[brand]/[model]/page.tsx`
- Fiyat kartının yakınına **"Başka bir araç hesapla →"** linki eklenir; `/hesapla` (boş seçim
  formu) sayfasına gider.
- İnline araç seçimi yok — yeni bir client bileşeni eklenmez. Sayfa tamamen server-render kalır
  (SEO etkilenmez, ekstra client bundle yok).
- Doğrudan / SEO'dan gelen kullanıcı temiz sayfayı görür; bir şey seçmek zorunda değildir. Ana
  sayfadan gelip aracını değiştirmek isteyen linkle `/hesapla`'ya gider.

> Not: `/hesapla` sayfasında araç seçilince hesaplama o sayfada (inline) yapılır; araç-özel
> sayfaya yönlendirmez. Bu mevcut davranıştır ve değiştirilmez.

## Sınır durumlar

- Backend yıl/marka/model yüklemesi başarısız olursa `VehicleSelect` mevcut hata davranışını sürdürür.
- Eksik seçimle "Hesapla" tıklanamaz (buton pasif).
- "Başka bir araç hesapla" basit bir linktir; kullanıcı `/hesapla`'da sıfırdan seçer.

## Test etkisi

- [components/landing/Landing.test.tsx](../../../components/landing/Landing.test.tsx) — hero artık link
  yerine form içerir; güncellenecek.
- [app/page.test.tsx](../../../app/page.test.tsx) — homepage hero beklentileri güncellenecek.
- Araç-özel sayfa testi — "Başka bir araç hesapla" linkinin varlığı ve `/hesapla` href'i için kapsam
  eklenecek.
- Yeni bileşen (`VehicleQuickForm`) için TDD ile test yazılır: navigasyon URL'sinin doğru kurulması
  ve buton enable/disable mantığı.

## Onaylanan kararlar

- (a) Eski "Ücretsiz Hesapla →" linki kaldırılır.
- (b) "Başka bir araç hesapla" araç-özel sayfada inline panel değil, `/hesapla`'ya giden bir linktir.
- (c) Genel `/hesapla` sayfası dokunulmadan kalır.
