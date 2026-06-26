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

---

## 🔜 Sıradakiler (backlog)

Yaklaşık öncelik sırasıyla. Her biri kendi spec → plan → uygulama döngüsünü alır.

### SEO / içerik

- [ ] **Faz 2-C — Hub zenginleştirme.** Yıl ve marka hub'ları (`/hesapla/[yıl]`,
      `/hesapla/[yıl]/[marka]`) şu an çok ince (sadece link listesi). Giriş metni, sayedilen
      değer aralıkları/sayılar, daha güçlü hub/spoke iç linkleme ekle. (Bir kısmı backend/ekstra
      fetch isteyebilir.)
- [~] **Köprü içerik genişletme (kısmi).** `tramer-kac-yil-tutulur` + `agir-hasar-pert-nedir`
      eklendi (çift yönlü `related` iç linkleme dahil). Kalan: `deger-kaybi-vs-piyasa-degeri`
      — "hukuki/tazminat" guardrail'ine değdiği için bilinçli ertelendi (katı niyet-ayrımı
      çerçevesi gerekir). Spec/plan: `2026-06-27-kopru-icerik-genisletme-*`.

### Retention / sonuç-sayfası (Faz 3)

- [ ] **Paylaş / Kaydet.** Sonucu WhatsApp + link + PNG (kaynak etiketli) — satıcı ilanda
      kullanır, viralite + geri dönüş + backlink. Strictly cevaptan sonra, bariyer değil.
- [ ] **"Değer kaybı" alt-hesaplayıcısı.** Km-bandı bilinçli (15k–160k); kazazede persona.
      Dürüstlük şart: "ön-tahmin, resmî değil; eksper tespiti gerekir."
- [ ] **"Değer değişince haber ver."** TSB dönemi değişince e-posta/bildirim — meraklı persona,
      geri-dönüş motoru. Opt-in, asla cevabı kilitleyen bir kapı değil.

### Veri-bağımlı / ileri

- [ ] **Piyasa-fiyat bağlamı.** "Benzer ilanlar şu aralıkta" — TSB referansla gerçek piyasa
      arasındaki güven açığını kapatır. İlan verisi feed'i gerektirir (yüksek efor).
- [ ] **Donanım / motor varyantı karşılaştırma.** TSB değeri motora göre değişir; doğru varyant
      seçimi + karşılaştırma.

### Teknik temizlik (küçük, fırsat buldukça)

- [ ] `app/icon.svg` favicon'u eski lacivert `#1e3a5f` → yeni birincil `#102A47`'e hizala.
- [ ] `--navy-3` token'ı kullan ya da kaldır (tanımlı ama kullanılmıyor).
- [ ] Footer / altın-üstü inline hex'leri (`#9FB0C6`/`#7E8DA3`/`#21160A`) tokenize et.
- [ ] Recharts bundle ağırlığını gözden geçir (redux/d3 transitive deps) — gerekirse hafif
      alternatif ya da tree-shake.
- [ ] Pre-existing lint baseline'ı temizle (`lib/catalog.test.ts` no-explicit-any + test
      dosyalarındaki unused-import uyarıları).

---

## Notlar

- Henüz gelir modeli yok; öncelik **trafik + SEO + marka**. Bu, "kullanıcı sitede uzun kalsın"
  hedefini *anlamlı etkileşim* (sayfa/oturum, geri dönüş) olarak okur — yapay bekletme değil.
- Her yeni iş, yukarıdaki **stratejik çıpa**ya ve **guardrail**lara göre değerlendirilir.
