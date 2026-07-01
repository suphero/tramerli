// Port of internal/domain/slug.go (Slugify) + internal/api/slug.go (slugMaps).
const TR: Record<string, string> = {
  "ç": "c", "Ç": "c", "ğ": "g", "Ğ": "g", "ı": "i", "İ": "i",
  "ö": "o", "Ö": "o", "ş": "s", "Ş": "s", "ü": "u", "Ü": "u",
};

export function slugify(input: string): string {
  const s = input.replace(/[çÇğĞıİöÖşŞüÜ]/g, (c) => TR[c] ?? c).toLowerCase();
  let out = "";
  let prevDash = false;
  for (const r of s) {
    if ((r >= "a" && r <= "z") || (r >= "0" && r <= "9")) {
      out += r;
      prevDash = false;
    } else if (out.length > 0 && !prevDash) {
      out += "-";
      prevDash = true;
    }
  }
  return out.replace(/-+$/, "");
}

export type SlugMaps = { slugByCode: Map<number, string>; codeBySlug: Map<string, number> };

export function slugMaps(items: { code: number; name: string }[]): SlugMaps {
  const order = [...items].sort((a, b) => a.code - b.code); // ascending code order (deterministic)
  const slugByCode = new Map<number, string>();
  const codeBySlug = new Map<string, number>();
  for (const it of order) {
    let base = slugify(it.name);
    if (base === "") base = String(it.code);
    let slug = base;
    for (let attempt = 0; ; attempt++) {
      if (!codeBySlug.has(slug)) break;
      slug = attempt === 0 ? `${base}-${it.code}` : `${base}-${it.code}-${attempt + 1}`;
    }
    slugByCode.set(it.code, slug);
    codeBySlug.set(slug, it.code);
  }
  return { slugByCode, codeBySlug };
}
