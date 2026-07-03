# Markaya Göre Yeni Kayıt — Tasarım

**Tarih:** 2026-07-03
**Durum:** v1 yayında; v1.1 revizyonu onaylandı (2026-07-04)
**Kapsam:** Tek spec, iki plan. **Plan A (ingest):** MARKA akışı → yeni `brand_stats` tablosu.
**Plan B (frontend):** `/istatistikler/markaya-gore-kayit` sayfası + Piyasa kartı + TSB çapraz linkleri.

## Probe bulguları (2026-07-03 — portal API, gerçek yanıt `tuik-marka.json` olarak saklanacak)

- `DF_MOTORLU_KARA_TASIT_MARKA_V2`: **yalnız OTOMOBİL** (başlık + ARAC_TUR=_Z), aylık,
  REF_AREA=TR-only, UNIT {PN, PT} → **PN filtresi**, AY 12 tekil ay, **2005-01 → 2026-05
  (güncel, 257 dönem)**.
- MARKA boyutu: **58 değer** = `_T` (Toplam) + `_O` (Diğer) + **56 gerçek marka**, TÜİK sayısal
  kodlarıyla (örn. `12640`=BMW, `13210`=BYD; TOGG/TESLA/NETA dahil — güncel liste).
- **Kaynak kararı (kullanıcı, 2026-07-03 — "hatalı erişim istemiyorum"):** ingest ÇİFT
  KAYNAKLI olur: birincil resmî SDMX (`nsiws`, token'lı); yanıt JSON değilse/parse edilemezse
  otomatik **portal fallback** (`veriportali.tuik.gov.tr/api/tr/dataflows/{FLOW}+V1.0/file/json`,
  auth'suz, aynı SDMX-JSON). Hangi kaynağın kullanıldığı status/log'da görünür. Bu karar tüm
  TÜİK akışları için geçerlidir (ayrı görev; marka planından bağımsız teslim edilir).

## Eşleme kararı — GÜNCELLEME (2026-07-03): v1 MAPPING'SİZ

Kullanıcı kararı: liste HAM TÜİK verisiyle çıkar (ad + değerler payload'dan; link yok).
`lib/tuik-brands.ts`, TSB linkleri ve JEEP notu **ertelenen opsiyonel Faz 2**'dir — aşağıdaki
eşleme analizi o faz için kayıttır, v1 kapsamında DEĞİLDİR.

## Eşleme analizi (Faz 2 için kayıt — D1 tablosu GEREKMEZ)

- Lokal TSB listesiyle ölçüldü: 56 markanın **53'ü** normalize ad eşleşmesiyle otomatik eşleşti.
  Elle override yalnız 3: `MERCEDES-BENZ→mercedes`, `DODGE→dodge-usa` (TSB adı "DODGE/USA"),
  `JEEP→chrysler` — DİKKAT: JEEP ayrı bir markadır (Stellantis kardeşi), TSB kendi
  şemsiyesinde CHRYSLER altında listeler (300C'lerle Jeep Avenger/Grand Cherokee aynı marka
  kodunda — doğrulandı). Link korunur ama satırda şeffaflık notu gösterilir.
- Statik `lib/tuik-brands.ts`: `{ code: string; name: string; tsbSlug: string | null; note?: string }[]`
  (JEEP kaydında `note: "TSB'de CHRYSLER altında"`)
  (58 kayıt; `_T`/`_O` tsbSlug=null). Fixture'dan üreten tek seferlik komut + fail-loud test:
  TÜİK listeye marka eklerse test kırılır (sessiz kayma yok). Eşleşmeyen marka LİNKSİZ düz
  metin olarak listede kalır.
- tsbSlug'un çözüleceği yıl: linkler `/hesapla/{TSB'nin en güncel yılı}/{slug}` — sayfada tek
  `getCatalogBrands(latestYear)` çağrısıyla doğrulanır; slug o yıl mevcut değilse link düşer.

## Plan A — Ingest (tramelri-ingest + migration)

- **Migration `0006_brand_stats.sql` (tramerli reposu):**

```sql
CREATE TABLE brand_stats (
  metric     TEXT    NOT NULL,   -- şimdilik 'kayit_marka' (otomobil)
  brand_code TEXT    NOT NULL,   -- TÜİK marka kodu ('_T', '_O', '12640'...)
  period     INTEGER NOT NULL,
  value      INTEGER NOT NULL,
  PRIMARY KEY (metric, brand_code, period)
);
```

- Parser: `brandRowsFromSdmx(body, flow)` — `provinceRowsFromSdmx`'in MARKA-boyutlu eşi
  (PN filtresi + UNIT çift-sayım guard'ı + kümülatif AY eleme aynen; `_T`/`_O` DAHİL yazılır —
  pay hesabı `_T` üzerinden). Akış konfigü `BRAND_FLOWS` (tek akış; metric 'kayit_marka').
- Koşu: il akışlarıyla aynı izole try/catch düzeni; status'a `brands: {metric, rows, error?}`.
- Fixture: portal yanıtı `test-support/fixtures/tuik-marka.json` (İstanbul-benzeri pinler:
  bilinen bir markanın bilinen ayı — fixture'dan türetilir).
- Backfill: SDMX döndüğünde `/__run`; beklenti ≈ 58 × 257 ≈ 15k satır. (TÜİK kesintisi
  sürerse deploy yine çıkar; cron dolduracak — il deneyiminin aynısı.)

## Plan B — Frontend

### Sayfa: `/istatistikler/markaya-gore-kayit` (force-dynamic)

- Title: `Markalara Göre Yeni Otomobil Kayıtları (TÜİK) | Tramerli`;
  H1: `Türkiye'de markalara göre yeni otomobil kayıtları`;
  intro: aylık trafiğe kayıt, yalnız otomobil kapsamı, TÜİK kaynağı — dürüst kapsam cümlesi
  ("ticari araç/motosiklet hariç").
- Üst kartlar: toplam otomobil kaydı (`_T`, son ay + MoM) + lider marka.
- **Sıralama tablosu (son ay):** sıra | marka | kayıt (formatNumber) | pay % (`değer/_T`,
  formatPercent) | MoM (formatSignedPercent) — 56 marka değer sırasına göre, `_O` "Diğer"
  en sonda ayrık satır. **v1: tüm satırlar linksiz ham TÜİK adı** (mapping Faz 2'de —
  eklenirse eşlenen markalar TSB hub linki + `note` şeffaflığı kazanır).
- Dataset JSON-LD (isAccessibleForFree; creator TÜİK); breadcrumb Ana sayfa→Piyasa→sayfa;
  sitemap +1; Piyasa istatistik alanına kart (mevcut desen: "MARKAYA GÖRE KAYIT · {dönem} /
  lider marka + değeri").
- Veri sorguları: `brandStatsSnapshot(db)` (son 2 dönem tüm markalar — pay/MoM tek seferde),
  catalog `cached()` tek anahtar. Boş tablo → "Veri hazırlanıyor" (prod, backfill öncesi).

### Eksiksizlik güvencesi (kullanıcı şartı: eksik veri gösterilmez)

- Tablo, akışın TÜM satırlarını gösterir (56 marka + "Diğer") — hiçbir satır elenmez;
  pay yüzdeleri Diğer dahil %100'e tamamlanır.
- **Bütünlük testi (pinli):** fixture'da son dönem için `Σ(markalar) + Diğer == _T`
  (±yuvarlama toleransı) — kaynak bütünlüğü test katmanında kanıtlanır.
- Runtime görünürlük kuralı: `_T` mevcut ama satır toplamıyla belirgin uyumsuzsa
  (>%1 sapma) pay kolonu o dönem gizlenir ve kayıt loglanır — yanlış yüzde göstermektense
  kolonu susturur (dürüstlük deseni: likidite kuralıyla aynı aile).

### Hata yönetimi / dürüstlük

- `_T` yoksa pay kolonu gizlenir; MoM önceki dönem yoksa "—". Kapsam her yerde "otomobil"
  olarak yazılır (vehicle_stats'ın tüm-taşıt yeni_kayit'ıyla karışmasın — sayfa intro'su
  ve Piyasa kartı etiketi bunu açıkça söyler; çapraz link: genel yeni-kayit sayfası ↔ bu sayfa).

## Test

- Ingest: fixture'la 58 marka kodu, PN eleme kanıtı, pin'li değer, sentinel, mevcutlar bozulmadan.
- Frontend (v1): sayfa (sıralama, pay, Diğer sonda, boş durum — linksiz); Piyasa kartı; sitemap.
  (tuik-brands testleri Faz 2 ile gelir.)
- Görsel checkpoint: sayfa (desktop+mobil) gerçek lokal veriyle.


## v1.1 Revizyonu (2026-07-04 — kullanıcı kararları)

1. **Adlar veriden:** `brand_stats` yeniden kurulur (migration 0007, DROP+CREATE — tablo
   yeniden-üretilebilir önbellek): `(metric, brand_name TEXT NOT NULL, brand_code TEXT NULL,
   period, value, PK(metric, brand_name, period))`. Ingest MARKA boyutunun `name`'ini yazar;
   ekran HER ZAMAN brand_name gösterir. Statik `lib/tuik-brand-names.ts` SİLİNİR.
   Bilinen risk (kabul): TÜİK ad yazımını değiştirirse seri bölünür — olursa ingest'te
   ad-override eklenir.
2. **"Diğer" satırı KALIR (2026-07-04 ikinci karar):** kullanıcı, etiketin TÜİK'in kendi
   toplulaştırması olduğu doğrulanınca v1 davranışına dönülmesini istedi — "Diğer" tabloda
   en sonda ayrık satır (payıyla); dipnot toplulaştırmayı açıklar. Σ+_O==_T bütünlük
   kontrolü ve %1 kuralı aynen.
3. **0-satır kuralı:** satır görünür ⇔ `value > 0 VEYA önceki dönem > 0` (−%100'e düşenler
   kalır — gerçek sinyal); her iki dönemde de 0/yok → gizli. Dipnot: "bu ay kaydı olmayan
   markalar listelenmez."
