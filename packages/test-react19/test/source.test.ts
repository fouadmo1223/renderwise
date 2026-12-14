/* eslint-disable @typescript-eslint/no-explicit-any */
import "../../react/src/init";
import { expect, it } from "vitest";
import type { RenderEvent } from "@renderwise/core";
import { FiberHookSource } from "../../react/src/source";

it("React 19: records where each component is used (call site) from _debugStack", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const events: RenderEvent[] = [];
  const src = new FiberHookSource({
    onBatch: (b) => events.push(...b),
    onError: (e) => {
      throw e;
    },
  });
  expect(src.start()).toBe(true);
  function Leaf() {
    return React.createElement("i", null, "x");
  }
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  React.act(() => root.render(React.createElement(Leaf)));
  const leaf = events.find((e) => e.component.name === "Leaf" && e.phase === "mount")!;
  expect(leaf.source).toBeTruthy();
  expect(leaf.source!.file).toContain("source.test");
  expect(leaf.source!.line).toBeGreaterThan(0);
  expect(leaf.source!.tier).toBe("A");
  expect(leaf.source!.mapped).toBe(false);
  src.dispose();
});
