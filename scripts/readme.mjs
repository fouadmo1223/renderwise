/* global console, process */
// Regenerates the generated sections of README.md (rules, options, packages).
// Works the same on Windows, macOS and Linux.
import { spawnSync } from "node:child_process";
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...env },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("pnpm", ["--filter", "./packages/core", "build"]);
run(
  "pnpm",
  ["--filter", "@renderwise/demo-react", "exec", "vitest", "run", "test/readme.test.ts"],
  {
    UPDATE_README: "1",
  },
);
console.log("README.md updated.");
