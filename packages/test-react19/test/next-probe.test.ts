/* eslint-disable @typescript-eslint/no-explicit-any */
// Loads a BUILT and RUNNING Next.js app in jsdom (scripts on) and checks that renderwise starts,
// shows its pill after hydration and counts clicks. Skipped unless PROBE_URL is set:
//   (cd apps/demo-next-pages && RENDERWISE_HOSTED=1 pnpm build && pnpm start -p 3101) &
//   PROBE_URL=http://localhost:3101 pnpm exec vitest run test/next-probe.test.ts
import { expect, it } from "vitest";
import { JSDOM, VirtualConsole } from "jsdom";

const URL_ = process.env.PROBE_URL;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

it.skipIf(!URL_)(
  "the hosted Next.js build hydrates and renderwise counts renders",
  async () => {
    const errors: string[] = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on("jsdomError", (e: Error) => errors.push(e.message));
    virtualConsole.on("error", (...a: unknown[]) => errors.push(a.map(String).join(" ")));
    const dom = await JSDOM.fromURL(URL_!, {
      runScripts: "dangerously",
      resources: "usable",
      pretendToBeVisual: true,
      virtualConsole,
      beforeParse(w: any) {
        // jsdom lacks a few Web APIs that Next.js and React DOM expect.
        for (const k of [
          "TextEncoder",
          "TextDecoder",
          "ReadableStream",
          "WritableStream",
          "TransformStream",
          "MessageChannel",
          "structuredClone",
        ])
          if (!w[k] && (globalThis as any)[k]) w[k] = (globalThis as any)[k];
      },
    });
    const doc = dom.window.document;
    const pillText = () =>
      (doc.querySelector("[data-renderwise]") as any)?.shadowRoot?.querySelector(".pill")
        ?.textContent as string | undefined;

    for (let i = 0; i < 60 && !pillText(); i++) await wait(250);
    const before = pillText();
    console.log("PROBE before:", before, "errors:", errors.length);
    expect(before).toMatch(/\d+ renders/);

    const bump = [...doc.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Bump"),
    )!;
    for (let i = 0; i < 3; i++) {
      bump.click();
      await wait(50);
    }
    await wait(600);
    const after = pillText();
    console.log("PROBE after 3 clicks:", after);
    const n = (s?: string) => Number(/(\d+) renders/.exec(s ?? "")?.[1] ?? 0);
    expect(n(after)).toBeGreaterThan(n(before));
    expect(errors).toEqual([]);
    dom.window.close();
  },
  60_000,
);
