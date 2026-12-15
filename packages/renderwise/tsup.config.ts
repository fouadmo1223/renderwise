import { defineConfig } from "tsup";
// One installable package: the internal @renderwise/* packages are bundled in.
export default defineConfig({
  entry: ["src/index.ts", "src/init.ts", "src/vite.ts", "src/next.ts", "src/bin.ts"],
  format: ["esm", "cjs"],
  dts: { resolve: true },
  clean: true,
  treeshake: true,
  noExternal: [/^@renderwise\//],
});
