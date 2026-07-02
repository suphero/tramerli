# Paylaş / Kaydet (PNG + link) — Tasarım

**Tarih:** 2026-07-02
**Durum:** Onaylandı (implementasyon planı öncesi)

## Problem

`/hesapla` sonucu (tramer düşülmüş güncel değer) bugün yalnız ekranda yaşıyor. Satıcı bu değeri
ilanına koymak, alıcıya WhatsApp'tan atmak istediğinde elle ekran görüntüsü alıyor — kaynak
etiketi yok, marka yok, link yok. Paylaşılan linkin önizlemesi de site-geneli statik OG kartı:
araç ve değer görünmüyor. Viralite/backlink motoru (roadmap 🟢 #1) çalışmıyor.

## Stratejik bağ

- **Güven = dönüşüm parası:** görsel "Kaynak: TSB Kasko Değer Listesi · [dönem]" damgası taşır —
  ekspertiz reklamı değil, resmî çıpalı referans değer.
- **Cevap önce, koşulsuz:** paylaşım eylemleri sonucun *altında*; cevabı geciktiren hiçbir şey yok.
- **Marka avantajı:** görsel Tramerli wordmark'ı + navy/gold kimliği taşır; ilana giren her görsel
  bir marka izlenimi + potansiyel geri dönüş.
- Alıcı linke tıklayınca **aynı tramerli sonucu** görür → ilandaki iddianın doğrulanması, sitenin
  varlık sebebinin ta kendisi.

## Amaç

Hesaplama sonucuna üç eylem ekle — **Linki kopyala**, **Görseli indir (PNG)**, mobilde **native
Paylaş** — ve paylaşılan leaf linklerinin OG önizlemesini araç + tramerli değere kişiselleştir.
Tek Satori şablonu hem indirilen PNG'yi hem `og:image`'ı üretir.

## Kapsam dışı (YAGNI)

- **Araç Bulucu listeleri görseli** ("en iyi 10" kartı) — ayrı faz; bu spec'in altyapısı
  (og rotası, ShareActions) yeniden kullanılır.
- **Kısa link servisi** (KV `/s/abc123`) — v1'de yok; link = leaf URL + query.
- **`/bul` ve hub sayfalarında paylaşım UI** — yok; yalnız hesaplama sonucu.
- Statik site-geneli OG kartı leaf-dışı sayfalarda aynen kalır.

## Kararlar (onaylı yön)

1. **v1 yüzeyi:** yalnız hesaplama sonucu (leaf sayfalar + `/hesapla` serbest hesaplayıcı —
   ikisi aynı bileşeni kullanır; `/hesapla` zaten araç seçilince URL'i leaf yoluna yazıyor).
2. **Link anlamı:** leaf URL + tekrarlanabilir `t` query paramı (`?t=YYYY-MM-DD:tutar`).
   Hesaplayıcı URL'den hidrasyon yapar → alıcı aynı tramerli sonucu görür.
3. **PNG üretimi:** sunucuda Satori (`ImageResponse`, `next/og`) — OpenNext Cloudflare'in
   `@vercel/og`'u wasm resvg ile bundle'ladığı doğrulandı (`bundle-server.js`).
4. **UI eylemleri:** Linki kopyala + Görseli indir + `navigator.canShare({files})` destekleyen
   tarayıcıda dosyalı native Paylaş (feature-detection; desteksizde buton hiç görünmez).
5. **Tek şablon, iki tüketici:** indirme butonu ve `og:image` aynı rotayı çağırır.

## Mimari

### URL sözleşmesi

- Paylaşım linki: `/hesapla/{yıl}/{marka}/{model}?t=2024-01-15:50000&t=2025-03-01:20000`
- `t` doğrulama (API `/api/calculate` ile aynı kurallar): gerçek `YYYY-MM-DD` takvim tarihi,
  tutar tam sayı ≥ 0; URL'de en çok **10** `t` — fazlası geldiğinde **ilk 10'u alınır, kalanı
  atlanır** (calculate API sınırı 50 kalır; URL pratikliği). Geçersiz `t` **sessizce atlanır** —
  sayfa asla kırılmaz.
- Canonical etiketi parametresiz temiz URL'de kalır (mevcut davranış) → duplicate content yok.
- `/hesapla` serbest hesaplayıcının mevcut `replaceState` davranışı genişler: tramer satırları
  değiştikçe `t` paramları da URL'e yazılır → **"Linki kopyala" = `location.href`**, ayrı durum
  taşınmaz. (Leaf sayfada da aynı: hidrasyon + replaceState simetrik.)

### Görsel rotası — `app/api/og/route.tsx`

- `GET /api/og?year=2020&brand=alfa-romeo&model=giulia-…&t=…` (slug'lar, kod değil — URL'le simetrik).
- Akış: param doğrula → `getVehicle(year, brandSlug, modelSlug)` (araç yoksa 404) →
  `runCalculate` (brand/model kodlarıyla, `t`'lerden tramers; `t` yoksa tramersiz baz değer) →
  `ImageResponse` 1200×630 PNG.
- **Şablon:** statik OG kartının görsel DNA'sı (navy-2 zemin, grid, gold vurgu, wordmark).
  İçerik: `{yıl} {marka} {model}`, büyük tramerli değer, tramer varsa "Tramersiz …" + "Tramer etkisi −₺X (%Y)"
  satırı, altta "Kaynak: TSB Kasko Değer Listesi · {ay yıl}" damgası + tramerli.com. Başlık
  ResultCard'la birebir aynı kural: tramer varsa "Aracınızın tramerli değeri"; yoksa bayatsa
  "Son bilinen değer", değilse "Güncel değer" (`isPriceStale`).
- **Font:** IBM Plex Sans TTF subset'leri (400/700, latin-ext; OFL) repoya vendorlanır
  (`assets/fonts/` veya benzeri) ve route içinde import edilir — Satori font verisi ister,
  `next/font` çıktısı kullanılamaz.
- **Cache:** yanıt Workers Cache API'ye tam URL anahtarıyla yazılır, TTL 6 saat
  (`CATALOG_TTL_SECONDS` ile aynı gerekçe: veri aylık). `lib/cache.ts`'in `cached()`'i JSON'a
  özel; og rotası **doğrudan Cache API** kullanır (`caches.default` match → miss'te üret + put),
  `lib/cache.ts` ile aynı best-effort ilkesiyle: cache yoksa/hata verirse canlı üretime düşer.
  Ortak soyutlama Faz B'de ikinci tüketici çıkarsa düşünülür (YAGNI).
- Hatalar: geçersiz/eksik param → 400 JSON; bilinmeyen araç → 404; Satori/render hatası → 500
  (sayfa etkilenmez; platformlar görselsiz karta düşer).

### Metadata bağlama — leaf `generateMetadata`

- `searchParams` okunur (sayfa `force-dynamic`, destekli). Geçerli `t` set'i og rotası URL'ine
  aynen taşınır; `t` yoksa parametresiz (araç-jenerik) og URL'i kullanılır.
- `openGraph.images = [{ url, width: 1200, height: 630 }]` + `twitter.images` aynı URL —
  **tüm leaf sayfalar per-araç dinamik OG'ye geçer**; kök `app/opengraph-image.png` leaf-dışı
  sayfalar için kalır.

### Paylaşım UI — `components/ShareActions.tsx` (client)

- Props: `{ year, brandSlug, modelSlug, tramers }` (+ GA etiketi için marka/model adları).
- Yalnız **sonuç görünürken** render edilir; ResultCardBody'nin altında, ValuationCard içinde.
- **Linki kopyala:** `navigator.clipboard.writeText(shareUrl)` → 2 sn "Kopyalandı ✓".
- **Görseli indir:** `<a href={ogUrl} download="tramerli-{model}-{yıl}.png">`.
- **Paylaş (mobil):** `navigator.canShare?.({ files })` destekliyse görünür; PNG'yi fetch edip
  `navigator.share({ files: [File], url: shareUrl, title })`. Kullanıcı iptali sessiz geçilir.
- GA event'leri (`lib/analytics.ts` deseni, PII'siz): `share_link` / `share_image` /
  `share_native` — araç yıl/kod alanlarıyla.

### Hidrasyon

- Saf yardımcılar `lib/share.ts`: `parseTramerParams(searchParams) → Tramer[]` ve
  `serializeTramerParams(tramers) → string` (tek doğruluk kaynağı; route, metadata, UI ve
  hesaplayıcı aynı fonksiyonları kullanır).
- Leaf `VehicleCalculator` ve `/hesapla` sayfası mount'ta `t`'leri parse edip `TramerRows`
  başlangıç değeri yapar; mevcut debounce'lı `useTramerCalculation` akışı sonucu üretir.

## Veri akışı

```
[Kullanıcı sonucu görür]
   └─ ShareActions
        ├─ Linki kopyala ── location.href (leaf URL + ?t=…)
        ├─ Görseli indir ── GET /api/og?year&brand&model&t=… ──┐
        └─ Paylaş (mobil) ─ fetch aynı URL → navigator.share    │
                                                                ▼
[Alıcı linki açar] → leaf sayfa                        /api/og rotası
   ├─ generateMetadata: og:image = /api/og?…+t          ├─ getVehicle (cache'li)
   ├─ VehicleCalculator: t'lerden hidrasyon             ├─ runCalculate
   └─ Aynı tramerli sonuç ekranda                       └─ Satori → PNG (Workers Cache 6s)
```

## Hata yönetimi

- Geçersiz `t` paramı: her katmanda sessiz atlama (sayfa/og kırılmaz); og rotasında *tümü*
  geçersizse tramersiz baz değer kartı üretilir.
- Pano API'si yoksa (eski tarayıcı): kopyala butonu `document.execCommand` fallback dener,
  o da yoksa linki seçili gösteren küçük input'a düşer.
- `navigator.share` reddi/iptali: hata gösterilmez (kullanıcı kararı).
- Og rotası D1'e ulaşamazsa: 500; indirme butonu toast/inline "tekrar deneyin" uyarısı.

## Test

- `lib/share.ts`: parse/serialize birim testleri (geçersiz tarih/tutar, 10 sınırı, round-trip).
- `/api/og` route testi (mock `@/lib/d1` + `@/lib/catalog-service` — calculate route deseniyle):
  geçerli → 200 + `image/png`; geçersiz param → 400; bilinmeyen araç → 404. (Satori çıktısının
  piksel testi yok; render'ın kendisi preview'da elle doğrulanır.)
- `ShareActions`: render koşulu (sonuç yokken yok), kopyalama (clipboard mock), canShare
  feature-detection dalları.
- Hidrasyon: `t` paramlı mount'ta TramerRows'un dolu başladığı (mevcut test desenleriyle).
- Uçtan uca: `npm run preview` ile Worker üzerinde og PNG'si + WhatsApp/X kart doğrulaması
  (deploy sonrası validator araçlarıyla).

## Fazlama

1. **Faz A (bu spec):** `lib/share.ts` + `/api/og` + leaf metadata + ShareActions + hidrasyon.
2. **Faz B (ayrı spec):** Araç Bulucu liste görseli ("en iyi 10" şablonu) — og rotasına
   `preset` modu eklenir, `/bul/[slug]`'a ShareActions varyantı.

## Açık noktalar

- IBM Plex Sans TTF subset'inin boyutu (Worker bundle limitine etkisi) — plan aşamasında ölçülür;
  gerekirse yalnız 400+700 latin-ext subset.
- Og rotasında rate-limit gerekirse Cloudflare WAF kuralı (kod değişikliği değil).
