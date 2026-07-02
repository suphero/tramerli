# Tramerli — Pazarlama / UX / SEO Yol Haritası

Bu belge, tramerli.com'un pazarlama-, kullanıcı-deneyimi- ve SEO-odaklı optimizasyon
çalışmasının yol haritasıdır. Tamamlanan işler bağlam için; **sıradakiler** aşağıda.

Detaylı tasarımlar `docs/superpowers/specs/`, planlar `docs/superpowers/plans/` altında.

## Stratejik çıpa (her kararı bağlar)

- **Güven = dönüşüm parası.** Kategori (arabam.com, sahibinden, Otokoç, DOD, ekspertizciler)
  değerlemeyi lead-gen / ücretli rapor arkasına kilitler. Tramerli'nin kozu: **ücretsiz,
  kapısız, resmî TSB çıpalı, satış baskısı yok.**
- **Cevap önce, koşulsuz.** Süre artıran her şey (grafik, tablo, ilgili linkler) cevaptan
  *sonra bir ödül* — asla önce bir bariyer.
- **Konumlandırma guardrail:** Tramerli bir **değerleme/hesaplama** aracıdır, **tramer
  sorgulama** (plaka geçmişi) değil. "tramer sorgulama" gibi niyet-uyumsuz, yüksek-hacimli
  kelimeleri *köprü içerikle* yakala; ürünü o kelimeyle konumlandırma.
- **Kaçın:** "araç değer kaybı (hukuki/tazminat)" kümesi — avukat siteleri ordusu, yanlış niyet.
- **Marka avantajı:** "tramerli" hem marka hem sıfat → title/H1'lerde çift okumalı kullan.
- **Hedef SEO:** en büyük yapısal bahis programatik long-tail (`[marka] [model] [yıl] kaç para
  eder`) + niyet-isabetli orta kuyruk (`tramer kaydı aracı ne kadar düşürür`, `tramerli araç
  alınır mı`). Mevsim: Eylül–Ekim ve yıl sonu trafik pencereleri; TSB listesi aylık → her
  programatik sayfada ay/yıl tazelik damgası kritik.
- **Veri kaynağı kararı (2026-06).** Zenginleştirme = **EVDS genel TÜFE** (reel değer); resmî,
  ücretsiz, çıpa-içi, her granülerlikte temiz birleşir. **İlan/piyasa-fiyatı scraping'i
  (sahibinden/arabam) RED:** yasal (Rekabet Kurulu kararı + ToS) ve teknik (Cloudflare anti-bot)
  çıkmaz; yalnız ortaklık/resmî API ile düşünülür. Detay: `memory/tramerli-data-sources`.

---

## ✅ Son tamamlananlar (bağlam)

- **İl bazlı devir istatistikleri** — 81 il sayfası (/istatistikler/ikinci-el-devir/[il]) + hub'da iki modlu choropleth Türkiye haritası ([Devir sayısı | Aylık değişim], tık=seç kartı, arama + sıralanabilir tablo); veri: TÜİK REF_AREA il serileri (2010→bugün, aylık cron); sitemap +81 URL.
- **Yaşa göre değer kaybı** — model leaf'inde grafik switch'i (Araç değer değişimi / Yaşa göre değer), marka hub'ında medyan eğrisi, ikon paylaşım butonları; Piyasa'da 4 yeni liste (araçlar/markalar × en düşük/en yüksek, [Oran|Tutar]+[1y-5y] switch'li, 500/25 sayfalama) + og kartları + covering index (0004, ~%18).
- **TÜİK istatistik sayfaları (2026-07-02).** TÜİK SDMX ingest (`vehicle_stats` — aylık yeni
  kayıt + devir, taşıt türü kırılımıyla) + `/istatistikler/[slug]` sayfaları (headline, MoM/YoY,
  36 aylık sütun grafik, kırılım tablosu, Dataset JSON-LD) + `/bul` "Piyasa" çatısı (Araç Bulucu
  preset'leri + istatistik kartları); sitemap'e eklendi. ODMD pazar özeti ertelendi — koşullu
  listede kalıyor.
- **Paylaş / Kaydet Faz B (2026-07-02).** Araç Bulucu'nun 4 preset'ine top-10 liste og görseli
  + paylaşım eylemleri (`/bul/[slug]`); `/api/og` preset dalı — Faz A altyapısı üzerine.
- **Paylaş / Kaydet Faz A (2026-07-02).** `/hesapla` sonucunda üç eylem (linki kopyala, PNG
  indir, native paylaş) + kişiselleştirilmiş og:image (`t=tarih:değer` paramıyla) — Satori/
  `ImageResponse` Worker'da (gerçek wasm) render ediliyor; link açılan sayfa aynı state'e
  hidratlanır.
- **Faz 2-C — Hub zenginleştirme (2026-07-02 denetimiyle doğrulandı).** Yıl + marka hub'larında
  stat kutuları (min–max TSB aralığı, marka/model sayısı, dönem damgası), giriş metni, fiyatlı
  model listesi (`HubModelList`), `/bul` çapraz linkleri, marka hub'ında ItemList JSON-LD ve
  landing'de `BrowseByYear` ("Tümünü gör" katlanır marka çipleri). Plandaki Go summary uçları
  yerine D1 `getYearSummary`/`getBrandSummary` + Workers Cache (6s TTL) — D1 geçişiyle teslim
  edildi; `docs/superpowers/plans/2026-07-01-hub-zenginlestirme.md` kutucukları bu yüzden boş.
- **Teknik iyileştirme turu (2026-07-02).** OG kartı + twitter card (statik, Paylaş/Kaydet'in
  öncüsü); sitemap shard'larına TSB dönemi `lastModified`; React `cache()` ile istek-içi D1
  memoizasyonu (leaf 19→6, hub 11→5 sorgu) + finder slug çözümü paralel; API girdi doğrulaması
  (negatif tramer değer şişirmesi kapandı); güvenlik başlıkları; lint/typecheck/`check` kapıları.
- **Araç Bulucu (`/bul`).** Menü hub'ı + 4 taranabilir preset (reel değerini koruyan/kaybeden,
  en yüksek/düşük değerli). Backend `GET /catalog/search` (filtre + sort + offset sayfalama;
  filtresiz preset'ler için in-memory cache, 24s güvenlik TTL'i, deploy'da tazelenir). Reel =
  EVDS **genel TÜFE** deflatörü (`TP.GENENDEKS.T1`, 2003=100 sürekli seri; `TP.FG.J0` 2026 baz
  revizyonunda donduğu için bu kullanılıyor). `cpi_index` tablosu + `cmd/fetchcpi` (günlük EVDS
  workflow; yalnızca yeni ay yayınlanınca PR açar). ItemList JSON-LD, sitemap, header linki,
  `/hesapla` sonuç sayfasından çapraz link. "Daha fazla göster" backend sayfalama (25'er).
- **Perf.** `insurance_prices(period)` index (6M-satır seq-scan'i index-scan'e çevirdi) +
  backend in-memory preset cache → reel sayfa ~2.79s'den sub-saniyeye.
- Önceki fazlar (git geçmişinde): çekirdek SEO sayfaları, programmatic araç sayfaları,
  kurumsal redesign, köprü/rehber içeriği (7 rehber), aylık değer-zaman grafiği, hesapla UX.

---

## 🔜 Sıradakiler (öncelik sırası)

Her biri kendi spec → plan → uygulama döngüsünü alır.

### 🟢 Yüksek öncelik

*(şu an boş — sıradaki yüksek öncelik buraya)*

### 🟡 Değer var, orta efor

- [ ] **Köprü rehberi `deger-kaybi-vs-piyasa-degeri`.** Tek kalan köprü rehberi; "hukuki/tazminat"
      guardrail'ine değdiği için ertelenmişti. Katı niyet-ayrımı çerçevesi gerekir: **piyasa değeri
      vs hukuki değer kaybı tazminatı** — Tramerli birincisini yapar, ikincisini *açıkça* yapmaz
      ve avukata yönlendirir. Yapılınca kendi spec'ini alır.

- [ ] **"Değer kaybı" alt-hesaplayıcısı.** Km-bandı bilinçli (15k–160k); kazazede persona. Yeni
      niyet kümesi. Dürüstlük şart: "ön-tahmin, resmî değil; eksper tespiti gerekir." Mevcut TSB
      değeri üzerine basit bir km/hasar düzeltmesi; cevaptan sonra ek araç.

### 🟠 Düşük öncelik / koşullu

- [ ] **Araç Bulucu Faz B — interaktif filtre UI.** `/bul`'a yıl aralığı + marka çoklu seçim +
      fiyat kaydırıcı. Backend hazır (`/catalog/search` filtreleri var). Parametreli durumlar
      `noindex`; etkileşim/oturum değeri, SEO değil. Filtreli sorgular cache'i baypas eder (zaten öyle).

- [ ] **Araç Bulucu Faz C — araç alt-endeksi preset'i.** "Araç piyasasına göre değer koruma"
      (genel TÜFE yerine COICOP 07.1 otomobil alt-endeksi). **Koşul:** temiz + sürekli 2025=100
      "otomobil" serisi ve 2026 baz-revizyonu zincirleme çözümü doğrulanmalı (mevcut `TP.GENENDEKS.T1`
      genel; alt-kalem ayrı, doğrulanmadı). + programmatic `[marka]/[yıl]`-kırılımlı preset'ler.

- [ ] **"Değer değişince haber ver."** TSB dönemi değişince e-posta/bildirim — geri-dönüş motoru.
      Opt-in, asla cevabı kilitleyen kapı değil. E-posta altyapısı gerektirir; gelir-modelsiz erken
      aşamada ağır — sonraya.


### 🔴 Bloke / mantıklı değil (kayıt için)

- [ ] **Piyasa-fiyat bağlamı ("benzer ilanlar şu aralıkta").** Kullanıcının en çok istediği; AMA
      ilan-fiyatı scraping'i yasal (Rekabet Kurulu + ToS) ve teknik (Cloudflare anti-bot) çıkmaz —
      bkz. veri kaynağı kararı. **Yalnızca** resmî API/ortaklık çıkarsa açılır.
- [ ] **Donanım / motor varyantı karşılaştırma.** Spec verisi ücretli veya TR-dışı (araştırma).
      Önce kontrol: TSB verisi zaten motor varyantı taşıyorsa mevcut veriyle kısmen yapılabilir;
      yoksa veri-bloke, ertele.

### Teknik temizlik (küçük, fırsat buldukça)

- [x] **Kalan inline hex (landing).** `#C7D2E0` (Hero rozet) + `#B9C6D8` (Hero/ClosingCTA gövde)
      → `--gold`/`--navy` token mantığıyla tokenize.

---

## Notlar

- Henüz gelir modeli yok; öncelik **trafik + SEO + marka**. Bu, "kullanıcı sitede uzun kalsın"
  hedefini *anlamlı etkileşim* (sayfa/oturum, geri dönüş) olarak okur — yapay bekletme değil.
- Her yeni iş, yukarıdaki **stratejik çıpa**ya ve **guardrail**lara göre değerlendirilir.
