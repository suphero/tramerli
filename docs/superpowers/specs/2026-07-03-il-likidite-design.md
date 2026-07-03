# İl Likidite Modu + Kayıt Bağlamı — Tasarım

**Tarih:** 2026-07-03
**Durum:** Onaylandı (kapsam kararı: tazeliğe kademeli UI)
**Kapsam:** Tek spec, iki plan. **Plan A (ingest):** iki yeni akış → `province_stats`.
**Plan B (frontend):** haritaya Likidite modu + il sayfalarına kayıt/park bağlamı.

## Probe bulguları (2026-07-03, canlı API — tasarımın veri tabanı)

- `DF_MOTORLU_KARA_TASIT_KAYDI_YAPILAN_IL_V2` → metric **`kayit`**: REF_AREA 82, aylık,
  U_TKYMKTS, ARAC_TUR 9, **UNIT_MEASURE {PN, PT} → yalnız PN (adet)**, AY kümülatif
  dilimli (mevcut eleme kuralı), 2005-01 → **2025-12 (≈5 ay geride)**.
- `DF_MOTORLU_KARA_TASIT_ILLER_V3` → metric **`park`** (il park stoku): REF_AREA 82, aylık,
  U_MKTS, UNIT {PN, PT} → PN, AY yalnız tekil 12 ay, 2005-01 → **2025-12**.
- **DÜZELTME (Task 1 bulgusu, fixture'dan doğrulandı):** İlk probe TIME_PERIOD listesini
  kronolojik sanıp son dönemi 2025-12 okudu; liste sırasızmış. İki akış da gerçekte
  **2026-05'e güncel** (257 dönem) — devirle aynı tazelik. Tazelik kademesi İPTAL:
  kayıt haritada TAM MOD olur, likidite pay/payda aynı dönemdendir (bileşik damga gerekmez).

## Plan A — Ingest (tramelri-ingest; migration GEREKMEZ — tablo metrik-boyutlu)

- `provinceRowsFromSdmx` genelleşir: akış konfigürasyonu `{ dataflow, metric, unitMeasure?: "PN" }`
  — UNIT_MEASURE boyutu varsa yalnız verilen birim; `ProvinceRow`'a `metric` alanı.
  Mevcut devir davranışı birebir korunur (regresyon: mevcut testler değişmeden).
- İki yeni akış TUIK il akış listesine: kayit (KAYDI_YAPILAN_IL_V2) + park (ILLER_V3);
  ARAC_TUR `_T`, REF_AREA ≠ TR (il-only, devirle tutarlı).
- `writeProvinceStats` metric'i satırdan alır; sentinel (metric, code, period) üçlüsüne genişler.
- Koşu: üç il akışı aynı izole try/catch düzeninde; status'ta akış başına satır sayısı.
- Backfill `/__run` → beklenti: kayit ≈ 81 × ~252 dönem, park ≈ 81 × 252; prod + lokal sayılar
  raporlanır. Fixture: iki akıştan kırpılmış gerçek fixture'lar test-support'a eklenir
  (İstanbul pinleri probe yanıtlarından — scratch'te duruyorlar: kayit-il.json, park-il.json).

## Plan B — Frontend

### Sorgular
- `provinceSnapshot(db, metric)` metrik parametreli (devir: son 2 dönem — mevcut davranış;
  park: yalnız son dönem yeterli ama aynı fonksiyon kullanılabilir).
- catalog: `getProvinceSnapshot(metric = "devir")` — anahtar `province-snapshot-${metric}`
  (eski anahtar değişir; cache doğal tazelenir). Yeni: `getProvinceYearTotal(code, metric="kayit")`
  → son TAKVİM yılının 12 ay toplamı + o yıl (il sayfası bağlam bloğu; tek sorgu SUM).

### Harita: metrik + görünüm yapısı (tazelik düzeltmesiyle genişledi)
- **Metrik seçici:** `[Devir | Kayıt | Likidite]`; **ikincil toggle:** `[Sayı | Aylık değişim]`
  yalnız Devir/Kayıt'ta görünür (Likidite tek görünüm). Props genelleşir: metrik başına
  `{ data, prevData? }` + `parkData` likidite için; tek dönem damgası switch altında
  (`{Mayıs 2026}` — üç metrik de aynı dönemden; ayrışırsa metrik başına damga).
- Likidite = `devir[code] / park[code]` (park>0; yoksa "veri yok"); tek-yön quantile 5 skala,
  legend `formatPercent` 1 basamak; seçim kartında "Parkın %X'i el değiştirdi".
- Kayıt modu devirle aynı skalalar/davranış. Park verisi yoksa Likidite butonu görünmez;
  kayıt verisi yoksa Kayıt butonu görünmez (degrade).
- Hub tablosuna kolonlar: **Kayıt** ve **Likidite** (ikisi de sıralanabilir; veri yoksa "—").

### İl sayfası bağlam blokları
- Mevcut seri/pay bloğunun altına "kayıt & park" kutusu (hepsi güncel aylık veri):
  - `Bu ay {il}'de trafiğe {formatNumber(kayit)} yeni araç kaydoldu.` (+ MoM %)
  - `Park büyüklüğü: {formatNumber(park)} taşıt — bu ay parkın %X'i el değiştirdi.`
    (X = devir ÷ park, aynı dönem)
  - Veri yoksa ilgili satır gizlenir; blok tamamen boşsa render edilmez.
  - `getProvinceYearTotal` İPTAL (yıllık bağlam yerine güncel aylık satırlar).

### Hata yönetimi / dürüstlük
- Her gösterimde dönem damgası yazılır. Metrikler ayrışırsa (bir akış geç yayımlanırsa)
  metrik başına damga gösterilir ve likidite yalnız İKİ metrik AYNI dönemdeyse hesaplanır
  (değilse buton gizlenir) — dürüstlük kuralı koddadır, varsayım değil.
- park=0 ya da eksik il → likidite "veri yok" (NEUTRAL_FILL ayrışması roadmap'teki
  teknik-temizlik maddesiyle birlikte ele alınabilir).

## Test
- Ingest: iki yeni fixture'la metric/unit filtreleri (PT satırlarının ELENDİĞİ pinli),
  İstanbul kayit + park pinleri, sentinel metric-dahil, mevcut devir testleri değişmeden.
- Frontend: snapshot metric paramı; yıl toplamı sorgusu (kısmi yıl → o yılın mevcut ayları
  DEĞİL son TAM takvim yılı — 2026 verisi yoksa 2025 toplamı; testte pinli); TurkeyMap
  likidite modu (buton, oran hesabı, park'sız il, damga metni, park verisi yokken buton yok);
  hub tablosu 4. kolon sıralaması; il sayfası bağlam bloğu (tam/kısmî/boş veri halleri).
- Görsel checkpoint: likidite haritası + il sayfası bloğu (desktop) AÇILIP bakılır.
