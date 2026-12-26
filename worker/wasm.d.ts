// Wrangler .wasm dosyalarını derlenmiş modül olarak içe aktarır.
declare module "*.wasm" {
  const wasm: WebAssembly.Module;
  export default wasm;
}
