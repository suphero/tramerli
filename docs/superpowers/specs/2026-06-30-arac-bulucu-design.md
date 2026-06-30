# Araç Bulucu (`/bul`) — Tasarım

**Tarih:** 2026-06-30
**Durum:** Onaylandı (implementasyon planı bekleniyor)
**Faz:** A (motor + 4 preset landing sayfası + reel-değer boyutu)
**Görsel önizleme:** [2026-06-30-arac-bulucu-mockup.html](2026-06-30-arac-bulucu-mockup.html) — onaylı yön.

## Problem / Motivasyon

Tramerli'nin en büyük yapısal SEO bahsi programmatic `[yıl]/[marka]/[model]` "kaç para eder"
sayfaları. Ama tek bir keşif/giriş niyeti yakalanmıyor: **"bütçeme/değerine göre araba"** ve
**"hangi araç değerini koruyor"** gibi yüksek-hacimli alıcı niyetleri. Ayrıca veri tek boyutlu
(yalnızca nominal TSB kasko değeri) — bu, listeleri sığ ve "az veri" hissini güçlü bırakıyor.

Çözüm: TSB değer verisi üzerinde bir **Araç Bulucu** — bir filtre/sıralama motoru ve onun ürettiği
**taranabilir preset landing sayfaları**. Görünürlüğü (organik trafik + backlink) getiren bu preset
sayfaları; motor bir kez yazılır, üstüne onlarca SEO sayfası neredeyse bedava gelir.

## Stratejik bağ (ROADMAP çıpası)

- **"Yeni araç yüzeyleri" kaldıracı.** Hâlâ *değerleme/keşif* — tramer-sorgulama değil, hukuki
  değer-kaybı değil. Çıpa korunur.
- **Cevap-önce, kapısız, dürüst.** Sonuç listesi koşulsuz; bariyer yok.
- **Reel değer = backlink mıknatısı.** TSB serisini genel TÜFE ile düzeltip "reel değerini koruyan
  araçlar" üretmek; ücretsiz, resmî-çıpalı, otomatik aylık tazelenen — gazeteci/forum alıntısı için
  ideal, kümülatif otorite toplar.

## Amaç

`/bul` altında bir keşif yüzeyi + dört taranabilir preset sayfası; tek yeni backend arama ucu; ve
mevcut nominal TSB serisini **reel (enflasyon-düzeltmeli)** boyutla zenginleştirme. Tüm ağır iş
backend'de — Cloudflare Worker CPU'suna dokunulmaz.

## Kapsam dışı (YAGNI)

- **İnteraktif filtre UI** (kaydırıcılar, marka çoklu seçim) → Faz B. v1'de preset sayfaları öncelik.
- **Araç alt-endeksi preset'i** ("araç piyasasına göre değer koruma") → Faz C, **koşullu**: temiz,
  sürekli "otomobil satın alma" (COICOP 07.1) aylık serisi + 2026 sepet rebase'i (dizel otomobilin
  sepetten çıkması) çözülünce. Doğrulama sonucu: bu seri şu an temiz/sürekli değil → ertelendi.
- **TÜİK / ODMD istatistik sayfaları** (kayıt/devir hacmi, pazar raporu) → sonra, ayrı bağımsız
  "istatistik" sayfaları olarak (ulusal/araç-tipi düzeyinde olduğundan per-model finder'a girmez).
- **Piyasa/satılık ilan fiyatı, scraping (sahibinden/arabam)** → **hiç.** Yasal kanal yok (Rekabet
  Kurulu remedy yalnızca üyenin kendi verisi), Cloudflare anti-bot, scope drift.
- Kullanıcı hesabı / kaydetme / paylaşılabilir görsel (Faz 3, ayrı spec).

## Kararlar (onaylı)

1. **URL mimarisi.** `/bul` = hub (preset'lere iç link). `/bul/[slug]` = her preset kendi taranabilir
   sayfası, semantik slug.
2. **Tek backend arama ucu.** `GET /catalog/search` — filtre + sıralama, set-based SQL.
3. **CPI verisi repoda.** Yeni `cpi_index(period, idx)` tablosu; genel TÜFE seviyesi; TSB verisi gibi
   migration ile seed + aylık workflow EVDS'den ekler. Runtime API bağımlılığı yok.
4. **Reel formül.** `reel_değişim = (fiyat_son/fiyat_baş) × (TÜFE_baş/TÜFE_son) − 1`; **12 aylık YoY**
   pencere; mutlak değer **"bugünün parasıyla"** gösterilir; hem başlangıç hem son ayda kaydı olmayan
   satır sıralamadan dışlanır.
5. **4 preset (v1).** `reel-degerini-koruyan-araclar` ⭐ · `reel-deger-kaybeden-araclar` ·
   `en-yuksek-degerli-araclar` · `en-dusuk-degerli-araclar`.
6. **Render.** Server component, `force-dynamic` (mevcut `/hesapla` deseni); `generateMetadata`
   (canonical), `ItemList` JSON-LD, Breadcrumbs, tazelik damgası, dürüstlük notu.
7. **Dağıtım.** Ana sayfa + `/hesapla` sonuç yüzeyinden cross-link; `sitemap-pages.xml`'e preset
   URL'leri; hub ↔ preset iç linkleme.
8. **Dürüstlük etiketi.** Her sayfada: "Reel değer = TSB kasko referans değerinin genel TÜFE ile
   düzeltilmiş hâli; piyasa satış fiyatı değildir."

## Mimari

### Veri katmanı (backend, Go — `tramerli-backend`)

- **Yeni tablo:** `cpi_index(period INT PRIMARY KEY, idx NUMERIC NOT NULL)`. `period` = `YYYYMM`
  (mevcut `insurance_prices.period` ile aynı biçim). `idx` = genel TÜFE endeks seviyesi (2003=100).
- **Seed migration:** 2020-01 … en güncel ay arası genel TÜFE seviyeleri (kaynak: EVDS `TP.FG.J0`).
  `insurance_prices` seed deseniyle aynı idempotent biçim
  ([migrations/0071_data_202601.up.sql](../../../../tramerli-backend/migrations/0071_data_202601.up.sql)).
- **Aylık tazeleme:** [`cmd/fetchbuild`](../../../../tramerli-backend/cmd/fetchbuild) (veya kardeş bir
  komut) o ayın TÜFE'sini EVDS web servisinden çeker, `cpi_index` için idempotent migration satırı
  üretir; `data-update.yml` workflow'una eklenir. EVDS anahtarı GitHub secret (`EVDS_API_KEY`),
  HTTP **header** ile gönderilir (EVDS ~Nis 2024'ten beri header bekliyor).
- **Yeni store sorgusu:** `Store.SearchVehicles(ctx, filters) ([]SearchRow, error)`
  ([internal/db/store.go](../../../../tramerli-backend/internal/db/store.go)).

### Backend endpoint — `GET /catalog/search`

[internal/api/catalog.go](../../../../tramerli-backend/internal/api/catalog.go) içine yeni handler.

Query parametreleri (hepsi opsiyonel, güvenli varsayılan + sınırlama):

| Param | Anlam | Not |
|---|---|---|
| `year_min`, `year_max` | model yılı aralığı | yoksa tüm yıllar |
| `brand` | marka slug | yoksa tüm markalar |
| `price_min`, `price_max` | güncel TSB değeri aralığı (TRY) | |
| `sort` | `price_asc`·`price_desc`·`real_retention_desc`·`real_retention_asc` | varsayılan `price_desc` |
| `limit` | satır sayısı | sunucu cap'i (örn. 100) |

Yanıt satırı (`SearchRow`): `year`, `brand{code,name,slug}`, `model{code,name,slug}`,
`current_price`, `price_valid_from`, `price_valid_to` + retention sıralamasında:
`real_change_pct`, `nominal_change_pct`, `compare_period` (başlangıç ayı), `value_then_in_today`
(başlangıç değerinin bugünün parasıyla karşılığı).

**SQL özü (retention):** `P_end = max(period ∈ cpi_index ∩ insurance_prices)` (CPI gecikmesini taşır,
bkz. CPI gecikmesi); `P_start = P_end − 12 ay`. `insurance_prices`'i `P_end` ve `P_start`'ta INNER JOIN
(eksik-uçlu satırlar elenir). **Sıralama nominal 12-aylık değişimle (`g = p_end/p_start`) yapılır** —
TÜFE sabit skaler olduğu için sırayı değiştirmez (bkz. KRİTİK), bu yüzden `ORDER BY` için CPI join
gerekmez. CPI yalnızca `cpi_index`'ten iki skaler okunup **gösterilecek** reel rakam için kullanılır:
`real_change = g * (cpi_start/cpi_end) - 1`. Fiyat sıralamasında (`price_*`) yalnızca `P_end` (en taze
TSB period'u) + filtreler yeterli.

### Frontend (Next.js — `tramerli-frontend`)

- **Katalog istemcisi:** [lib/catalog.ts](../../../lib/catalog.ts) içine
  `searchVehicles(params): Promise<SearchRow[]>` (mevcut `get<T>` + proxy-key + `no-store` deseni).
- **Preset kayıt defteri:** yeni `lib/presets.ts` — her slug için
  `{ slug, sort, filters, title, h1, description, intro, honesty }`. Tek kaynak; sitemap ve sayfa
  buradan beslenir. 4 preset tanımlı.
- **Hub (`/bul`):** `app/bul/page.tsx` — **menü listesi** düzeni: 4 kriter dikey, ayraçlı satırlar;
  her satırda sıra no + başlık + küçük REEL/FİYAT etiketi + **görünür slug linki** (mono) + `›` ok;
  satırın tamamı `/bul/[slug]`'a link. `generateMetadata` canonical `/bul`. (Faz B'de interaktif
  filtre buraya gelir.)
- **Preset sayfası (`/bul/[slug]`):** `app/bul/[slug]/page.tsx` — `force-dynamic`; bilinmeyen slug →
  `notFound()`; `generateMetadata` (title/description/canonical preset'ten); `searchVehicles` ile
  liste; her satır `/hesapla/[year]/[brand]/[model]`'e link (iç linkleme yakıtı); **tek meta satırı**
  (dinamik karşılaştırma ayları + kaynak); tek satır italik **dürüstlük notu**; `ItemList` JSON-LD
  ([components/JsonLd.tsx](../../../components/JsonLd.tsx)) + Breadcrumbs
  ([components/Breadcrumbs.tsx](../../../components/Breadcrumbs.tsx)).
- **Sonuç listesi bileşeni:** `components/FinderResultList.tsx` — **yoğun tablo** düzeni: başlık satırı
  (`# · Araç · Güncel değer · Değişim`) + ayraçlı satırlar; değişim sütunu kompakt (reel = renkli ana
  rakam, nom = gri küçük); ~10 satır + "Daha fazla göster". Görsel:
  [2026-06-30-arac-bulucu-mockup.html](2026-06-30-arac-bulucu-mockup.html).

### SEO / dağıtım

- **Sitemap:** [app/sitemap-pages.xml/route.ts](../../../app/sitemap-pages.xml/route.ts) — `/bul` +
  4 preset URL'i eklenir (preset kayıt defterinden).
- **İç linkleme:** (a) ana sayfa landing'ine `/bul` girişi; (b) `/hesapla` sonuç yüzeyinden
  bağlamsal cross-link ("Bu model değerini koruyor mu? → reel değerini koruyan araçlar") —
  [components/VehicleCalculator.tsx](../../../components/VehicleCalculator.tsx) /
  [app/hesapla/[year]/[brand]/[model]/page.tsx](../../../app/hesapla/[year]/[brand]/[model]/page.tsx);
  (c) hub ↔ preset karşılıklı.
- **Canonical:** her preset kendi URL'ine; filtreli/sıralı türevler v1'de yok (Faz B'de `noindex`'li
  parametre durumları).

## Reel-değer metodolojisi (özet)

- **Seri:** genel TÜFE endeks **seviyesi** (2003=100), aylık. EVDS `TP.FG.J0` (impl'de teyit edilir).
  Ana grup `TP.FG.J07` (Ulaştırma) **kullanılmaz** — yakıt/hizmetle kirli.
- **Süreklilik:** headline TÜFE, TÜİK rebase'leri arasında zincirlenir → 6 yıllık karşılaştırma
  güvenli. (Madde düzeyi "otomobil" serisi bu güvenceye sahip değil; bu yüzden Faz C.)
- **Pencere:** 12 aylık YoY (tüm modeller karşılaştırılabilir, her ay tazelenir).
- **Gösterim:** mutlak değerler "bugünün parasıyla" (baz = en güncel CPI ayı); örn. "2025-05 değeri
  bugünün parasıyla 1.120.000 ₺ → bugün 1.000.000 ₺ → reel −%10,7".
- **Dışlama:** 12 ay önce kaydı olmayan yeni modeller YoY sıralamasından çıkar; sayfada not.

### KRİTİK: TÜFE sıralamayı değiştirmez → iki gerçek eksen

TÜFE oranı (`CPI_baş/CPI_son`) **her araç için aynı sabit** olduğundan, reel değişim nominal
değişimin **monoton (sıra-koruyan) dönüşümü**dür: `reel = (1+nominal) × k − 1`. Yani reel-değişimle
sıralama, nominal-değişimle sıralamayla **birebir aynı sıradadır** — TÜFE sadece sayıları yeniden
çerçeveler (dürüst "nominal kazandı / reel kaybetti" hikâyesi), sıralamayı değil. Sonuçlar:

- Gerçekte **iki eksen** var: **(A) değer DEĞİŞİMİ** (zaman içinde; reel koruyan ↕ kaybeden) ve
  **(B) değer SEVİYESİ** (mutlak; en yüksek ↕ en düşük). 4 preset = 2 eksen × 2 yön. Ayrı bir
  "nominal değeri en çok artan" preset'i **eklenmez** (A ile aynı liste olurdu).
- **Backend sıralaması için CPI join'i gerekmez** — `real_retention_*` sıralaması nominal 12-aylık
  değişimle aynı `ORDER BY`'dır. CPI yalnızca **gösterilen reel rakam** için bir çarpan (her satıra
  uygulanan tek skaler). Bu, retention sorgusunu hafifletir.

### CPI gecikmesi (veri zamanlaması)

TÜİK aylık TÜFE'yi ertesi ayın ~3'ünde açıklar; TSB fiyatı daha taze olabilir (örn. TSB'de Haziran,
CPI'da en güncel Mayıs). Ele alış:

- **Reel değişim penceresi**, `cpi_index`'te mevcut **en güncel ay**a sabitlenir: backend
  `P_end = max(period ∈ cpi_index ∩ insurance_prices)` (kör `max(TSB period)` değil), `P_start =
  P_end − 12 ay`. Meta satırı bu gerçek pencereyi **dinamik** gösterir ("Mayıs 2025 → Mayıs 2026").
- **"Güncel değer" sütunu** en taze TSB fiyatını (seviye) gösterebilir — değişim penceresinden ayrı
  bir kavram; 1 aylık skew kabul, etiketle netleşir.
- **Aylık workflow** her ay açıklanan önceki ayın TÜFE'sini `cpi_index`'e ekler (gecikmeyi normal
  akış olarak taşır).

## Veri akışı

```
İstek → /bul/[slug] (server, force-dynamic)
      → preset kayıt defterinden {sort, filters}
      → searchVehicles() → backend GET /catalog/search
      → SQL: insurance_prices (P_end, P_start) × cpi_index → filtre/sırala/limit
      → liste render + ItemList JSON-LD + tazelik damgası + dürüstlük notu
```

## Hata yönetimi

- **Bilinmeyen slug** → `notFound()` (404).
- **Backend erişilemez / boş sonuç** → kullanıcı-dostu boş durum; sayfa yine de 200 + metin/iç link.
- **CPI eksik period** → retention sıralamasında o satır dışlanır (INNER JOIN); fiyat preset'leri
  etkilenmez.
- **Geçersiz/aşırı filtre** (negatif, ters aralık, çok büyük `limit`) → clamp / yok say; 400 değil.

## Test

- **Backend** ([internal/db/store_test.go](../../../../tramerli-backend/internal/db/store_test.go),
  [internal/api/handlers_test.go](../../../../tramerli-backend/internal/api/handlers_test.go)):
  `SearchVehicles` — her `sort` için doğru sıra; retention matematiği (örnek: nominal +%25, TÜFE
  +%40 → reel ≈ −%10,7); eksik-uçlu satır dışlama; filtre kombinasyonları; `limit` cap'i.
- **Frontend** (vitest, mevcut `*.test.tsx` deseni): preset metadata (canonical/title); `ItemList`
  JSON-LD şekli; bilinmeyen slug → 404; satırların doğru `/hesapla/...` URL'ine linklenmesi; tazelik
  damgası; reel/nominal rozet metni. Reel formül için saf birim testi.

## Senin aksiyonun (dış bağımlılık)

- **EVDS ücretsiz kayıt + API anahtarı** → GitHub secret `EVDS_API_KEY`. Workflow CPI'yi bununla
  çeker. (Alternatif: ilk `cpi_index` seed'ini manuel CSV ile koy, otomatik tazelemeyi sonra ekle —
  böylece spec EVDS anahtarına bloke olmadan ilerler.)

## Fazlama

- **Faz A (bu spec):** motor + `cpi_index` + 4 preset + ItemList schema + sitemap + cross-link.
- **Faz B:** `/bul` interaktif filtre UI (yıl aralığı, marka çoklu seçim, fiyat kaydırıcı); parametre
  durumları `noindex`.
- **Faz C (koşullu/genişleme):** araç alt-endeksi preset'i (07.1, 2026 rebase çözülünce); marka/yıl
  kırılımlı programmatic preset'ler (`/bul/[marka]/...`); TÜİK/ODMD bağımsız istatistik sayfaları;
  Top-10 paylaşılabilir görsel (Faz 3 ile).

## Açık noktalar / riskler

- **EVDS seri kodu** `TP.FG.J0` ve baz dönem impl'de bire-bir teyit edilir.
- **TSB period ↔ CPI period eşleme & gecikme:** reel pencere, CPI'da mevcut en güncel ortak aya
  sabitlenir (bkz. "CPI gecikmesi"); kör `max(TSB period)` kullanılmaz.
- **Yaşlanma etkisi:** TSB referans değeri doğal amortismanı zaten içerir; "değerini koruyan" sıralaması
  bunu ölçmek istediğimiz için kabul; dürüstlük notunda "referans değeri" vurgusu yeterli.
- **Worker CPU:** arama backend'de tek SQL; preset sayfası tek fetch — son perf commit'leriyle uyumlu.
