import type { Metadata } from "next";

// /hesapla bir client component olduğu için metadata'yı export edemez.
// Bu server layout ona kendi başlığını ve canonical'ını kazandırır.
export const metadata: Metadata = {
  title: "Araç Değeri Hesapla — Tramer Etkili Güncel Kasko Değeri | Tramerli",
  description:
    "Aracınızı seçin, tramer kayıtlarınızı girin; TSB kasko değerinden tramer etkisi düşülmüş güncel değeri ücretsiz görün.",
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
