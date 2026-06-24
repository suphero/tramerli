# Kaskom Frontend — Tasarım

**Tarih:** 2026-06-24
**Durum:** Onaylandı

## Amaç

Kullanıcının aracının marka/model/yılını ve geçmiş tramer kayıtlarını girip **güncel
tramerli kasko değerini** gördüğü, mobil-öncelikli, Türkçe, çok basit bir web arayüzü.
Backend (`kaskom-backend`) HTTP API'sini tüketir.

### Gün 1 kapsamı
- Sadece hesaplama akışı. Hesap/giriş, araç kaydetme **yok** (YAGNI).

## Stack & Mimari

- **Next.js (App Router) + TypeScript**, **Tailwind CSS + shadcn/ui**.
- Tamamen client-side render; tarayıcıdan **doğrudan** `NEXT_PUBLIC_API_URL`'e `fetch`.
- Veri yönetimi: client component'ler + `useState` (ekstra veri kütüphanesi yok).
- Mobil-öncelikli, responsive (mobilde tek kolon).

```
kaskom-frontend/                # ayrı git repo
├── app/
│   ├── layout.tsx              # <html lang="tr">, font, global stil
│   └── page.tsx                # ana hesaplama sayfası (client component)
├── components/
│   ├── VehicleSelect.tsx       # Marka → Model → Yıl kademeli select'ler
│   ├── TramerRows.tsx          # dinamik tramer satırları (ay+yıl + tutar)
│   ├── ResultCard.tsx          # sonuç kartı
│   └── ui/                     # shadcn bileşenleri (select, button, input, card, alert, label)
├── lib/
│   ├── api.ts                  # tipli API istemcisi
│   └── format.ts               # ₺ ve % biçimleme (Intl tr-TR)
├── Dockerfile                  # Next.js standalone
└── ...
```

## Backend API sözleşmesi (mevcut)

- `GET /brands` → `[{code:number, name:string}]`
- `GET /brands/{brand}/models` → `[{code:number, name:string}]`
- `GET /brands/{brand}/models/{model}/years` → `[number]`
- `POST /calculate`
  - body: `{brand_code:number, model_code:number, year:number, tramers:[{date:"YYYY-MM-DD", amount:number}]}`
  - yanıt: `{current_price:number, total_ratio:number, current_tramer:number, tramerli_value:number, warnings:string[]|null}`

## Akış & Durum

Sayfa durumu: `brandCode, modelCode, year, tramers[], result, loading, error`.

- **Kademeli seçim:** Marka seç → modeller yüklenir (model + yıl sıfırlanır). Model seç →
  yıllar yüklenir (yıl sıfırlanır). Yıl seç.
- **Tramer satırları:** her satır = Ay (1–12 dropdown) + Yıl (dropdown) + Tutar (₺ input).
  "+ Satır ekle" / her satırda sil. Tramer **opsiyoneldir** — 0 satırla Hesapla, tramersiz
  güncel değeri gösterir (`tramerli_value == current_price`).
- **Hesapla:** marka+model+yıl seçiliyken aktif. `POST /calculate` gönderir; her tramer
  satırının tarihi `YYYY-MM-01` olarak (seçilen ay+yıl) iletilir. Eksik (ay/yıl/tutar boş
  veya tutar ≤ 0) satırlar gönderimden önce atlanır; hiç geçerli satır yoksa boş `tramers`
  gider.

## Sonuç Kartı (ResultCard)

`POST /calculate` yanıtından:
- **Tramerli değer** — `tramerli_value`, büyük/vurgulu, ₺ biçimli (başlık rakamı).
- Güncel kasko değeri — `current_price`, ₺.
- Toplam tramer oranı — `total_ratio` × 100, `%` (örn. %25,6).
- Güncel tramer tutarı — `current_tramer`, ₺.
- `warnings` (varsa) — bilgi/uyarı kutusu (shadcn `alert`), her uyarı bir satır.

## Biçimleme (lib/format.ts)

- Para: `Intl.NumberFormat("tr-TR", {style:"currency", currency:"TRY", maximumFractionDigits:0})`.
- Oran: `Intl.NumberFormat("tr-TR", {style:"percent", maximumFractionDigits:1})` (0–1 aralığı).

## API istemcisi (lib/api.ts)

Tipli fonksiyonlar: `getBrands()`, `getModels(brandCode)`, `getYears(brandCode, modelCode)`,
`calculate(payload)`. Taban URL `process.env.NEXT_PUBLIC_API_URL`. Non-2xx yanıt → anlamlı
`Error` fırlatır (çağıran inline hata gösterir).

## Hata & Yükleme

- Select'ler ve Hesapla butonu için loading durumları (yüklenirken disable/spinner).
- Ağ/API hatası → sayfada inline hata mesajı (alert), işlem geri alınabilir.
- Boş/eksik tramer satırları sessizce atlanır (gönderim öncesi filtre).

## Test

- **Vitest + React Testing Library** (jsdom).
- `lib/format.ts`: ₺ ve % biçimleme birim testleri.
- `lib/api.ts`: `fetch` mock'lanarak endpoint URL'leri ve hata yolu testleri.
- Bir bileşen testi: marka/model/yıl seçimi + bir tramer satırı → Hesapla → mock'lanmış
  `/calculate` yanıtıyla sonuç kartının doğru değerleri (örn. tramerli değer) gösterdiği.

## Deploy

- **Dockerfile**: Next.js standalone çıktısı.
- Kök `kaskom/docker-compose.yml`'e `frontend` servisi eklenir; `NEXT_PUBLIC_API_URL`
  build/runtime'da backend'e işaret eder.

## Açıkça Kapsam Dışı (YAGNI)

- Kullanıcı hesabı / auth, araç ve sorgu kaydetme, geçmiş/grafik, bildirimler.
- Bu özellikler engellenmez ama şimdi yazılmaz.
