import type { Metadata } from "next";

// /hesapla bir client component olduğu için metadata'yı export edemez.
// Bu server layout ona kendi başlığını ve canonical'ını kazandırır.
export const metadata: Metadata = {
  title: "Araç Değeri Hesaplama — Tramer Etkili Güncel Değer | Tramerli",
  description:
    "Aracınızı seçin, tramer kayıtlarınızı girin; resmî TSB kasko değerinden tramer etkisi düşülmüş güncel piyasa değerini ücretsiz hesaplayın. Kayıt yok.",
  alternates: {
    canonical: "/hesapla",
  },
};

export default function HesaplaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
