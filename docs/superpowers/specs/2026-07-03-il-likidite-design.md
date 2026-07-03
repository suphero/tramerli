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
- Devir (mevcut): 2026-05'e güncel. **Sonuç:** kayıt/park bayat olabilir → UI'da mod-başına
  dönem damgası ZORUNLU; kayıt haritada MOD OLMAZ (yıllık bağlam olarak sunulur), TÜİK aylık
  ritme dönerse mod olarak açmak tek satır.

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

### Harita: Likidite modu
- `TurkeyMap` üçüncü mod: **[Devir sayısı | Aylık değişim | Likidite]**.
  Likidite = `devir[code] / park[code]` (park>0; yoksa "veri yok"). Props genelleşir:
  `parkData?: Record<string, number>` + `stamps: { devir: string; park?: string }`
  (biçim: `formatPeriod`). Park verisi yoksa Likidite butonu görünmez.
- Renk: likidite tek-yön skala (quantile 5, mevcut navy ailesi); legend `formatPercent`
  1 basamak (örn. %1,8 – %2,4). Seçim kartında likidite satırı: "Parkın %X'i el değiştirdi".
- **Dönem damgası:** switch'in hemen altında aktif modun kaynağı:
  Devir/Değişim → `Devir · {Mayıs 2026}`; Likidite → `Devir {Mayıs 2026} ÷ Park {Aralık 2025}`.
- Hub tablosuna 4. sıralanabilir kolon: **Likidite** (formatPercent; park yoksa "—").

### İl sayfası bağlam blokları
- Mevcut seri/pay bloğunun altına iki satırlık "park & kayıt" kutusu:
  - `Park büyüklüğü: {formatNumber(park)} taşıt ({formatPeriod(parkPeriod)}) — bu ay parkın
    %X'i el değiştirdi.` (X = il devir son ay ÷ park; park dönemi damgalı)
  - `{yıl} yılında {il}'de trafiğe {formatNumber(toplam)} yeni araç kaydoldu.`
    (getProvinceYearTotal; kayıt verisi yıl-bazlı sunulur, aylık tazelik İDDİA EDİLMEZ)
  - Veri yoksa ilgili satır gizlenir; blok tamamen boşsa render edilmez.

### Hata yönetimi / dürüstlük
- Her gösterimde kaynağın kendi dönemi yazılır; farklı dönemli metrikler tek damga altında
  birleştirilmez. Likidite payda dönemi ≠ pay dönemi olduğu sürece bileşik damga kullanılır.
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
