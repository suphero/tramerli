# Hesapla Sayfası UX İyileştirmeleri — Tasarım

**Tarih:** 2026-06-28
**Durum:** Onaylandı (implementasyon planı bekleniyor)

## Problem

Hesapla deneyiminin iki yüzeyi var ve davranışları tutarsız:

- **Boş sayfa** ([app/hesapla/page.tsx](../../../app/hesapla/page.tsx)) — araç seçimi tamamlanınca
  grafik görünüyor ama hesaplama sonucu kartı görünmüyor (yalnızca "Hesapla" tıklamasından sonra).
- **Slug sayfası** ([components/VehicleCalculator.tsx](../../../components/VehicleCalculator.tsx),
  [app/hesapla/[year]/[brand]/[model]/page.tsx](../../../app/hesapla/[year]/[brand]/[model]/page.tsx)
  içinde) — fiyat eskiyse "bu fiyat eski döneme ait" uyarısı hiç görünmüyor; çünkü uyarıyı taşıyan
  `ResultCard` ancak hesaplamadan sonra çıkıyor.

Ortak sorunlar: çok fazla dikey scroll; "Hesapla" butonu tramer olmadan da görünüp anlamsız bir
zorunluluk gibi duruyor; tramer girilmemişken sonuç kartı yine "tramerli değer / tramersiz değer /
tramer etkisi" dili kullanıyor; aylık değer tablosu her zaman açık ve uzun.

## Amaç

Her iki yüzeyde de: araç belli olur olmaz sonucu **otomatik** göster, gereksiz scroll'u azalt, butonu
yalnızca anlamlı olduğunda göster, tramersiz durumda dili sadeleştir. `ResultCard` ve `ValueChart`
zaten paylaşımlı olduğundan oradaki değişiklikler iki sayfaya da yansır.

## Kapsam dışı (YAGNI)

- Yeni hesaplama endpoint'i / backend değişikliği yok.
- Araç seçim akışının (yıl→marka→model) kendisine dokunulmaz.
- Slug sayfasındaki SEO başlık metni / "diğer yıllar" / "diğer modeller" bölümleri korunur.

## Kararlar (onaylı)

1. **İki bölmeli düzen (desktop).** `lg:` kırılımında sol bölme girdiler (araç seçimi + tramer
   satırları + buton), sağ bölme çıktılar (sonuç kartı + grafik + katlanır tablo). Mobilde tek sütun
   yığılı kalır. Konteyner desktop'ta `max-w-xl` → ~`max-w-4xl` genişler.
2. **Otomatik hesaplama (canlı).** Araç hazır olur olmaz ve tramer kümesi her değiştiğinde
   (~400 ms debounce) sonuç otomatik yeniden hesaplanır; sonuç ve grafik girdilerle her zaman
   tutarlı kalır (boş/eski sonuç ekranda kalmaz).
3. **Slug sayfasındaki ayrı "Güncel piyasa değeri" kutusu kaldırılır** — sonuç kartı açılışta zaten
   aynı değeri (ve eskime uyarısını) gösterdiği için tekrar olmaktan çıkar; scroll azalır.

## Davranış değişiklikleri (gereksinim → çözüm)

### Boş sayfa
- **Araç seçimi tamamlanınca sonuç kartı da görünür.** Otomatik hesaplama `ready` olunca (tramer
  olmasa bile) tetiklenir; `ResultCard` grafikle birlikte görünür.

### Slug sayfası
- **Fiyat eskiyse uyarı görünür.** Açılışta otomatik hesaplama `ResultCard`'ı gösterir; `ResultCard`
  zaten `isPriceStale` uyarısını içerir ([ResultCard.tsx:51](../../../components/ResultCard.tsx)).
  Ayrı "Güncel piyasa değeri" kutusu (Karar 3) kaldırılır.

### Her durum için
- **Hesapla butonu yalnızca tramer satırı varken görünür.** Tramer satırı yokken gizli; ≥1 satır
  eklenince görünür ve açık bir "şimdi hesapla" CTA'sı olarak çalışır; tüm satırlar silinince yeniden
  gizlenir ve sonuç "Güncel değer"e döner. Satır ekleme/silme ve tutar değişimi debounce'lu otomatik
  hesaplamayı tetikler.
- **Aylık değer tablosu katlanır.** `ValueChart` içindeki tablo "Detay göster / Detayı gizle"
  toggle'ına alınır, **varsayılan kapalı**. Grafik her zaman açık kalır.
- **Tramersiz durumda dil sadeleşir.** Tramer girilmemişse (`result.total_ratio === 0`) `ResultCard`
  başlığı **"Güncel değer"** olur; "Tramersiz değeri" ve "Tramer etkisi" satırları gizlenir.

## Bileşen mimarisi

Davranış iki sayfada birebir aynı olmalı. Otomatik hesaplama + buton görünürlüğü mantığını
çoğaltmamak için ortak bir hook çıkarılır.

### Yeni: `useTramerCalculation` (client hook) — `lib/useTramerCalculation.ts`
- Girdi: `{ ready, brandCode, modelCode, year, tramers }`.
- Çıktı: `{ result, loading, error }`.
- İç mantık: `ready` ve `tramers` değişince debounce'lu (~400 ms) `calculate()` çağrısı. Yarışları
  önlemek için request-id guard'ı (son istek kazanır). `ready` false olunca `result` temizlenir.
- Hem `app/hesapla/page.tsx` hem `VehicleCalculator.tsx` bu hook'u kullanır; `onCalculate` manuel
  fonksiyonu kaldırılır (buton aynı hook'u anında tetikler — debounce'u atlayan bir `recalc()`).

### `TramerRows` ([components/TramerRows.tsx](../../../components/TramerRows.tsx))
- Buton görünürlüğü "satır var mı" sinyaline bağlı; bu yüzden satır sayısını/varlığını ebeveyne
  bildirir (ör. `onChange` yanında `hasRows` ya da satır sayısı). Mevcut `toTramers` davranışı korunur.

### `ResultCard` ([components/ResultCard.tsx](../../../components/ResultCard.tsx))
- `hasTramer = result.total_ratio > 0` türetilir.
- `hasTramer` false ise: başlık "Güncel değer", alt başlık sadeleşir, breakdown `<dl>` (Tramersiz
  değeri + Tramer etkisi) render edilmez. Kaynak/uyarı blokları aynı kalır.

### `ValueChart` ([components/ValueChart.tsx](../../../components/ValueChart.tsx))
- Tablo bölümü `useState` ile katlanır; "Detay göster"/"Detayı gizle" toggle butonu eklenir; varsayılan
  kapalı. Grafik ve eksen mantığı değişmez.

### Sayfa düzenleri
- `app/hesapla/page.tsx`: konteyner desktop'ta genişler; `lg:grid lg:grid-cols-2` ile sol girdi / sağ
  çıktı. Buton görünürlüğü tramer satırı varlığına bağlanır; otomatik hesaplama hook'tan gelir.
- `[model]/page.tsx`: ayrı "Güncel piyasa değeri" `<section>` kaldırılır; `VehicleCalculator` aynı iki
  bölmeli düzene alınır (sol: tramer + buton, sağ: sonuç + grafik).

## Test

- `ResultCard`: tramersiz sonuç → "Güncel değer" başlığı, breakdown yok; tramerli sonuç → eski davranış.
- `useTramerCalculation` / sayfa testleri: `ready` olunca otomatik sonuç; tramer eklenince buton görünür,
  hepsi silinince gizli; debounce sonrası tek istek.
- `ValueChart`: tablo varsayılan kapalı, toggle açıyor/kapıyor.
- Slug sayfası: ayrı güncel değer kutusu artık yok; eski fiyat senaryosunda uyarı görünür.
