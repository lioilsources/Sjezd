import { defineConfig } from "vitest/config";

// Relative base so the static build works on GitHub Pages under /<Repo>/.
export default defineConfig({
  base: "./",
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 1600 },
  test: { include: ["tests/**/*.test.ts"] },
});
