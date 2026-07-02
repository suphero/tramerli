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
4. **Reel listelerle karışmaz (adlandırma ilkesi):** yeni aile her yerde **"yaşa göre"**
   diliyle anılır ("yıllık" KULLANILMAZ — 12-ay/reel okumasına çekilir). İki ailenin farkı
   her age sayfasının intro'sunda tek cümleyle verilir ve karşı aileye çapraz link konur:
   *"Bu liste model yılı (yaş) farkını ölçer; aynı aracın son 12 aydaki enflasyon-düzeltmeli
   değişimi için → Reel değerini koruyan araçlar."* (reel sayfalarına da simetrik not eklenir).
5. **Kopya guardrail'i:** başlıklarda "değer kaybı tazminatı" çağrışımından uzak durulur —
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
- **Sayfa/switch yapısı (2026-07-02 final):** SEO niyeti taşıyan boyutlar SAYFA olur,
  keşif boyutları SWITCH kalır: **4 sayfa** (yön × seviye) × sayfa içi **[Oran|Tutar] +
  [1y-5y]** switch'leri = sayfa başına 10, toplam 40 varyant. Varsayılan: oran + 1 yıl.
  Gerekçe: "markalar" aramaları gerçek niyet (switch arkasında Google'a görünmezdi);
  metrik/N ise arama niyeti değil — ayrı sayfa yapmak thin-content üretirdi.
  - **Tutar** sıralaması mutlak ₺ farkıyla — pahalı araçların domine etmesi beklenir ve
    bilinçlidir (farklı bir mercek).
  - **Marka seviyesi:** markanın modellerinin N-yıl kayıplarının **medyanı** (marka hub
    grafiğiyle tutarlı; ortalama pahalı modellerle çarpılır). Satırda model sayısı rozeti
    gösterilir; sıralamaya girmek için markada **en az 3 model çifti** şartı (tek-model
    gürültüsünü eler). Marka satırı, markanın en yeni çift yılındaki hub'ına linklenir
    (`/hesapla/{maxY}/{markaSlug}`).

### Backend (`lib/db.ts` `searchVehicles` genişlemesi)

- Yeni sort değerleri: `age_drop_min` (en az kaybeden) ve `age_drop_max` (en fazla) —
  yön preset'te sabit. `SearchFilters`'a `ageYears?: number` (1-5),
  `ageMetric?: "oran" | "tutar"`, `ageLevel?: "model" | "marka"`.
  Sıralama anahtarı: oran → `drop_ratio`, tutar → `drop_amount`; min → DESC (en az negatif),
  max → ASC. (asc/desc adlandırması bilinçli kullanılmadı — işaretli değerde yön sezgisi
  ters çalışır.)
- SQL (model seviyesi): güncel dönemde self-join `e.year = p.year + ?n` (aynı brand/model),
  model başına en yeni çift `ROW_NUMBER() OVER (PARTITION BY brand_code, model_code ORDER BY
  e.year DESC)=1` (D1/SQLite window fn destekli), `drop_amount = p.price - e.price`,
  `drop_ratio = drop_amount*1.0/e.price` (e = yeni yıl Y, p = eski Y−N; negatif = kayıp),
  seçili metriğe göre ORDER + LIMIT/OFFSET. `e.price > 0` guard.
- **Marka seviyesi:** aynı çift CTE'sinden TÜM model çiftleri çekilir (limit'siz; dönem kesiti
  ~birkaç bin satır), medyan JS'te hesaplanır (`lib/depreciation.ts` yeniden kullanılır),
  ≥3 çift şartı uygulanır, seçili metriğe göre sıralanıp dilimlenir. Maliyet cache ile
  sınırlanır (aşağıda).
- Satır tipleri: model satırı `FinderRow + { from_year, to_year, drop_amount, drop_ratio }`;
  marka satırı ayrı tip `AgeBrandRow = { brand: {code, name, slug}, model_count, max_to_year,
  drop_amount, drop_ratio }` (API yanıtı `level` alanıyla ayrışır).
- `/api/search`: `n` (1-5), `m` (`oran|tutar`), `l` (`model|marka`) paramları — `l` sayfadan
  preset konfigürasyonuyla gelir (kullanıcı switch'i değil). Yalnız age sort'larında anlamlı,
  geçersizse 400, age-dışında yok sayılır.
- **Sayfalama:** diğer Piyasa listeleriyle AYNI — 25'lik sayfalar, offset'li "Daha fazla
  göster" (mevcut `FinderResults` akışı; age fetch'i `n/m` paramlarını loadMore'da da taşır).
  **Toplam tavan 500 satır:** `offset + limit > 500` → route boş sayfa döner (guard),
  `FinderResults` 500'e ulaşınca ya da kısa sayfada `done` olur. Marka seviyesinde doğal
  tavan zaten marka sayısı (~80).
- **Cache:** age listelerinde kombinasyon uzayı SONLU (2 yön × 2 metrik × 2 seviye × 5 N =
  40 anahtar) → filtresiz TÜM kombinasyonlar `cached()` 6s (yalnız-n=1 kısıtı kalktı).

### Preset'ler + UI

- `lib/presets.ts`: DÖRT yeni preset, `axis: "yas"` + yeni `level: "model" | "marka"` alanı
  (yalnız yas ekseninde anlamlı), kopyalar AYNEN (guardrail: piyasa dili, "tazminat" geçmez).
  Model seviyesi:
  - `yasa-gore-deger-kaybi-en-dusuk-araclar` (sort `age_drop_min`, level `model`):
    title `Yaşa Göre Değer Kaybı En Düşük Araçlar | Tramerli`;
    h1 `Yaşa göre değer kaybı en düşük araçlar`;
    description `Model yılı farkına göre değerini en iyi koruyan araçlar — aynı modelin güncel TSB kasko değerleri karşılaştırılır. 1-5 yıl aralığında inceleyin.`;
    menuTitle `Yaşa göre değer kaybı en düşük araçlar`; menuDesc `Yaş farkına göre değerini en iyi koruyan modeller.`;
    intro `Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır: N yıl eski modelin değeri, en yeni model yılına göre ne kadar düşük? Aşağıdaki araçlar yaş farkından en az etkilenenler. Bu liste model yılı farkını ölçer; aynı aracın son 12 aydaki enflasyon-düzeltmeli değişimi için Reel değerini koruyan araçlar listesine bakın.`
  - `yasa-gore-deger-kaybi-en-yuksek-araclar` (sort `age_drop_max`, level `model`):
    title `Yaşa Göre Değer Kaybı En Yüksek Araçlar | Tramerli`;
    h1 `Yaşa göre değer kaybı en yüksek araçlar`;
    description `Model yılı farkına göre en hızlı değer kaybeden araçlar — aynı modelin güncel TSB kasko değerleri karşılaştırılır. 1-5 yıl aralığında inceleyin.`;
    menuTitle `Yaşa göre değer kaybı en yüksek araçlar`; menuDesc `Yaş farkıyla en hızlı değer kaybeden modeller.`;
    intro `Aynı modelin farklı model yıllarının bugünkü TSB kasko değerleri karşılaştırılır. Aşağıdaki araçlarda yaş farkı değeri en çok eritiyor — ikinci elde pazarlık payı da genelde burada doğar. Bu liste model yılı farkını ölçer; zaman içindeki reel değişim için Reel değer kaybeden araçlar listesine bakın.`
  Marka seviyesi (medyan; ≥3 model çifti şartı intro'larda belirtilir):
  - `yasa-gore-deger-kaybi-en-dusuk-markalar` (sort `age_drop_min`, level `marka`):
    title `Yaşa Göre Değer Kaybı En Düşük Markalar | Tramerli`;
    h1 `Yaşa göre değer kaybı en düşük markalar`;
    description `Modellerinin yaş farkı değer kaybı medyanına göre değerini en iyi koruyan markalar — güncel TSB kasko değerleriyle, 1-5 yıl aralığında.`;
    menuTitle `Yaşa göre değer kaybı en düşük markalar`; menuDesc `Yaş farkından en az etkilenen markalar (medyan).`;
    intro `Her markanın modellerinde aynı modelin farklı model yıllarının bugünkü TSB değerleri karşılaştırılır; markanın sırası modellerinin medyan kaybıyla belirlenir. Aşağıdaki markaların modelleri yaş farkından en az etkilenenler. En az 3 modeli karşılaştırılabilen markalar listelenir.`
  - `yasa-gore-deger-kaybi-en-yuksek-markalar` (sort `age_drop_max`, level `marka`):
    title `Yaşa Göre Değer Kaybı En Yüksek Markalar | Tramerli`;
    h1 `Yaşa göre değer kaybı en yüksek markalar`;
    description `Modellerinin yaş farkı değer kaybı medyanına göre en hızlı değer kaybeden markalar — güncel TSB kasko değerleriyle, 1-5 yıl aralığında.`;
    menuTitle `Yaşa göre değer kaybı en yüksek markalar`; menuDesc `Yaş farkıyla en hızlı değer kaybeden markalar (medyan).`;
    intro `Her markanın modellerinde aynı modelin farklı model yıllarının bugünkü TSB değerleri karşılaştırılır; markanın sırası modellerinin medyan kaybıyla belirlenir. Aşağıdaki markalarda yaş farkı değeri en hızlı eritiyor. En az 3 modeli karşılaştırılabilen markalar listelenir.`
- `FinderResultList` `axis: "yas"`: sağ sütun `"{Y−N} → {Y}"` üst satır +
  `−%X · −₺Y` alt satır (kırmızı; pozitifse yeşil).
- `FinderResults`: age preset'lerinde liste üstünde İKİ segmented grup:
  **[Oran | Tutar]** **[1y 2y 3y 4y 5y]** (seviye preset'te sabit) — değişiklik listeyi
  yeniden çeker, durum URL'e `?n=&m=` `replaceState` ile yazılır, sayfalama sıfırlanır.
  Canonical temiz (varsayılan oran+1y indekslenir).
- Liste satırı: model seviyesinde `"{marka} {model}"` + sağda `"{Y−N} → {Y}"` üst,
  `−%X · −₺Y` alt (seçili metrik kalın); marka seviyesinde `"{marka}"` + `{k} model` rozeti +
  aynı sağ sütun (medyan değerler).
- `/bul/[slug]` server sayfası: `searchParams`'tan `n/m/l` (geçersiz → varsayılan) ile ilk
  sayfayı çeker; başlık altına "{N} yıl farkı · güncel dönem kesiti" notu.
- Og preset kartı (`buildPresetCard`): `axis: "yas"` → varsayılan kombinasyon görseli
  (oran+model+1y; og URL'i temiz preset — paramlar taşınmaz), sağ sütun `−%X`, damga
  `Kaynak: TSB Kasko Değer Listesi · {dönem} · 1 yıl farkı`.
- Hub (Piyasa) menüsü: liste bölümü ÜÇ alt gruba ayrılır (karışma önlemi):
  **"Reel değer (son 12 ay, TÜFE düzeltmeli)"** [2 reel preset], **"Yaşa göre değer kaybı
  (model yılı farkı)"** [4 yeni preset], **"Güncel değer"** [en yüksek/en düşük]. Grup
  başlıkları tek satır açıklamalı; yeni eksen rozeti `yas` (mevcut reel/fiyat rozet deseni).
  Sitemap `PRESET_SLUGS`'tan otomatik.
- Reel preset intro'larına simetrik ayrım cümlesi eklenir (karşı aileye link): *"Bu liste
  aynı aracın zaman içindeki reel değişimini ölçer; model yılı (yaş) farkı için Yaşa göre
  değer kaybı listelerine bakın."*

### Performans: index + cache (şişme önlemi)

- **Join tasarımı PK-seek'e yaslanır:** eş taraf (p) araması `(brand_code, model_code, year,
  period)` — tablonun PRIMARY KEY sırası birebir; her e-satırı için tek index seek. Ağır
  taraf (e) dönem kesitidir (~79k satır) — kaçınılmaz tarama, aşağıdaki covering index'le
  index-only'ye iner.
- **Yeni migration `0004_idx_ip_period_covering.sql`:**
  `CREATE INDEX idx_ip_period_covering ON insurance_prices (period, brand_code, model_code, year, price);`
  — dönem kesiti taramalarını (age SORGULARI + mevcut retention preset'i) heap-lookup'sız
  index-only yapar. Yazma maliyeti yalnız aylık ingest'e (+1 index), kabul edilebilir.
- **Doğrulama zorunlu:** Plan 2'de `EXPLAIN QUERY PLAN` + gerçek lokal replika (614MB tam
  kopya mevcut) üzerinde ölçüm ADIMI vardır: age sorgusu index'siz/index'li süre + rows_read
  karşılaştırılır ve rapora yazılır; covering index beklenen kazancı vermezse migration
  geri çekilip gerekçesiyle not edilir (kör index eklenmez).
- **Cache matrisi (tamamı 6s `cached()`):**
  - Age listeleri: SONLU kombinasyon uzayı — 40 kombo × en çok 20 sayfa (500/25) = ≤800
    anahtar; mevcut preset deseniyle AYNI şekilde sayfa bazında cache'lenir (anahtar
    sort+level+metric+n+limit+offset). Kullanıcı-serbest parametre yok, uzay büyüyemez.
  - Marka medyan grafiği: marka başına 1 anahtar (`brand-year-medians-{code}`).
  - Model yaş eğrisi: React `cache()` (istek-içi; leaf zaten araç başına canlı).
  - Og preset kartları: mevcut Workers Cache (kanonik URL anahtarı) age preset'lerini
    otomatik kapsar.
- Kural: bu bölümdeki index/ölçüm adımları Plan 2'de ATLANAMAZ görevlerdir.

## Hata yönetimi

- Grafikler: seri < 2 → bileşen null (bölüm/sekme gizlenir); leaf'te switch tek grafiğe düşer.
- Age sort'ta çift bulunamayan modeller listeye girmez (JOIN doğal eler); markada <3 çift →
  marka listeye girmez; liste boşsa mevcut "sonuç yok" durumu.
- `n/m/l` doğrulaması: `/api/search` 400 (mevcut doğrulama deseni); sayfada geçersiz değerler
  sessizce varsayılana düşer.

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
- Preset: /bul/[slug] age sayfası render + üç switch grubunun etkileşimi (metrik/seviye/N
  değişince fetch paramları + URL); marka medyanı ve ≥3 çift eşiği (db testi); /api/search
  n/m/l doğrulaması; og route yas ekseni (varsayılan kombinasyon).
- Preview görsel checkpoint: leaf switch'i, marka eğrisi, ikon butonlar, age liste + og kartı.

## Açık noktalar

- (Performans bölümüne taşındı — covering index + zorunlu ölçüm adımı Plan 2'de.)
