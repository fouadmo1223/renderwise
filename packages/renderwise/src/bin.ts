#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { main } from "./cli";
import type { BrowserLike, PageLike } from "./record";

async function launch(opts: { headed: boolean }): Promise<BrowserLike> {
  // Playwright is optional: it is only needed by `renderwise record`.
  const name = "playwright";
  type Pw = { chromium: { launch(o: { headless: boolean }): Promise<BrowserLike> } };
  let pw: Pw;
  try {
    const mod = (await import(/* @vite-ignore */ name)) as Pw & { default?: Pw };
    pw = mod.chromium ? mod : (mod.default as Pw);
  } catch {
    throw new Error(
      "Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium",
    );
  }
  return pw.chromium.launch({ headless: !opts.headed });
}

main(process.argv.slice(2), {
  readFile: (p) => readFileSync(p, "utf8"),
  writeFile: (p, t) => writeFileSync(p, t),
  out: (t) => console.log(t),
  err: (t) => console.error(t),
  warn: (t) => console.error(t),
  launch,
  loadScript: async (p) => {
    const mod = (await import(pathToFileURL(resolve(p)).href)) as {
      default?: (page: PageLike) => Promise<void> | void;
    };
    if (typeof mod.default !== "function") {
      throw new Error(
        `${p} must export a default function: export default async (page) => { ... }`,
      );
    }
    return mod.default;
  },
}).then((code) => {
  process.exitCode = code;
});
