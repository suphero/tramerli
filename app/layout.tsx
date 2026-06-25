import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Tramerli — Aracınız bugün ne eder?",
  description:
    "Aracınızın resmî TSB kasko değerinden tramer etkisini düşüp güncel değerini ücretsiz hesaplayın.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Tramerli — Aracınız bugün ne eder?",
    description:
      "Tramer kaydınızı girin, aracınızın güncel kasko değerini saniyeler içinde görün.",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "tr_TR",
    type: "website",
  },
};

// Site geneli kimlik: WebSite + Organization. Arama motorlarına markayı
// tek bir varlık olarak tanıtır; SearchAction ileride site içi arama gelirse eklenebilir.
const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      inLanguage: "tr-TR",
      description:
        "Aracınızın resmî TSB kasko değerinden tramer etkisini düşüp güncel değerini ücretsiz hesaplayın.",
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <JsonLd data={siteJsonLd} />
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
