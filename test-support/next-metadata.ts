import { createRequire } from "node:module";
import type { Metadata, ResolvedMetadata } from "next";

type Accumulate = (
  route: string, items: [Metadata | null, null][], pathname: Promise<string>, context: object,
) => Promise<ResolvedMetadata>;

const require = createRequire(import.meta.url);

/** Layout ve sayfa metadata'sını Next'in kendi kurallarıyla birleştirir (devralınan başlıklar, mutlak adresler). */
export async function resolveMetadata(pathname: string, ...segments: Metadata[]): Promise<ResolvedMetadata> {
  // `server-only` Next dışında fırlatır; vi.mock, node_modules içinden yüklenen modüle ulaşmaz.
  const guard = require.resolve("server-only");
  require.cache[guard] ??= { id: guard, filename: guard, loaded: true, exports: {} } as NodeJS.Module;
  const { accumulateMetadata } = require("next/dist/lib/metadata/resolve-metadata") as { accumulateMetadata: Accumulate };
  const items = segments.map((metadata): [Metadata, null] => [metadata, null]);
  return accumulateMetadata(pathname, items, Promise.resolve(pathname), { trailingSlash: false, isStaticMetadataRouteFile: false });
}
