import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = (p: string) => path.resolve(here, "../../packages", p);

// Use package sources directly in the demo so no build step is needed while developing.
export default defineConfig({
  plugins: [react()],
  // Lets the panel build "open in editor" links (absolute folder of this app).
  define: { __PROJECT_ROOT__: JSON.stringify(here) },
  resolve: {
    alias: [
      { find: /^@renderwise\/core$/, replacement: pkg("core/src/index.ts") },
      { find: /^@renderwise\/react\/init$/, replacement: pkg("react/src/init.ts") },
      { find: /^@renderwise\/react$/, replacement: pkg("react/src/index.ts") },
      { find: /^@renderwise\/panel$/, replacement: pkg("panel/src/index.ts") },
    ],
  },
  test: { environment: "jsdom", include: ["test/**/*.test.ts"] },
  server: { fs: { allow: [path.resolve(here, "../..")] } },
});
