# Tramerli — Landing Page + Görsel Yenileme Tasarımı

**Tarih:** 2026-06-24
**Durum:** Onaylandı
**Repo:** kaskom-frontend
**Domain:** tramerli.com · Marka: **Tramerli**

Onaylı görsel referanslar (mockup HTML, repoda):
`.superpowers/brainstorm/89445-1782319653/content/` → `visual-style.html` (yön C),
`landing-v2.html` (landing final), `hesapla-v3.html` (/hesapla final).

## Amaç

Mevcut hesaplama aracını (işlevi aynı kalacak) "şık ama sade" bir görsel kimliğe
kavuşturmak, tanıtım için bir **landing page** eklemek ve metinleri kullanıcı dostu hale
getirmek. Sadelikten uzaklaşılmayacak.

## Kapsam
- Yeni: **landing page** (`/`).
- Mevcut hesaplama aracı `/`'tan **`/hesapla`**'ya taşınır (işlev/mantık değişmez).
- Tüm UI yeni görsel kimliğe (yön C) ve yeni metinlere göre güncellenir.
- **Kapsam dışı (YAGNI):** hesaplama mantığı değişikliği, auth, kayıt, SSS, blog.

## Görsel Kimlik (Yön C — "Sıcak Kağıt + Lacivert")

Renk paleti (CSS değişkenleri / Tailwind teması olarak tanımlanır; shadcn token'larına bağlanır):
- Zemin (paper): `#f6f4ee` · Kart/yüzey: `#fffdf8` · Kenarlık: `#e7e1d4` / `#ece6d8`
- Birincil (lacivert): `#1e3a5f` · Koyu lacivert (başlık/bant): `#152b46`
- Vurgu (bakır): `#b4762a` (metin/oran) · `#d8a24a` (koyu bant üzerinde buton)
- Metin: `#1e293b` (ana) · `#5b6573` / `#6b7585` (ikincil) · `#9a917f` / `#8a8170` (silik)
- **Pasif/boş durumlar** soğuk gri DEĞİL, kağıtla uyumlu sıcak bej: yüzey `#efeadd`,
  metin `#b0a892`, pasif buton zemin `#e6dfce` / metin `#a99f88`.

Tipografi:
- **Display/başlık ve büyük rakam:** serif (next/font ile; önerilen **Fraunces**, alternatif Lora).
  Hero başlıkları, bölüm başlıkları ve sonuç kartındaki büyük tutar serif.
- **UI/gövde:** mevcut sans (Geist/sistem). Etiketler, butonlar, form, ikincil metin sans.

Biçim dili: yuvarlatılmış köşeler (10–14px), ince kenarlık, çok hafif gölge
(`0 2px 12px rgba(30,58,95,.06)`), bol boşluk, tek vurgu rengi.

Uygulama notu: Renkler `app/globals.css`'te tema değişkenleri olarak tanımlanıp shadcn'in
`--background/--primary/--accent/--border/--card` vb. token'larına bağlanır; böylece
mevcut shadcn `button/card/alert/input` bileşenleri otomatik yeni temaya uyar.

## Bilgi Mimarisi & Yönlendirme

- `/` → **Landing** (tanıtım). Nav'daki "Hesapla" ve tüm CTA'lar `/hesapla`'ya gider.
- `/hesapla` → **Hesaplama aracı** (mevcut akış, yeni tema + metin).
- Ortak **SiteHeader** (Tramerli logosu solda + "Hesapla" butonu/linki sağda) her iki sayfada.
- Ortak **SiteFooter** (© 2026 Tramerli · tramerli.com).

## Landing Page (`/`) — bölümler ve metin

Referans: `landing-v2.html`. Bölümler (yukarıdan aşağı):

1. **SiteHeader** — Tramerli + [Hesapla].
2. **Hero** — küçük rozet "Resmî TSB kasko değerleriyle"; serif başlık **"Aracınız bugün ne eder?"**;
   alt metin "Tramer kaydı değerini düşürdü mü, ne kadar? Aracınızı seçin, hasar geçmişinizi
   girin; güncel değerini saniyeler içinde gösterelim."; birincil CTA **"Ücretsiz Hesapla →"**
   (→ /hesapla); mikro metin "30 saniyede · kayıt yok".
3. **3 adımda sonuç** — (1) Aracınızı seçin / Marka, model ve yıl · (2) Tramerinizi girin /
   Hasar tarihi ve tutarı (yoksa boş bırakın) · (3) Değerini görün / Tramer etkisi düşülmüş
   güncel değer.
4. **"Rakam nereden geliyor?"** — TSB'nin aylık resmî listesi + tramer oranı mantığı; dürüst
   not: "Sonuç bir referans değerdir; aracın durumu, kilometresi ve pazarlığa göre piyasa
   fiyatı değişebilir."
5. **Kapanış CTA** (koyu lacivert bant) — "Merak etmeyin, ücretsiz." / "Kayıt yok, 30 saniyede
   sonuç." / bakır buton **"Aracımı Hesapla →"** (→ /hesapla).
6. **SiteFooter**.

Landing statik içeriktir (veri çekmez); App Router server component olabilir.

## /hesapla — metin güncellemeleri (mantık aynı)

Referans: `hesapla-v3.html`. İşlevsel davranış (kademeli select, tramer satırları,
hesapla, sonuç, hata/loading, final-review düzeltmeleri) **değişmez**; yalnız tema + metin:

- Sayfa başlığı (serif): **"Aracınız ne eder?"**; alt metin "Aracınızı seçin, varsa tramer
  kayıtlarınızı ekleyin."
- Bölüm etiketleri: **"1 · Aracınız"**, **"2 · Tramer kayıtları · opsiyonel"**.
- Pasif select placeholder'ları: Marka "Marka seçin", Model "Önce marka seçin", Yıl "Önce
  model seçin".
- Tramer **boş durumu** (satır yokken): "Tramer kaydınız yoksa boş bırakın — yine de güncel
  kasko değerini görürsünüz." + "+ Tramer ekle".
- Hesapla butonu; pasifken altında "Önce aracınızı seçin".
- **Sonuç kartı (ResultCard):**
  - Üst etiket "Aracınızın tramerli değeri"; büyük serif tutar (`tramerli_value`); hemen
    altında "Tramer etkisi düşülmüş güncel değer".
  - Satırlar: **"Tramersiz kasko değeri"** (`current_price`), **"Toplam tramer oranı"**
    (`total_ratio`, %), **"Düşülen tramer tutarı"** (`current_tramer`).
  - Alt not: "Referans değerdir; aracın durumu ve pazarlığa göre piyasa fiyatı değişebilir."
  - `warnings` varsa mevcut alert davranışı korunur (tema uyumlu).

## Bileşen Yapısı

```
app/
├── layout.tsx          # tema değişkenleri, serif+sans fontlar, metadata (tramerli.com)
├── globals.css         # yön C tema token'ları (shadcn değişkenlerine bağlı)
├── page.tsx            # LANDING (server component)
└── hesapla/page.tsx    # hesaplama aracı (mevcut page.tsx buraya taşınır, "use client")
components/
├── SiteHeader.tsx      # ortak üst bar (logo + Hesapla)
├── SiteFooter.tsx      # ortak alt bar
├── landing/
│   ├── Hero.tsx
│   ├── HowItWorks.tsx
│   ├── WhyTramerli.tsx
│   └── ClosingCTA.tsx
├── VehicleSelect.tsx   # tema + placeholder metin güncellemesi
├── TramerRows.tsx      # tema + boş durum metni
└── ResultCard.tsx      # tema + serif tutar + yeni etiketler + referans notu
```

## Test Etkisi

- Mevcut birim/bileşen testleri (logic) korunur; **metin/başlık değişen** testler güncellenir:
  - `app/page.test.tsx` → hesaplama akış testi `app/hesapla/page.test.tsx`'e taşınır (rota
    değişti); başlık/etiket metinleri yeni metne göre güncellenir (numara/değer
    assertion'ları aynı kalır).
  - `ResultCard.test.tsx` → yeni etiketler ("Aracınızın tramerli değeri", "Tramersiz kasko
    değeri", "Düşülen tramer tutarı") ve `381.938`/`%25,6` değer assertion'ları.
  - `VehicleSelect.test.tsx` / `TramerRows.test.tsx` → aria-label/rol sorguları korunur;
    yalnız görünür placeholder metni değişebilir.
- Yeni testler: landing bileşenleri için hafif render testleri (hero başlığı görünür, CTA'lar
  `/hesapla`'ya link verir).
- Tema değişiklikleri görsel; `npm run build` + tüm testler yeşil kalmalı; Docker imajı
  yeniden build edilip ana sayfanın (`/`) landing, `/hesapla`'nın araç olduğu canlı doğrulanır.

## Domain / Metadata

- `layout.tsx` metadata: başlık "Tramerli — Aracınız bugün ne eder?", açıklama TSB temelli
  tramerli değer; `metadataBase` `https://tramerli.com`; OpenGraph başlık/açıklama.
- `lang="tr"` korunur.
