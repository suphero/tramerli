import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// Blood sayfalarının React adalarını ve CSS'ini derler. OpenNext assets klasörünü silip
// yeniden yarattığı için ondan sonra çalışır (package.json, "build").
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "NEXT_PUBLIC_");
  return {
    root: __dirname,
    base: "/_b/",
    publicDir: false, // public/ dosyalarını Next zaten yayımlıyor
    plugins: [react()],
    resolve: { alias: { "@": __dirname } },
    define: {
      "process.env.NEXT_PUBLIC_GA_ID": JSON.stringify(env.NEXT_PUBLIC_GA_ID ?? ""),
    },
    build: {
      outDir: path.join(__dirname, ".open-next/assets/_b"),
      emptyOutDir: true,
      assetsDir: "",
      assetsInlineLimit: 0,
      manifest: true,
      chunkSizeWarningLimit: 650, // çoğu recharts; Next sayfasında da ilk yüklemededir
      rolldownOptions: { input: path.join(__dirname, "islands/main.tsx") },
    },
  };
});
