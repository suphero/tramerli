# Tramerli — Pazarlama / UX / SEO Yol Haritası

Bu belge, tramerli.com'un pazarlama-, kullanıcı-deneyimi- ve SEO-odaklı optimizasyon
çalışmasının yol haritasıdır. Yalnız **kalan işleri** listeler; tamamlananlar git geçmişinde
ve `docs/superpowers/` spec/planlarında.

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
- **"Araç değer kaybı (hukuki/tazminat)" kümesi:** ürün bu kelimeyle KONUMLANMAZ; niyet
  `/rehber/arac-deger-kaybi` köprü rehberiyle karşılanır (tazminat ≠ piyasa değeri ayrımı +
  eksper yönlendirmesi). Diğer tüm sayfalarda "tazminat" kelimesi geçmez.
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

## 🔜 Sıradakiler (öncelik sırası)

Her biri kendi spec → plan → uygulama döngüsünü alır.

### 🟢 Yüksek öncelik

- [ ] **"Kaydı silinen araçlar" sayfası — veri ZATEN D1'de.** `kayit_silinen` metriği
      vehicle_stats'ta güncel duruyor (KAYDI_V1 akışından ingest ediliyor) ama sayfası yok.
      STAT_PAGES'e üçüncü kayıt: "Türkiye'de trafikten çekilen/hurdaya ayrılan araç sayısı" —
      mevcut istatistik şablonuyla ~saatlik iş, en yüksek getiri/emek.
- [ ] **İllere göre yeni kayıt + likidite modu (`KAYDI_YAPILAN_IL_V2` + `ILLER_V3`).** İl
      altyapısının ikinci ve üçüncü metriği tek işte: ingest'e kayıt-il akışı + il park
      büyüklüğü (`ILLER_V3`); haritaya `[Devir | Değişim | Likidite]` modu (likidite =
      devir ÷ park — "hangi ilde pazar dönüyor", kimsede olmayan karşılaştırma) ve il
      sayfalarına "parkın %X'i bu ay el değiştirdi" satırı. Altyapı hazır, en ucuz büyük iş.
- [ ] **Araç parkının yaş dağılımı (`MODEL_YIL_V2`).** "Türkiye'de ortalama araç yaşı" sayfası
      (gerçek arama niyeti) + yaşa göre değer kaybı sayfalarına park bağlamı ("2015 model
      parkta X adet") — değer kaybı anlatısının doğal tamamlayıcısı.
- [ ] **Markaya göre yeni kayıt (`DF_MOTORLU_KARA_TASIT_MARKA_V2`).** "Türkiye'de en çok satan
      markalar" — aylık marka sıralaması sayfası + Piyasa kartı; TSB marka sayfalarıyla çapraz
      link (kayıt istatistiği ↔ değer listeleri). Yeni ingest akışı + tablo gerekir.

### 🟡 Değer var, orta efor

- [ ] **Yakıt cinsi / EV trendi (`DF_MOTORLU_KARA_TASIT_YAKIT_CINSI_V4` +
      `DF_TASIT_KILOMETRE_OTOMOBIL_YAKIT_TUR_V1`).** "Türkiye'de elektrikli araç payı" zaman serisi sayfası —
      güncel, haber-değerli SEO konusu; istatistik sayfası desenine oturur. Park kompozisyonu
      (`YAKIT_TURU_V3`, `KULLANIM_AMAC`) ayrı sayfa DEĞİL, bu sayfada "yeni kayıt payı vs
      park payı" karşılaştırması olarak kullanılır.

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

- [ ] **Niş TÜİK akışları (renk, silindir hacmi).** `OTOMOBIL_RENK` / `MOTOR_SILINDIR_HACIM` —
      paylaşılabilir/eğlencelik içerik ("Türkiye'nin renk tercihi"); tekil sayfa, düşük efor ama
      düşük arama hacmi. Fırsat buldukça.
- [ ] **Trafik kaza istatistikleri kümesi (`DF_TRAFIK_KAZA_*`).** Veri mevcut ama değerleme
      ürünüyle niyet bağı zayıf (güvenlik/haber niyeti); marka çapasını sulandırma riski.
      Yalnız il sayfalarına küçük bir bağlam satırı olarak düşünülebilir — ayrı sayfa açılmaz.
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

- [ ] **Değerlendirildi, eklenmeyecek (2026-07-03 TÜİK katalog taraması):** `IBBS_*` (bölge
      düzeyi — il verimiz varken kaba), `TASIT_KILOMETRE_*` yaş/cins kırılımları (mobilite
      istatistiği, niyet bağı yok; yakıt-km yalnız EV sayfasına yardımcı). Kaza kümesi kararı
      yukarıda (🟠).

### Teknik temizlik (küçük, fırsat buldukça)

- [ ] **Harita "veri yok" dolgusu** diverging-nötr grisinden ayrışsın + seçim kartı MoM rengi
      harita nötr bandıyla (±%2) hizalansın (il-devir final review minörü).
- [ ] **Marka age yolunda pairs-by-n cache katmanı** (düşük öncelik — sorgular ~70ms'ye indi).
- [ ] **CSP nonce.**

---

## Notlar

- Henüz gelir modeli yok; öncelik **trafik + SEO + marka**. Bu, "kullanıcı sitede uzun kalsın"
  hedefini *anlamlı etkileşim* (sayfa/oturum, geri dönüş) olarak okur — yapay bekletme değil.
- Her yeni iş, yukarıdaki **stratejik çıpa**ya ve **guardrail**lara göre değerlendirilir.
