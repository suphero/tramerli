// Sayfalar D1 hatasını yutup eksik veriyle 200 dönebilir; giriş böyle bir yanıtı
// saklamamak için hatayı buradan öğrenir. İzleme yalnızca gözler: sonuçlar ve
// hatalar çağırana aynen ulaşır.

/** Yeni bir ifade ya da oturum döndüren metotlar; sonuçları da izlenmeli. */
const RETURNS_D1_OBJECT = new Set<PropertyKey>(["prepare", "bind", "withSession"]);

/**
 * `DB`'si izlenen bir env kopyası ve o ana kadar D1 hatası olup olmadığı.
 * İstek başına bir kez çağrılır: lib/db.ts'deki React cache() DB nesnesini anahtar
 * olarak kullandığından sarmalayıcı istek boyunca aynı kalmalıdır.
 */
export function trackDb(env: Env): { env: Env; failed: () => boolean } {
  if (!env.DB) return { env, failed: () => false };

  let failed = false;
  const DB = observe(env.DB, new WeakMap(), () => {
    failed = true;
  });
  return { env: { ...env, DB }, failed: () => failed };
}

function observe<T extends object>(target: T, natives: WeakMap<object, object>, onFailure: () => void): T {
  const proxy = new Proxy(target, {
    get(_target, key) {
      const member: unknown = Reflect.get(target, key, target);
      if (typeof member !== "function") return member;

      return (...args: unknown[]) => {
        try {
          // batch() sarmalanmış ifadeleri tanımaz, yerel olanları ister.
          const nativeArgs = key === "batch" ? [(args[0] as object[]).map((s) => natives.get(s) ?? s)] : args;
          // Yerel binding, `this` kendisi değilse "Illegal invocation" fırlatır.
          const result: unknown = Reflect.apply(member, target, nativeArgs);
          if (result instanceof Promise) result.catch(onFailure);
          return RETURNS_D1_OBJECT.has(key) ? observe(result as object, natives, onFailure) : result;
        } catch (error) {
          onFailure();
          throw error;
        }
      };
    },
  });
  natives.set(proxy, target);
  return proxy;
}
