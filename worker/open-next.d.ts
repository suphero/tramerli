// `.open-next/worker.js` yalnızca `npm run build` sonrasında vardır; lint ve typecheck
// ise CI'da build'den önce çalışır. Bu bildirim, dosya yokken içe aktarmayı tipler.
declare module "*/.open-next/worker.js" {
  const worker: {
    fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response>;
  };
  export default worker;
}
