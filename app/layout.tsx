import type { Metadata } from "next";
import { Geist, Geist_Mono, Fraunces } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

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
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
