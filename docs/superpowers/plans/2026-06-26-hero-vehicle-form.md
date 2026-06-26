# Hero Araç Seçim Formu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hero'yu iki sütunlu yapıp sağ tarafa bir araç seçim formu eklemek; form araç-özel sayfaya yönlendirir, araç-özel sayfaya da `/hesapla`'ya giden "başka araç" linki eklenir.

**Architecture:** Tek bir client form bileşeni (`VehicleQuickForm`) yazılır; mevcut `VehicleSelect`'i (yıl→marka→model kademeli, slug üretir) + bir "Hesapla" butonuyla sarar ve `router.push("/hesapla/{yıl}/{markaSlug}/{modelSlug}")` ile araç-özel sayfaya gider. `Hero` server bileşeni iki sütuna ayrılır; sağ sütunda bu form bir kart içinde gösterilir. Araç-özel sayfaya basit bir link eklenir (yeni client bileşeni yok). Genel `/hesapla` sayfasına dokunulmaz.

**Tech Stack:** Next.js 16.2.9 (App Router, değiştirilmiş sürüm), React 19, TypeScript, Tailwind CSS 4, shadcn UI bileşenleri (`Button`, `Card`), Vitest + @testing-library/react (jsdom).

## Global Constraints

- **Next sürümü değiştirilmiştir.** API kullanmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuzu oku (bkz. `AGENTS.md`). Doğrulandı: `useRouter` `next/navigation`'dan import edilir; `router.push(href)` istemci tarafı navigasyon yapar.
- **Named export** kullan (`export function X()`), mevcut bileşen kalıbına uy.
- **Türkçe arayüz metni** kullan.
- Yeni client bileşenleri `"use client"` ile başlar.
- Testler: Vitest globals açık, jsdom; istemci bileşenlerinde `@/lib/api`, `@/lib/catalog` ve `next/navigation` **mock'lanır** (mevcut `VehicleSelect.test.tsx` kalıbı).
- **Genel `/hesapla` sayfası ([app/hesapla/page.tsx](../../../app/hesapla/page.tsx)) değiştirilmez.**
- Sabit metinler (birebir):
  - Hero notu: `Tramer kaydınızı açılan sayfada ekleyebilirsiniz.`
  - Araç-özel sayfa linki metni: `Başka bir araç hesapla` (href: `/hesapla`).
  - Buton metni: `Hesapla` (navigasyon sırasında `Hesaplanıyor…`).
  - Eksik seçim ipucu: `Önce aracınızı seçin`.

---

### Task 1: `VehicleQuickForm` bileşeni

Hero'da (ve yalnızca orada) kullanılacak, kendi içinde araç seçimini tutan ve "Hesapla" ile araç-özel sayfaya yönlendiren client bileşeni.

**Files:**
- Create: `components/VehicleQuickForm.tsx`
- Test: `components/VehicleQuickForm.test.tsx`

**Interfaces:**
- Consumes: `VehicleSelect` ve `type VehicleSelection` from [components/VehicleSelect.tsx](../../../components/VehicleSelect.tsx) — `VehicleSelect` prop'u `onChange: (sel: VehicleSelection) => void`; `VehicleSelection` alanları: `year: number|null`, `brandSlug: string|null`, `modelSlug: string|null` (+ `brandCode`, `modelCode`, `brandName`, `modelName`). `Button` from [components/ui/button.tsx](../../../components/ui/button.tsx). `useRouter` from `next/navigation`.
- Produces: `export function VehicleQuickForm()` (prop almaz) from `@/components/VehicleQuickForm`. Task 2 bunu tüketir.

- [ ] **Step 1: Write the failing test**

`components/VehicleQuickForm.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { VehicleQuickForm } from "@/components/VehicleQuickForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("@/lib/api", () => ({
  getYears: vi.fn(async () => [2012, 2011]),
}));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => [{ code: 3, name: "ALFA", slug: "alfa" }]),
  getCatalogModels: vi.fn(async () => [{ code: 210, name: "147", slug: "147" }]),
}));

describe("VehicleQuickForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("disables Hesapla and shows a hint until a full vehicle is selected", () => {
    render(<VehicleQuickForm />);
    expect(screen.getByRole("button", { name: "Hesapla" })).toBeDisabled();
    expect(screen.getByText("Önce aracınızı seçin")).toBeInTheDocument();
  });

  it("navigates to the vehicle page when Hesapla is clicked", async () => {
    render(<VehicleQuickForm />);

    await waitFor(() => screen.getByRole("option", { name: "2012" }));
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2012" } });

    fireEvent.click(screen.getByRole("combobox", { name: "Marka" }));
    fireEvent.click(await screen.findByRole("option", { name: "ALFA" }));

    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "147" }));

    const btn = screen.getByRole("button", { name: "Hesapla" });
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);

    expect(push).toHaveBeenCalledWith("/hesapla/2012/alfa/147");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- VehicleQuickForm`
Expected: FAIL — `Failed to resolve import "@/components/VehicleQuickForm"` (dosya yok).

- [ ] **Step 3: Write minimal implementation**

`components/VehicleQuickForm.tsx`:

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { VehicleSelect, type VehicleSelection } from "@/components/VehicleSelect";
import { Button } from "@/components/ui/button";

const EMPTY: VehicleSelection = {
  brandCode: null,
  modelCode: null,
  year: null,
  brandSlug: null,
  modelSlug: null,
  brandName: null,
  modelName: null,
};

export function VehicleQuickForm() {
  const router = useRouter();
  const [sel, setSel] = useState<VehicleSelection>(EMPTY);
  const [pending, setPending] = useState(false);

  const ready =
    sel.year !== null && sel.brandSlug !== null && sel.modelSlug !== null;

  function onCalculate() {
    if (!ready) return;
    setPending(true);
    router.push(`/hesapla/${sel.year}/${sel.brandSlug}/${sel.modelSlug}`);
  }

  return (
    <div className="space-y-3">
      <VehicleSelect onChange={setSel} />
      <Button
        onClick={onCalculate}
        disabled={!ready || pending}
        className="h-12 w-full text-base shadow-[0_6px_16px_rgba(30,58,95,0.18)]"
      >
        {pending ? "Hesaplanıyor…" : "Hesapla"}
      </Button>
      {!ready && (
        <p className="text-center text-xs text-muted-foreground">
          Önce aracınızı seçin
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- VehicleQuickForm`
Expected: PASS (2 test).

- [ ] **Step 5: Commit**

```bash
git add components/VehicleQuickForm.tsx components/VehicleQuickForm.test.tsx
git commit -m "feat(fe): araç-özel sayfaya yönlendiren VehicleQuickForm bileşeni"
```

---

### Task 2: `Hero` iki sütunlu yerleşim + form

Hero'yu iki sütuna ayır; sağ sütunda `VehicleQuickForm`'u kart içinde göster, altına tramer notu ekle. Mevcut "Ücretsiz Hesapla →" linkini kaldır. Etkilenen testleri güncelle.

**Files:**
- Modify: `components/landing/Hero.tsx` (tamamı yeniden yazılır)
- Modify: `components/landing/Landing.test.tsx` (Hero testi + mock'lar)
- Modify: `app/page.test.tsx` (mock'lar — Hero artık `VehicleSelect`/`useRouter` çağıran bir ada içeriyor)

**Interfaces:**
- Consumes: `VehicleQuickForm` from `@/components/VehicleQuickForm` (Task 1); `Card`, `CardContent` from [components/ui/card.tsx](../../../components/ui/card.tsx).
- Produces: `export function Hero()` (prop almaz, değişmeden) from `@/components/landing/Hero`.

- [ ] **Step 1: Write the failing tests (Landing.test.tsx)**

`components/landing/Landing.test.tsx` dosyasının tamamını şununla değiştir:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { ClosingCTA } from "@/components/landing/ClosingCTA";

// Hero artık VehicleQuickForm -> VehicleSelect içeriyor; bu da
// useRouter + katalog/API çağırıyor. Hepsini mock'la.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ getYears: vi.fn(async () => []) }));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => []),
  getCatalogModels: vi.fn(async () => []),
}));

describe("Landing sections", () => {
  it("Hero shows the headline, the vehicle form, and the tramer note", () => {
    render(<Hero />);
    expect(screen.getByRole("heading", { name: /kaç para eder/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hesapla" })).toBeInTheDocument();
    expect(screen.getByText(/açılan sayfada ekleyebilirsiniz/i)).toBeInTheDocument();
    // Eski metin-link CTA kaldırıldı.
    expect(screen.queryByRole("link", { name: /ücretsiz hesapla/i })).toBeNull();
  });
  it("HowItWorks lists the three steps", () => {
    render(<HowItWorks />);
    expect(screen.getByText(/Aracınızı seçin/i)).toBeInTheDocument();
    expect(screen.getByText(/Tramerinizi girin/i)).toBeInTheDocument();
    expect(screen.getByText(/Değerini görün/i)).toBeInTheDocument();
  });
  it("WhyTramerli explains the source and the reference disclaimer", () => {
    render(<WhyTramerli />);
    expect(screen.getByText(/TSB/)).toBeInTheDocument();
    expect(screen.getByText(/referans değerdir/i)).toBeInTheDocument();
  });
  it("ClosingCTA links to /hesapla", () => {
    render(<ClosingCTA />);
    expect(screen.getByRole("link", { name: /aracımı hesapla/i })).toHaveAttribute("href", "/hesapla");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- Landing`
Expected: FAIL — Hero henüz eski (link var, "Hesapla" butonu/not yok): `Unable to find role="button" name "Hesapla"`.

- [ ] **Step 3: Rewrite `Hero.tsx`**

`components/landing/Hero.tsx` dosyasının tamamını şununla değiştir:

```tsx
import { VehicleQuickForm } from "@/components/VehicleQuickForm";
import { Card, CardContent } from "@/components/ui/card";

export function Hero() {
  return (
    <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="text-center lg:text-left">
        <span className="mb-5 inline-flex flex-wrap items-center justify-center gap-2 lg:justify-start">
          <span className="rounded-full border border-[#f0e2c9] bg-accent px-3 py-1.5 text-xs uppercase tracking-wide text-accent-foreground">
            Ücretsiz Araç Değerleme
          </span>
          <span className="rounded-full border border-[#f0e2c9] bg-accent px-3 py-1.5 text-xs uppercase tracking-wide text-accent-foreground">
            Resmî TSB değerleriyle
          </span>
        </span>
        <h1 className="font-serif text-5xl font-semibold leading-tight tracking-tight text-[#152b46]">
          Aracınız bugün
          <br />
          kaç para eder?
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-muted-foreground lg:mx-0">
          Tramer kaydı aracınızın değerini ne kadar düşürdü? Aracınızı seçin,
          hasar geçmişinizi girin; resmî TSB değerine dayalı güncel piyasa
          değerini saniyeler içinde gösterelim.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">30 saniyede · kayıt yok</p>
      </div>

      <Card className="mx-auto w-full max-w-md">
        <CardContent className="space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#152b46]">
            <span aria-hidden="true">🚗</span> Aracınız
          </div>
          <VehicleQuickForm />
          <p className="text-center text-xs text-muted-foreground">
            Tramer kaydınızı açılan sayfada ekleyebilirsiniz.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
```

- [ ] **Step 4: Update `app/page.test.tsx` mock'ları**

`app/page.test.tsx` dosyasının başını (import satırı + mock'lar) güncelle. İlk satırı şu şekilde değiştir:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "@/app/page";

// Hero artık VehicleQuickForm -> VehicleSelect içerdiği için Page render'ı
// useRouter + katalog/API'yi tetikler. Mock'la.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ getYears: vi.fn(async () => []) }));
vi.mock("@/lib/catalog", () => ({
  getCatalogBrands: vi.fn(async () => []),
  getCatalogModels: vi.fn(async () => []),
}));
```

Dosyanın geri kalanı (3 `it` bloğu) aynı kalır. Not: "renders the hero and a CTA to /hesapla" testindeki `/hesapla` linki artık ClosingCTA'dan ("Aracımı hesapla") gelir; hero link'i kalktığı için assertion yine geçer.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- Landing "app/page"`
Expected: PASS (Landing 4 test + page 3 test). (`"app/page"` yalnızca `app/page.test.tsx`'i hedefler; `app/hesapla/...` dosyalarını değil.)

- [ ] **Step 6: Commit**

```bash
git add components/landing/Hero.tsx components/landing/Landing.test.tsx app/page.test.tsx
git commit -m "feat(fe): hero'yu iki sütun yapıp araç seçim formu ve tramer notu ekle"
```

---

### Task 3: Araç-özel sayfaya "Başka bir araç hesapla" linki

Araç-özel sayfada fiyat kartının altına `/hesapla`'ya giden basit bir link ekle. Yeni client bileşeni yok; sayfa server-render kalır.

**Files:**
- Modify: `app/hesapla/[year]/[brand]/[model]/page.tsx` (fiyat `<section>`'ından sonra link)
- Modify: `app/hesapla/[year]/[brand]/[model]/page.test.tsx` (link assertion)

**Interfaces:**
- Consumes: `Link` from `next/link` (bu dosyada zaten import edili).
- Produces: Görsel/davranışsal — `/hesapla`'ya giden, erişilebilir adı "Başka bir araç hesapla" olan bir link.

- [ ] **Step 1: Write the failing test**

`app/hesapla/[year]/[brand]/[model]/page.test.tsx` dosyasına, mevcut `it(...)` bloğunun altına şu testi ekle:

```tsx
it("offers a link to calculate another vehicle", async () => {
  const ui = await Page({ params: Promise.resolve({ year: "2020", brand: "bmw", model: "520i" }) });
  render(ui);
  expect(
    screen.getByRole("link", { name: /başka bir araç hesapla/i })
  ).toHaveAttribute("href", "/hesapla");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- "[model]"`
Expected: FAIL — `Unable to find role="link" name "/başka bir araç hesapla/i"` (link henüz yok). (Vitest pozisyonel filtre dosya yolunda alt-dize arar; `[model]` literal olarak `app/hesapla/[year]/[brand]/[model]/page.test.tsx` yolunda geçer.)

- [ ] **Step 3: Add the link to the page**

[app/hesapla/[year]/[brand]/[model]/page.tsx](../../../app/hesapla/[year]/[brand]/[model]/page.tsx) içinde fiyat bölümünün kapanışından (`</section>`, ~satır 103) hemen sonra, `<VehicleCalculator ... />` satırından önce şunu ekle:

```tsx
      <Link
        href="/hesapla"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        Başka bir araç hesapla →
      </Link>
```

(Bu dosyada `Link` zaten `next/link`'ten import edili — yeni import gerekmez.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- "[model]"`
Expected: PASS (2 test: mevcut + yeni).

- [ ] **Step 5: Commit**

```bash
git add "app/hesapla/[year]/[brand]/[model]/page.tsx" "app/hesapla/[year]/[brand]/[model]/page.test.tsx"
git commit -m "feat(fe): araç-özel sayfaya '/hesapla'ya giden başka araç linki ekle"
```

---

### Task 4: Tam doğrulama

Tüm test paketini ve lint'i çalıştırıp regresyon olmadığını doğrula.

**Files:** (yok — yalnızca doğrulama)

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: PASS — tüm dosyalar yeşil (yeni VehicleQuickForm testleri dahil).

- [ ] **Step 2: Run lint**

Run: `npm run lint`
Expected: Hata yok (yeni bileşende kullanılmayan import / değişken yok).

- [ ] **Step 3: (Önerilir) Görsel kontrol**

Run: `npm run dev` → tarayıcıda `/` aç. Doğrula: masaüstünde iki sütun (solda metin, sağda form kartı), mobilde önce başlık sonra form; tam araç seçilince "Hesapla" aktifleşir ve araç-özel sayfaya gider; form altında tramer notu görünür; araç-özel sayfada "Başka bir araç hesapla" linki `/hesapla`'ya gider.

---

## Self-Review

**1. Spec coverage:**
- Hero iki sütun + sağda form → Task 2. ✓
- Mobilde önce başlık sonra form → Task 2 (`lg:grid-cols-...`, varsayılan tek sütun = başlık bloğu önce). ✓
- Form yalnızca araç seçimi (yıl/marka/model) + Hesapla; üçü seçilince aktif → Task 1. ✓
- Hesapla → araç-özel sayfaya yönlendirir → Task 1 (`router.push`). ✓
- Eski "Ücretsiz Hesapla →" linki kaldırılır → Task 2. ✓
- Hero formunun altında tramer notu → Task 2 (not Hero'da, form bileşeninde değil). ✓
- Araç-özel sayfada "Başka bir araç hesapla" → `/hesapla` linki (inline panel değil) → Task 3. ✓
- Genel `/hesapla` dokunulmaz → hiçbir task değiştirmiyor. ✓
- Test etkisi (Landing, page, araç-özel) → Task 2 & 3. ✓

**2. Placeholder scan:** Placeholder/TODO yok; her kod adımı tam kod içeriyor. ✓

**3. Type consistency:** `VehicleSelection` alanları (`year`, `brandSlug`, `modelSlug`) Task 1'de `VehicleSelect`'in ürettiğiyle birebir; `VehicleQuickForm` prop almaz ve Task 2'de prop'suz kullanılır; URL `/hesapla/{year}/{brandSlug}/{modelSlug}` testteki `/hesapla/2012/alfa/147` ile tutarlı. ✓
