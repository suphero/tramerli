# Köprü/Bilgi İçerik Rehberi (Faz 2-A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SEO için `/rehber` hub + `/rehber/[slug]` statik bilgi/köprü içerik sayfaları (5 rehber) eklemek; her sayfa kullanıcıyı hesaplama aracına yönlendirir.

**Architecture:** İçerik `lib/guides.ts`'te veri olarak durur (lib/faq.ts deseni). Sunum iki küçük bileşene (`GuideCtaCard`, `GuideArticle`) ayrılır. `app/rehber/page.tsx` hub'ı, `app/rehber/[slug]/page.tsx` ise SSG ile her rehberi üretir (Article + FAQPage JSON-LD, Breadcrumbs). Backend YOK; tamamen statik.

**Tech Stack:** Next.js 16 (App Router, SSG `generateStaticParams`), React 19, Tailwind v4 + shadcn (kurumsal token'lar), Vitest + Testing Library.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-06-26-rehber-icerik-design.md`.
- **Bağımlılık:** Bu iş kurumsal redesign'ın token/bileşenlerini kullanır (`bg-primary`, `text-foreground`, `bg-gold`, `text-muted-foreground`, IBM Plex Sans). Branch sıralaması writing-plans/execution sonrası kararlaştırılır (PR #5 merge sonrası main'den VEYA `feat/kurumsal-redesign` üstünden).
- URL: `/rehber` ve `/rehber/[slug]`. Slug listesi tek kaynak: `GUIDE_SLUGS` (`lib/guides.ts`).
- **Konumlandırma guardrail:** `tramer-sorgulama` sayfası gerçek sorgulama yapmaz — kanalları anlatıp araca yönlendirir. Hiçbir sayfa hukuki "değer kaybı tazminatı" vaadi vermez.
- Tek font IBM Plex Sans; serif/mono yok. Tek H1/sayfa.
- Her sayfa CTA'sı `/hesapla`'ya gider. JSON-LD: Article + FAQPage (+ Breadcrumbs bileşeni BreadcrumbList'i kendi üretir).
- Commit mesajlarının sonuna: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- Her task sonunda `npm run test` yeşil; sayfa/komponent task'larında gerektiğinde `npm run build`.

---

### Task 1: `lib/guides.ts` — tipler + 5 rehber içeriği + invariant testleri

**Files:**
- Create: `lib/guides.ts`
- Create: `lib/guides.test.ts`

**Interfaces:**
- Produces: `type Guide`, `GUIDES: Guide[]`, `GUIDE_SLUGS: string[]`, `getGuide(slug: string): Guide | undefined`. Sonraki tüm task'lar bunları tüketir.

- [ ] **Step 1: Başarısız invariant testini yaz — `lib/guides.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { GUIDES, GUIDE_SLUGS, getGuide } from "@/lib/guides";

describe("guides", () => {
  it("has 5 guides with unique, non-empty slugs", () => {
    expect(GUIDES.length).toBe(5);
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(5);
    slugs.forEach((s) => expect(s).toMatch(/^[a-z0-9-]+$/));
    expect(GUIDE_SLUGS).toEqual(slugs);
  });

  it("every guide has required, populated fields", () => {
    for (const g of GUIDES) {
      expect(g.title.length).toBeGreaterThan(10);
      expect(g.h1.length).toBeGreaterThan(5);
      expect(g.description.length).toBeGreaterThan(20);
      expect(g.intro.length).toBeGreaterThan(20);
      expect(g.sections.length).toBeGreaterThanOrEqual(1);
      g.sections.forEach((s) => expect(s.body.length).toBeGreaterThanOrEqual(1));
      expect(g.faq.length).toBeGreaterThanOrEqual(2);
      expect(g.cta.lead.length).toBeGreaterThan(10);
      expect(g.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("related slugs point to real guides (no broken internal links)", () => {
    for (const g of GUIDES) {
      for (const slug of g.related) {
        expect(getGuide(slug), `${g.slug} -> ${slug}`).toBeDefined();
        expect(slug).not.toBe(g.slug); // kendine link yok
      }
    }
  });

  it("getGuide returns undefined for unknown slug", () => {
    expect(getGuide("yok-boyle-bir-sey")).toBeUndefined();
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- guides`
Expected: FAIL ("Cannot find module '@/lib/guides'").

- [ ] **Step 3: `lib/guides.ts`'i yaz (tipler + helpers + 5 rehber)**

```ts
export type GuideSection = { heading?: string; body: string[] };
export type GuideFaqItem = { question: string; answer: string };
export type Guide = {
  slug: string;
  title: string;
  h1: string;
  description: string;
  intro: string;
  sections: GuideSection[];
  faq: GuideFaqItem[];
  cta: { lead: string };
  related: string[];
  updated: string;
};

export const GUIDES: Guide[] = [
  {
    slug: "tramer-nedir",
    title: "Tramer Nedir? Tramer Kaydı Ne Demek? | Tramerli",
    h1: "Tramer nedir? Tramer kaydı ne demek?",
    description:
      "Tramer kaydı nedir, neyi gösterir, aracın değerini neden etkiler? Kısaca açıklıyoruz; aracınızın tramerli güncel değerini ücretsiz hesaplayın.",
    intro:
      "Tramer, bir aracın sigortaya yansımış hasar geçmişinin kaydıdır. Halk arasında 'tramer' denir; kayıtları bugün resmî olarak SBM (Sigorta Bilgi ve Gözetim Merkezi) tutar.",
    sections: [
      {
        heading: "Tramer ne anlama gelir?",
        body: [
          "TRAMER aslında eski 'Trafik Sigortaları Bilgi Merkezi'nin kısaltmasıydı; bu yapı SBM'ye bağlandı. Yine de günlük dilde araçların kasko/trafik sigortasından ödenmiş hasar geçmişine 'tramer kaydı' denmeye devam ediyor.",
          "Bir araçta tramer kaydı olması, o aracın geçmişte bir kaza ya da hasar yaşadığını ve sigortadan ödeme yapıldığını gösterir.",
        ],
      },
      {
        heading: "Tramer kaydı neyi gösterir, neyi göstermez?",
        body: [
          "Kayıt; hasarın tarihini, türünü ve ödenen tutarı içerir. Genel olarak 2003 sonrası kasko/trafik ödemelerini kapsar.",
          "Cam, anahtar, ses sistemi gibi bazı kalemler ile mini onarım ödemeleri kayıtların dışında kalabilir.",
        ],
      },
      {
        heading: "Tramer aracın değerini neden düşürür?",
        body: [
          "Alıcılar hasar geçmişi olan araca daha temkinli yaklaşır; bu da piyasa değerini düşürür. Düşüş; hasarın tutarına ve türüne (örneğin şasi, hava yastığı) bağlıdır — yalnızca kaç kez olduğuna değil.",
        ],
      },
    ],
    cta: {
      lead:
        "Aracınızda tramer var mı, değerini ne kadar düşürmüş? Resmî TSB değerine göre saniyeler içinde görün.",
    },
    faq: [
      {
        question: "Tramer ile hasar kaydı aynı şey mi?",
        answer:
          "Pratikte evet; ikisi de aracın sigortaya yansımış hasar geçmişini anlatır.",
      },
      {
        question: "Her tramer kaydı kötü müdür?",
        answer:
          "Hayır. Küçük tutarlı bir hasar değeri çok az düşürürken; şasi veya hava yastığı gibi ağır kayıtlar ciddi etki yapar.",
      },
    ],
    related: ["tramer-sorgulama", "tramer-deger-dusurur-mu"],
    updated: "2026-06-26",
  },
  {
    slug: "tramer-sorgulama",
    title: "Tramer Kaydı Nasıl Sorgulanır? e-Devlet, SMS ve Plaka | Tramerli",
    h1: "Tramer kaydı nasıl sorgulanır?",
    description:
      "Tramer/hasar kaydı e-Devlet, 5664 SMS ve SBM üzerinden nasıl sorgulanır? Kanalları ve ücretleri açıklıyoruz. Öğrendiğiniz oranla aracınızın değerini hesaplayın.",
    intro:
      "Tramer kaydını birkaç resmî kanaldan öğrenebilirsiniz. Tramerli bu sorgulamayı yapmaz; burada nasıl yapılacağını anlatıyoruz — öğrendiğiniz oranı sonra hesaplayıcımıza girersiniz.",
    sections: [
      {
        heading: "e-Devlet (ücretsiz, yalnız kendi aracınız)",
        body: [
          "turkiye.gov.tr üzerinde 'Trafik Poliçe ve Hasar Bilgileri Sorgulama' hizmetiyle, adınıza kayıtlı araçların hasar/poliçe geçmişini ücretsiz görürsünüz.",
          "Önemli: Kişisel veri nedeniyle yalnızca kendi aracınızı sorgulayabilirsiniz; almak istediğiniz başka bir aracı buradan göremezsiniz.",
        ],
      },
      {
        heading: "5664 SMS ve SBM web (ücretli, her araç)",
        body: [
          "Plaka veya şasi numarasıyla 5664'e SMS atarak ya da SBM'nin web sorgu servisinden ücretli sorgu yapabilirsiniz. Bu kanallar başka bir aracı da sorgulamaya izin verir.",
          "Ücretler kanala ve sorgu türüne göre değişir; güncel tutarı ilgili operatörün veya SBM'nin sayfasından teyit edin.",
        ],
      },
      {
        heading: "Öğrendikten sonra: aracın değeri",
        body: [
          "Tramer oranını veya tutarını öğrendiğinizde, bunun aracın güncel değerini ne kadar düşürdüğünü merak edersiniz. Tramerli tam burada devreye girer.",
        ],
      },
    ],
    cta: {
      lead:
        "Tramer oranını öğrendin mi? O tramerle aracın bugün kaç eder, resmî TSB değerine göre hesapla.",
    },
    faq: [
      {
        question: "Tramer sorgulama ücretsiz mi?",
        answer:
          "e-Devlet kendi aracınız için ücretsizdir. 5664 SMS ve SBM web sorguları ücretlidir; başka araçları yalnız bu ücretli kanallardan sorgulayabilirsiniz.",
      },
      {
        question: "Plaka ile başkasının aracını sorgulayabilir miyim?",
        answer:
          "e-Devlet'ten hayır (yalnız kendi aracınız). Ücretli SBM/5664 kanallarından plaka veya şasi ile sorgulanabilir.",
      },
    ],
    related: ["tramer-nedir", "tramer-deger-dusurur-mu"],
    updated: "2026-06-26",
  },
  {
    slug: "tramer-deger-dusurur-mu",
    title: "Tramer Kaydı Aracın Değerini Ne Kadar Düşürür? | Tramerli",
    h1: "Tramer kaydı aracın değerini ne kadar düşürür?",
    description:
      "Tramer kaydı aracın değerini ne kadar düşürür? Oran, hasarın türü ve tutarına göre değişir. Kendi aracınızda tramersiz vs tramerli farkı ücretsiz görün.",
    intro:
      "Kısa cevap: değişir. Düşüşü belirleyen tek şey kaç kez hasar olduğu değil; hasarın tutarı ve türüdür.",
    sections: [
      {
        heading: "Oran nasıl etki eder?",
        body: [
          "Tramerli'nin mantığı şudur: girilen tramer, oluştuğu tarihteki kasko değerine oranlanır; aynı oran bugünkü TSB kasko değerine uygulanıp düşülür. Böylece güncel değer üzerindeki somut etkiyi görürsünüz.",
        ],
      },
      {
        heading: "Türü orandan önemlidir",
        body: [
          "Aynı tutarda bile, boya veya tampon gibi kozmetik bir hasarın etkisi; şasi, direk, hava yastığı veya 'pert' kaydından çok daha azdır. Ağır kayıtlarda mutlaka ekspertiz yaptırın.",
        ],
      },
      {
        heading: "Somut rakam neden önemli?",
        body: [
          "Satıcıysanız ilan fiyatını savunmak, alıcıysanız pazarlık yapmak için elinizde resmî bir referansa dayalı net bir rakam olması işe yarar.",
        ],
      },
    ],
    cta: {
      lead:
        "Kendi aracında dene: tramersiz değer, tramer etkisi ve tramerli güncel değeri tek ekranda gör.",
    },
    faq: [
      {
        question: "%8 tramer çok mu?",
        answer:
          "Aracın yaşına, segmentine ve hasarın türüne göre değişir. Hesaplayıcıda tramersiz değerle farkı görüp kendiniz değerlendirebilirsiniz.",
      },
      {
        question: "Bu rakam kesin satış fiyatı mı?",
        answer:
          "Hayır, referans değerdir. Aracın durumu, kilometresi ve pazarlık fiyatı etkiler.",
      },
    ],
    related: ["tramerli-arac-alinir-mi", "kasko-deger-listesi"],
    updated: "2026-06-26",
  },
  {
    slug: "tramerli-arac-alinir-mi",
    title: "Tramerli (Hasar Kayıtlı) Araç Alınır mı? | Tramerli",
    h1: "Tramerli araç alınır mı?",
    description:
      "Tramer kaydı olan araç alınır mı, nelere dikkat etmeli? Hasarın türü ve tutarına bakın; aracın o tramerle ne etmesi gerektiğini ücretsiz hesaplayın.",
    intro:
      "Alınabilir — ama bilinçli. Tramer kaydı tek başına 'alma' demek değildir; önemli olan hasarın türü, tutarı ve fiyata yansımasıdır.",
    sections: [
      {
        heading: "Önce hasarın türüne bakın",
        body: [
          "Küçük, kozmetik hasarlar (boya/tampon) çoğu araçta normaldir ve değeri az düşürür. Buna karşılık şasi, direk, hava yastığı veya 'pert' kayıtları ciddi risktir — bu durumda mutlaka ekspertiz şart.",
        ],
      },
      {
        heading: "Fiyat doğru mu?",
        body: [
          "Tramerli bir araç, tramersiz emsaline göre daha ucuz olmalı. 'Ne kadar ucuz olmalı?' sorusunun cevabı, tramer oranının güncel değere etkisinde gizli.",
        ],
      },
      {
        heading: "Pazarlıkta elinizi güçlendirin",
        body: [
          "Satıcının istediği fiyatı, aracın tramerli referans değeriyle kıyaslayın; aradaki farkı pazarlık dayanağı yapın.",
        ],
      },
    ],
    cta: {
      lead:
        "Bakmaya gitmeden önce: o tramerle araç bugün ne etmeli? Resmî TSB değerine göre hesapla.",
    },
    faq: [
      {
        question: "Az tramerli araç alınır mı?",
        answer:
          "Genelde evet; düşük tutarlı, kozmetik hasarlar değeri az düşürür. Yine de kaydın türünü ekspertizle teyit edin.",
      },
      {
        question: "Ağır hasar veya pert kayıtlı araç alınır mı?",
        answer:
          "Yüksek risk. Fiyatı cazip olsa da mutlaka detaylı ekspertiz yaptırın; bizim rakamımız bir ön-referanstır.",
      },
    ],
    related: ["tramer-deger-dusurur-mu", "tramer-sorgulama"],
    updated: "2026-06-26",
  },
  {
    slug: "kasko-deger-listesi",
    title: "Kasko Değer Listesi Nedir? TSB Kasko Değeri Nasıl Belirlenir? | Tramerli",
    h1: "Kasko değer listesi nedir?",
    description:
      "Kasko değer listesi nedir, TSB kasko değeri nasıl belirlenir? Sigorta primi referansı ile satış değeri farkı. Aracınızın tramerli güncel değerini ücretsiz görün.",
    intro:
      "Kasko değer listesi, Türkiye Sigorta Birliği'nin (TSB) yayımladığı ve sigortacıların referans aldığı resmî araç değer listesidir. Tramerli, hesaplamalarında bu listeyi temel alır.",
    sections: [
      {
        heading: "Listeyi kim, ne sıklıkla yayımlar?",
        body: [
          "TSB; marka, model, yıl ve motor bazında bir kasko referans değeri yayımlar. Liste düzenli olarak (aylık, zaman zaman ay içinde birden fazla) güncellenir. Bu yüzden değer 'güncel dönem'e bağlıdır.",
        ],
      },
      {
        heading: "Kasko değeri satış değeri mi?",
        body: [
          "Tam olarak değil. Kasko değeri öncelikle sigorta primi ve hasar/pert hesaplarının referansıdır. Tramerli bunu bir başlangıç noktası alır ve tramer etkisini düşerek satışta işinize yarayacak güncel bir rakama çevirir.",
        ],
      },
      {
        heading: "Neden TSB'yi temel alıyoruz?",
        body: [
          "Tahmini piyasa ortalaması yerine resmî, kurumsal bir referans kullanmak rakamı daha savunulabilir kılar — pazarlıkta dayanağınız olur.",
        ],
      },
    ],
    cta: {
      lead:
        "Aracının TSB kasko referans değerini ve tramer düşülmüş güncel halini ücretsiz gör.",
    },
    faq: [
      {
        question: "Kasko değerimi nereden öğrenirim?",
        answer:
          "Aracınızı seçtiğinizde Tramerli, TSB kasko referans değerini gösterir; tramer girerseniz tramerli halini de hesaplar.",
      },
      {
        question: "Liste neden değişiyor?",
        answer:
          "İkinci el piyasası hareketli olduğu için TSB değerleri dönemsel güncellenir; bu yüzden hep 'güncel dönem' değerini gösteririz.",
      },
    ],
    related: ["tramer-deger-dusurur-mu", "tramer-nedir"],
    updated: "2026-06-26",
  },
];

export const GUIDE_SLUGS: string[] = GUIDES.map((g) => g.slug);

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- guides`
Expected: PASS (4 test).

- [ ] **Step 5: Commit**

```bash
git add lib/guides.ts lib/guides.test.ts
git commit -m "feat(fe): rehber içerik datası (lib/guides.ts) + 5 rehber + invariant testleri"
```

---

### Task 2: `GuideCtaCard` — köprü CTA kartı

**Files:**
- Create: `components/GuideCtaCard.tsx`
- Create: `components/GuideCtaCard.test.tsx`

**Interfaces:**
- Produces: `GuideCtaCard({ lead }: { lead: string })`.

- [ ] **Step 1: Başarısız testi yaz — `components/GuideCtaCard.test.tsx`**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GuideCtaCard } from "@/components/GuideCtaCard";

describe("GuideCtaCard", () => {
  it("shows the lead and links to /hesapla", () => {
    render(<GuideCtaCard lead="Aracın kaç eder, hesapla." />);
    expect(screen.getByText("Aracın kaç eder, hesapla.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /ücretsiz hesapla/i })
    ).toHaveAttribute("href", "/hesapla");
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- GuideCtaCard`
Expected: FAIL ("Cannot find module '@/components/GuideCtaCard'").

- [ ] **Step 3: `components/GuideCtaCard.tsx`'i yaz**

```tsx
import Link from "next/link";

export function GuideCtaCard({ lead }: { lead: string }) {
  return (
    <aside className="my-6 rounded-2xl bg-primary p-6 text-center text-primary-foreground">
      <p className="mx-auto max-w-md text-base font-medium">{lead}</p>
      <Link
        href="/hesapla"
        className="mt-4 inline-block rounded-xl bg-gold px-6 py-3 text-base font-bold text-[#21160A] transition-colors hover:bg-gold-deep hover:text-white"
      >
        Ücretsiz Hesapla →
      </Link>
    </aside>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- GuideCtaCard`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/GuideCtaCard.tsx components/GuideCtaCard.test.tsx
git commit -m "feat(fe): rehber köprü CTA kartı (GuideCtaCard)"
```

---

### Task 3: `GuideArticle` — rehber gövdesini render eden bileşen

**Files:**
- Create: `components/GuideArticle.tsx`
- Create: `components/GuideArticle.test.tsx`

**Interfaces:**
- Consumes: `Guide` (`lib/guides.ts`), `getGuide` (`lib/guides.ts`), `GuideCtaCard` (Task 2).
- Produces: `GuideArticle({ guide }: { guide: Guide })`.

- [ ] **Step 1: Başarısız testi yaz — `components/GuideArticle.test.tsx`**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GuideArticle } from "@/components/GuideArticle";
import { getGuide } from "@/lib/guides";

describe("GuideArticle", () => {
  it("renders intro, a section heading, the CTA, a FAQ question and a related link", () => {
    const guide = getGuide("tramer-nedir")!;
    render(<GuideArticle guide={guide} />);
    expect(screen.getByText(guide.intro)).toBeInTheDocument();
    expect(screen.getByText(guide.sections[0].heading!)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ücretsiz hesapla/i })).toHaveAttribute("href", "/hesapla");
    expect(screen.getByText(guide.faq[0].question)).toBeInTheDocument();
    // related[0] = "tramer-sorgulama" → link to /rehber/tramer-sorgulama with that guide's h1
    const related = getGuide(guide.related[0])!;
    expect(screen.getByRole("link", { name: related.h1 })).toHaveAttribute(
      "href",
      `/rehber/${guide.related[0]}`
    );
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- GuideArticle`
Expected: FAIL ("Cannot find module '@/components/GuideArticle'").

- [ ] **Step 3: `components/GuideArticle.tsx`'i yaz**

```tsx
import Link from "next/link";
import type { Guide } from "@/lib/guides";
import { getGuide } from "@/lib/guides";
import { GuideCtaCard } from "@/components/GuideCtaCard";

export function GuideArticle({ guide }: { guide: Guide }) {
  return (
    <article>
      <p className="text-lg leading-relaxed text-foreground">{guide.intro}</p>

      {guide.sections.map((s, i) => (
        <section key={i} className="mt-6">
          {s.heading && (
            <h2 className="text-xl font-bold tracking-tight text-foreground">{s.heading}</h2>
          )}
          {s.body.map((p, j) => (
            <p key={j} className="mt-2 leading-relaxed text-muted-foreground">{p}</p>
          ))}
        </section>
      ))}

      <GuideCtaCard lead={guide.cta.lead} />

      {guide.faq.length > 0 && (
        <section aria-label="Sık sorulanlar" className="mt-8">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Sık sorulanlar</h2>
          <div className="mt-3 space-y-2.5">
            {guide.faq.map((item) => (
              <details
                key={item.question}
                className="group rounded-[10px] border border-border bg-card px-4 py-3.5"
              >
                <summary className="cursor-pointer list-none text-[15px] font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  {item.question}
                </summary>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {guide.related.length > 0 && (
        <section aria-label="İlgili rehberler" className="mt-8">
          <h2 className="text-base font-semibold text-foreground">İlgili rehberler</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {guide.related.map((slug) => {
              const r = getGuide(slug);
              if (!r) return null;
              return (
                <li key={slug}>
                  <Link
                    href={`/rehber/${slug}`}
                    className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary hover:bg-accent hover:text-accent-foreground transition-colors"
                  >
                    {r.h1}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </article>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- GuideArticle`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/GuideArticle.tsx components/GuideArticle.test.tsx
git commit -m "feat(fe): rehber gövde bileşeni (GuideArticle: intro/sections/CTA/FAQ/related)"
```

---

### Task 4: `app/rehber/[slug]/page.tsx` — SSG rehber sayfası

**Files:**
- Create: `app/rehber/[slug]/page.tsx`
- Create: `app/rehber/[slug]/page.test.tsx`

**Interfaces:**
- Consumes: `getGuide`, `GUIDE_SLUGS` (Task 1), `GuideArticle` (Task 3), `Breadcrumbs` (`components/Breadcrumbs.tsx` — props `items: {name,href}[]`, BreadcrumbList JSON-LD'yi kendi üretir), `JsonLd` (`components/JsonLd.tsx` — props `data`), `SITE_URL`/`SITE_NAME` (`lib/site.ts`).

- [ ] **Step 1: Başarısız testi yaz — `app/rehber/[slug]/page.test.tsx`**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import Page, { generateMetadata } from "./page";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

describe("rehber/[slug] page", () => {
  it("renders the H1, the article CTA and embeds Article + FAQPage JSON-LD", async () => {
    const ui = await Page({ params: Promise.resolve({ slug: "tramer-nedir" }) });
    const { container } = render(ui);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Tramer nedir?");
    expect(screen.getByRole("link", { name: /ücretsiz hesapla/i })).toHaveAttribute("href", "/hesapla");
    const ld = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
      .map((s) => s.innerHTML)
      .join("");
    expect(ld).toContain('"@type":"Article"');
    expect(ld).toContain('"@type":"FAQPage"');
  });

  it("generateMetadata returns the guide title and canonical", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ slug: "tramer-sorgulama" }) });
    expect(meta.title).toContain("Tramer Kaydı Nasıl Sorgulanır?");
    expect(meta.alternates?.canonical).toBe("/rehber/tramer-sorgulama");
  });

  it("calls notFound for an unknown slug", async () => {
    await expect(Page({ params: Promise.resolve({ slug: "yok" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- "rehber/\[slug\]"`
Expected: FAIL ("Cannot find module './page'").

- [ ] **Step 3: `app/rehber/[slug]/page.tsx`'i yaz**

```tsx
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getGuide, GUIDE_SLUGS } from "@/lib/guides";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { GuideArticle } from "@/components/GuideArticle";
import { JsonLd } from "@/components/JsonLd";
import { SITE_URL, SITE_NAME } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDE_SLUGS.map((slug) => ({ slug }));
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: `/rehber/${slug}` },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const url = `${SITE_URL}/rehber/${slug}`;
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.h1,
    description: guide.description,
    inLanguage: "tr-TR",
    datePublished: guide.updated,
    dateModified: guide.updated,
    mainEntityOfPage: url,
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <JsonLd data={articleJsonLd} />
      {guide.faq.length > 0 && <JsonLd data={faqJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Rehber", href: "/rehber" },
          { name: guide.h1, href: `/rehber/${slug}` },
        ]}
      />
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{guide.h1}</h1>
      </header>
      <GuideArticle guide={guide} />
    </main>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- "rehber/\[slug\]"`
Expected: PASS (3 test).

- [ ] **Step 5: Commit**

```bash
git add "app/rehber/[slug]/page.tsx" "app/rehber/[slug]/page.test.tsx"
git commit -m "feat(fe): /rehber/[slug] SSG sayfası (Article + FAQPage JSON-LD, breadcrumbs)"
```

---

### Task 5: `app/rehber/page.tsx` — rehber hub

**Files:**
- Create: `app/rehber/page.tsx`
- Create: `app/rehber/page.test.tsx`

**Interfaces:**
- Consumes: `GUIDES` (Task 1), `Breadcrumbs`, `SITE_NAME`.

- [ ] **Step 1: Başarısız testi yaz — `app/rehber/page.test.tsx`**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import Page from "@/app/rehber/page";
import { GUIDES } from "@/lib/guides";

describe("rehber hub", () => {
  it("lists every guide with a link to its page", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: /rehber/i })).toBeInTheDocument();
    for (const g of GUIDES) {
      const link = screen.getByRole("link", { name: g.h1 });
      expect(link).toHaveAttribute("href", `/rehber/${g.slug}`);
    }
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- "rehber/page"`
Expected: FAIL ("Cannot find module '@/app/rehber/page'").

- [ ] **Step 3: `app/rehber/page.tsx`'i yaz**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { GUIDES } from "@/lib/guides";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Tramer ve Araç Değeri Rehberi | ${SITE_NAME}`,
  description:
    "Tramer nedir, nasıl sorgulanır, aracın değerini ne kadar düşürür? Tramerli rehberleriyle öğrenin; aracınızın güncel değerini ücretsiz hesaplayın.",
  alternates: { canonical: "/rehber" },
};

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Rehber", href: "/rehber" },
        ]}
      />
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Tramer ve araç değeri rehberi
        </h1>
        <p className="text-sm text-muted-foreground">
          Tramer, kasko değeri ve araç değerleme hakkında bilmeniz gerekenler.
        </p>
      </header>
      <ul className="space-y-3">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link
              href={`/rehber/${g.slug}`}
              className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary"
            >
              <h2 className="text-base font-semibold text-foreground">{g.h1}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{g.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
```

- [ ] **Step 4: Testin geçtiğini doğrula**

Run: `npm run test -- "rehber/page"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/rehber/page.tsx app/rehber/page.test.tsx
git commit -m "feat(fe): /rehber hub sayfası (rehber kartları + breadcrumbs)"
```

---

### Task 6: Sitemap + Header "Rehber" linki

**Files:**
- Modify: `app/sitemap-pages.xml/route.ts`
- Modify: `components/SiteHeader.tsx`
- Create: `app/sitemap-pages.xml/route.test.ts`

**Interfaces:**
- Consumes: `GUIDE_SLUGS` (Task 1).

- [ ] **Step 1: Başarısız sitemap testini yaz — `app/sitemap-pages.xml/route.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { GET } from "@/app/sitemap-pages.xml/route";
import { GUIDE_SLUGS } from "@/lib/guides";

describe("sitemap-pages.xml", () => {
  it("includes /rehber and every guide URL", async () => {
    const body = await GET().text();
    expect(body).toContain("/rehber<");
    for (const slug of GUIDE_SLUGS) {
      expect(body).toContain(`/rehber/${slug}<`);
    }
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu doğrula**

Run: `npm run test -- "sitemap-pages"`
Expected: FAIL (rehber URL'leri henüz yok).

- [ ] **Step 3: `app/sitemap-pages.xml/route.ts`'e rehber URL'lerini ekle**

```ts
import { SITE_URL } from "@/lib/site";
import { GUIDE_SLUGS } from "@/lib/guides";

// Statik üst sayfalar (/, /hesapla, /rehber + rehber sayfaları). Araç URL'leri yıla
// bölünmüş /hesapla/sitemap/{yıl}.xml shard'larında; hepsi /sitemap.xml index'inde toplanır.
export function GET() {
  const pages: { loc: string; priority: string }[] = [
    { loc: SITE_URL, priority: "1.0" },
    { loc: `${SITE_URL}/hesapla`, priority: "0.9" },
    { loc: `${SITE_URL}/rehber`, priority: "0.6" },
    ...GUIDE_SLUGS.map((slug) => ({
      loc: `${SITE_URL}/rehber/${slug}`,
      priority: "0.6",
    })),
  ];
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    pages
      .map(
        (p) =>
          `  <url><loc>${p.loc}</loc><changefreq>monthly</changefreq><priority>${p.priority}</priority></url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml" },
  });
}
```

- [ ] **Step 4: `components/SiteHeader.tsx`'e "Rehber" nav linki ekle**

Sağdaki tek CTA linkini bir `<nav>` ile sarıp önüne "Rehber" linkini koy. `<Link href="/hesapla" …>` satırını şununla değiştir:

```tsx
        <nav className="flex items-center gap-4">
          <Link
            href="/rehber"
            className="text-sm font-medium text-primary-foreground/80 transition-colors hover:text-primary-foreground"
          >
            Rehber
          </Link>
          <Link
            href="/hesapla"
            className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-[#21160A] transition-colors hover:bg-gold-deep hover:text-white"
          >
            Ücretsiz Hesapla
          </Link>
        </nav>
```

(Not: `SiteHeader.test.tsx` korunur — `name: /hesapla/i` yalnız "Ücretsiz Hesapla"yı, `/tramerli/i` yalnız wordmark'ı eşler; "Rehber" ikisine de uymaz.)

- [ ] **Step 5: Testleri doğrula**

Run: `npm run test -- "sitemap-pages" && npm run test -- SiteHeader`
Expected: PASS (rehber URL'leri sitemap'te; header linkleri korundu).

- [ ] **Step 6: Commit**

```bash
git add app/sitemap-pages.xml/route.ts app/sitemap-pages.xml/route.test.ts components/SiteHeader.tsx
git commit -m "feat(fe): rehber URL'lerini sitemap'e ekle + Header'a Rehber linki"
```

---

### Task 7: Final doğrulama (test + build + statik üretim)

**Files:** (yeni dosya yok — doğrulama)

- [ ] **Step 1: Tüm test paketi**

Run: `npm run test`
Expected: Tüm testler PASS (mevcut 53 + bu fazın yeni testleri).

- [ ] **Step 2: Lint + build**

Run: `npm run lint && npm run build`
Expected: Lint'te bu branch'in değiştirdiği dosyalarda yeni hata yok (önceden var olan baseline hariç); build başarılı.

- [ ] **Step 3: Statik üretim doğrulaması**

`npm run build` çıktısında `/rehber` ve 5 `/rehber/[slug]` sayfasının **statik** (SSG, ○/●) üretildiğini doğrula. Ardından prerender HTML'inde içeriği kontrol et:
```bash
grep -rl "Tramer kaydı nasıl sorgulanır" .next/server/app/rehber | head
grep -ro "/rehber/[a-z-]*" .next/server/app/rehber | sort -u | head
```
Beklenen: 5 rehber slug'ı + hub, Article/FAQPage JSON-LD ve `/hesapla` CTA linki HTML'de mevcut.

- [ ] **Step 4: (Kullanıcı) içerik incelemesi**

Rehber metinleri `lib/guides.ts`'te. Doğruluk/marka için kullanıcı incelemesine sun (PR üzerinden); düzeltme istenirse `lib/guides.ts`'i güncelle + `npm run test -- guides` yeşil + commit.

---

## Self-Review

**Spec coverage:**
- `/rehber` hub → Task 5. ✓
- `/rehber/[slug]` SSG + notFound → Task 4. ✓
- 5 rehber içeriği + tipler/helpers → Task 1. ✓
- Köprü CTA (→/hesapla) → Task 2 (GuideCtaCard), her sayfada Task 3/4. ✓
- Sayfa şablonu (intro/sections/CTA/FAQ/related) → Task 3 (GuideArticle). ✓
- Article + FAQPage JSON-LD → Task 4; BreadcrumbList → Breadcrumbs bileşeni (Task 4/5'te kullanılıyor). ✓
- Metadata/canonical → Task 4 (slug) + Task 5 (hub). ✓
- Sitemap'e rehber URL'leri → Task 6. ✓
- Header "Rehber" linki → Task 6. ✓
- Konumlandırma guardrail (tramer-sorgulama yapmaz; değer kaybı tazminatı vaadi yok) → Task 1 içerikte uygulandı (intro + "Tramerli bu sorgulamayı yapmaz" + ekspertiz notları). ✓
- Testler (invariant, hub, slug, metadata, 404, JSON-LD, sitemap) → Task 1/4/5/6. ✓

**Placeholder taraması:** Tüm task'larda gerçek kod + tam içerik var; "TBD/TODO" yok. İçerik metinleri Task 1'de tam yazılı (kullanıcı incelemesi bir onay gate'i, placeholder değil). ✓

**Tip/isim tutarlılığı:** `Guide`/`GUIDES`/`GUIDE_SLUGS`/`getGuide` Task 1'de tanımlanır; Task 3/4/5/6 aynı isimlerle tüketir. `GuideCtaCard({lead})` Task 2'de tanımlanıp Task 3'te kullanılır. `Breadcrumbs` ve `JsonLd` prop'ları mevcut bileşenlerle birebir. ✓

**Kapsam:** Faz 2-A (köprü içerik) ile sınırlı; programatik/hub zenginleştirme (2-B/2-C) bilinçli olarak dışarıda. ✓
