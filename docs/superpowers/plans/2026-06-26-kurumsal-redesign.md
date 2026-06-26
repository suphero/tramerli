# Kurumsal Redesign + Bedava SEO (Faz 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tramerli'nin marketing/araç/sonuç sayfalarını "güçlü & kurumsal güven" (lacivert baskın, soğuk palet, altın accent, IBM Plex Sans) kimliğine taşımak ve redesign'a doğal giren bedava SEO kazanımlarını (title/H1/FAQ/güven bandı/niyet metni) almak. Hesaplama mantığı değişmez.

**Architecture:** Tema `app/globals.css`'teki token'larla (shadcn değişkenleri) sürülür; paleti değiştirmek `button/card/input/alert` gibi bileşenlere otomatik yansır. Lacivert baskın bantlar (header/hero/kapanış/footer) ve hardcoded hex/serif kullanan bileşenler ayrıca elden geçirilir. Yeni `TrustBand` bileşeni eklenir.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind CSS v4 (`@theme inline`), shadcn, `next/font/google` (IBM Plex Sans), Vitest + Testing Library.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-06-26-kurumsal-redesign-design.md`. Onaylı görsel referans: `tramerli-mockup-kurumsal.html` (repo kökü, bir üst dizinde).
- **main dalındayız → çalışmaya başlamadan önce branch aç:** `git checkout -b feat/kurumsal-redesign`.
- Palet (verbatim): `--background:#F4F6FA` · `--foreground:#0F2138` · `--card:#FFFFFF` · `--primary:#102A47` · `--primary-foreground:#FFFFFF` · `--secondary:#E7ECF3` · `--muted:#EEF1F6` · `--muted-foreground:#52617A` · `--accent:#F7EFDD` · `--accent-foreground:#A2761F` · `--destructive:#C02A37` · `--border:#E3E8F0` · `--input:#DFE4EC` · `--ring:#102A47` · `--gold:#C2912F` · `--gold-deep:#A2761F` · `--navy-2:#0A1D33` · `--navy-3:#1C3E62`.
- Tek font: **IBM Plex Sans** (serif/mono YOK). Hiyerarşi ağırlıkla (700 başlık, 600 etiket).
- Altın yalnız: lacivert üstü CTA, wordmark "li", TrustBand ikon, RESMÎ TSB rozeti, eyebrow. Kırmızı yalnız negatif tramer.
- Konumlandırma: "değerleme/hesaplama", **"sorgulama" değil**. Mevcut hesaplama/akış mantığı ve `aria-label`'lar (`Yıl`/`Marka`/`Model`) korunur.
- Her commit mesajının sonuna: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- Her task sonunda `npm run test` ve gerektiğinde `npm run build` yeşil olmalı.

---

### Task 1: Tema temeli — palet token'ları + IBM Plex Sans + ana sayfa title

**Files:**
- Modify: `app/globals.css` (`:root` renk bloğu + `@theme inline` font/renk satırları)
- Modify: `app/layout.tsx` (font + ana sayfa metadata title)

**Interfaces:**
- Produces: Tailwind yardımcı sınıfları `bg-gold` / `text-gold` / `bg-gold-deep` / `hover:bg-gold-deep` / `bg-navy-2` / `text-navy-3` (sonraki task'lar bunları kullanır). CSS değişkeni `--font-ibm-plex-sans`.

- [ ] **Step 1: `app/globals.css` — `@theme inline` font satırlarını ve renk eşlemelerini güncelle**

`@theme inline { ... }` bloğunda mevcut `--font-sans`/`--font-mono`/`--font-serif`/`--font-heading` satırlarını şununla değiştir ve gold/navy renk eşlemelerini ekle (bloğun içine, diğer `--color-*` satırlarının yanına):

```css
  --font-sans: var(--font-ibm-plex-sans), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --font-serif: var(--font-ibm-plex-sans), ui-sans-serif, system-ui, sans-serif;
  --font-heading: var(--font-ibm-plex-sans), ui-sans-serif, system-ui, sans-serif;
  --color-gold: var(--gold);
  --color-gold-deep: var(--gold-deep);
  --color-navy-2: var(--navy-2);
  --color-navy-3: var(--navy-3);
```

- [ ] **Step 2: `app/globals.css` — `:root` renk bloğunu kurumsal palete çevir**

`:root { ... }` içindeki `--background` … `--ring` arası renk değişkenlerini şununla değiştir (radius/sidebar/chart satırları aynen korunur):

```css
  --background: #F4F6FA;
  --foreground: #0F2138;
  --card: #FFFFFF;
  --card-foreground: #0F2138;
  --popover: #FFFFFF;
  --popover-foreground: #0F2138;
  --primary: #102A47;
  --primary-foreground: #FFFFFF;
  --secondary: #E7ECF3;
  --secondary-foreground: #102A47;
  --muted: #EEF1F6;
  --muted-foreground: #52617A;
  --accent: #F7EFDD;
  --accent-foreground: #A2761F;
  --destructive: #C02A37;
  --border: #E3E8F0;
  --input: #DFE4EC;
  --ring: #102A47;
  --gold: #C2912F;
  --gold-deep: #A2761F;
  --navy-2: #0A1D33;
  --navy-3: #1C3E62;
```

- [ ] **Step 3: `app/layout.tsx` — IBM Plex Sans yükle + ana sayfa title**

Dosyayı şu içerikle değiştir (yalnız font import + `plex` tanımı + `<html>` className + `title`/`openGraph.title` değişti; `siteJsonLd` ve gerisi aynı):

```tsx
import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const plex = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Arabam Kaç Para Eder? Tramer Etkili Araç Değerleme | Tramerli",
  description:
    "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Arabam Kaç Para Eder? Tramer Etkili Araç Değerleme | Tramerli",
    description:
      "Tramer kaydınızı girin, aracınızın güncel piyasa değerini saniyeler içinde görün. Ücretsiz araç değerleme.",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "tr_TR",
    type: "website",
  },
};

const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      inLanguage: "tr-TR",
      description:
        "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={`${plex.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <JsonLd data={siteJsonLd} />
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
      {GA_ID && (
        <GoogleAnalytics
          gaId={GA_ID}
          debugMode={process.env.NODE_ENV !== "production"}
        />
      )}
    </html>
  );
}
```

- [ ] **Step 4: Testleri ve build'i doğrula**

Run: `npm run test`
Expected: PASS (mevcut testler etkilenmez — tema token'ları görsel; layout testlerce import edilmez).
Run: `npm run build`
Expected: Başarılı derleme (IBM Plex Sans `next/font` ile çekilir).

- [ ] **Step 5: Commit**

```bash
git add app/globals.css app/layout.tsx
git commit -m "feat(fe): kurumsal palet token'ları + IBM Plex Sans + ana sayfa title"
```

---

### Task 2: SiteHeader + SiteFooter (lacivert kimlik)

**Files:**
- Modify: `components/SiteHeader.tsx`
- Modify: `components/SiteFooter.tsx`
- Test: `components/SiteHeader.test.tsx` (mevcut — değişmeden geçmeli)

**Interfaces:**
- Consumes: `bg-gold`/`text-gold`/`bg-navy-2` (Task 1).

- [ ] **Step 1: Mevcut SiteHeader testini çalıştır (yeşil kalmalı referansı)**

Run: `npm run test -- SiteHeader`
Expected: PASS (wordmark → `/`, "Hesapla" linki → `/hesapla`).

- [ ] **Step 2: `components/SiteHeader.tsx`'i lacivert bara çevir (ters logo + altın CTA)**

```tsx
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          aria-label="Tramerli"
          className="flex items-center gap-2.5 text-xl font-bold tracking-tight transition-opacity hover:opacity-90"
        >
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
            <rect width="32" height="32" rx="7" fill="#fff" />
            <path fill="#102A47" d="M3 19.2 Q3 16.6 5.6 16.4 L8.2 16.4 L10.6 12.6 Q11.1 11.8 12.1 11.8 L17.6 11.8 Q18.7 11.8 19.4 12.7 L21.6 16.4 L24.4 16.7 Q26 17 26 18.8 L26 20.2 Q26 21.1 25.1 21.1 L3.9 21.1 Q3 21.1 3 20.2 Z" />
            <path fill="#fff" d="M11.7 13.2 L10.1 16 L14 16 L14 13.2 Z" />
            <path fill="#fff" d="M15.3 13.2 L15.3 16 L19.4 16 L18 13.2 Z" />
            <circle cx="9.2" cy="21.1" r="2.9" fill="#102A47" />
            <circle cx="19.6" cy="21.1" r="2.9" fill="#102A47" />
            <circle cx="9.2" cy="21.1" r="1.25" fill="#fff" />
            <circle cx="19.6" cy="21.1" r="1.25" fill="#fff" />
            <polygon points="23,5.6 23.92,9.66 26.14,8.46 25.34,10.85 29.24,11.1 25.66,12.67 27,14.51 24.74,14.27 25.26,18.4 23,14.9 21.37,16.67 21.26,14.27 17.57,15.33 20.34,12.67 17.93,11.31 20.66,10.85 19.18,7.65 22.08,9.66" fill="#C2912F" />
          </svg>
          <span>Tramer<span className="text-gold">li</span></span>
        </Link>
        <Link
          href="/hesapla"
          className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-[#21160A] transition-colors hover:bg-gold-deep hover:text-white"
        >
          Ücretsiz Hesapla
        </Link>
      </div>
    </header>
  );
}
```

- [ ] **Step 3: `components/SiteFooter.tsx`'i koyu lacivert + disclaimer'a çevir**

```tsx
export function SiteFooter() {
  return (
    <footer className="mt-auto bg-navy-2 text-[#9FB0C6]">
      <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6">
        <div className="flex items-center justify-between text-xs">
          <span>© 2026 Tramerli</span>
          <span>tramerli.com</span>
        </div>
        <p className="mt-4 max-w-3xl text-[11.5px] leading-relaxed text-[#7E8DA3]">
          Tramerli ücretsiz bir araç değerleme aracıdır; kişisel veri toplamaz. Değerler Türkiye
          Sigorta Birliği (TSB) aylık kasko değer listesine dayalı referans değerlerdir; aracın
          durumu, kilometresi ve pazarlığa göre değişebilir. Hukuki değer kaybı tazminatı için
          eksper tespiti gereklidir.
        </p>
      </div>
    </footer>
  );
}
```

- [ ] **Step 4: Testi doğrula**

Run: `npm run test -- SiteHeader`
Expected: PASS (yapı/linkler korundu).

- [ ] **Step 5: Commit**

```bash
git add components/SiteHeader.tsx components/SiteFooter.tsx
git commit -m "feat(fe): lacivert SiteHeader (ters logo + altın CTA) ve koyu footer + disclaimer"
```

---

### Task 3: Hero (lacivert bant + beyaz form kartı)

**Files:**
- Modify: `components/landing/Hero.tsx`
- Test: `components/landing/Landing.test.tsx` + `app/page.test.tsx` (mevcut — değişmeden geçmeli)

**Interfaces:**
- Consumes: `VehicleQuickForm` (değişmez), `bg-gold`/`text-gold` (Task 1).
- Korunması ZORUNLU metinler (testler bunlara bağlı): başlık "…kaç para eder?", iki eyebrow pill "Ücretsiz Araç Değerleme" ve "Resmî TSB değerleriyle", form notu "Tramer kaydınızı açılan sayfada ekleyebilirsiniz."; Hero içinde "ücretsiz hesapla" adlı **link OLMAMALI**.

- [ ] **Step 1: Mevcut Hero testlerini çalıştır**

Run: `npm run test -- Landing`
Expected: PASS.

- [ ] **Step 2: `components/landing/Hero.tsx`'i lacivert bant + beyaz kart yap**

```tsx
import { VehicleQuickForm } from "@/components/VehicleQuickForm";

export function Hero() {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="text-center lg:text-left">
          <span className="mb-5 inline-flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            <span className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-gold">
              Ücretsiz Araç Değerleme
            </span>
            <span className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-[#C7D2E0]">
              Resmî TSB değerleriyle
            </span>
          </span>
          <h1 className="text-4xl font-bold leading-[1.07] tracking-tight sm:text-5xl">
            Aracınız bugün
            <br />
            <span className="text-gold">kaç para eder?</span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-[#B9C6D8] lg:mx-0">
            Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin, resmî TSB değerine
            dayalı güncel piyasa değerini saniyeler içinde, satış baskısı olmadan görün.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-[#9FB0C6] lg:justify-start">
            <span className="inline-flex items-center gap-1.5"><span className="text-gold">✓</span> Ücretsiz</span>
            <span className="inline-flex items-center gap-1.5"><span className="text-gold">✓</span> Kayıt yok</span>
            <span className="inline-flex items-center gap-1.5"><span className="text-gold">✓</span> 30 saniye</span>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md rounded-2xl bg-card p-5 text-card-foreground shadow-[0_24px_60px_rgba(5,15,30,0.35)]">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <span aria-hidden="true">🚗</span> Aracınızı seçin
          </div>
          <VehicleQuickForm />
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Tramer kaydınızı açılan sayfada ekleyebilirsiniz.
          </p>
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Testleri doğrula**

Run: `npm run test -- Landing && npm run test -- "app/page"`
Expected: PASS (başlık, pill metinleri, form notu, link kuralları korundu).

- [ ] **Step 4: Commit**

```bash
git add components/landing/Hero.tsx
git commit -m "feat(fe): hero'yu lacivert banda + beyaz form kartına çevir"
```

---

### Task 4: TrustBand (yeni) + landing'e bağla

**Files:**
- Create: `components/landing/TrustBand.tsx`
- Create: `components/landing/TrustBand.test.tsx`
- Modify: `app/page.tsx` (import + `<TrustBand />`'i `<Hero />`'dan sonra ekle)

**Interfaces:**
- Produces: `TrustBand` named export (props yok).

- [ ] **Step 1: Başarısız testi yaz — `components/landing/TrustBand.test.tsx`**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TrustBand } from "@/components/landing/TrustBand";

describe("TrustBand", () => {
  it("shows the four trust signals", () => {
    render(<TrustBand />);
    expect(screen.getByText("Resmî kaynak")).toBeInTheDocument();
    expect(screen.getByText("Üyelik yok")).toBeInTheDocument();
    expect(screen.getByText("Satış baskısı yok")).toBeInTheDocument();
    expect(screen.getByText(/TSB kasko değer listesi/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- TrustBand`
Expected: FAIL ("Cannot find module '@/components/landing/TrustBand'").

- [ ] **Step 3: `components/landing/TrustBand.tsx`'i yaz**

```tsx
const ITEMS = [
  { ic: "⛨", t: "Resmî kaynak", d: "TSB kasko değer listesi" },
  { ic: "↻", t: "Güncel", d: "TSB dönemine göre" },
  { ic: "○", t: "Üyelik yok", d: "Kayıt ve veri istemez" },
  { ic: "✕", t: "Satış baskısı yok", d: "Sadece rakam, reklam değil" },
];

export function TrustBand() {
  return (
    <section aria-label="Neden güvenilir" className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-5xl grid-cols-2 sm:grid-cols-4">
        {ITEMS.map((it, i) => (
          <div
            key={it.t}
            className={`px-4 py-5 text-center ${i > 0 ? "sm:border-l sm:border-border" : ""}`}
          >
            <div className="mb-1.5 text-lg text-gold" aria-hidden="true">{it.ic}</div>
            <h3 className="text-sm font-semibold text-foreground">{it.t}</h3>
            <p className="text-xs text-muted-foreground">{it.d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- TrustBand`
Expected: PASS.

- [ ] **Step 5: `app/page.tsx`'e bağla**

`import { Hero } from "@/components/landing/Hero";` satırının hemen altına ekle:

```tsx
import { TrustBand } from "@/components/landing/TrustBand";
```

`<Hero />` satırının hemen altına ekle:

```tsx
      <TrustBand />
```

- [ ] **Step 6: Landing testini doğrula**

Run: `npm run test -- "app/page"`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add components/landing/TrustBand.tsx components/landing/TrustBand.test.tsx app/page.tsx
git commit -m "feat(fe): güven bandı (TrustBand) ekle ve landing'e bağla"
```

---

### Task 5: WhyTramerli + Faq restyle (serif/hex temizliği)

**Files:**
- Modify: `components/landing/WhyTramerli.tsx`
- Modify: `components/landing/Faq.tsx`
- Test: `components/landing/Landing.test.tsx` (mevcut — değişmeden geçmeli)

> Not: `components/landing/HowItWorks.tsx` zaten token'larla (bg-primary/secondary/card) yazılı, hardcoded hex/serif yok → **değiştirilmez**.

**Interfaces:**
- Korunması ZORUNLU metinler: WhyTramerli "TSB" + "referans değerdir" (Landing.test bunlara bağlı).

- [ ] **Step 1: `components/landing/WhyTramerli.tsx` — `text-[#152b46]`→token, `font-serif`→`font-bold`**

```tsx
export function WhyTramerli() {
  return (
    <section className="mx-auto max-w-xl px-4 py-12 text-center sm:px-6">
      <h2 className="text-2xl font-bold tracking-tight text-foreground">
        Rakam nereden geliyor?
      </h2>
      <p className="mt-3.5 text-[15px] leading-relaxed text-muted-foreground">
        Aracınızın kasko değeri, Türkiye Sigorta Birliği&apos;nin (TSB) her ay
        yayımladığı resmî listeden gelir. Girdiğiniz tramer, oluştuğu tarihteki
        kasko değerine oranlanır; aynı oran bugünkü değere uygulanıp düşülür.
        Böylece alış-satış pazarlığında elinizde somut bir rakam olur.
      </p>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Sonuç bir referans değerdir; aracın durumu, kilometresi ve pazarlığa göre
        piyasa fiyatı değişebilir.
      </p>
    </section>
  );
}
```

- [ ] **Step 2: `components/landing/Faq.tsx` — başlık ve summary'de `text-[#152b46]`→token, `font-serif`→`font-bold`**

Yalnız iki sınıf değişir; gerisi (details/summary/JSON-LD eşleşmesi) aynı:
- `<h2 className="mb-7 text-center font-serif text-2xl font-semibold tracking-tight text-[#152b46]">` → `<h2 className="mb-7 text-center text-2xl font-bold tracking-tight text-foreground">`
- `<summary className="... text-[15px] font-semibold text-[#152b46] ...">` → aynı satırda `text-[#152b46]` → `text-foreground`.

- [ ] **Step 3: Testleri doğrula**

Run: `npm run test -- Landing`
Expected: PASS (WhyTramerli "TSB"/"referans değerdir" korundu; Faq yapısı aynı).

- [ ] **Step 4: Commit**

```bash
git add components/landing/WhyTramerli.tsx components/landing/Faq.tsx
git commit -m "refactor(fe): WhyTramerli ve Faq'ı token'a/sans'a taşı (hardcoded hex + serif kaldır)"
```

---

### Task 6: FAQ'a niyet-isabetli sorular ekle (bedava SEO)

**Files:**
- Modify: `lib/faq.ts`
- Test: `app/page.test.tsx` (yeni assertion eklenir)

**Interfaces:**
- Consumes: `FAQ` dizisi (`lib/faq.ts`) — `Faq` bileşeni + FAQPage JSON-LD bunu otomatik okur.

- [ ] **Step 1: `app/page.test.tsx`'e yeni FAQ assertion'ı ekle (başarısız olacak)**

"includes valuation-intent FAQ questions" testinin içine, mevcut iki `expect`'in altına ekle:

```tsx
    expect(
      screen.getByText("Tramer kaydı olan araç alınır mı?")
    ).toBeInTheDocument();
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- "app/page"`
Expected: FAIL ("Unable to find an element with the text: Tramer kaydı olan araç alınır mı?").

- [ ] **Step 3: `lib/faq.ts` — `FAQ` dizisinin sonuna üç giriş ekle**

Son `},` (dizinin son elemanından sonra) ile `];` arasına ekle:

```ts
  {
    question: "Tramer kaydı olan araç alınır mı?",
    answer:
      "Alınabilir; önemli olan hasarın türü ve tutarıdır. Düşük oranlı, küçük " +
      "hasarlar değeri az düşürür; şasi, direk veya hava yastığı gibi ağır " +
      "kayıtlarda ekspertiz şarttır. Tramerli, oranın güncel değer üzerindeki " +
      "etkisini somut bir rakamla gösterir.",
  },
  {
    question: "%8 tramer çok mu?",
    answer:
      "Tek başına oran değil, hasarın türü ve aracın segmenti belirleyicidir. " +
      "Tramerli, girdiğiniz oranı resmî kasko değerine uygulayıp tramersiz değerle " +
      "farkını gösterir; böylece etkiyi kendiniz değerlendirirsiniz.",
  },
  {
    question: "Çıkan rakam resmî değer kaybı tazminatı mı?",
    answer:
      "Hayır. Tramerli, satış/piyasa değeri için bir referans rakam verir. " +
      "Kaza sonrası hukuki değer kaybı tazminatı ise eksper tespitiyle belirlenir; " +
      "bunlar farklı şeylerdir.",
  },
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- "app/page"`
Expected: PASS (yeni soru render edilir; FAQPage JSON-LD otomatik güncellenir).

- [ ] **Step 5: Commit**

```bash
git add lib/faq.ts app/page.test.tsx
git commit -m "feat(fe): niyet-isabetli FAQ soruları ekle (alıcı + dürüstlük; bedava SEO)"
```

---

### Task 7: ClosingCTA restyle (lacivert + altın)

**Files:**
- Modify: `components/landing/ClosingCTA.tsx`
- Test: `components/landing/Landing.test.tsx` (mevcut — değişmeden geçmeli)

**Interfaces:**
- Korunması ZORUNLU: "Aracımı Hesapla" metni + `/hesapla` href (Landing.test bunlara bağlı).

- [ ] **Step 1: `components/landing/ClosingCTA.tsx`'i token'a çevir**

```tsx
import Link from "next/link";

export function ClosingCTA() {
  return (
    <section className="bg-primary px-4 py-12 text-center text-primary-foreground sm:px-6">
      <p className="text-2xl font-bold tracking-tight">Merak etmeyin, ücretsiz.</p>
      <p className="mt-2 text-sm text-[#B9C6D8]">Kayıt yok, 30 saniyede sonuç.</p>
      <Link
        href="/hesapla"
        className="mt-6 inline-block rounded-xl bg-gold px-7 py-3 text-base font-bold text-[#21160A] transition-colors hover:bg-gold-deep hover:text-white"
      >
        Aracımı Hesapla →
      </Link>
    </section>
  );
}
```

- [ ] **Step 2: Testi doğrula**

Run: `npm run test -- Landing`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add components/landing/ClosingCTA.tsx
git commit -m "refactor(fe): ClosingCTA'yı lacivert + altın token'a taşı"
```

---

### Task 8: ResultCard redesign (temiz 2-satır + RESMÎ TSB + kaynak + dürüstlük)

**Files:**
- Modify: `components/ResultCard.tsx`
- Modify: `components/ResultCard.test.tsx`

**Interfaces:**
- Consumes: `CalcResult` (`value_with_tramer`, `current_price`, `total_ratio`, `current_tramer`, `price_valid_from/to`, `warnings`), `formatCurrency/formatPercent/formatPriceValidity/formatMonthYear/isPriceStale` (`lib/format`).

- [ ] **Step 1: `components/ResultCard.test.tsx`'i yeni etiketlere güncelle (başarısız olacak)**

Şu iki assertion satırını değiştir:
- `expect(screen.getByText("Tramersiz kasko değeri")).toBeInTheDocument();` → `expect(screen.getByText("Tramersiz değeri")).toBeInTheDocument();`
- `expect(screen.getByText("Düşülen tramer tutarı")).toBeInTheDocument();` → `expect(screen.getByText(/Tramer etkisi/)).toBeInTheDocument();`

(Diğer assertion'lar aynı kalır: "Aracınızın tramerli değeri", `/381\.938/`, `/25,6/`, `/referans değerdir/i`, validity range, warnings.)

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- ResultCard`
Expected: FAIL ("Tramersiz değeri" bulunamaz — bileşen hâlâ eski etiketle).

- [ ] **Step 3: `components/ResultCard.tsx`'i yeniden yaz**

```tsx
import type { CalcResult } from "@/lib/api";
import {
  formatCurrency,
  formatPercent,
  formatPriceValidity,
  formatMonthYear,
  isPriceStale,
} from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResultCard({ result }: { result: CalcResult }) {
  const stale = isPriceStale(result.price_valid_to, new Date());
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Aracınızın tramerli değeri
            </p>
            <p className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
              {formatCurrency(result.value_with_tramer)}
            </p>
            <p className="text-xs text-muted-foreground">
              Tramer etkisi düşülmüş güncel değer
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-gold px-2 py-0.5 text-[11px] font-semibold text-[#21160A]">
            RESMÎ TSB
          </span>
        </div>

        <dl className="text-sm">
          <div className="flex justify-between gap-4 border-t border-border py-2">
            <dt className="text-muted-foreground">Tramersiz değeri</dt>
            <dd className="font-semibold tabular-nums">
              {formatCurrency(result.current_price)}
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-border py-2">
            <dt className="text-muted-foreground">
              Tramer etkisi ({formatPercent(result.total_ratio)})
            </dt>
            <dd className="font-semibold tabular-nums text-destructive">
              −{formatCurrency(result.current_tramer)}
            </dd>
          </div>
        </dl>

        {stale && (
          <Alert variant="destructive">
            <AlertDescription>
              Bu fiyat en güncel aya ait olmayabilir; sistemdeki en son veri{" "}
              {formatMonthYear(result.price_valid_from)} dönemine ait.
            </AlertDescription>
          </Alert>
        )}

        <div className="rounded-lg border border-border bg-muted/60 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">
            <span aria-hidden="true">⛨</span> Kaynak:{" "}
            <span className="font-semibold text-foreground">TSB Kasko Değer Listesi</span> ·{" "}
            {formatPriceValidity(result.price_valid_from, result.price_valid_to)}
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            Bu bir tahmindir; referans değerdir, kesin değer için ekspertiz yaptırın.
          </p>
        </div>

        {result.warnings && result.warnings.length > 0 && (
          <Alert>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- ResultCard`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/ResultCard.tsx components/ResultCard.test.tsx
git commit -m "feat(fe): ResultCard'ı temiz 2-satır + RESMÎ TSB rozeti + kaynak/dürüstlük düzenine çevir"
```

---

### Task 9: /hesapla sayfası restyle (hex/serif temizliği)

**Files:**
- Modify: `app/hesapla/page.tsx`
- Test: `app/hesapla/page.test.tsx` (mevcut — değişmeden geçmeli)

**Interfaces:**
- Korunması ZORUNLU: select `aria-label`'ları (`Yıl`/`Marka`/`Model`), "Hesapla" butonu, akış/URL-sync mantığı, `/381\.938/` sonucu.

- [ ] **Step 1: `app/hesapla/page.tsx`'te 3× `text-[#152b46]`→token, başlıkta `font-serif`→`font-bold`**

Değişen satırlar (mantık aynı):
- `<h1 className="font-serif text-3xl font-bold tracking-tight text-[#152b46]">` → `<h1 className="text-3xl font-bold tracking-tight text-foreground">`
- "Aracınız" satırı: `className="flex items-center gap-2 text-sm font-semibold text-[#152b46]"` → `text-[#152b46]`'i `text-foreground` yap (iki yerde: "🚗 Aracınız" ve "🛠️ Tramer kayıtları").

Alt metni guardrail'e göre netleştir (opsiyonel ama önerilir):
- `<p className="text-sm text-muted-foreground">Aracınızı seçin, varsa tramer kayıtlarınızı ekleyin.</p>` → metni `Aracınızı seçin, varsa tramer oranınızı ekleyin.` yap.

- [ ] **Step 2: Testi doğrula**

Run: `npm run test -- "hesapla/page"`
Expected: PASS (akış + sonuç + URL-sync korundu).

- [ ] **Step 3: Commit**

```bash
git add app/hesapla/page.tsx
git commit -m "refactor(fe): /hesapla başlık/etiketlerini token'a/sans'a taşı"
```

---

### Task 10: Programatik araç sayfası — title/H1 SEO + restyle

**Files:**
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx`
- Modify: `app/hesapla/[year]/[brand]/[model]/page.test.tsx`

**Interfaces:**
- Korunması ZORUNLU: `VehicleCalculator` gömülü; "Başka bir araç hesapla" linki → `/hesapla`; Product JSON-LD; Breadcrumbs; iç linkler.

- [ ] **Step 1: `app/hesapla/[year]/[brand]/[model]/page.test.tsx` — H1 assertion'ını güncelle (başarısız olacak)**

`expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("BMW 520I Güncel Piyasa Değeri");`
→
`expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("BMW 520I kaç para eder");`

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- "\[model\]/page"`
Expected: FAIL (H1 hâlâ "Güncel Piyasa Değeri").

- [ ] **Step 3: `page.tsx` — `generateMetadata` title + H1 + `text-[#152b46]`/`font-serif` temizliği**

`generateMetadata` içindeki dolu-araç dönüşünde `title`'ı değiştir:
```tsx
    title: `${year} ${v.brand.name} ${v.model.name} Kaç Para Eder? Güncel Tramerli Değeri | ${SITE_NAME}`,
```

`<header>` bloğunu değiştir:
```tsx
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          {v.year} {v.brand.name} {v.model.name} kaç para eder?
        </h1>
        <p className="text-sm text-muted-foreground">
          Güncel piyasa değeri · TSB kasko değeri ve tramer etkisi hesaba katılarak.
        </p>
      </header>
```

Alt iki bölüm başlığındaki (`Diğer model yılları` / `… Diğer modeller`) `text-[#152b46]` → `text-foreground` yap. Değer kutusundaki `font-serif text-4xl ... text-primary` → `text-4xl font-bold ... text-foreground` yap (serif kaldır). Diğer her şey (redirect, JSON-LD, linkler) aynı.

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- "\[model\]/page"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/hesapla/[year]/[brand]/[model]/page.tsx" "app/hesapla/[year]/[brand]/[model]/page.test.tsx"
git commit -m "feat(fe): programatik araç sayfası H1/title'ı 'kaç para eder' niyetine + token restyle"
```

---

### Task 11: VehicleCalculator restyle + kalan hardcoded hex temizliği

**Files:**
- Modify: `components/VehicleCalculator.tsx`
- Test: ilgili mevcut testler (değişmeden geçmeli) + grep doğrulaması

**Interfaces:**
- Korunması ZORUNLU: tüm hesaplama/akış mantığı, `aria`/rol sorguları.

- [ ] **Step 1: `components/VehicleCalculator.tsx` — 2× `text-[#152b46]`→`text-foreground`**

"🛠️ Tramer kayıtları" başlığındaki `text-[#152b46]` → `text-foreground` (mantık/yapı aynı).

- [ ] **Step 2: Kalan hardcoded marka hex'lerini bul**

Run:
```bash
grep -rn "#152b46\|#1e3a5f\|#f0e2c9\|#d8a24a\|#aab6c6\|#152b\|#23170a" app components
```
Expected: Çıktı boş **veya** yalnız bu task'ta düzeltilecek dosyalar. Çıkan her kalıntıyı token'a çevir: lacivert tonları → `text-foreground`/`text-primary`/`bg-primary`; altın → `text-gold`/`bg-gold`; koyu buton metni → `text-[#21160A]`. (Örn. `components/VehicleSelect.tsx`, `components/TramerRows.tsx`, `components/NativeSelect.tsx`, `components/SearchableSelect.tsx` içinde kalıntı varsa düzelt; çoğu zaten shadcn token'larıyla yazılı olduğundan kalıntı beklenmez.)

- [ ] **Step 3: Tüm testleri ve build'i doğrula**

Run: `npm run test`
Expected: PASS (hepsi).
Run: `npm run build`
Expected: Başarılı.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor(fe): VehicleCalculator + kalan hardcoded hex'leri token'a taşı"
```

---

### Task 12: Final doğrulama (test + build + canlı kontrol)

**Files:** (yeni dosya yok — doğrulama task'ı)

- [ ] **Step 1: Tüm test paketini çalıştır**

Run: `npm run test`
Expected: Tüm testler PASS.

- [ ] **Step 2: Lint + build**

Run: `npm run lint && npm run build`
Expected: Lint temiz; build başarılı.

- [ ] **Step 3: Canlı görsel doğrulama**

Run: `npm run dev` (veya mevcut `Makefile`/`docker-compose` ile imajı yeniden build et).
Tarayıcıda kontrol et:
- `/` → lacivert hero bandı + beyaz form kartı, güven bandı, "Neden/Rakam nereden geliyor", SSS, lacivert kapanış + koyu footer.
- `/hesapla` → araç seç → Hesapla → temiz ResultCard (RESMÎ TSB rozeti, 2 satır, kaynak + dürüstlük).
- `/hesapla/2020/bmw/520i` benzeri programatik sayfa → "… kaç para eder?" H1, değer kutusu, iç linkler.
- Mob?lde güven bandı 2 sütun; hero tek sütun.
- View-source: `<title>` "Arabam Kaç Para Eder? …"; programatik `<title>` "… Kaç Para Eder? …".

- [ ] **Step 4: (Opsiyonel) Mockup HTML'lerini temizle**

Onaylanan yön uygulandıktan sonra repo kökündeki geçici mockup'lar (`tramerli-mockup-*.html`) silinebilir; karar kullanıcıya bırakılır.

- [ ] **Step 5: Branch'i tamamla**

`superpowers:finishing-a-development-branch` ile merge/PR seçeneklerini değerlendir.

---

## Self-Review

**Spec coverage:**
- Palet tokenّ ları + IBM Plex Sans → Task 1. ✓
- SiteHeader/SiteFooter lacivert → Task 2. ✓
- Hero lacivert bant + beyaz kart → Task 3. ✓
- TrustBand (yeni) → Task 4. ✓
- WhyTramerli/Faq restyle; HowItWorks token'lı (değişmez) → Task 5. ✓ (Spec'teki "Neden Tramerli 3 kart" farklılaştırıcıları **TrustBand** taşır; gereksiz tekrar olmaması için konsolide edildi.)
- FAQ niyet-isabetli sorular → Task 6. ✓
- ClosingCTA lacivert+altın → Task 7. ✓
- ResultCard temiz düzen → Task 8. ✓
- /hesapla restyle + guardrail → Task 9. ✓
- Programatik title/H1 SEO + restyle → Task 10. ✓
- VehicleCalculator + kalan hex temizliği → Task 11. ✓
- Ana sayfa title (bedava SEO) → Task 1. ✓
- Erişilebilirlik/kontrast → bileşenlerde uygulandı (lacivert üstü beyaz; altın yalnız rozet/CTA/ikon). ✓

**Placeholder taraması:** Tüm step'lerde gerçek kod/komut var; "TBD/TODO" yok. ✓

**Tip/isim tutarlılığı:** `bg-gold`/`text-gold`/`bg-gold-deep`/`bg-navy-2` Task 1'de `@theme`'e eklenir, sonraki task'larda kullanılır. `--font-ibm-plex-sans` Task 1'de tanımlanır. `CalcResult` alan adları mevcut tiplerle aynı. ✓

**Kapsam:** Faz 1 (redesign + bedava SEO) ile sınırlı; köprü içerik / programatik veri / sonuç-zenginleştirme bilinçli olarak Faz 2-3'e bırakıldı. ✓
