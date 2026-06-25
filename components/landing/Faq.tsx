import { FAQ } from "@/lib/faq";

// Görünür FAQ bölümü. Native <details> kullanır: içerik kapalıyken bile
// DOM'da olduğu için Google görür ve FAQPage JSON-LD'siyle birebir eşleşir.
// "use client" gerekmez — accordion davranışı tarayıcının kendi özelliği.
export function Faq() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h2 className="mb-7 text-center font-serif text-2xl font-semibold tracking-tight text-[#152b46]">
        Sık sorulanlar
      </h2>
      <div className="space-y-2.5">
        {FAQ.map((item) => (
          <details
            key={item.question}
            className="group rounded-[10px] border border-border bg-card px-4 py-3.5"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold text-[#152b46] [&::-webkit-details-marker]:hidden">
              {item.question}
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
