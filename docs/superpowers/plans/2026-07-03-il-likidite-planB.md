# İl Likidite — Plan B: Frontend (kayıt + likidite modları)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Haritaya Kayıt ve Likidite metrikleri, hub tablosuna yeni kolonlar, il sayfalarına kayıt/park bağlam bloğu.

**Spec:** `docs/superpowers/specs/2026-07-03-il-likidite-design.md` (Plan B — DÜZELTME notu dahil bağlayıcı: üç akış da 2026-05'e güncel; kayıt TAM mod).

**Repo:** tramerli (bu repo), branch `il-likidite-ui`. **Lokal D1 hazır:** province_stats'ta devir 15957 + kayit 20816 + park 20817 satır (gerçek veri; prod kayit/park TÜİK kesintisi sonrası cron'la dolacak — frontend degrade kuralları bu yüzden GERÇEKÇİ senaryo).

## Global Constraints

- Spec'in dürüstlük kuralı KODDA: likidite yalnız devir ve park AYNI son dönemdeyse hesaplanır/gösterilir; kayıt verisi yoksa Kayıt butonu, park yoksa Likidite butonu görünmez (prod bugün böyle açılacak!). Damga: metrikler aynı dönemdeyse tek (`{Mayıs 2026}`), ayrışırsa metrik başına.
- Mevcut devir davranışı (mod adları hariç) regresyonsuz; mevcut testler yalnız bilinçli genişlemelerle değişir.
- Yüzdeler: likidite/pay `formatPercent` (1 basamak), değişim `formatSignedPercent`. "yıllık"/"tazminat" YOK.
- Her task: TDD + `npm run check` → commit (footer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`). Türkçe İ regex tuzağı: testlerde /i bayrağına güvenme, literal İ kullan.

---

### Task 1: Sorgular — metric paramı (TDD)

**Files:** Modify `lib/db.ts`, `lib/catalog.ts`, `lib/db-stats.test.ts`

**Interfaces:**
- `provinceSeries(db, code, metric = "devir")`; `provinceSnapshot(db, metric = "devir")` (son 2 dönem — mevcut şekil, metric filtreli); `provinceLatestPeriod(db, metric = "devir")`.
- catalog: `getProvinceSeries(code, metric = "devir")` anahtar `province-series-${metric}-${code}`; `getProvinceSnapshot(metric = "devir")` anahtar `province-snapshot-${metric}`. (Eski anahtarlar değişiyor — bilinçli; cache doğal tazelenir.)
- Testler: seed'e kayit+park satırları (2-3 il × 2 dönem); metric filtresinin sızdırmadığı (devir sorgusu kayit satırı döndürmez — negatif assert); varsayılan parametre geriye-uyumluluğu.

### Task 2: TurkeyMap — metrik seçici + likidite (TDD)

**Files:** Modify `components/TurkeyMap.tsx`, `components/TurkeyMap.test.tsx`

**Interfaces (spec'ten):**
- Props yeniden yapılanır: `{ metrics: { devir: Snap; kayit?: Snap; park?: Snap }, initialMetric? }`
  — `Snap = { data: Record<string, number>; prevData: Record<string, number>; period: number }`.
  (ProvinceSection hazırlar; geriye-uyum gerekmiyor — tek tüketici.)
- Birincil seçici `[Devir | Kayıt | Likidite]` (kayit/park undefined → ilgili buton yok);
  ikincil `[Sayı | Aylık değişim]` yalnız Devir/Kayıt'ta. Likidite görünürlüğü EK KURAL:
  `park.period === devir.period` değilse buton yok.
- Likidite değerleri `devir.data[c] / park.data[c]` (park>0); tek-yön quantile skala; legend
  `formatPercent`; seçim kartı satırı "Parkın %X'i el değiştirdi".
- Damga satırı: seçili metriğe göre `formatPeriod(period)`; likiditede iki kaynak aynı dönem
  olduğu garanti — tek damga.
- Testler: buton görünürlük matrisi (yalnız devir / devir+kayit / hepsi / park farklı dönem);
  likidite oran hesabı + park'sız il "veri yok"; ikincil toggle'ın likiditede gizlendiği;
  damga metni; mevcut seçim-kartı/hover davranışlarının korunduğu.

### Task 3: Hub — ProvinceSection üç metrik + tablo kolonları (TDD)

**Files:** Modify `components/ProvinceSection.tsx`, `components/ProvinceExplorer.tsx`, testleri

- ProvinceSection: üç `getProvinceSnapshot(metric)` paralel (`Promise.all`), TurkeyMap `metrics`
  prop'u + `rows`'a `kayit: number | null` ve `likidite: number | null` alanları (likidite yalnız
  dönemler eşitse). Devir yoksa bölüm yine gizli (mevcut kural); kayit/park yoksa alanlar null.
- ProvinceExplorer tablosu: kolonlar İl | Devir | Değişim | Kayıt | Likidite (son ikisi veri
  yoksa "—"; beşi de sıralanabilir — null'lar dibe, mevcut kural). Mobilde yatay sıkışma:
  tablo kapsayıcısına `overflow-x-auto` (gövde YATAY kaydırmaz).
- Testler: rows alanları; kolon sıralamaları; kayit/park'sız degrade ("—" + kolon başlıkları yine var).

### Task 4: İl sayfası bağlam bloğu (TDD)

**Files:** Modify `app/istatistikler/ikinci-el-devir/[il]/page.tsx` + test

- Pay satırının altına "kayıt & park" kutusu (spec metinleriyle):
  `Bu ay {il}'de trafiğe {formatNumber(kayitSon)} yeni araç kaydoldu.` (+ MoM `formatSignedPercent`)
  ve `Park büyüklüğü: {formatNumber(parkSon)} taşıt — bu ay parkın {formatPercent(devirSon/parkSon)}'i el değiştirdi.`
  (yalnız devir ve park AYNI dönemse). Veri eksikse satır gizli; ikisi de yoksa kutu yok.
- Veri: `getProvinceSeries(code, "kayit")` + `getProvinceSeries(code, "park")` mevcut Promise.all'a.
- Testler: tam veri; yalnız devir (kutu yok); park farklı dönem (park satırı gizli); JSON-LD/H1 regresyonsuz.

### Task 5: Görsel doğrulama + ROADMAP

- Dev (:3000 varsa onu kullan, öldürme): likidite + kayıt modlu harita screenshot'ları (AÇ-BAK),
  il sayfası bloğu, hub tablosu; curl kontrolleri. Prod'da kayit/park HENÜZ boş olacağından
  degrade'i de lokalde simüle etme gereği yok — prod push sonrası davranış "yalnız Devir modu"
  olmalı (bunu not et; TÜİK düzelince modlar kendiliğinden açılır).
- ROADMAP: 🟢'deki "İllere göre yeni kayıt + likidite modu" maddesini SİL (bitmiş olacak);
  `npm run check`; commit.
