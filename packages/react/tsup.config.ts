import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/index.ts", "src/init.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  treeshake: true,
});
