import Link from "next/link";
import type { Guide } from "@/lib/guides";
import { getGuide } from "@/lib/guides";
import { GuideCtaCard } from "@/components/GuideCtaCard";

export function GuideArticle({ guide }: { guide: Guide }) {
  return (
    <article>
      <p className="text-lg leading-relaxed text-foreground">{guide.intro}</p>

      {guide.sections.map((s, i) => (
        <section key={i} className="mt-6">
          {s.heading && (
            <h2 className="text-xl font-bold tracking-tight text-foreground">{s.heading}</h2>
          )}
          {s.body.map((p, j) => (
            <p key={j} className="mt-2 leading-relaxed text-muted-foreground">{p}</p>
          ))}
        </section>
      ))}

      <GuideCtaCard lead={guide.cta.lead} />

      {guide.faq.length > 0 && (
        <section aria-label="Sık sorulanlar" className="mt-8">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Sık sorulanlar</h2>
          <div className="mt-3 space-y-2.5">
            {guide.faq.map((item) => (
              <details
                key={item.question}
                className="group rounded-[10px] border border-border bg-card px-4 py-3.5"
              >
                <summary className="cursor-pointer list-none text-[15px] font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  {item.question}
                </summary>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {guide.related.length > 0 && (
        <section aria-label="İlgili rehberler" className="mt-8">
          <h2 className="text-base font-semibold text-foreground">İlgili rehberler</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {guide.related.map((slug) => {
              const r = getGuide(slug);
              if (!r) return null;
              return (
                <li key={slug}>
                  <Link
                    href={`/rehber/${slug}`}
                    prefetch={false}
                    className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-primary hover:bg-accent hover:text-accent-foreground transition-colors"
                  >
                    {r.h1}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </article>
  );
}
