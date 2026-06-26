# Tramerli — Köprü/Bilgi İçerik Rehberi (Faz 2-A)

**Tarih:** 2026-06-26
**Durum:** Taslak (onay bekliyor)
**Repo:** tramerli-frontend
**Domain:** tramerli.com · Marka: **Tramerli**

**Bağımlılık:** Bu iş, kurumsal redesign (branch `feat/kurumsal-redesign`, PR #5) üzerindeki
yeni tasarım sistemini (token'lar, IBM Plex Sans, bileşenler) kullanır. Uygulama ya o PR
main'e merge edildikten sonra main'den, ya da `feat/kurumsal-redesign` üstünden dallanarak
yapılmalı (writing-plans aşamasında karara bağlanır).

## Amaç

SEO için **köprü/bilgi içerik sayfaları** eklemek: yüksek hacimli ama ürün niyetiyle
*birebir örtüşmeyen* aramaları ("tramer sorgulama", "kasko değer listesi", "tramer nedir")
gerçek, doğru bilgi içerikle yakalamak ve her sayfadan kullanıcıyı hesaplama aracına
yönlendirmek. Ayrıca niyet-isabetli içerikle ("tramer değeri ne kadar düşürür", "tramerli
araç alınır mı") orta-kuyruk trafiğini ürüne taşımak.

Stratejik dayanak (keyword + kitle araştırması): kafa kelimeler dev oyuncularla dolu;
kazanılabilir alan **niyet-isabetli orta kuyruk + köprü içerik**. "tramer sorgulama" arayan
kullanıcı plaka geçmişi ister — Tramerli bunu *yapmaz*; içerik bu ayrımı net kurup aracı
"öğren → değerle" akışına sokar.

## Kapsam

**Dahil:**
- `/rehber` hub sayfası + `/rehber/[slug]` rehber sayfaları (statik/SSG, backend YOK).
- 5 rehber içeriği (taslaklar uygulama sırasında yazılır, kullanıcı doğruluk için inceler).
- Article + FAQPage + BreadcrumbList JSON-LD; canonical + metadata.
- Sitemap'e rehber URL'lerinin eklenmesi; Header'a "Rehber" linki.

**Kapsam dışı (YAGNI / sonraki fazlar):**
- Programatik /hesapla sayfa zenginleştirme (Faz 2-B), hub zenginleştirme (Faz 2-C).
- Yorum, arama, dated blog, kategori taksonomisi, CMS.
- Backend değişikliği.

## Bilgi Mimarisi & Yönlendirme

- **`/rehber`** — hub. Kısa giriş + tüm rehberlerin kartları (başlık + özet + link). İç
  linkleme merkezi. Statik.
- **`/rehber/[slug]`** — tek rehber. `generateStaticParams` slug listesinden tüm sayfaları
  build'de üretir (SSG). Bilinmeyen slug → `notFound()` (404).
- Ortak **SiteHeader**'a "Rehber" linki eklenir (→ `/rehber`). Breadcrumbs: Ana sayfa › Rehber › [başlık].

## Konu Seti (ilk 5)

| slug | H1 / başlık | Niyet | Köprü mesajı |
|---|---|---|---|
| `tramer-nedir` | Tramer nedir? Tramer kaydı ne demek? | Bilgilendirici (üst-huni) | "Aracında tramer var mı, ne kadar? Değerini öğren." |
| `tramer-sorgulama` | Tramer kaydı nasıl sorgulanır? (e-Devlet · 5664 SMS · plaka) | Yüksek hacim, **niyet-uyumsuz** | "Oranı öğrendin mi? O tramerle aracın kaç eder, hesapla." |
| `tramer-deger-dusurur-mu` | Tramer kaydı aracın değerini ne kadar düşürür? | Niyet-isabetli | "Kendi aracında dene: tramersiz vs tramerli fark." |
| `tramerli-arac-alinir-mi` | Tramerli (hasar kayıtlı) araç alınır mı? | Alıcı, karar | "Bakmadan önce: o tramerle araç ne etmeli, hesapla." |
| `kasko-deger-listesi` | Kasko değer listesi nedir? TSB kasko değeri nasıl belirlenir? | Yüksek hacim, güven çıpası | "Aracının TSB kasko değerini ve tramerli halini gör." |

**Konumlandırma guardrail (kritik):** `tramer-sorgulama` sayfası gerçek bir sorgulama
*yapmaz*; e-Devlet/5664/SBM kanallarını doğru anlatır ve "öğrendiğin oranı Tramerli'ye gir"
diye yönlendirir. Ürünü "sorgulama aracı" gibi konumlandırma yok (yüksek bounce + yanlış
vaat riski). `kasko-deger-listesi` sayfası "kasko değeri (sigorta primi referansı) ≠ satış
değeri; biz bunu tramer düşerek satış değerine çeviriyoruz" ayrımını net kurar. Hiçbir sayfa
hukuki "değer kaybı tazminatı" vaadi vermez (eksper işi olduğu belirtilir).

## Sayfa Şablonu (her rehber)

1. **Breadcrumbs** (Ana sayfa › Rehber › başlık) + BreadcrumbList JSON-LD.
2. **H1** = konu sorusu.
3. **Giriş paragrafı** (1-2 cümle, net cevap önce).
4. **Gövde** — gerçek ve doğru içerik (~400-800 kelime): `GuideSection[]` (opsiyonel alt
   başlık + paragraflar/listeler). Resmî bilgiler doğru: SBM (eski adıyla TRAMER) veri
   sahibi; e-Devlet "Trafik Poliçe ve Hasar Bilgileri Sorgulama" **ücretsiz ama yalnız kendi
   aracın**; 5664 SMS ve SBM web **ücretli**; TSB kasko listesi **aylık** (zaman zaman ayda
   birden fazla) yayımlanır. Değişken rakamlar (SMS/sorgu ücreti) "güncel tutarı teyit edin"
   notuyla verilir.
5. **Köprü CTA kartı** (`GuideCtaCard`) → `/hesapla`: rehbere özel köprü mesajı + buton
   ("Ücretsiz Hesapla →").
6. **Sayfa-içi mini FAQ** (2-3 soru) — sayfada görünür + FAQPage JSON-LD ile birebir eşleşir.
7. **İlgili rehberler** — `related[]` slug'larına iç linkler (hub/spoke örgüsü).
8. **JSON-LD:** Article (headline, description, datePublished/Modified, publisher=Tramerli) +
   FAQPage (mini FAQ) + BreadcrumbList.

## Veri & Bileşen Yapısı

```
lib/
└── guides.ts            # içerik datası (lib/faq.ts deseni): GUIDES + getGuide() + GUIDE_SLUGS
components/
├── GuideArticle.tsx     # bir Guide'ı render eden sunum bileşeni (gövde + FAQ + ilgili)
└── GuideCtaCard.tsx     # köprü CTA kartı (→ /hesapla), rehbere özel metinle
app/
├── rehber/page.tsx              # hub (statik): giriş + rehber kartları + breadcrumb + JSON-LD
└── rehber/[slug]/page.tsx       # SSG: generateStaticParams=GUIDE_SLUGS; metadata; Article/FAQ/Breadcrumb JSON-LD; notFound
app/sitemap-pages.xml/route.ts   # /rehber + /rehber/[slug] (GUIDE_SLUGS'tan) eklenir
components/SiteHeader.tsx         # "Rehber" nav linki
```

`lib/guides.ts` tipleri (öneri):
```ts
export type GuideSection = { heading?: string; body: string[] }; // body = paragraflar
export type GuideFaqItem = { question: string; answer: string };
export type Guide = {
  slug: string;
  title: string;        // <title> (SEO)
  h1: string;
  description: string;  // meta description
  intro: string;
  sections: GuideSection[];
  faq: GuideFaqItem[];
  cta: { lead: string }; // CTA kartındaki köprü cümlesi
  related: string[];     // diğer guide slug'ları
  updated: string;       // ISO tarih (Article dateModified + "son güncelleme")
};
```

İçerik (5 rehberin tam metni) `lib/guides.ts` içinde uygulama görevinde yazılır ve
**kullanıcı doğruluk/marka için inceler** (resmî kurum bilgileri, güncel rakamlar).

## Veri Akışı & Hata

- Tamamen statik: server component'ler, build'de prerender. Backend çağrısı yok.
- Bilinmeyen slug → `notFound()` → 404. (Hub'da listelenmeyen slug üretilmez.)
- Canonical her sayfada `/rehber/[slug]` (ve hub `/rehber`).

## SEO Entegrasyonu

- `app/sitemap-pages.xml/route.ts`: mevcut `/` ve `/hesapla`'ya ek olarak `/rehber` (priority
  0.6) ve her `/rehber/[slug]` (priority 0.6, changefreq monthly) eklenir; `GUIDE_SLUGS`'tan
  türetilir (drift olmasın).
- robots/sitemap index zaten `/sitemap-pages.xml`'i kapsıyor — ek yapı gerekmez.
- Her rehber kendi niyet kelimesini hedefler (title/H1); köprü CTA + ilgili linkler trafiği
  araca ve birbirine taşır.

## Test Etkisi

- `lib/guides.test.ts` — her guide: benzersiz slug, dolu title/h1/description/intro, ≥1 section,
  ≥2 FAQ, `related` slug'ları gerçek guide'lara işaret eder (kırık iç link yok).
- `app/rehber/page.test.tsx` — hub tüm guide başlıklarını + `/rehber/[slug]` linklerini render eder.
- `app/rehber/[slug]/page.test.tsx` — bilinen slug: H1 + giriş + CTA linki `/hesapla` +
  ilgili linkler; `generateMetadata` doğru title/canonical; bilinmeyen slug → `notFound`;
  Article + FAQPage + BreadcrumbList JSON-LD script'leri mevcut.
- `app/sitemap-pages.xml` üretiminin rehber URL'lerini içerdiğini doğrulayan test (veya mevcut
  varsa genişlet).
- `npm run test` + `npm run build` yeşil; build'de tüm `/rehber/[slug]` statik üretilir.

## Erişilebilirlik

- Yeni kurumsal tasarım sistemi; lacivert/altın token'lar. Gövde metni okunabilir kontrast
  (foreground/muted-foreground). Breadcrumbs ve linkler `:focus-visible` ring'li. Tek H1/sayfa.
