# Tramerli — Köprü İçerik Genişletme (2 yeni rehber)

**Tarih:** 2026-06-27
**Durum:** Taslak (onay bekliyor)
**Repo:** tramerli-frontend
**Domain:** tramerli.com · Marka: **Tramerli**

**Bağlam:** Faz 2-A (`/rehber` hub + `[slug]` SSG + Article/FAQPage JSON-LD) main'de.
Tüm rehber altyapısı `lib/guides.ts`'teki `GUIDES` dizisinden türer — hub, `[slug]`
sayfası, sitemap, JSON-LD ve ilgili-linkler otomatik. Yeni rehber = diziye yeni entry.

## Amaç

Niyet-isabetli uzun-kuyruk aramalarını **gerçek, net-new (şablon-olmayan) içerikle**
yakalamak. Roadmap'in #4 maddesi. İki rehber, ikisi de yüksek alıcı/sahip niyeti ve
sıfır guardrail çakışması olan "temiz kazanım":

1. **`tramer-kac-yil-tutulur`** — "Tramer silinir mi? Kaç yıl tutulur?" sorgusu.
2. **`agir-hasar-pert-nedir`** — "Ağır hasar / pert nedir? Pert araç alınır mı?" sorgusu.

Stratejik çıpa uyumu: net-new içerik → boilerplate/ölçekli-şablon riski yok; her sayfa
kullanıcıyı `/hesapla`'ya köprüler; dürüst, resmî-TSB-çıpalı ses korunur.

## Kapsam

**Dahil:**
- `lib/guides.ts`'e 2 yeni `Guide` entry (mevcut tip ve ses birebir korunur).
- Çift yönlü iç linkleme: yeni rehberler mevcut rehberlere `related` ile bağlanır **ve**
  iki mevcut rehbere yeni rehberlerin geri-linki eklenir (hub/spoke güçlendirme).
- `lib/guides.test.ts`: beklenen rehber sayısı 5 → 7; yeni slug'ların varlığı assert edilir.
- Her yeni rehberde `updated: 2026-06-27` (tazelik damgası).

**Kapsam dışı (YAGNI):**
- 3. rehber (`deger-kaybi-vs-piyasa-degeri`) — "hukuki/tazminat" guardrail'ine değdiği için
  bu döngüde değil; ileride ayrı değerlendirilir.
- Yeni bileşen/sayfa/route (gerekmiyor — her şey `GUIDES`'tan türüyor).
- Backend değişikliği.

## İçerik taslakları

> Kopya uygulama sırasında yazılır; kullanıcı doğruluk + ton için inceler. Her rehber:
> title (`… | Tramerli`), h1, description (>20 char), intro, **3 bölüm**, **2-3 FAQ**,
> `cta.lead` (→ /hesapla), `related`, `updated`.

### 1. `tramer-kac-yil-tutulur`
- **title:** "Tramer Kaydı Kaç Yıl Tutulur, Silinir mi? | Tramerli"
- **h1:** "Tramer kaydı kaç yıl tutulur, silinir mi?"
- **Açı (dürüst):** Kayıtlar resmî olarak silinmez (yaklaşık 2003'ten beri tutulur). Ama
  kaydın *güncel değere etkisi* sabit değildir — araç yıllar içinde amortismana uğradıkça
  aynı oranın TL karşılığı küçülür. "Silinme" beklemek yerine etkinin nasıl azaldığını anlat.
- **Bölümler:** (a) "Tramer kaydı silinir mi, zaman aşımı var mı?" (b) "Kayıt kalıcıysa değer
  hep mi düşük kalır?" — etki oransal, amortismanla küçülür (c) "Eski bir tramerin bugünkü
  etkisini görmek" → hesaplayıcıya köprü.
- **FAQ:** "Tramer kaydı zaman aşımına uğrar mı?" · "10 yıl önceki tramer hâlâ değer düşürür mü?"
- **related:** `tramer-nedir`, `tramer-deger-dusurur-mu`

### 2. `agir-hasar-pert-nedir`
- **title:** "Ağır Hasar ve Pert Kaydı Nedir? Pert Araç Alınır mı? | Tramerli"
- **h1:** "Ağır hasar ve pert kaydı nedir?"
- **Açı (dürüst, güvenlik-önce):** Hafif tramer ≠ ağır hasar/pert. "Pert" = sigortacının
  onarımı ekonomik bulmadığı (ekonomik pert) ya da total kabul ettiği durum; tescile/ruhsata
  işlenir. Değer ve güvenlik etkisi ciddi → ekspertiz şart. Tramerli bir ön-referans verir,
  ağır kayıtta uzman tespitinin yerini tutmaz.
- **Bölümler:** (a) "Pert ne demek? (ekonomik pert / total)" (b) "Ağır hasar değeri ne kadar
  düşürür?" — tür orandan önemli (c) "Pert/ağır hasarlı araç alınır mı?" — ekspertiz vurgusu.
- **FAQ:** "Pert kaydı silinir mi?" · "Pert araca kasko/sigorta yapılır mı?"
- **related:** `tramerli-arac-alinir-mi`, `tramer-deger-dusurur-mu`

## İç linkleme (hub/spoke)

Yeni rehberler yukarıdaki `related` ile mevcutlara bağlanır. Ek olarak iki geri-link:
- `tramer-nedir`.related → `tramer-kac-yil-tutulur` eklenir.
- `tramerli-arac-alinir-mi`.related → `agir-hasar-pert-nedir` eklenir.

(Test `related` slug'larının gerçek rehbere işaret ettiğini ve kendine-link olmadığını zorlar.)

## Dürüstlük / guardrail

- "Pert" tanımı doğru ve abartısız; ağır kayıtta "ekspertiz şart" mesajı net.
- Hiçbir rehber hukuki "değer kaybı tazminatı" hesabı iddia etmez; Tramerli piyasa/referans
  değeri verir (mevcut faq.ts ile tutarlı).
- Ses fluff-suz, resmî-TSB-çıpalı; her sayfa cevabı engellemeden `/hesapla`'ya köprüler.

## Test (TDD)

1. **Red:** `lib/guides.test.ts` — beklenen sayı 7'ye çıkar; `tramer-kac-yil-tutulur` ve
   `agir-hasar-pert-nedir` slug'larının `GUIDES`'ta var olduğunu assert et.
2. **Green:** iki entry'yi (+ iki geri-link) ekle.
3. Mevcut yapısal testler (alanlar dolu, related kırık değil, faq≥2, updated formatı) yeni
   rehberleri otomatik kapsar.

## Dokunulan dosyalar

- `lib/guides.ts` — 2 yeni entry + 2 geri-link.
- `lib/guides.test.ts` — sayı + slug varlık assertion'ları.
- `ROADMAP.md` — #4 maddesini güncelle/işaretle (tamamlananlara taşı).

Yeni route/bileşen/sitemap/JSON-LD değişikliği **gerekmez** (hepsi `GUIDES`'tan türer).
