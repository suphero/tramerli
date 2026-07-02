import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    // node_modules dışında repo içine düşen geçici çalışma kopyaları
    // (ör. .claude/worktrees/*) test taramasına girmesin.
    exclude: ["**/node_modules/**", "**/.claude/**", "**/.next/**", "**/.open-next/**"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
