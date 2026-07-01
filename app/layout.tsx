import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const plex = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Arabam Kaç Para Eder? Tramer Etkili Araç Değerleme | Tramerli",
  description:
    "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Arabam Kaç Para Eder? Tramer Etkili Araç Değerleme | Tramerli",
    description:
      "Tramer kaydınızı girin, aracınızın güncel piyasa değerini saniyeler içinde görün. Ücretsiz araç değerleme.",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "tr_TR",
    type: "website",
  },
  // og:image / twitter:image come from the app/opengraph-image.png file
  // convention; X needs the explicit card type to render the large preview.
  twitter: {
    card: "summary_large_image",
    title: "Arabam Kaç Para Eder? Tramer Etkili Araç Değerleme | Tramerli",
    description:
      "Tramer kaydınızı girin, aracınızın güncel piyasa değerini saniyeler içinde görün. Ücretsiz araç değerleme.",
  },
};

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
        "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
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
    <html lang="tr" className={`${plex.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <JsonLd data={siteJsonLd} />
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
      {GA_ID && (
        <GoogleAnalytics
          gaId={GA_ID}
          debugMode={process.env.NODE_ENV !== "production"}
        />
      )}
    </html>
  );
}
