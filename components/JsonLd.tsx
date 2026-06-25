// schema.org JSON-LD'yi güvenli şekilde gömen yardımcı bileşen.
// `<` karakterini <'ye çevirmek XSS enjeksiyonunu engeller (Next.js önerisi).
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
