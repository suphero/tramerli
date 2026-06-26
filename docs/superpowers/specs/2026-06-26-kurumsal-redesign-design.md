# Tramerli — Kurumsal Redesign + Bedava SEO (Faz 1)

**Tarih:** 2026-06-26
**Durum:** Taslak (onay bekliyor)
**Repo:** tramerli-frontend
**Domain:** tramerli.com · Marka: **Tramerli**

Onaylı görsel referans (mockup HTML, repo kökünde):
`tramerli-mockup-kurumsal.html` (ONAYLANDI — "Güçlü & kurumsal güven").
Reddedilenler (geçmiş için): `tramerli-mockup-belge.html` (fazla kalabalık),
`tramerli-mockup-sade.html` (fazla yumuşak/soluk), ve kullanıcının ilk 4 yön denemesi
`tramerli-direction-samples.html`.

## Amaç

Mevcut "sıcak kâğıt + lacivert serif" temasını (kullanıcı beğenmedi: genel/editöryel, "resmî"
sinyali zayıf) **güçlü, kurumsal, güven veren ama temiz** bir kimliğe taşımak; ve redesign'a
doğal giren **bedava SEO kazanımlarını** (title/meta/H1/metin/FAQ/güven bandı, niyet
konumlandırması) bu fazda almak. İşlev/hesaplama mantığı DEĞİŞMEZ.

Stratejik dayanak (rakip + keyword + kitle araştırması — özet):
- Kategori kalabalık ama kullanıcıya düşman: herkes değerlemeyi lead-gen/ücretli rapor arkasına
  kilitler. **Tramerli'nin kozu: ücretsiz, kapısız, resmî TSB çıpalı, satış baskısı yok.**
  Güven = dönüşüm parası. Tüm görsel kararlar bunu sinyallemeli.
- Konumlandırma guardrail: Tramerli bir **değerleme/hesaplama** aracıdır, **tramer sorgulama**
  (plaka geçmişi) aracı DEĞİL — tramer oranını girdi olarak alır. Metinler bunu "sorgulama"
  gibi konumlandırmamalı (niyet-uyumsuzluğu + yüksek bounce riski).
- Marka avantajı: "tramerli" hem marka hem sıfat — title/H1'lerde çift okumalı kullan.

## Kapsam

**Dahil:**
- `app/globals.css` tema token'larının kurumsal palete (lacivert baskın, soğuk zemin, altın
  accent) göre yeniden tanımı; shadcn token'larına bağlanır.
- `IBM Plex Sans`'ın `next/font` ile yüklenmesi; serif başlıkların kaldırılması.
- Yapısal restyle: **SiteHeader** (lacivert bar), **Hero** (lacivert hero bandı + beyaz form
  kartı), **yeni TrustBand**, **ClosingCTA** (lacivert + altın), **ResultCard** (temiz 2-satır
  + TSB kaynak + dürüstlük), ve hardcoded hex/serif kullanan diğer bileşenler.
- Bedava SEO: title/description/H1 güncellemeleri (keyword'e göre), niyet konumlandırma metni,
  FAQ'a 2-3 niyet-isabetli soru, güven bandı (entity netliği). Mevcut JSON-LD korunur/güncellenir.

**Kapsam dışı (YAGNI / sonraki fazlar):**
- Faz 2: köprü içerik sayfaları (tramer nedir/sorgulama → yönlendirme), programatik `/hesapla`
  sayfalarında benzersiz veri + freshness, hub/spoke iç linkleme derinleştirmesi.
- Faz 3: sonuç-sayfası zenginleştirme (yıllara göre değer grafiği, donanım karşılaştırma,
  paylaş/kaydet) — bir kısmı backend veri ister.
- Hesaplama mantığı, auth, kayıt, yeni rotalar.

## Görsel Kimlik — "Güçlü & Kurumsal Güven"

### Renk paleti (CSS değişkenleri → shadcn token'ları)

Soğuk lacivert/beyaz (sıcak bej DEĞİL — hem daha kurumsal hem eski temadan net ayrı).

| Rol | Değer | shadcn token |
|---|---|---|
| Zemin (soğuk açık) | `#F4F6FA` | `--background` |
| Kart/yüzey | `#FFFFFF` | `--card`, `--popover` |
| Ana metin (ink) | `#0F2138` | `--foreground`, `--card-foreground` |
| Birincil (lacivert) | `#102A47` | `--primary`, `--ring` |
| Birincil üstü metin | `#FFFFFF` | `--primary-foreground` |
| Koyu lacivert (gradyan dibi/footer) | `#0A1D33` | özel `--navy-2` |
| Açık lacivert (hover) | `#1C3E62` | özel `--navy-3` |
| İkincil yüzey | `#E7ECF3` | `--secondary` (fg: `#102A47`) |
| Muted yüzey / metin | `#EEF1F6` / `#52617A` | `--muted` / `--muted-foreground` |
| Accent yüzey / metin (altın) | `#F7EFDD` / `#A2761F` | `--accent` / `--accent-foreground` |
| **Altın accent (marka)** | `#C2912F` (koyu: `#A2761F`) | özel `--gold` / `--gold-deep` |
| Negatif/uyarı (kırmızı) | `#C02A37` | `--destructive` |
| Kenarlık / input | `#E3E8F0` / `#DFE4EC` | `--border` / `--input` |
| Silik metin | `#8893A4` | (muted-foreground türevi) |

**Pasif/boş durumlar:** soğuk gri (palet artık soğuk) — yüzey `#EEF1F6`, metin `#8893A4`,
pasif buton zemin `#E3E8F0`.

**Altın kullanımı (kısıtlı):** yalnız (a) lacivert üstündeki birincil CTA ("Ücretsiz Hesapla"),
(b) marka wordmark'taki "li", (c) "neden" kartlarının üst çizgisi, (d) sonuç kartındaki "RESMÎ
TSB" rozeti ve eyebrow. Kırmızı yalnız negatif tramer rakamında.

### Tipografi

- **Tek aile: IBM Plex Sans** (`next/font/google`, weights 400/500/600/700). Başlık ve gövde
  aynı aile; hiyerarşi **ağırlıkla** kurulur (700 başlık, 600 alt-başlık/etiket). **Serif YOK,
  mono YOK** (reddedilen versiyonlarda kalabalık/yumuşaklık kaynağıydılar).
- `app/globals.css`'te `--font-sans` IBM Plex Sans'a; `--font-heading`/`--font-serif` de aynı
  aileye remap edilir, böylece mevcut `font-serif` sınıfları kırılmadan yeni başlık fontuna
  döner (başlıklarda ayrıca `font-bold`).

### Biçim dili

Yuvarlatılmış köşe 10–14px; ince soğuk kenarlık; ölçülü gölge
(`0 12px 40px rgba(15,33,56,.07)` kartlarda, hero form kartında daha derin); bol boşluk;
**baskın lacivert bantlar** (header, hero, kapanış) + beyaz içerik bölümleri = sağlam/kurumsal
ritim.

## Bilgi Mimarisi (değişmez)

- `/` → Landing. `/hesapla` → araç (kademeli select + tramer + sonuç). `/hesapla/[yıl]/[marka]/[model]`
  → programatik araç sayfası. Ortak **SiteHeader** + **SiteFooter**.

## Bileşen Değişiklikleri

### Token-sürümlü (çoğu otomatik cascade — `globals.css`)
`button`, `card`, `input`, `alert`, kenarlıklar, muted metin, primary — yeni palete otomatik uyar.
Yapılacak: paleti değiştir + aşağıdaki bileşenlerdeki **hardcoded** değerleri token'a çevir:
`#152b46` → `text-primary`/`--navy`, `#d8a24a` → `--gold`, `#aab6c6` → açık lacivert metin,
gölge `rgba(30,58,95,…)` → yeni lacivert gölge.

### Yapısal restyle

1. **SiteHeader** (`components/SiteHeader.tsx`) — lacivert (`--primary`) bar; beyaz wordmark
   "Tramer**li**" (li = altın); nav linkleri açık (`#C7D2E0`); sağda **altın** "Ücretsiz Hesapla"
   butonu. Koyu zeminde logo ikonu **ters** varyant (beyaz tile + lacivert araç + altın patlama).
2. **Hero** (`components/landing/Hero.tsx`) — lacivert gradyan bant (`--primary`→`--navy-2`),
   beyaz metin. Sol: altın eyebrow pill "Resmî TSB değerleriyle"; H1 (beyaz, bold)
   **"Aracınız bugün kaç para eder?"** ("kaç para eder" altın); alt metin (açık gri); mikro güven
   satırı (✓ Ücretsiz · Kayıt yok · 30 saniye). Sağ: **beyaz form kartı** (yüksek kontrast,
   `VehicleQuickForm`), başlık şeridi "Aracınızı seçin", altında "veri saklanmaz" notu.
3. **TrustBand** (YENİ — `components/landing/TrustBand.tsx`) — Hero'dan sonra beyaz bant, 4 sütun
   (mobilde 2): **Resmî kaynak** (TSB kasko listesi) · **Güncel** (TSB dönemi) · **Üyelik yok** ·
   **Satış baskısı yok**. Altın ikon + kısa metin. Hem güven hem entity/SEO sinyali.
4. **HowItWorks** (`HowItWorks.tsx`) — token restyle; "3 adımda sonuç"; adım numaraları lacivert
   tile. Metin guardrail: 2. adım "Tramer oranınızı girin · e‑Devlet'ten öğrenebilirsiniz".
5. **WhyTramerli** (`WhyTramerli.tsx`) — "Neden Tramerli?" 3 sağlam kart (üst çizgi altın):
   Resmî TSB değeri · Ücretsiz ve kayıtsız · Satış baskısı yok. (Mevcut "Rakam nereden geliyor?"
   açıklaması korunur/kısaltılır.) Serif kaldır.
6. **Faq** (`Faq.tsx`) — token restyle; serif kaldır. Bkz. SEO/FAQ.
7. **ClosingCTA** (`ClosingCTA.tsx`) — lacivert gradyan bant; başlık beyaz ("Aracınız bugün
   **kaç para eder?**", altın vurgu); **altın** CTA "Ücretsiz Hesapla →".
8. **SiteFooter** (`SiteFooter.tsx`) — koyu lacivert (`--navy-2`) zemin, açık gri metin; kısa
   disclaimer (ücretsiz, veri toplamaz, TSB kaynak, hukuki değer kaybı değildir).
9. **ResultCard** (`components/ResultCard.tsx`) — onaylı **temiz** düzen:
   - Üstte ince lacivert şerit + sağda altın **"RESMÎ TSB"** rozeti.
   - Araç adı (küçük) · **büyük tutar** (`value_with_tramer`, sans bold, serif değil) ·
     "Tramer etkisi düşülmüş güncel değer".
   - **İki satır** (3 yerine): "Tramersiz değeri" (`current_price`) · "Tramer etkisi
     (%`{total_ratio}`)" → `−{current_tramer}` (oran satır etiketine gömülür; tutar kırmızı).
   - Alt: "⛨ Kaynak: **TSB Kasko Değer Listesi** · `{ay yıl}`" + tek dürüstlük cümlesi
     "Bu bir tahmindir; kesin değer için ekspertiz yaptırın."
   - `stale` uyarısı ve `warnings` davranışı korunur (tema uyumlu).
10. **VehicleCalculator** (`VehicleCalculator.tsx`), **`app/hesapla/page.tsx`**, **programatik
    model sayfası** — `#152b46`/serif → token; başlıklar sans bold; `/hesapla` H1 ve programatik
    H1 için bkz. SEO.

## Bedava SEO (keyword-informed)

Hedef kümeler: "arabam kaç para / ne kadar eder", "araç değerleme", "tramer kaydı aracı ne kadar
düşürür", programatik "[marka] [model] [yıl] kaç para eder / tramerli değeri". **Kaçın:** "araç
değer kaybı (hukuki)". **Köprü** (Faz 2): "tramer sorgulama".

1. **Ana sayfa metadata** (`app/layout.tsx`) — title'a güçlü niyeti ekle, örn:
   `"Arabam Kaç Para Eder? Tramer Etkili Araç Değerleme | Tramerli"`; description'da "ücretsiz,
   kayıt yok, resmî TSB, tramer etkili güncel değer". (Mevcut OG/JSON-LD korunur.)
2. **Programatik model sayfası** (`app/hesapla/[year]/[brand]/[model]/page.tsx`) — title/H1'i
   niyete göre güçlendir:
   - title: `"{yıl} {marka} {model} Kaç Para Eder? Tramerli Güncel Değeri | Tramerli"`.
   - H1 (sans bold): `"{yıl} {marka} {model} kaç para eder?"`; alt metin TSB + tramer etkili.
   - description'a "tramerli/tramer etkili güncel değer" ifadesini ekle. Product JSON-LD korunur.
3. **/hesapla H1** (`app/hesapla/page.tsx`) — "Aracınız kaç para eder?" (mevcut iyi) korunur;
   guardrail alt metni: "Aracınızı seçin, varsa tramer oranınızı girin." ("sorgulama" dili yok).
4. **FAQ** (`lib/faq.ts`) — niyet-isabetli 2-3 soru ekle (FAQPage JSON-LD'yi otomatik besler):
   - "Tramer kaydı olan araç alınır mı?" (alıcı niyeti, yüksek forum hacmi).
   - "%8 tramer çok mu?" / "Tramer kaydı değeri ne kadar düşürür?" (mevcut varyant güçlendirilir).
   - "Bu rakam resmî değer kaybı tazminatı mı?" → "Hayır" (niyet ayrımı + dürüstlük).
   Kural korunur: her soru sayfada görünür `Faq` bölümünde render edilir.
5. **TrustBand + ResultCard kaynak satırı** — "Resmî TSB" entity sinyalini sayfaya yazılı olarak
   gömerek E-E-A-T/güven katkısı.
6. **İç linkleme** — programatik sayfadaki mevcut "Diğer model yılları" / "Aynı markada diğer
   modeller" / "Başka bir araç hesapla" linkleri korunur, yalnız yeni temaya restyle (derin
   hub/spoke Faz 2).

## Bileşen/Dosya Haritası

```
app/
├── layout.tsx          # IBM Plex Sans (next/font), tema değişkenleri, ana sayfa title/desc
├── globals.css         # kurumsal palet token'ları (shadcn'e bağlı) + --gold/--navy-2/--navy-3
├── page.tsx            # landing (Hero + TrustBand + HowItWorks + WhyTramerli + Faq + ClosingCTA)
├── hesapla/page.tsx    # araç (token/sans restyle + guardrail metni)
└── hesapla/[year]/[brand]/[model]/page.tsx   # title/H1 SEO + restyle
components/
├── SiteHeader.tsx      # lacivert bar + altın CTA + ters logo
├── SiteFooter.tsx      # koyu lacivert + disclaimer
├── ResultCard.tsx      # temiz 2-satır + RESMÎ TSB rozeti + kaynak + dürüstlük
├── VehicleCalculator.tsx / VehicleSelect.tsx / TramerRows.tsx / VehicleQuickForm.tsx  # restyle
└── landing/
    ├── Hero.tsx        # lacivert hero bandı + beyaz form kartı
    ├── TrustBand.tsx   # YENİ
    ├── HowItWorks.tsx  # restyle + guardrail
    ├── WhyTramerli.tsx # 3 kart restyle
    ├── Faq.tsx         # restyle
    └── ClosingCTA.tsx  # lacivert + altın
```

## Test Etkisi

İşlev/sayı assertion'ları KORUNUR; metin/etiket/tema değişen testler güncellenir:
- `components/ResultCard.test.tsx` — satır birleşimi (artık "Tramer etkisi (%…)" tek satır) ve
  yeni metinler ("RESMÎ TSB", kaynak satırı, dürüstlük); tutar/oran değer assertion'ları aynı.
- `app/page.test.tsx` / `components/landing/Landing.test.tsx` — Hero başlığı, TrustBand görünür,
  CTA'lar `/hesapla`'ya link; yeni "Neden/Trust" metinleri.
- `components/SiteHeader.test.tsx` — wordmark + "Ücretsiz Hesapla" linki korunur.
- `app/hesapla/page.test.tsx` — H1/etiket metinleri; akış/sayı aynı.
- `app/hesapla/[year]/[brand]/[model]/page.test.tsx` + `app/hesapla/metadata.test.ts` — yeni
  title/H1 ("… kaç para eder?") assertion'ları.
- Yeni: `TrustBand` hafif render testi.
- `npm run test` + `npm run build` yeşil; Docker imajı yeniden build edilip `/` (landing) ve
  `/hesapla` (araç) canlı doğrulanır.

## Erişilebilirlik / Kontrast

- Lacivert bantlarda beyaz metin (AA+). Altın (`#C2912F`) yalnız büyük metin/ikon/buton zemininde;
  küçük gövde metninde altın kullanma. Form select'lerinde görünür `:focus-visible` (ring = lacivert).
- Logonun koyu-zemin (ters) ve açık-zemin (favicon/app-icon mevcut navy-tile) varyantları korunur.
