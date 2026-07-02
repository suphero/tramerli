# Yaş Bazlı Değer Kaybı: Grafikler + Piyasa Listeleri — Tasarım

**Tarih:** 2026-07-02
**Durum:** Onaylandı (implementasyon planları öncesi)
**Kapsam:** Tek spec, iki plan. **Plan 1:** grafikler + switch + ikon paylaşım butonları (saf
frontend). **Plan 2:** N-yıl değer kaybı preset'leri (backend sıralama + liste/og genişletmesi).
**Not:** Recharts kalıcıdır (SVG göçü roadmap'ten kaldırıldı — kullanıcı kararı).

## Problem

TSB verisi aynı modelin farklı model yıllarını aynı dönemde fiyatlıyor ama site bu "yaş →
değer" ilişkisini hiç göstermiyor. Kullanıcının doğal sorusu ("1 yaş eski alsam ne kazanırım /
kaç yılda ne kaybeder") cevapsız. Ayrıca Piyasa listelerinde yaş bazlı kayıp sıralaması yok.

## İlkeler (kullanıcıyla netleşen kararlar)

1. **Yalnız güncel dönem kesiti.** Tüm yaş karşılaştırmaları en güncel TSB dönemindeki
   fiyatlarla yapılır — eski aylar karıştırılmaz (zaman içi seyir zaten ValueChart'ın işi;
   karışım yaş etkisini enflasyonla bular).
2. **2 model yılından itibaren göster.** Eşik yok; 2 nokta = tek yıllık düşüş, o da gösterilir.
3. **Miktar + oran birlikte.** Her fark "−₺180.000 (−%12,4)" biçiminde (tooltip, özet, liste).
4. **Kopya guardrail'i:** başlıklarda "değer kaybı tazminatı" çağrışımından uzak durulur —
   grafik başlıkları "Yıllara göre güncel değer" ailesinden; "değer kaybı" kelimesi
   veri-bağlamlı cümlelerde serbest (Piyasa liste adlarında kullanılır: niyet zaten piyasa).

## Plan 1 — Grafikler + Switch + İkon Butonlar

### Sorgular (`lib/db.ts`)

- `modelPricesByYear(db, brandCode, modelCode): Promise<{ year: number; price: number }[]>`
  — en güncel dönemde o modelin tüm model yıllarının fiyatı, year ASC (tek sorgu).
- `brandPricesByYear(db, brandCode): Promise<{ year: number; price: number }[]>`
  — en güncel dönemde markanın TÜM (model, yıl) fiyat satırları (medyan üstte hesaplanır).
- Cache: marka medyanı `lib/catalog.ts`'te `cached()` 6s (`getBrandYearMedians(brandCode)`
  benzeri sarmalayıcı, mevcut desen); model eğrisi leaf'te React `cache()` yeterli.

### Saf yardımcılar (`lib/depreciation.ts` — client+server ortak, server-only YOK)

- `type YearPrice = { year: number; price: number }`
- `medianByYear(rows: YearPrice[]): YearPrice[]` — yıl başına medyan, year ASC.
- `yearlyDrops(series: YearPrice[]): { newerYear: number; olderYear: number; amount: number; ratio: number }[]`
  — ardışık yıl çiftleri, YAŞLANMA yönünde: `amount = price(older) − price(newer)`
  (negatif = kayıp), `ratio = amount / price(newer)`. Boşluklu yıllar çift üretmez.
- `avgYearlyDrop(series): { amount: number; ratio: number } | null` — çiftlerin ortalaması;
  çift yoksa null.

### `DepreciationChart` (`components/DepreciationChart.tsx`, recharts LineChart)

- Props: `{ series: YearPrice[]; highlightYear?: number; label: string; note?: string }`.
- X = model yılı, Y = güncel TSB değeri (`formatCurrency`); noktalar görünür (dot),
  `highlightYear` dolu/büyük nokta (leaf'te sayfanın yılı).
- Tooltip: yılın değeri + (varsa) bir önceki yıla göre `−₺X (−%Y)` (`formatSignedPercent` +
  formatCurrency; pozitifse `+`).
- Altında özet satırı: `Ardışık yıllar arasında ortalama fark: −₺X (−%Y)` (avgYearlyDrop;
  null ise satır yok). `note` prop'u varsa küçük italik not (marka medyan uyarısı).
- `series.length < 2` → null.

### Leaf sayfası — grafik switch'i (`components/ChartSwitcher.tsx`)

- Mevcut `ValueChart`'ın bulunduğu yerde (VehicleCalculator altı) segmented iki buton:
  **"Araç değer değişimi"** (mevcut ValueChart — varsayılan) / **"Yıllara göre değer kaybı"**
  (DepreciationChart, `highlightYear = sayfa yılı`).
- Client bileşen; `aria-pressed` + buton stilleri ValueChart'ın "Detay göster" butonuyla aynı
  aile. Yaş serisi < 2 nokta ise ikinci buton hiç render edilmez (tek grafik, buton çubuğu yok).
- Veri akışı: leaf server sayfası `modelPricesByYear`'ı çekip `VehicleCalculator`'a
  `yearPrices` prop'u olarak geçer; VehicleCalculator ChartSwitcher'ı render eder
  (ValueChart props'ları mevcut akıştan, DepreciationChart props'ları yearPrices'tan).

### Marka hub'ı

- Stat kutusunun altına: `DepreciationChart` `series = medianByYear(brandPricesByYear)`,
  `label = "Markanın yıllara göre medyan değeri"`,
  `note = "Model karması yıldan yıla değişir; medyan gösterge niteliğindedir."`
- Veri yoksa/tek yılsa bölüm görünmez (bileşen null).

### Paylaşım butonları ikonlaşır

- `ShareActionsBase`'e `variant?: "buttons" | "icons"` (default `"buttons"` — mevcut davranış
  birebir korunur; `/bul` metinli kalır).
- `icons`: yalnız ikon (`Link2/Download/Share2`, `size="icon"` Button), her birine Türkçe
  `aria-label` + `title`; kopyalanınca ikon 2 sn `Check`'e döner; indirme hatası ikon altında
  küçük inline uyarı yerine `title` + kısa toast-benzeri metin (mevcut hata paragrafı kompakt
  biçimde korunur).
- Yerleşim: `ValuationCard`'daki araç başlık satırının SAĞINA (leaf'te "değiştir" butonunun
  yanı; `/hesapla`'da aynı) — `ShareActions` (araç sarmalayıcı) `variant="icons"` ile başlığa
  taşınır; sonuç-altı eski konumdan kaldırılır. Butonlar pasif ikon olduğundan cevap-önce
  ilkesini bozmaz. `ValuationCard`'ın `actions` prop'u tüketicisiz kalır → kaldırılır
  (sadeleşme; tek kullanım buydu).

## Plan 2 — N-Yıl Değer Kaybı Preset'leri

### Metrik

- Her model için en yeni model yılı `Y` (güncel dönemde fiyatı olan) alınır; şart: `Y−N` de
  aynı dönemde fiyatlı. Yaşlanma yönünde: `kayıp_miktarı = fiyat(Y−N) − fiyat(Y)` (negatif =
  kayıp; örn. 1.000.000 → 600.000 ⇒ −400.000), `kayıp_oranı = kayıp_miktarı / fiyat(Y)`
  (örn. −%40).
- `N ∈ {1,2,3,4,5}`, varsayılan 1.

### Backend (`lib/db.ts` `searchVehicles` genişlemesi)

- Yeni sort değerleri: `age_drop_min` (en az kaybeden — oran en az negatif; ORDER BY ratio
  DESC) ve `age_drop_max` (en fazla kaybeden; ORDER BY ratio ASC). `SearchFilters`'a
  `ageYears?: number` (1-5). (asc/desc adlandırması bilinçli kullanılmadı — işaretli oranda
  yön sezgisi ters çalışır.)
- SQL: güncel dönemde self-join `e.year = p.year + ?n` (aynı brand/model), model başına en
  yeni çift `ROW_NUMBER() OVER (PARTITION BY brand_code, model_code ORDER BY e.year DESC)=1`
  (D1/SQLite window fn destekli), oran ifadesi `(p.price - e.price)*1.0/e.price`
  (e = yeni yıl Y, p = eski yıl Y−N; negatif = kayıp) → min: DESC, max: ASC + LIMIT/OFFSET.
  `e.price > 0` guard.
- `FinderRowOut`/`FinderRow`'a opsiyonel alanlar: `from_year, to_year, drop_amount, drop_ratio`
  (yalnız age sort'larında dolu).
- `/api/search`: `n` paramı (yalnız age sort'larıyla anlamlı) — tam sayı 1-5, aksi 400;
  age-dışı sort'ta yok sayılır. Filtresiz + n=1 kombinasyonu `cached()` 6s; diğer n'ler canlı.

### Preset'ler + UI

- `lib/presets.ts`: iki yeni preset, `axis: "yas"`, kopyalar AYNEN (guardrail: piyasa dili,
  "tazminat" geçmez):
  - `yillik-deger-kaybi-en-dusuk` (sort `age_drop_min`):
    title `Yıllık Değer Kaybı En Düşük Araçlar | Tramerli`;
    h1 `Yıllık değer kaybı en düşük araçlar`;
    description `Model yılı farkına göre değerini en iyi koruyan araçlar — aynı modelin güncel TSB kasko değerleri karşılaştırılır. 1-5 yıl aralığında inceleyin.`;
    menuTitle `Yıllık değer kaybı en düşük`; menuDesc `Yaş farkına göre değerini en iyi koruyan modeller.`;
    intro `Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır: N yıl eski modelin değeri, en yeni model yılına göre ne kadar düşük? Aşağıdaki araçlar yaş farkından en az etkilenenler.`
  - `yillik-deger-kaybi-en-yuksek` (sort `age_drop_max`):
    title `Yıllık Değer Kaybı En Yüksek Araçlar | Tramerli`;
    h1 `Yıllık değer kaybı en yüksek araçlar`;
    description `Model yılı farkına göre en hızlı değer kaybeden araçlar — aynı modelin güncel TSB kasko değerleri karşılaştırılır. 1-5 yıl aralığında inceleyin.`;
    menuTitle `Yıllık değer kaybı en yüksek`; menuDesc `Yaş farkıyla en hızlı değer kaybeden modeller.`;
    intro `Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır. Aşağıdaki araçlarda yaş farkı değeri en çok eritiyor — ikinci elde pazarlık payı da genelde burada doğar.`
- `FinderResultList` `axis: "yas"`: sağ sütun `"{Y−N} → {Y}"` üst satır +
  `−%X · −₺Y` alt satır (kırmızı; pozitifse yeşil).
- `FinderResults`: age preset'lerinde liste üstünde segmented **1y 2y 3y 4y 5y** butonları;
  tıklama `/api/search?...&n=` ile yeniden çeker, `?n=` URL'e `replaceState` ile yazılır,
  sayfalama sıfırlanır. Canonical temiz kalır (varsayılan n=1 indekslenir).
- `/bul/[slug]` server sayfası: `searchParams.n` (1-5, geçersiz → 1) ile ilk sayfayı çeker;
  başlık altındaki pencere notu yerine "{N} yıl farkı · güncel dönem kesiti" notu.
- Og preset kartı (`buildPresetCard`): `axis: "yas"` → sağ sütun `−%X` (n=1 varsayılan
  görsel; og URL'i temiz preset — n taşınmaz), damga `Kaynak: TSB Kasko Değer Listesi ·
  {dönem} · 1 yıl farkı`.
- Hub (Piyasa) menüsü: `FINDER_PRESETS` üzerinden otomatik (yeni preset'ler listeye girer);
  sitemap `PRESET_SLUGS`'tan otomatik.

## Hata yönetimi

- Grafikler: seri < 2 → bileşen null (bölüm/sekme gizlenir); leaf'te switch tek grafiğe düşer.
- Age sort'ta çift bulunamayan modeller listeye girmez (JOIN doğal eler); liste boşsa mevcut
  "sonuç yok" durumu.
- `n` doğrulaması: `/api/search` 400 (route'un mevcut doğrulama deseni); sayfada geçersiz
  `?n` sessizce 1'e düşer.

## Test

- `lib/depreciation.ts`: medyan (çift/tek eleman, tek yıl), yearlyDrops (boşluklu yıllar çift
  üretmez), avgYearlyDrop (null durumu) — saf birim testleri.
- `lib/db`: modelPricesByYear/brandPricesByYear (db-stats test deseni); age sort SQL'i —
  en yeni çift seçimi, n=2 çifti, p.price=0 guard, asc/desc.
- Bileşen: DepreciationChart (2 nokta render, <2 null, highlight, özet satırı miktar+oran);
  ChartSwitcher (iki buton, tek grafiğe düşme, aria-pressed).
- Sayfa: leaf'te switch entegrasyonu; marka hub'ında medyan bölümü + gizlenme; ShareActions
  icons variant (mevcut buttons testleri DEĞİŞMEDEN geçer — variant default korunur);
  ValuationCard başlık-sağı yerleşimi.
- Preset: /bul/[slug] age sayfası render + N butonları etkileşimi; /api/search n doğrulaması;
  og route yas ekseni.
- Preview görsel checkpoint: leaf switch'i, marka eğrisi, ikon butonlar, age liste + og kartı.

## Açık noktalar

- Age sort sorgusunun D1 maliyeti (self-join + window, ~79k satırlık dönem kesiti) — plan
  aşamasında gerçek veriyle ölçülür; gerekirse `idx_ip_period_year_brand` yeterliliği
  değerlendirilir (filtresiz n=1 zaten 6s cache'li).
