import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { vi } from "vitest";
import { createBlood } from "../worker/blood";

// Kaynaktan eski bir derleme yanıltır: yerelde atlanır, CI'da (`check` önce derler) atlanmaz.
const wasmFile = "blood/dist/tramerli.wasm";
const builtAt = existsSync(wasmFile) ? statSync(wasmFile).mtimeMs : 0;
const isFresh = readdirSync("blood")
  .filter((name) => name.endsWith(".blood"))
  .every((name) => statSync(`blood/${name}`).mtimeMs <= builtAt);

export const skipRealWasm = !isFresh && !process.env.CI;

/** `npm run build:blood` çıktısını Worker'daki döngüyle çalıştırır. */
export function loadBlood() {
  let instance: WebAssembly.Instance | undefined;
  const instantiate = vi.fn((module: WebAssembly.Module) => (instance = new WebAssembly.Instance(module, {})));
  const blood = createBlood(new WebAssembly.Module(readFileSync(wasmFile)), instantiate);
  const memoryBytes = () => (instance?.exports.memory as WebAssembly.Memory).buffer.byteLength;
  return { blood, instantiate, memoryBytes };
}
