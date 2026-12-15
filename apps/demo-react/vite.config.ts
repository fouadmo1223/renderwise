import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
import renderwiseVite from "../../packages/renderwise/src/vite";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = (p: string) => path.resolve(here, "../../packages", p);

// RENDERWISE_HOSTED=1 is set only for the public Vercel demo: it needs React's DEVELOPMENT build
// (RenderWise is a dev tool and is off in production builds) and readable, unminified names.
const hosted = process.env.RENDERWISE_HOSTED === "1";

// Use package sources directly in the demo so no build step is needed while developing.
export default defineConfig({
  // The renderwise plugin gives the panel this app's folder and Vite's open-in-editor endpoint
  // (dev server only, so the hosted demo has no editor links).
  plugins: [react(), renderwiseVite()],
  build: { minify: hosted ? false : "esbuild" },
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
