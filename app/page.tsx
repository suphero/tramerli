import { Hero } from "@/components/landing/Hero";
import { TrustBand } from "@/components/landing/TrustBand";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyTramerli } from "@/components/landing/WhyTramerli";
import { Faq } from "@/components/landing/Faq";
import { ClosingCTA } from "@/components/landing/ClosingCTA";
import { JsonLd } from "@/components/JsonLd";
import { BrowseByYear } from "@/components/BrowseByYear";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { FAQ } from "@/lib/faq";

// Aracın kendisini (ücretsiz, tarayıcıda çalışan hesaplayıcı) ve
// sık sorulanları arama motorlarına yapısal olarak tanıtır.
const webAppJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  alternateName: "Araç Değerleme",
  url: SITE_URL,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  inLanguage: "tr-TR",
  offers: { "@type": "Offer", price: "0", priceCurrency: "TRY" },
  description:
    "Aracınızı seçin, tramer kaydınızı girin; resmî TSB kasko değerinden tramer düşülmüş güncel piyasa değerini ücretsiz öğrenin. Arabam kaç para eder, saniyeler içinde.",
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
};

export default function Page() {
  return (
    <main className="w-full">
      <JsonLd data={webAppJsonLd} />
      <JsonLd data={faqJsonLd} />
      <Hero />
      <TrustBand />
      <HowItWorks />
      <WhyTramerli />
      <Faq />
      <BrowseByYear />
      <ClosingCTA />
    </main>
  );
}
