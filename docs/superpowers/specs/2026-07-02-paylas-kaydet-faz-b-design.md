# Paylaş / Kaydet Faz B — Araç Bulucu Liste Görseli — Tasarım

**Tarih:** 2026-07-02
**Durum:** Onaylandı (implementasyon planı öncesi)
**Öncül:** Faz A (`2026-07-02-paylas-kaydet-design.md`) — og rotası, fontlar, ShareActions,
Workers Cache altyapısı canlıda. Bu spec o altyapıyı `/bul` preset listelerine genişletir.

## Problem

Araç Bulucu listeleri ("reel değerini en iyi koruyan araçlar" gibi) doğal paylaşım içeriği —
forum/sosyal medyada "en iyi 10" listeleri gezer. Bugün `/bul/[slug]` linki site-geneli statik
OG kartıyla açılıyor ve listenin görselini almak isteyen kullanıcı ekran görüntüsüne mecbur:
kaynak damgasız, markasız. Faz A'nın viralite motoru bu yüzeye henüz bağlı değil.

## Amaç

Dört `/bul` preset sayfasına: (1) ilk 10 satırı gösteren kaynak-damgalı paylaşım görseli
(`/api/og?preset=<slug>`), (2) bu görseli `og:image` yapan metadata, (3) liste altında
Kopyala/İndir/Paylaş eylemleri. Tek liste şablonu dört preset'e hizmet eder.

## Kapsam dışı (YAGNI)

- `/bul` hub menü sayfası — statik og'de kalır (menü, paylaşılan şey listeler).
- Filtreli/parametreli finder durumları (Faz B filtre UI ayrı iş) — yalnız 4 kanonik preset.
- Kısa link, durum taşıma — liste durumsuz, temiz URL yeterli.
- Og rotasında `getCache` soyutlamasının `lib/cache.ts`'e taşınması — bilinçli erteleme
  (final-review M5): bu faz İKİNCİ binary tüketiciyi getirmiyor (aynı rota), hoist tetiklenmez.

## Kararlar (onaylı yön)

1. **Kapsam:** 4 preset'in hepsi (tek şablon; reel preset'ler yıldız, fiyat preset'leri bedava).
2. **Rota:** ayrı rota DEĞİL — mevcut `/api/og`'a `preset` modu (`?preset=<slug>`).
   Cache/font/hata iskeleti paylaşılır.
3. **ShareActions:** davranış generic `ShareActionsBase`'e iner; araç varyantı ince sarmalayıcı
   (mevcut testler aynen geçer), `/bul` için ince `PresetShareActions`.

## Mimari

### Og rotası preset dalı — `app/api/og/route.tsx`

- `GET /api/og?preset=<slug>`: `preset` paramı VARSA preset dalı çalışır (araç paramları
  yok sayılır); yoksa mevcut araç dalı aynen.
- Akış: `getPreset(slug)` yoksa → 404 → `searchVehicles({ sort: preset.sort, limit: 10,
  offset: 0 })` (`@/lib/catalog` — filtresiz preset'ler zaten cross-request 6s cache'li) →
  `rows.length === 0` → 404 (platformlar görselsiz karta düşer; yarım/boş kart üretilmez) →
  `buildPresetCard` → `ImageResponse` (aynı `ogFonts()`, 1200×630).
- Workers Cache: mevcut best-effort blok aynen kapsar (tam URL anahtarı, TTL 21600,
  yalnız 200'ler yazılır).
- Geçersiz `preset` değeri = bilinmeyen slug → 404 (400 değil: param şekli geçerli, kaynak yok).

### Kart şablonu — `lib/og/preset-card.tsx` (saf, Satori)

- `buildPresetCard(props: PresetCardProps): ReactElement`;
  `PresetCardProps = { title: string; axis: "reel" | "fiyat"; rows: PresetCardRow[];
  stampLabel: string }`;
  `PresetCardRow = { rank: number; label: string; price: number; realChange: number }`
  (label = `{yıl} {marka} {model}`, kırpma şablonda).
- Görsel DNA Faz A kartıyla aynı: navy-2 `#0A1D33` zemin, gold `#C2912F`, IBM Plex Sans,
  üstte "Tramer**li**" wordmark + `tramerli.com`. Başlık = `preset.h1`
  (`toLocaleUpperCase("tr-TR")` — Faz A İ dersi).
- 10 satır: sıra numarası (gold, tabular), araç etiketi (tek satır, uzunsa `…` ile kırp —
  Satori'de manuel `slice`), sağ sütun: `axis === "reel"` → imzalı reel %
  (`formatSignedPercent`; işaret→renk kuralı FinderResultList'le aynı, tonlar koyu zemine
  uyarlanır: pozitif `#34D399`, negatif `#F87171` — `#1F7A54` navy üstünde ~2.4:1 kontrastta
  kalıyor), `axis === "fiyat"` → `formatCurrency(price)`.
- Alt damga = `stampLabel` (rota kurar):
  - reel: `Kaynak: TSB kasko + genel TÜFE · {formatPeriod(start)} → {formatPeriod(end)}`
    (ilk satırın `start_period`/`end_period`'ı — sayfadaki pencere notuyla aynı kaynak);
  - fiyat: `Kaynak: TSB Kasko Değer Listesi · {formatPeriod(end)}`.
- Tipografi bütçesi: başlık ~40px, satırlar ~24px/40px yükseklik — 10 satır + üst/alt
  bantlar 630px'e sığar; gerçek doğrulama preview görsel checkpoint'inde.

### ShareActions ayrıştırması — `components/ShareActions.tsx`

- Aynı dosyada iki export (davranış tek yerde kalır, dosya küçük):
  - `ShareActionsBase({ sharePath, ogPath, fileName, shareTitle, onTrack }:
    { sharePath: string; ogPath: string; fileName: string; shareTitle: string;
    onTrack: (kind: "link" | "image" | "native") => void })` — pano (fallback zinciriyle),
    fetch-indirme (ertelenmiş revoke + inline hata), canShare-kapılı native paylaşım.
    Mevcut davranışın birebir taşınması; yeni davranış YOK.
  - `ShareActions(...)` — mevcut araç imzası AYNEN korunur (props değişmez); içi Base'i kurar,
    `onTrack = (k) => trackShare(k, {year, brand, model, tramerCount})`. Mevcut testler
    değişmeden geçmeli.
- Yeni `components/PresetShareActions.tsx`:
  `PresetShareActions({ slug, title }: { slug: string; title: string })` →
  `sharePath = /bul/${slug}`, `ogPath = /api/og?preset=${slug}`,
  `fileName = tramerli-${slug}.png`, `shareTitle = title`,
  `onTrack = (k) => trackShareList(k, slug)`.

### GA — `lib/analytics.ts`

- `trackShareList(kind: "link" | "image" | "native", slug: string)` → aynı
  `share_${kind}` event adları, alanlar: `{ list_slug: slug }` (araç alanları yok, PII yok;
  GA'da içerik türü `list_slug` varlığıyla ayrışır).

### Metadata — `app/bul/[slug]/page.tsx` `generateMetadata`

- Mevcut `title/description/canonical` korunur; eklenir (Faz A dersi — Next merge `openGraph`'ı
  bütün değiştirir, kalıtım alanları elle taşınır):
  `openGraph: { siteName: SITE_NAME, locale: "tr_TR", type: "website", url: /bul/${slug},
  images: [{ url: /api/og?preset=${slug}, width: 1200, height: 630 }] }`,
  `twitter: { card: "summary_large_image", images: [aynı url] }`.
- Bilinmeyen slug'da mevcut `{}` dönüşü aynen (sayfa zaten 404).

### UI — `app/bul/[slug]/page.tsx`

- `FinderResults`'ın altına, "Tüm listeler" linkinin ÜSTÜNE `<PresetShareActions
  slug={slug} title={preset.h1} />` — liste cevabın kendisi; eylemler cevaptan sonra.

## Veri akışı

```
/bul/[slug] sayfası                       /api/og?preset=<slug>
  ├─ generateMetadata: og:image ────────►  ├─ getPreset (statik) → 404?
  ├─ FinderResults (mevcut)                ├─ searchVehicles top10 (cached 6s)
  └─ PresetShareActions                    ├─ rows boş → 404
       ├─ Linki kopyala (temiz URL)        └─ buildPresetCard → PNG (Cache API 6s)
       ├─ Görseli indir ──────────────────►
       └─ Paylaş (mobil) ─────────────────►
```

## Hata yönetimi

- Og rotası: bilinmeyen preset → 404 JSON; D1 kesintisi/boş liste → 404 (asla yarım kart).
- ShareActionsBase mevcut hata halleri aynen taşınır (indirme inline hatası, pano fallback,
  native iptal sessiz) — refactor davranış değiştirmez.
- Sayfa: `PresetShareActions` render'ı liste boşken de zararsız (og 404 dönerse indirme
  inline hata gösterir) — ekstra koşul eklenmez (liste boşluğu zaten istisnai D1 durumu).

## Test

- `lib/og/preset-card.test.tsx`: reel ekseninde imzalı % ve renk sınıfı yok (inline stil) —
  metin içeriği assert edilir (`reel +%9,6` vb.), fiyat ekseninde `₺` değerleri; başlık
  tr-TR uppercase; 10'dan uzun `rows` verilirse ilk 10 (şablon `slice(0,10)` savunması);
  uzun etiket kırpma.
- `app/api/og/route.test.tsx`'e preset dalı: bilinmeyen preset → 404; boş satırlar → 404;
  geçerli → 200 + `searchVehicles`'a doğru `{sort, limit:10, offset:0}` iletimi; `preset`
  varken araç paramlarının yok sayıldığı.
- `components/ShareActions.test.tsx`: mevcut testler DEĞİŞMEDEN geçer (refactor kanıtı);
  `PresetShareActions` için: doğru sharePath/ogPath/fileName üretimi (Base'in render
  çıktısından assert).
- `app/bul/[slug]/page.test.tsx`: sayfada paylaşım eylemlerinin render'ı; metadata testi
  (og:image = `/api/og?preset=…`, siteName/locale taşınmış).
- Preview (gerçek worker): preset PNG'si üretilir, İNCELENİR (10 satır tipografisi sığıyor mu,
  reel renkleri, Türkçe karakterler) — görsel checkpoint; `/bul/[slug]` meta tag'leri.

## Açık noktalar

- 10 satır 630px'te sıkışırsa şablon 8 satıra düşürülebilir (görsel checkpoint kararı;
  şablon `rows.slice(0, N)` tek sabitle oynar).
