# Tramerli — Çekirdek Sayfalar SEO Konumlandırması Tasarımı

**Tarih:** 2026-06-25
**Durum:** Onaylandı (kullanıcı: "önerin uygun, devam et")
**Repo:** tramerli-frontend (yalnızca frontend; backend değişmez)
**Domain:** tramerli.com · Marka: **Tramerli**

## Amaç

Google'da **araç değerleme / araç piyasa değeri hesaplama** niyetli aramaları yakalamak;
"Tramerli" markasını koruyup tramer açısını **farklılaştırıcı** olarak kullanmak. Bu faz
yalnızca iki çekirdek sayfayı (ana sayfa + `/hesapla`) başlık/H1/meta/metin düzeyinde
yeniden konumlar. Programatik araç sayfaları ayrı bir fazdır (bkz.
`2026-06-25-programmatic-arac-sayfalari-design.md`) ve bu spec'in kapsamı dışındadır.

## Stratejik Çerçeve (kararların gerekçesi)

1. **İsim SEO kaldıracı değil; sayfa-içi hedefleme öyle.** Marka "Tramerli" kalır; domain
   (tramerli.com) hazır. Sıralamayı `<title>`, H1, meta ve içerik belirler.
2. **Baş terimlerle kafa kafaya yarışılmaz.** "arabam kaç para" / "araç değerleme" baş
   terimleri Sahibinden ve Arabam'ın domain otoritesinde. Kazanılabilir oyun: **tramer ile
   nitelenmiş** değerleme sorguları ("tramerli araba kaç para eder", "tramer değer kaybı").
3. **Tramer = hendek, zayıflık değil.** Marka tam-eşleşmesi ("Tramerli") tramer-nitelikli
   sorgularda artı puandır.
4. **Ürün "değerleme"dir, "tramer sorgulama" değil.** Kullanıcı kendi tramer kaydını girer;
   plakadan hasar geçmişi çekilmez. Bu yüzden "tramer sorgulama" (plaka lookup) niyeti
   **hedeflenmez** — yanlış beklenti = yüksek bounce.

## Anahtar Kelime → Sayfa Haritası (cannibalization'ı önlemek için ayrık)

| Sayfa | Birincil sorgu | İkincil / uzun kuyruk |
|---|---|---|
| `/` (ana sayfa) | **araç değerleme**, araç piyasa değeri | arabam kaç para eder, 2. el araç değeri, tramer etkili araç değeri |
| `/hesapla` | **araç değeri hesaplama**, araç değerleme hesaplama | tramer değer kaybı hesaplama, arabam ne kadar eder hesapla |

Ayrım kasıtlı: ana sayfa **kategori/keşif** terimini ("değerleme"), `/hesapla` **eylem/araç**
terimini ("değeri hesaplama") hedefler. Tramer her ikisinde de niteleyici olarak geçer.
İki başlıkta da "araç değer..." kökü ortak; bu bilinçli ve izlenecek küçük bir risktir —
canonical'lar ayrı (`/` ve `/hesapla`) olduğundan kabul edilebilir.

## Somut Değişiklikler

Aşağıdaki "Sonra" değerleri uygulama planının tek doğru kaynağıdır.

### A) Ana sayfa metadata — `app/layout.tsx`

| Alan | Önce | Sonra |
|---|---|---|
| `title` | `Tramerli — Aracınız bugün ne eder?` | `Tramer Etkili Araç Değerleme — Güncel Araç Değeri \| Tramerli` |
| `description` | `Aracınızın resmî TSB kasko değerinden tramer etkisini düşüp güncel değerini ücretsiz hesaplayın.` | `Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.` |
| `openGraph.title` | `Tramerli — Aracınız bugün ne eder?` | `Tramer Etkili Araç Değerleme — Güncel Araç Değeri \| Tramerli` |
| `openGraph.description` | `Tramer kaydınızı girin, aracınızın güncel kasko değerini saniyeler içinde görün.` | `Tramer kaydınızı girin, aracınızın güncel piyasa değerini saniyeler içinde görün. Ücretsiz araç değerleme.` |
| `siteJsonLd` → WebSite `description` | (eski description ile aynı) | (yeni `description` ile aynı tutulur) |

### B) Ana sayfa Hero — `components/landing/Hero.tsx`

| Alan | Önce | Sonra |
|---|---|---|
| Eyebrow badge | `Resmî TSB kasko değerleriyle` | `Ücretsiz Araç Değerleme · Resmî TSB değerleriyle` |
| H1 | `Aracınız bugün<br/>ne eder?` | `Aracınız bugün<br/>kaç para eder?` |
| Intro `<p>` | `Tramer kaydı değerini düşürdü mü, ne kadar? Aracınızı seçin, hasar geçmişinizi girin; güncel değerini saniyeler içinde gösterelim.` | `Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin, hasar geçmişinizi girin; resmî TSB değerine dayalı güncel piyasa değerini saniyeler içinde gösterelim.` |

> H1 kararı: "ne eder" → "kaç para eder" değişimi vurucu tonu bozmadan en yüksek hacimli
> konuşma-dili sorgusunu ("arabam kaç para eder") yakalar.

### C) Ana sayfa WebApplication JSON-LD — `app/page.tsx`

| Alan | Önce | Sonra |
|---|---|---|
| `description` | `Aracınızın resmî TSB kasko değerinden tramer etkisini düşüp güncel değerini ücretsiz hesaplayın.` | (yeni ana sayfa `description` ile aynı) |
| `alternateName` | (yok) | `Araç Değerleme` eklenir |

### D) `/hesapla` metadata — `app/hesapla/layout.tsx`

| Alan | Önce | Sonra |
|---|---|---|
| `title` | `Araç Değeri Hesapla — Tramer Etkili Güncel Kasko Değeri \| Tramerli` | `Araç Değeri Hesaplama — Tramer Etkili Güncel Değer \| Tramerli` |
| `description` | `Aracınızı seçin, tramer kayıtlarınızı girin; TSB kasko değerinden tramer etkisi düşülmüş güncel değeri ücretsiz görün.` | `Aracınızı seçin, tramer kayıtlarınızı girin; resmî TSB kasko değerinden tramer etkisi düşülmüş güncel piyasa değerini ücretsiz hesaplayın. Kayıt yok.` |

### E) FAQ — `lib/faq.ts` (iki yeni değerleme-niyetli soru)

Mevcut tramer soruları korunur; sona iki madde eklenir. Bu maddeler ana sayfadaki
`FAQPage` JSON-LD'ye otomatik yansır ("İlgili sorular"/PAA hedefi).

1. **S:** `Araç değerleme nasıl yapılır?`
   **C:** `Aracınızın marka, model ve yılını seçip varsa tramer kaydınızı girersiniz. Tramerli, Türkiye Sigorta Birliği'nin (TSB) resmî kasko listesindeki güncel değeri temel alır; tramer etkisini oranlayıp düşer ve aracınızın güncel piyasa değerini gösterir.`
2. **S:** `Arabamın güncel piyasa değerini nasıl öğrenirim?`
   **C:** `Aracınızı seçin, tramer geçmişinizi ekleyin; saniyeler içinde resmî referans değere dayalı güncel rakamı ücretsiz görün. Sonuç bir referans değerdir; kilometre, aracın durumu ve pazarlık fiyatı etkiler.`

> WhyTramerli ve diğer landing bölümleri zaten "araç değerleme / piyasa değeri" niyetini
> destekliyor; bu fazda metni değişmez (YAGNI). Yalnızca yukarıdaki alanlar düzenlenir.

## Kapsam Dışı (bilinçli)

- Programatik marka/model sayfaları (ayrı faz; slug.go + backend katalog uçları).
- İkinci/anahtar-kelimeli domain veya 301 yönlendirme.
- Backend değişikliği (bu faz tamamen frontend metin/meta).
- Blog/rehber içerik, yeni route, görsel/tasarım değişikliği.

## Doğrulama

- `npm run build` ve `npm test` (Vitest) yeşil. Mevcut `app/page.test.tsx` ve
  `app/hesapla/page.test.tsx` testleri H1/metin metni assert ediyorsa, yeni metne göre
  güncellenir (TDD: önce test).
- Manuel: ana sayfa kaynak HTML'inde yeni `<title>`, meta description, H1 ("kaç para eder")
  ve FAQPage JSON-LD'de iki yeni soru görünür.
- Lighthouse/SEO regresyonu yok; canonical'lar (`/`, `/hesapla`) korunur.

## Riskler

- **Cannibalization:** ana sayfa ("değerleme") ve `/hesapla` ("değeri hesaplama") yakın
  terimler — kasıtlı ayrım yapıldı; Search Console'da hangi sorgunun hangi URL'e oturduğu
  izlenecek.
- **Başlık uzunluğu:** ana sayfa `title` ~60 karakter sınırında; Google markayı kırpabilir
  ama birincil kelimeler önde olduğu için kabul edilebilir.
