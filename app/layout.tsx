import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  metadataBase: new URL("https://tramerli.com"),
  title: "Tramerli — Aracınız bugün ne eder?",
  description:
    "Aracınızın resmî TSB kasko değerinden tramer etkisini düşüp güncel değerini ücretsiz hesaplayın.",
  openGraph: {
    title: "Tramerli — Aracınız bugün ne eder?",
    description:
      "Tramer kaydınızı girin, aracınızın güncel kasko değerini saniyeler içinde görün.",
    url: "https://tramerli.com",
    siteName: "Tramerli",
    locale: "tr_TR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
