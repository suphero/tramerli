import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Üretim (Workers) ve CI UTC'dir; testler her makinede aynı saat diliminde koşar.
// Worker thread'leri TZ'yi kendileri değiştiremez, bu yüzden burada ayarlanır.
process.env.TZ = "UTC";

export default defineConfig({
  plugins: [react()],
  test: {
    // Varsayılan ortam jsdom (component + sayfa testleri). SAF MANTIK testleri
    // (lib/**, app/api/**, sitemap, scripts, components/turkey-map-paths) dosya
    // başında `// @vitest-environment node` docblock'u ile node ortamına geçer —
    // her jsdom kurulumu ~550ms sürüyor, DOM'a değmeyen testlerde bedava maliyet.
    // Yeni bir saf-mantık testi eklerken aynı docblock'u eklemeyi unutma.
    environment: "jsdom",
    // forks yerine threads: worker başlatma yükü daha düşük, env-ağırlıklı suite'te
    // biraz daha hızlı. (isolate:false denenemez — dosyalar arası state sızması 92
    // testi kırıyor; açmak için per-file cleanup gerekir, kazanç değmez.)
    pool: "threads",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    globalSetup: ["./test-support/keep-sqlite-loaded.mjs"],
    // node_modules dışında repo içine düşen geçici çalışma kopyaları
    // (ör. .claude/worktrees/*) test taramasına girmesin.
    exclude: ["**/node_modules/**", "**/.claude/**", "**/.next/**", "**/.open-next/**"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
