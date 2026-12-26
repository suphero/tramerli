import Link from "next/link";

export function GuideCtaCard({ lead }: { lead: string }) {
  return (
    <aside className="my-6 rounded-2xl bg-primary p-6 text-center text-primary-foreground">
      <p className="mx-auto max-w-md text-base font-medium">{lead}</p>
      <Link
        href="/hesapla"
        prefetch={false}
        className="mt-4 inline-block rounded-xl bg-gold px-6 py-3 text-base font-bold text-gold-foreground transition-colors hover:bg-gold-deep hover:text-white"
      >
        Ücretsiz Hesapla →
      </Link>
    </aside>
  );
}
