/* eslint-disable @typescript-eslint/no-explicit-any */
// The Next.js demo's Store page (a client component), rendered in jsdom. Keeps the demo honest:
// its planted bugs must be detected, and "Apply fixes" must remove them.
import "renderwise/init";
import { expect, it } from "vitest";
import { detectIssues, summarize } from "@renderwise/core";
import { startRenderWise } from "renderwise";
import { Store } from "../../../apps/demo-next/app/Store";

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));

it("the Next demo's examples are detected, and 'Apply fixes' removes them", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const act = (fn: () => void) => React.act(fn);
  const rw = startRenderWise({
    onWarning: (m) => {
      throw new Error(m);
    },
  })!;
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  act(() => root.render(React.createElement(Store)));

  const bump = () =>
    [...el.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Bump counter"),
    )!;
  const box = (label: string) =>
    [...el.querySelectorAll("label")]
      .find((l) => l.textContent?.includes(label))!
      .querySelector("input")!;
  act(() => box("Live orders").click()); // stop the 250 ms updates so the test is deterministic

  rw.clear();
  for (let i = 0; i < 6; i++) act(() => bump().click());
  await tick();
  const before = summarize(rw.store.snapshot());
  const rules = detectIssues(before).map((i) => `${i.rule}:${i.component}`);
  expect(rules).toContain("unstable-callback:ProductRow");
  expect(rules).toContain("parent-driven-render:CartBadge");
  // The context example: the provider's value is a new object each render.
  const swatch = before.find((s) => s.name === "Swatch")!;
  expect(swatch.causeCounts.context ?? 0).toBeGreaterThan(0);

  act(() => box("Apply fixes").click());
  rw.clear();
  for (let i = 0; i < 6; i++) act(() => bump().click());
  await tick();
  const after = summarize(rw.store.snapshot());
  const left = detectIssues(after).map((i) => `${i.rule}:${i.component}`);
  expect(left).not.toContain("unstable-callback:ProductRow");
  expect(left).not.toContain("parent-driven-render:CartBadge");
  expect(after.find((s) => s.name === "Swatch")?.updates ?? 0).toBe(0);

  act(() => root.unmount());
  rw.stop?.();
});
