import { defineConfig } from "vitest/config";
export default defineConfig({
  // The Next.js demo's .tsx files use the automatic JSX runtime.
  esbuild: { jsx: "automatic" },
  test: { environment: "jsdom", include: ["test/**/*.test.ts"] },
});
