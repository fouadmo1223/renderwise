/* eslint-disable @typescript-eslint/no-explicit-any */
// Spike 5: does RenderWise still work on code compiled by React Compiler?
// The same source is built twice (with and without babel-plugin-react-compiler) and rendered.
import "renderwise/init";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { transformSync } from "@babel/core";
import { afterAll, expect, it } from "vitest";
import { detectIssues, summarize } from "@renderwise/core";
import { startRenderWise } from "renderwise";

const SOURCE = `
import { useState } from "react";
export function Child({ label }) {
  return <span>{label}</span>;
}
export function Parent() {
  const [n, setN] = useState(0);
  return (
    <div>
      <button onClick={() => setN(n + 1)}>bump {n}</button>
      <Child label="static" />
    </div>
  );
}
`;

const dir = mkdtempSync(join(import.meta.dirname, ".compiled-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function build(name: string, compiler: boolean): string {
  const out = transformSync(SOURCE, {
    filename: `${name}.jsx`,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ["jsx"] },
    plugins: compiler ? [["babel-plugin-react-compiler", {}]] : [],
  });
  const file = join(dir, `${name}.jsx`);
  writeFileSync(
    file,
    `/* @jsxRuntime automatic */\n/* @jsxImportSource react */\n${out!.code}`,
  );
  return pathToFileURL(file).href;
}

async function run(url: string) {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const mod: any = await import(/* @vite-ignore */ url);
  const rw = startRenderWise({
    onWarning: (m) => {
      throw new Error(m);
    },
  })!;
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  React.act(() => root.render(React.createElement(mod.Parent)));
  rw.clear();
  const bump = el.querySelector("button")!;
  for (let i = 0; i < 6; i++) React.act(() => bump.click());
  await new Promise((r) => setTimeout(r, 60));
  const events = rw.store.snapshot();
  const issues = detectIssues(summarize(events)).map((i) => `${i.rule}:${i.component}`);
  const updates = (n: string) =>
    events.filter((e: any) => e.component.name === n && e.phase === "update");
  const result = {
    childUpdates: updates("Child").length,
    parentUpdates: updates("Parent").length,
    parentCompiled: updates("Parent").some((e: any) => e.component.compilerOptimized),
    childCompiled: events.some(
      (e: any) => e.component.name === "Child" && e.component.compilerOptimized,
    ),
    issues,
  };
  rw.stop();
  React.act(() => root.unmount());
  el.remove();
  return result;
}

it("without the compiler: Child re-renders with its parent and is flagged", async () => {
  const r = await run(build("plain", false));
  expect(r.parentUpdates).toBe(6);
  expect(r.childUpdates).toBe(6);
  expect(r.parentCompiled).toBe(false);
  expect(r.issues).toContain("parent-driven-render:Child");
});

it("with the compiler: RenderWise sees the compiled components and the skipped renders", async () => {
  const r = await run(build("compiled", true));
  // Parent still updates (its own state changed) and is recognised as compiler-optimized.
  expect(r.parentUpdates).toBe(6);
  expect(r.parentCompiled).toBe(true);
  // The compiler memoizes <Child label="static" />, so Child no longer re-renders.
  expect(r.childUpdates).toBe(0);
  expect(r.issues).not.toContain("parent-driven-render:Child");
});
