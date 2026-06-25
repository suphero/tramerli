# Çekirdek Sayfalar SEO Konumlandırması — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ana sayfa ve `/hesapla`'yı başlık/H1/meta/FAQ düzeyinde "araç değerleme / araç değeri hesaplama" niyetine konumlandırmak, tramer'i farklılaştırıcı olarak işlemek.

**Architecture:** Yalnızca frontend metin/meta değişikliği. Kullanıcıya görünen string'ler (H1, eyebrow, FAQ, WebApplication JSON-LD) `Page` render'ı üzerinden Vitest ile TDD edilir; `/hesapla` metadata'sı export import edilerek test edilir; ana sayfa `metadata` export'u (Tailwind globals.css'i çektiği için jsdom'da güvenle import edilemez) production build + prerender HTML grep ile doğrulanır.

**Tech Stack:** Next.js (App Router — özelleştirilmiş sürüm, bkz. AGENTS.md), React, TypeScript, Vitest + React Testing Library, Tailwind.

## Global Constraints

- Marka **Tramerli**, domain **tramerli.com** — değişmez (sadece konumlandırma).
- Yalnızca `tramerli-frontend`; **backend dosyalarına dokunma**.
- **Yeni Next.js API'si yok** — sadece mevcut, çalışan `metadata` export'larındaki ve JSX'teki string literal'ları düzenle. Bu yüzden AGENTS.md'nin "önce node_modules/next/dist/docs/ oku" derin-okuması tetiklenmez. Yapısal bir metadata değişikliği gerekirse önce o dokümanı oku.
- Türkçe metinler **birebir** bu plandaki "Sonra" değerleriyle aynı yazılır (kopyala-yapıştır; tek karakter sapma yok — testler ve SEO buna bağlı).
- `main` yerine **`seo-cekirdek-sayfalar`** branch'inde çalış. Her commit'te **yalnızca ilgili dosyaları** `git add <path>` ile ekle — asla `git add -A` (repo'da ilgisiz untracked dosyalar var).
- Her commit mesajı şu satırla biter: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`
- Cannibalization kuralı: ana sayfa **"araç değerleme"**, `/hesapla` **"araç değeri hesaplama"** terimini hedefler — başlıkları birbirine yaklaştırma.

---

## Setup (Task 1'in ilk adımına gömülü)

`main` üzerindeyiz; izole branch aç ve planlama dokümanlarını versiyona al.

```bash
git checkout -b seo-cekirdek-sayfalar
git add docs/superpowers/specs/2026-06-25-cekirdek-sayfalar-seo-design.md docs/superpowers/plans/2026-06-25-cekirdek-sayfalar-seo.md
git commit -m "docs: cekirdek sayfalar SEO spec + plan

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 1: Hero metni — H1 "kaç para eder", eyebrow, intro

**Files:**
- Modify: `components/landing/Hero.tsx`
- Test: `app/page.test.tsx:8`

**Interfaces:**
- Consumes: yok (yaprak bileşen).
- Produces: H1'in erişilebilir adı `"Aracınız bugün kaç para eder?"`; eyebrow metni `"Ücretsiz Araç Değerleme · Resmî TSB değerleriyle"` içerir. (Task 2 ve 3 aynı `app/page.test.tsx` dosyasına assertion ekler.)

- [ ] **Step 0: Branch + planlama commit'i** (yukarıdaki Setup bloğunu çalıştır)

- [ ] **Step 1: Mevcut testi yeni H1'e göre güncelle (kırmızıya çevir)**

`app/page.test.tsx` içinde mevcut satırı değiştir:

```tsx
// ÖNCE (satır 8):
//   expect(screen.getByRole("heading", { name: /ne eder/i })).toBeInTheDocument();
// SONRA:
expect(screen.getByRole("heading", { name: /kaç para eder/i })).toBeInTheDocument();
expect(screen.getByText(/Ücretsiz Araç Değerleme/i)).toBeInTheDocument();
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu doğrula**

Run: `npm test -- app/page.test.tsx`
Expected: FAIL — heading `/kaç para eder/i` bulunamaz (bileşen hâlâ "ne eder" diyor).

- [ ] **Step 3: Hero.tsx'i güncelle**

`components/landing/Hero.tsx` içinde üç değişiklik:

Eyebrow `<span>` içeriği:
```tsx
// ÖNCE: Resmî TSB kasko değerleriyle
// SONRA:
Ücretsiz Araç Değerleme · Resmî TSB değerleriyle
```

H1 içeriği:
```tsx
// ÖNCE:
//   Aracınız bugün
//   <br />
//   ne eder?
// SONRA:
        Aracınız bugün
        <br />
        kaç para eder?
```

Intro `<p>` içeriği:
```tsx
// ÖNCE: Tramer kaydı değerini düşürdü mü, ne kadar? Aracınızı seçin, hasar
//       geçmişinizi girin; güncel değerini saniyeler içinde gösterelim.
// SONRA:
        Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin,
        hasar geçmişinizi girin; resmî TSB değerine dayalı güncel piyasa
        değerini saniyeler içinde gösterelim.
```

- [ ] **Step 4: Testi çalıştır, geçtiğini doğrula**

Run: `npm test -- app/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/landing/Hero.tsx app/page.test.tsx
git commit -m "feat(seo): hero H1 'kaç para eder' + araç değerleme eyebrow

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: FAQ — iki değerleme-niyetli soru

**Files:**
- Modify: `lib/faq.ts` (mevcut `FAQ` dizisinin sonuna ekleme)
- Test: `app/page.test.tsx`

**Interfaces:**
- Consumes: `FAQ` dizisi hem görünür `Faq` bölümünde (`<details>/<summary>`, kapalıyken bile DOM'da) hem de ana sayfa `faqJsonLd`'sinde render edilir — diziye eklemek iki yüzeyi de kapsar.
- Produces: ana sayfada `"Araç değerleme nasıl yapılır?"` ve `"Arabamın güncel piyasa değerini nasıl öğrenirim?"` görünür metinleri.

- [ ] **Step 1: Failing test ekle**

`app/page.test.tsx` içine `describe` bloğuna yeni bir `it` ekle:

```tsx
it("includes valuation-intent FAQ questions", () => {
  render(<Page />);
  expect(screen.getByText("Araç değerleme nasıl yapılır?")).toBeInTheDocument();
  expect(
    screen.getByText("Arabamın güncel piyasa değerini nasıl öğrenirim?")
  ).toBeInTheDocument();
});
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu doğrula**

Run: `npm test -- app/page.test.tsx`
Expected: FAIL — bu sorular henüz yok.

- [ ] **Step 3: `lib/faq.ts` dizisinin sonuna iki madde ekle**

`FAQ` dizisindeki son maddeden ("Çıkan rakam kesin satış fiyatı mı?") sonra, kapanış `];`'den önce:

```ts
  {
    question: "Araç değerleme nasıl yapılır?",
    answer:
      "Aracınızın marka, model ve yılını seçip varsa tramer kaydınızı " +
      "girersiniz. Tramerli, Türkiye Sigorta Birliği'nin (TSB) resmî kasko " +
      "listesindeki güncel değeri temel alır; tramer etkisini oranlayıp düşer " +
      "ve aracınızın güncel piyasa değerini gösterir.",
  },
  {
    question: "Arabamın güncel piyasa değerini nasıl öğrenirim?",
    answer:
      "Aracınızı seçin, tramer geçmişinizi ekleyin; saniyeler içinde resmî " +
      "referans değere dayalı güncel rakamı ücretsiz görün. Sonuç bir referans " +
      "değerdir; kilometre, aracın durumu ve pazarlık fiyatı etkiler.",
  },
```

- [ ] **Step 4: Testi çalıştır, geçtiğini doğrula**

Run: `npm test -- app/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/faq.ts app/page.test.tsx
git commit -m "feat(seo): FAQ'a araç değerleme / piyasa değeri soruları

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Ana sayfa WebApplication JSON-LD — alternateName + description

**Files:**
- Modify: `app/page.tsx` (`webAppJsonLd` sabiti)
- Test: `app/page.test.tsx`

**Interfaces:**
- Consumes: `webAppJsonLd`, `<JsonLd data={...}/>` ile `<script type="application/ld+json">` olarak render edilir (içerik `JSON.stringify` çıktısı).
- Produces: JSON-LD `"alternateName":"Araç Değerleme"` ve description'da `"güncel piyasa değerini"` içerir.

- [ ] **Step 1: Failing test ekle**

`app/page.test.tsx` içine yeni bir `it`:

```tsx
it("exposes Araç Değerleme in the WebApplication JSON-LD", () => {
  const { container } = render(<Page />);
  const ld = Array.from(
    container.querySelectorAll('script[type="application/ld+json"]')
  )
    .map((s) => s.innerHTML)
    .join("");
  expect(ld).toContain('"alternateName":"Araç Değerleme"');
  expect(ld).toContain("güncel piyasa değerini");
});
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu doğrula**

Run: `npm test -- app/page.test.tsx`
Expected: FAIL — `alternateName` yok.

- [ ] **Step 3: `app/page.tsx` `webAppJsonLd`'yi güncelle**

```tsx
const webAppJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  alternateName: "Araç Değerleme",
  url: SITE_URL,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  inLanguage: "tr-TR",
  offers: { "@type": "Offer", price: "0", priceCurrency: "TRY" },
  description:
    "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
};
```

- [ ] **Step 4: Testi çalıştır, geçtiğini doğrula**

Run: `npm test -- app/page.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx app/page.test.tsx
git commit -m "feat(seo): WebApplication JSON-LD alternateName + piyasa değeri açıklaması

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Ana sayfa metadata — title / description / OG / WebSite JSON-LD

**Files:**
- Modify: `app/layout.tsx` (`metadata` ve `siteJsonLd`)

**Interfaces:**
- Consumes: yok.
- Produces: ana sayfa `<title>` = `Tramer Etkili Araç Değerleme — Güncel Araç Değeri | Tramerli`.

> **Neden vitest yok:** `app/layout.tsx`, `./globals.css`'i (Tailwind/PostCSS) ve sunucu bileşenlerini import eder; jsdom test ortamında bu modülü import etmek güvenilir değil. Üstelik Next `metadata` export'u bileşen render'ında çalışmaz — yalnızca build'de `<head>`'e işlenir. Bu yüzden doğrulama production build + prerender HTML grep ile yapılır.

- [ ] **Step 1: `app/layout.tsx` `metadata`'yı güncelle**

```tsx
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Tramer Etkili Araç Değerleme — Güncel Araç Değeri | Tramerli",
  description:
    "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Tramer Etkili Araç Değerleme — Güncel Araç Değeri | Tramerli",
    description:
      "Tramer kaydınızı girin, aracınızın güncel piyasa değerini saniyeler içinde görün. Ücretsiz araç değerleme.",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "tr_TR",
    type: "website",
  },
};
```

- [ ] **Step 2: `app/layout.tsx` `siteJsonLd` içindeki WebSite `description`'ını güncelle**

`@graph` içindeki `"@type": "WebSite"` nesnesinin `description` alanı:

```tsx
      description:
        "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
```

- [ ] **Step 3: Build al ve prerender HTML'de doğrula**

Run:
```bash
npm run build
find .next/server/app -name 'index.html' -maxdepth 2
grep -o '<title>[^<]*</title>' "$(find .next/server/app -name 'index.html' | head -1)"
grep -o '<meta name="description" content="[^"]*"' "$(find .next/server/app -name 'index.html' | head -1)"
```
Expected:
- Build başarılı (hata yok).
- `<title>Tramer Etkili Araç Değerleme — Güncel Araç Değeri | Tramerli</title>`
- description meta'sı `güncel piyasa değerini ücretsiz öğrenin` içeriyor.

> Fallback (index.html prerender edilmediyse / dinamikse): `npm start` ile sun, sonra `curl -s http://localhost:3000/ | grep -o '<title>[^<]*</title>'`.

- [ ] **Step 4: Commit**

```bash
git add app/layout.tsx
git commit -m "feat(seo): ana sayfa title/description/OG + WebSite JSON-LD değerleme odaklı

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: `/hesapla` metadata — title + description

**Files:**
- Modify: `app/hesapla/layout.tsx` (`metadata`)
- Test: `app/hesapla/metadata.test.ts` (yeni)

**Interfaces:**
- Consumes: yok.
- Produces: `/hesapla` `<title>` = `Araç Değeri Hesaplama — Tramer Etkili Güncel Değer | Tramerli`.

> `app/hesapla/layout.tsx` yalnızca `type { Metadata }` (tip, derlemede silinir) import eder — CSS/client bileşen yok. Bu yüzden `metadata` export'u vitest'te güvenle import edilip test edilebilir.

- [ ] **Step 1: Failing test yaz**

`app/hesapla/metadata.test.ts` (yeni dosya):

```ts
import { describe, it, expect } from "vitest";
import { metadata } from "@/app/hesapla/layout";

describe("/hesapla metadata", () => {
  it("targets araç değeri hesaplama with tramer qualifier", () => {
    expect(metadata.title).toBe(
      "Araç Değeri Hesaplama — Tramer Etkili Güncel Değer | Tramerli"
    );
    expect(String(metadata.description)).toContain("güncel piyasa değerini");
  });
});
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu doğrula**

Run: `npm test -- app/hesapla/metadata.test.ts`
Expected: FAIL — title hâlâ "Araç Değeri Hesapla — ... Kasko Değeri ...".

- [ ] **Step 3: `app/hesapla/layout.tsx` `metadata`'yı güncelle**

```tsx
export const metadata: Metadata = {
  title: "Araç Değeri Hesaplama — Tramer Etkili Güncel Değer | Tramerli",
  description:
    "Aracınızı seçin, tramer kayıtlarınızı girin; resmî TSB kasko değerinden tramer etkisi düşülmüş güncel piyasa değerini ücretsiz hesaplayın. Kayıt yok.",
  alternates: {
    canonical: "/hesapla",
  },
};
```

- [ ] **Step 4: Testi çalıştır, geçtiğini doğrula**

Run: `npm test -- app/hesapla/metadata.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/hesapla/layout.tsx app/hesapla/metadata.test.ts
git commit -m "feat(seo): /hesapla title 'Araç Değeri Hesaplama' + piyasa değeri açıklaması

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Tam doğrulama kapısı

**Files:** yok (yalnızca doğrulama).

- [ ] **Step 1: Tüm testler**

Run: `npm test`
Expected: tüm dosyalar PASS (page.test.tsx, hesapla/page.test.tsx, hesapla/metadata.test.ts).

- [ ] **Step 2: Production build**

Run: `npm run build`
Expected: hatasız tamamlanır.

- [ ] **Step 3: Prerender SERP-string kontrolü**

Run:
```bash
H="$(find .next/server/app -name 'index.html' | head -1)"
grep -o '<title>[^<]*</title>' "$H"
grep -o '"alternateName":"Araç Değerleme"' "$H" || echo "(JSON-LD inline RSC'de olabilir; manuel kontrol et)"
HH="$(find .next/server/app -name 'hesapla.html' | head -1)"
[ -n "$HH" ] && grep -o '<title>[^<]*</title>' "$HH"
```
Expected:
- Ana sayfa title: `Tramer Etkili Araç Değerleme — Güncel Araç Değeri | Tramerli`
- `/hesapla` title: `Araç Değeri Hesaplama — Tramer Etkili Güncel Değer | Tramerli`

- [ ] **Step 4: Manuel checklist (gözle)**
  - Ana sayfa H1: "Aracınız bugün kaç para eder?"
  - Eyebrow: "Ücretsiz Araç Değerleme · Resmî TSB değerleriyle"
  - FAQ'ta iki yeni değerleme sorusu görünür.
  - Cannibalization: ana sayfa "araç değerleme", /hesapla "araç değeri hesaplama" — ayrı.

---

## Self-Review (yazarın kontrolü)

**Spec coverage:**
- A) Ana sayfa metadata → Task 4 ✓
- B) Hero (eyebrow/H1/intro) → Task 1 ✓
- C) WebApplication JSON-LD (description + alternateName) → Task 3 ✓
- D) /hesapla metadata → Task 5 ✓
- E) FAQ iki soru → Task 2 ✓
- Doğrulama (build + test) → Task 6 ✓

**Placeholder scan:** Tüm adımlarda somut kod/komut var; TBD/TODO yok.

**Type/string consistency:** `description` string'i Task 3 (webAppJsonLd), Task 4 (metadata + WebSite JSON-LD) arasında birebir aynı. `"güncel piyasa değerini"` alt-dizisi Task 3/4/5 testlerinde ortak ve her üç hedef metinde de mevcut. Title string'leri Task 4 (ana) ve Task 5 (/hesapla) farklı ve cannibalization kuralına uygun.
