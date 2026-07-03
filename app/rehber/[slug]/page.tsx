import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getGuide, GUIDE_SLUGS } from "@/lib/guides";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { GuideArticle } from "@/components/GuideArticle";
import { JsonLd } from "@/components/JsonLd";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDE_SLUGS.map((slug) => ({ slug }));
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  return pageMetadata({
    title: guide.title,
    description: guide.description,
    path: `/rehber/${slug}`,
  });
}

export default async function Page({ params }: { params: Params }) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const url = `${SITE_URL}/rehber/${slug}`;
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.h1,
    description: guide.description,
    inLanguage: "tr-TR",
    datePublished: guide.updated,
    dateModified: guide.updated,
    mainEntityOfPage: url,
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
      <JsonLd data={articleJsonLd} />
      {guide.faq.length > 0 && <JsonLd data={faqJsonLd} />}
      <Breadcrumbs
        items={[
          { name: "Ana sayfa", href: "/" },
          { name: "Rehber", href: "/rehber" },
          { name: guide.h1, href: `/rehber/${slug}` },
        ]}
      />
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{guide.h1}</h1>
      </header>
      <GuideArticle guide={guide} />
    </main>
  );
}
