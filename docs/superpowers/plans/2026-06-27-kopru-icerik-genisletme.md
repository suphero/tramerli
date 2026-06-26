# Köprü İçerik Genişletme (2 yeni rehber) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/rehber` altına iki yeni SEO rehberi (`tramer-kac-yil-tutulur`, `agir-hasar-pert-nedir`) ekle; iç linklemeyi güçlendir.

**Architecture:** Tüm rehber sistemi `lib/guides.ts`'teki `GUIDES` dizisinden türer — hub (`/rehber`), `[slug]` SSG sayfası, sitemap, Article/FAQPage JSON-LD ve ilgili-linkler otomatik. Yeni rehber = diziye iki yeni `Guide` entry + iki mevcut rehbere geri-link. Yeni route/bileşen gerekmez.

**Tech Stack:** Next.js 16 (App Router, SSG), TypeScript, Vitest.

## Global Constraints

- **Spec:** `docs/superpowers/specs/2026-06-27-kopru-icerik-genisletme-design.md`.
- **`Guide` tipi (`lib/guides.ts`):** `slug, title, h1, description, intro, sections[], faq[], cta.lead, related[], updated`. Alanlar `guides.test.ts` ile zorlanır: `title>10`, `h1>5`, `description>20`, `intro>20`, `sections≥1` (her `body≥1`, boş değil), `faq≥2`, `cta.lead>10`, `updated` = `YYYY-MM-DD`.
- **`related` kuralı:** her slug gerçek bir rehbere işaret etmeli, kendine link olmamalı.
- **Tazelik:** her yeni rehber `updated: "2026-06-27"`.
- **Ses:** mevcut rehberlerle birebir — dürüst, fluff-suz, resmî-TSB-çıpalı; her sayfa cevabı engellemeden `/hesapla`'ya köprüler.
- **Komutlar:** test `npm test` (tek dosya: `npx vitest run lib/guides.test.ts`), lint `npm run lint`, build `npm run build`.

---

### Task 0: Feature branch

- [ ] **Step 1: Create branch** (yalnız kullanıcı commit istiyorsa; `main`'deyiz)

```bash
git checkout -b feat/kopru-icerik-genisletme
```

---

### Task 1: İki yeni rehberi ekle (TDD)

**Files:**
- Modify: `lib/guides.test.ts` (sayı 5→7, yeni slug varlık testi)
- Modify: `lib/guides.ts` (2 yeni entry + 2 geri-link)

**Interfaces:**
- Consumes: `GUIDES`, `GUIDE_SLUGS`, `getGuide` (mevcut, `lib/guides.ts`).
- Produces: `GUIDES`'ta `slug: "tramer-kac-yil-tutulur"` ve `slug: "agir-hasar-pert-nedir"` entry'leri; `GUIDES.length === 7`.

- [ ] **Step 1: Write the failing test** — `lib/guides.test.ts`'te ilk test'in beklediği sayıyı 7 yap ve yeni bir test ekle.

İlk `it`'i güncelle (5 → 7):

```ts
  it("has 7 guides with unique, non-empty slugs", () => {
    expect(GUIDES.length).toBe(7);
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(7);
    slugs.forEach((s) => expect(s).toMatch(/^[a-z0-9-]+$/));
    expect(GUIDE_SLUGS).toEqual(slugs);
  });
```

`getGuide` testinin hemen üstüne yeni `it` ekle:

```ts
  it("includes the two new bridge guides", () => {
    expect(getGuide("tramer-kac-yil-tutulur")).toBeDefined();
    expect(getGuide("agir-hasar-pert-nedir")).toBeDefined();
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/guides.test.ts`
Expected: FAIL — `expected 5 to be 7` ve yeni test'te `expected undefined to be defined`.

- [ ] **Step 3: Add the two guide entries** — `lib/guides.ts`'te `GUIDES` dizisinin sonuna (kapanış `];`'ten önce, `kasko-deger-listesi` entry'sinden sonra) ekle:

```ts
  {
    slug: "tramer-kac-yil-tutulur",
    title: "Tramer Kaydı Kaç Yıl Tutulur, Silinir mi? | Tramerli",
    h1: "Tramer kaydı kaç yıl tutulur, silinir mi?",
    description:
      "Tramer kaydı silinir mi, kaç yıl tutulur? Kayıtlar resmî olarak silinmez; ama güncel değere etkisi araç değer kaybettikçe azalır. Aracınızın tramerli değerini ücretsiz görün.",
    intro:
      "Kısa cevap: tramer kaydı resmî olarak silinmez; geçmiş hasar ödemeleri sistemde kalır. Asıl merak edilen 'kayıt kalıyorsa değer hep mi düşük kalır?' sorusunun cevabı ise hayır — etki zamanla değişir.",
    sections: [
      {
        heading: "Tramer kaydı silinir mi, zaman aşımı var mı?",
        body: [
          "Hayır. Kasko/trafik sigortasından ödenen hasarlar kayıt altına alınır ve resmî olarak silinmez; yaklaşık 2003'ten bu yanaki ödemeler sorgulanabilir. 'Birkaç yıl sonra düşer' yaygın bir inanıştır ama kaydın kendisi için bir zaman aşımı yoktur.",
          "Bir aracı alırken 'tramer eskidi, artık görünmez' beklentisine güvenmeyin; kayıt sorgulandığında geçmiş hasar görünmeye devam eder.",
        ],
      },
      {
        heading: "Kayıt kalıcıysa değer hep mi düşük kalır?",
        body: [
          "Önemli ayrım şu: kaydın varlığı kalıcıdır, ama güncel değer üzerindeki etkisi sabit değildir. Tramerli'nin mantığında tramer, oluştuğu tarihteki kasko değerine oranlanır; aynı oran bugünkü TSB değerine uygulanır.",
          "Araç yıllar içinde amortismana uğrayıp değer kaybettikçe, aynı oranın TL karşılığı da küçülür. Bu yüzden 5 yıl önceki bir hasarın bugünkü değer üzerindeki TL etkisi, oluştuğu günküne göre daha düşüktür.",
        ],
      },
      {
        heading: "Eski bir tramerin bugünkü etkisini görmek",
        body: [
          "Tahmin yürütmek yerine somut rakama bakın: aracınızın markası, modeli ve yılını seçip tramer tutarını girin; Tramerli, kaydın bugünkü güncel değer üzerindeki net etkisini gösterir.",
        ],
      },
    ],
    cta: {
      lead:
        "Eski bir tramer kaydı aracının bugünkü değerini ne kadar düşürüyor? Resmî TSB değerine göre saniyeler içinde gör.",
    },
    faq: [
      {
        question: "Tramer kaydı zaman aşımına uğrar mı?",
        answer:
          "Hayır, kaydın kendisi için zaman aşımı yoktur; geçmiş hasar ödemeleri sorgulandığında görünmeye devam eder. Değişen şey, kaydın güncel değer üzerindeki oransal etkisidir.",
      },
      {
        question: "10 yıl önceki tramer hâlâ değeri düşürür mü?",
        answer:
          "Etkisi azalmış olsa da dikkate alınır. Araç değer kaybettikçe aynı oranın TL karşılığı küçülür; ayrıca alıcı için belirleyici olan hasarın türüdür (kozmetik mi, şasi/hava yastığı mı).",
      },
    ],
    related: ["tramer-nedir", "tramer-deger-dusurur-mu"],
    updated: "2026-06-27",
  },
  {
    slug: "agir-hasar-pert-nedir",
    title: "Ağır Hasar ve Pert Kaydı Nedir? Pert Araç Alınır mı? | Tramerli",
    h1: "Ağır hasar ve pert kaydı nedir?",
    description:
      "Pert ve ağır hasar kaydı ne demek, aracın değerini ne kadar düşürür, pert araç alınır mı? Hasarın türünü tanıyın; aracın tramerli güncel değerini ücretsiz görün.",
    intro:
      "Her tramer kaydı aynı değildir. Küçük bir tampon ödemesiyle 'pert' kaydı arasında dağlar kadar fark vardır. Ağır hasar ve pert, aracın hem değerini hem güvenliğini ciddi etkileyen kayıtlardır — bu yüzden ayrı ele alınmayı hak eder.",
    sections: [
      {
        heading: "Pert ne demek? (ekonomik pert / total)",
        body: [
          "Pert, sigortacının aracı onarmanın ekonomik olmadığına karar verdiği durumdur. Onarım masrafı aracın değerine yaklaşır ya da aşarsa araç 'ekonomik pert' (pert-total) sayılır; ağır durumlarda araç hurdaya ayrılabilir.",
          "Pert kaydı aracın tescil/ruhsat geçmişine işlenir ve kalıcıdır. 'Pert' ile sıradan bir tramer kaydını karıştırmayın; pert çok daha ağır bir kategoridir.",
        ],
      },
      {
        heading: "Ağır hasar değeri ne kadar düşürür?",
        body: [
          "Belirleyici olan oran değil, hasarın türüdür. Boya/tampon gibi kozmetik kayıtlar değeri az düşürürken; şasi, direk, hava yastığı açması veya pert kaydı değeri çok daha sert düşürür ve alıcıyı caydırır.",
          "Aynı TL tutarındaki iki hasardan biri kozmetik biri yapısalsa, piyasadaki etkileri çok farklı olur. Bu yüzden tek bir 'yüzde kaç düşer' cevabı yoktur.",
        ],
      },
      {
        heading: "Pert veya ağır hasarlı araç alınır mı?",
        body: [
          "Alınabilir ama yüksek risklidir ve mutlaka detaylı ekspertiz ister. Fiyatın cazip görünmesi tek başına yeterli değil; yapısal onarımın kalitesi ve güvenlik (özellikle hava yastığı, şasi) bağımsız bir uzmanca teyit edilmeli.",
          "Tramerli size bir ön-referans değer verir; ağır kayıtlarda bu rakam eksper tespitinin yerini tutmaz, yalnızca pazarlık için bir başlangıç noktasıdır.",
        ],
      },
    ],
    cta: {
      lead:
        "Ağır hasar veya pert kaydı aracın referans değerini nereye çeker? Resmî TSB değerine göre hesapla — sonra ekspertizle teyit et.",
    },
    faq: [
      {
        question: "Pert kaydı silinir mi?",
        answer:
          "Hayır. Pert kaydı aracın tescil geçmişine işlenir ve kalıcıdır; sonraki sahipler de bu kaydı görebilir.",
      },
      {
        question: "Pert araca kasko veya sigorta yapılır mı?",
        answer:
          "Zorunlu trafik sigortası genelde yapılabilir; ancak kasko, pert geçmişi olan araçlarda sınırlı, şartlı ya da daha pahalı olabilir. Şirketten şirkete değişir — teklif alırken pert kaydını belirtin.",
      },
    ],
    related: ["tramerli-arac-alinir-mi", "tramer-deger-dusurur-mu"],
    updated: "2026-06-27",
  },
```

- [ ] **Step 4: Add two back-links** — `lib/guides.ts`'te mevcut iki rehberin `related` dizisini güncelle (hub/spoke):

`tramer-nedir` entry'sinde:
```ts
    related: ["tramer-sorgulama", "tramer-deger-dusurur-mu", "tramer-kac-yil-tutulur"],
```

`tramerli-arac-alinir-mi` entry'sinde:
```ts
    related: ["tramer-deger-dusurur-mu", "tramer-sorgulama", "agir-hasar-pert-nedir"],
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run lib/guides.test.ts`
Expected: PASS (sayı 7, yeni slug'lar tanımlı, related kırık değil, faq≥2, updated formatı tutarlı).

- [ ] **Step 6: Lint**

Run: `npm run lint`
Expected: yeni hata yok (mevcut baseline uyarıları hariç).

- [ ] **Step 7: Commit** (yalnız kullanıcı commit istiyorsa)

```bash
git add lib/guides.ts lib/guides.test.ts
git commit -m "feat(fe): iki yeni köprü rehberi (tramer-kac-yil-tutulur, agir-hasar-pert-nedir)"
```

---

### Task 2: ROADMAP güncelle + tam doğrulama

**Files:**
- Modify: `ROADMAP.md` (#4 maddesini tamamlananlara taşı)

- [ ] **Step 1: Move #4 to "Tamamlananlar"** — `ROADMAP.md`'de "Köprü içerik genişletme" backlog satırını sil ve `## ✅ Tamamlananlar` altına ekle:

```markdown
- **Faz 2-D — Köprü içerik genişletme** · 2 yeni rehber
  `tramer-kac-yil-tutulur` (tramer silinir mi / kaç yıl tutulur) + `agir-hasar-pert-nedir`
  (ağır hasar/pert ayrımı, ekspertiz vurgusu); çift yönlü `related` iç linkleme.
  Spec: `2026-06-27-kopru-icerik-genisletme-design.md`.
```

> Not: `deger-kaybi-vs-piyasa-degeri` rehberi bilinçli ertelendi; backlog notunu sadeleştir
> ya da o tek rehberi kalan madde olarak bırak.

- [ ] **Step 2: Full test suite**

Run: `npm test`
Expected: tüm testler PASS.

- [ ] **Step 3: Production build (SSG sayfaları üretiliyor mu)**

Run: `npm run build`
Expected: başarılı build; `/rehber/tramer-kac-yil-tutulur` ve `/rehber/agir-hasar-pert-nedir` route'ları üretilir.

- [ ] **Step 4: Commit** (yalnız kullanıcı commit istiyorsa)

```bash
git add ROADMAP.md
git commit -m "docs: köprü içerik genişletmeyi tamamlananlara taşı"
```

---

## Self-Review

**1. Spec coverage:** İki rehber (Task 1) ✓; iç linkleme/geri-linkler (Task 1 Step 4) ✓; test güncellemesi (Task 1 Step 1) ✓; ROADMAP (Task 2) ✓; 3. rehber bilinçli kapsam-dışı ✓. Yeni route/bileşen/sitemap/JSON-LD gerekmiyor (hepsi `GUIDES`'tan türer) ✓.

**2. Placeholder scan:** Tüm `Guide` alanları gerçek kopya ile dolu; TODO/TBD yok.

**3. Type consistency:** Entry'ler `Guide` tipiyle birebir; `related` slug'ları gerçek rehberlere işaret ediyor (`tramer-nedir`, `tramer-deger-dusurur-mu`, `tramerli-arac-alinir-mi`); slug'lar `^[a-z0-9-]+$`.
