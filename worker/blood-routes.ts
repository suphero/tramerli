// Bir isteğin Blood'a sorulup sorulmayacağı. BLOOD_ROUTES, açık route adlarının virgülle
// ayrılmış listesidir; boşsa ya da tanımsızsa bütün istekler Next'e gider.

/**
 * Yalnızca ön eleme: kesin eşleşmeyi Blood yapar ve almadığı isteği Next'e bırakır. Buradaki
 * koşul Blood'ınkinden dar olamaz, yoksa Blood'ın sunduğu bir adres sessizce Next'e gider.
 */
const ROUTES = [
  // blood/leaf.blood
  { name: "leaf", methods: ["GET", "HEAD"], path: /^\/hesapla\/\d{4}\/[^/]+\/[^/]+$/ },
  // blood/hub.blood
  { name: "brand", methods: ["GET", "HEAD"], path: /^\/hesapla\/\d{4}\/[^/]+$/ },
  // blood/calculate.blood
  { name: "calculate", methods: ["POST"], path: /^\/api\/calculate$/ },
];

export function isBloodRoute(req: Request, enabledNames: string | undefined): boolean {
  if (!enabledNames) return false;

  const enabled = enabledNames.split(",").map((name) => name.trim());
  const { pathname } = new URL(req.url);
  return ROUTES.some(({ name, methods, path }) => enabled.includes(name) && methods.includes(req.method) && path.test(pathname));
}
