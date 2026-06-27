# Tramerli — Teknik Temizlik Batch'i

**Tarih:** 2026-06-27
**Durum:** Taslak (onay bekliyor)
**Repo:** tramerli-frontend
**Domain:** tramerli.com · Marka: **Tramerli**

**Bağlam:** ROADMAP'in "Teknik temizlik (küçük, fırsat buldukça)" bölümü. Beş bağımsız,
mekanik düzeltme. Davranış değişikliği yok; kurumsal palet token tutarlılığı + lint
baseline temizliği + recharts bundle ölçümü. Tek geçişte yapılır.

## Amaç

Kurumsal redesign sonrası kalan token/renk tutarsızlıklarını kapatmak ve lint
baseline'ını sıfırlamak — böylece sonraki feature çalışmalarında gürültü olmaz.

## Kapsam ve kararlar

### 1. Favicon → birincil marka rengi
`app/icon.svg` içinde eski lacivert `#1e3a5f` (5 yerde: bg rect, 2 cam, 2 jant göbeği)
→ yeni birincil `#102A47`. Kırmızı çarpışma yıldızı (`#e0322b`) bilinçli korunur (bu
turun kapsamı sadece lacivert hizalama).

### 2. `--navy-3` token'ı — KALDIR
`globals.css`'te tanımlı (`:78`) + maplenmiş (`:17`) ama hiçbir component kullanmıyor.
Karar: **kaldır** (YAGNI). İleride navy-hover gerekirse geri eklenir.

### 3. Inline hex → token
shadcn `-foreground` idiomuyla tutarlı üç yeni token; arbitrary value'lar utility'ye döner:

| Hex | Token | Utility | Kullanım |
|-----|-------|---------|----------|
| `#21160A` | `--gold-foreground` | `text-gold-foreground` | altın butonlarda metin (×4) |
| `#9FB0C6` | `--navy-foreground` | `text-navy-foreground` | navy yüzeyde ana metin (×2) |
| `#7E8DA3` | `--navy-muted-foreground` | `text-navy-muted-foreground` | navy yüzeyde sönük/legal metin (×1) |

Dosyalar: `globals.css` (`:root` + `@theme inline`), `SiteFooter.tsx`, `SiteHeader.tsx`,
`GuideCtaCard.tsx`, `ClosingCTA.tsx`, `ResultCard.tsx`, `landing/Hero.tsx`.

### 4. Recharts bundle — SADECE ölç + düşük-risk optimize
`recharts@3` v3'ün iç redux store'u yüzünden `@reduxjs/toolkit` + `redux` +
`react-redux` + `d3-*` transitive geliyor (tek kullanım: `ValueChart.tsx`).
Karar: bu turda **sadece** bundle katkısını ölç + `next.config` `optimizePackageImports`
dene + delta'yı raporla. Tam rip-and-replace (elle SVG grafik) ayrı bir ROADMAP maddesi
+ kendi spec'i olur — bu batch'e dahil değil.

### 5. Lint baseline → sıfır
- `lib/catalog.test.ts:30` `(fetch as any)` → `vi.mocked(fetch)` (no-explicit-any error).
- 3 test dosyasında kullanılmayan `describe` import'u kaldır.
- `app/hesapla/[year]/page.tsx:6` kullanılmayan `SITE_URL` import'u kaldır.
- Hedef: `npm run lint` → `0 problems`.

## Doğrulama

- `npm run lint` → 0 hata, 0 uyarı.
- `npm test` → tüm testler yeşil (özellikle `catalog.test.ts`).
- Recharts için: build output'ta ilgili route'ların First Load JS delta'sı raporlanır.

## Stratejik çıpa uyumu

Saf teknik borç temizliği; kullanıcıya görünen davranış değişmez. "Cevap önce" ve
guardrail'lara dokunmaz.
