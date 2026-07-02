# İl Bazlı Devir — Plan B: Frontend (harita + 81 il sayfası)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/istatistikler/ikinci-el-devir`'e choropleth Türkiye haritası hub'ı, 81 il sayfası ve sitemap.

**Architecture:** Gömülü SVG harita (Natural Earth'ten script'le üretilir) + `lib/provinces.ts` statik eşleme + `province_stats` sorguları (lokal D1 dolu: 15957 satır / 81 il / 201001-202605). Spec'teki mobil "tık = seç" deseni ve iki modlu switch.

**Spec:** `docs/superpowers/specs/2026-07-03-il-bazli-devir-design.md` (Plan B bölümü — bağlayıcıdır; bu plan yalnız görev sınırlarını ve arayüzleri sabitler).

## Global Constraints

- Branch: `il-devir-ui` (main'den). Her task: TDD (kırmızıyı GÖR) + `npm run check` → commit (footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`).
- Harita `aria-hidden` dekoratif; SEO/a11y içerik alttaki server-render tabloda. Harita YALNIZ hub'da ve `next/dynamic` lazy; hedef <100KB paths dosyası.
- "Tık = seç" (mobil): harita tıklaması sayfaya atlamaz, seçim kartını doldurur; kartta Link. Desktop hover aynı kartı önizler.
- Mod switch: `[Devir sayısı | Aylık değişim]` — mutlak: 5 kademeli navy koyuluk (quantile); değişim: kırmızı(−)/gri(0)/yeşil(+) diverging; legend şart. Önceki dönem yoksa yalnız mutlak mod.
- Yüzde biçimleri: değişim `formatSignedPercent`; Türkiye payı `formatPercent`.
- Guardrail: "tazminat"/"yıllık" YOK; il sayfası dili mevcut istatistik sayfalarıyla aynı aile.
- Test şema yükleyicileri (6 dosyadaki migration dizisi) `0005_province_stats.sql`'i EKLEMELİ (ilk dokunan task yapar).

---

### Task 1: Harita path'leri — `scripts/build-turkey-map.mjs` (exploratory)

**Files:** Create `scripts/build-turkey-map.mjs`, `components/turkey-map-paths.ts` (üretilmiş, commit'lenir)

**Interfaces (Produces):** `export type ProvincePath = { code: string; name: string; d: string }; export const TURKEY_MAP_VIEWBOX = "0 0 1000 420"; export const PROVINCE_PATHS: ProvincePath[];` — code = TÜİK REF_AREA (TR100...), 81 kayıt.

- [ ] Natural Earth 10m admin-1 GeoJSON'ından TUR feature'ları al (kamu malı; raw.githubusercontent.com/nvkelso/natural-earth-vector — indirilen dosya scratch'e, repoya GİRMEZ), mapshaper (npx) ile sadeleştir (hedef <100KB çıktı), Mercator izdüşümüyle viewBox'a sığdır, path üret.
- [ ] TÜİK kod eşlemesi: il adları `tramerli-ingest/test-support/fixtures/tuik-devir.json` REF_AREA values listesinden (kod+ad); NE adlarıyla normalize (tr-TR lower + aksan) eşle; istisnalar elle override (İçel→Mersin, Afyon→Afyonkarahisar, K.Maraş/Şanlıurfa yazımları). Script TAM 81 eşleşme assert eder; eksik/fazlayı listeleyip exit 1.
- [ ] Doğrulama testi `components/turkey-map-paths.test.ts`: 81 benzersiz kod, her `d` boş değil, TR100 var.
- [ ] GÖRSEL CHECKPOINT: küçük bir HTML önizleme (scratch) + headless screenshot AÇILIP bakılır — kıyı hatları/eksik il/yamuk projeksiyon kontrolü; screenshot `.superpowers/sdd/`'ye kopyalanır. Commit: `feat(harita): Türkiye il path'leri (NE kamu malı, script'le üretildi)`.

### Task 2: `lib/provinces.ts` (TDD)

**Files:** Create `lib/provinces.ts`, `lib/provinces.test.ts`

**Interfaces:** `type Province = { code: string; name: string; slug: string }`; `PROVINCES: Province[]` (ada göre tr-TR sıralı, 81); `provinceBySlug: Map<string, Province>`; `provinceByCode: Map<string, Province>`. Kaynak: aynı fixture REF_AREA listesi (TR hariç); slug üretimi `lib/slug.ts`'teki mevcut slugify ile. Liste dosyaya SABİT yazılır (runtime fixture okuması yok). Test: 81 benzersiz slug; `istanbul`→TR100; `sanliurfa`, `kahramanmaras` gibi Türkçe karakter örnek pinleri; Task 1 PROVINCE_PATHS kodlarıyla birebir aynı küme (iki kaynak tutarlılık testi).

### Task 3: Sorgular (TDD)

**Files:** Modify `lib/db.ts`, `lib/catalog.ts`, `lib/db-stats.test.ts` (+6 şema yükleyicisine 0005)

**Interfaces:**
- `provinceSeries(db, code): Promise<StatPoint[]>` (metric='devir', period ASC);
- `provinceSnapshot(db): Promise<{ code: string; period: number; value: number }[]>` — SON İKİ dönemin tüm satırları tek sorguda (`period IN (max, prev)`);
- `provinceLatestPeriod(db): Promise<number | null>`.
- catalog: `getProvinceSeries(code)` (cache+cached, anahtar `province-series-${code}`), `getProvinceSnapshot()` (anahtar `province-snapshot`), TTL `CATALOG_TTL_SECONDS`.
- Testler: seed'e province_stats satırları (3 il × 3 dönem); kesit iki dönem; seri ASC; boş tablo → [] / null.

### Task 4: `components/TurkeyMap.tsx` + seçim kartı (TDD)

**Interfaces:** `TurkeyMap({ data, prevData, initialMode }: { data: Record<string, number>; prevData: Record<string, number>; initialMode?: "mutlak" | "degisim" })` — client; PROVINCE_PATHS + PROVINCES tüketir. Switch (aria-pressed, mevcut segmented dil); SVG `aria-hidden` + sr-only özet ("81 ilin son ay devir haritası; ayrıntılar aşağıdaki tabloda."); path fill'i moda göre skala (quantile 5 kademe / diverging); tık → seçim kartı (il adı, son ay `formatNumber`, değişim `formatSignedPercent`, `→ {İl} sayfası` Link `/istatistikler/ikinci-el-devir/{slug}`); hover (mouseenter) kartı önizler, seçimi bozmaz; seçili path stroke vurgusu; legend. prevData boşsa switch gizli, yalnız mutlak.
Testler: jsdom'da 81 path render; tıkla→kart içerik+link; mod değişince fill sınıf/renk değişimi (data-mode attr üzerinden assert etmek kabul); sr-only özet; prevData boş → switch yok.

### Task 5: Hub bölümü + il sayfaları + sitemap (TDD)

**Files:** Modify `app/istatistikler/[slug]/page.tsx` (yalnız ikinci-el-devir'e bölüm ekleme — yeni bileşen `components/ProvinceSection.tsx` server + `components/ProvinceExplorer.tsx` client sarmalayıcı önerilir), Create `app/istatistikler/ikinci-el-devir/[il]/page.tsx` (+test), Modify `app/sitemap-pages.xml/route.ts` (+test)

- Hub: kırılım altına "İllere göre devir" — `getProvinceSnapshot()` → TurkeyMap (dynamic import) + il arama kutusu (client filtre) + 81 satırlık server tablo (İl | Son ay | Değişim % | link). Snapshot boş → bölüm yok. NOT: `/istatistikler/[slug]` route'u ile yeni `/istatistikler/ikinci-el-devir/[il]` route'u çakışmaz (Next'te statik segment dinamikten önce eşleşir) — test bunu pinler (`/istatistikler/ikinci-el-devir` hub, `/istatistikler/ikinci-el-devir/istanbul` il).
- İl sayfası: spec'teki başlık/H1/description şablonları; `summarizeStats` + `StatsChart` (mevcut bileşenler); "Türkiye toplamındaki payı: %X" (il son ay / vehicle_stats devir toplam son ay — `getStatsSeries("devir")` son noktası); Dataset JSON-LD + `spatialCoverage` + `isAccessibleForFree`; breadcrumb; `dynamic = "force-dynamic"`; bilinmeyen slug → notFound; seri boş → "Veri hazırlanıyor".
- Sitemap: 81 URL `PROVINCES`'tan, priority 0.6; test URL sayısını ve örnek ili pinler.

### Task 6: Görsel doğrulama + ROADMAP

- Dev sunucusundan (KURAL: :3000 kullanıcınınki — varsa onu kullan, öldürme; yoksa :3101 aç/kapat) headless screenshot'lar: hub haritası desktop 1280w + mobil 390w (seçim kartı senaryosu), bir il sayfası. Screenshot'lar AÇILIP bakılır, `.superpowers/sdd/`'ye kopyalanır.
- `curl` kontrolleri: `/istatistikler/ikinci-el-devir/istanbul` 200 + H1; sitemap 81 slug; hub'da tablo satır sayısı.
- ROADMAP "Son tamamlananlar"a bullet. `npm run check` + commit.
