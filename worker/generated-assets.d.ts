// `worker/generated/assets.json` yalnızca `npm run build` sonrasında vardır (scripts/write-assets.mjs);
// lint ve typecheck ise CI'da build'den önce çalışır. Bu bildirim, dosya yokken içe aktarmayı tipler.
declare module "*/generated/assets.json" {
  const assets: { css: string[]; js: string[]; ga_id: string };
  export default assets;
}
