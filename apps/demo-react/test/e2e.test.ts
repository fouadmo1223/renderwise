/* eslint-disable @typescript-eslint/no-explicit-any */
// Keep this first: the hook must exist before react-dom is evaluated.
import "@renderwise/react/init";
import { expect, it } from "vitest";
import { detectIssues, summarize } from "@renderwise/core";

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));

it("detects the demo's planted bugs, and 'Apply fixes' removes them", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { startRenderWise } = await import("@renderwise/panel");
  const { App } = await import("../src/App");
  const act = (fn: () => void) => React.act(fn);

  const rl = startRenderWise({
    onWarning: (m) => {
      throw new Error(m);
    },
  })!;
  expect(rl).toBeTruthy();
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  act(() => root.render(React.createElement(App)));

  const bump = () =>
    [...el.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Bump counter"),
    )!;
  const box = (label: string) =>
    [...el.querySelectorAll("label")]
      .find((l) => l.textContent?.includes(label))!
      .querySelector("input")!;
  act(() => box("Ticker").click()); // switch the 100ms ticker off: keep the test deterministic

  rl.clear();
  for (let i = 0; i < 6; i++) act(() => bump().click());
  await tick();
  const before = detectIssues(summarize(rl.store.snapshot()));
  const rules = before.map((i) => `${i.rule}:${i.component}`);
  expect(rules).toContain("unstable-prop:ProductCard");
  expect(rules).toContain("unstable-callback:ProductCard");
  expect(rules).toContain("parent-driven-render:Header");
  expect(rules).toContain("slow-render:SlowChart");

  act(() => box("Apply fixes").click());
  rl.clear();
  for (let i = 0; i < 6; i++) act(() => bump().click());
  await tick();
  const events = rl.store.snapshot();
  const after = detectIssues(summarize(events)).map((i) => `${i.rule}:${i.component}`);
  expect(after).not.toContain("unstable-prop:ProductCard");
  expect(after).not.toContain("unstable-callback:ProductCard");
  expect(after).not.toContain("parent-driven-render:Header");
  expect(after).not.toContain("slow-render:SlowChart");
  expect(
    events.filter((e) => e.component.name === "ProductCard" && e.phase === "update"),
  ).toHaveLength(0);

  rl.stop();
});

it("playground: editing a prop re-renders the card; parent re-render does not, until a new object is passed", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { startRenderWise } = await import("@renderwise/panel");
  const { Playground } = await import("../src/Playground");
  const act = (fn: () => void) => React.act(fn);
  const rl = startRenderWise({
    onWarning: (m) => {
      throw new Error(m);
    },
  })!;
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  act(() => root.render(React.createElement(Playground)));
  const updates = () =>
    rl.store
      .snapshot()
      .filter((e) => e.component.name === "ProfileCard" && e.phase === "update");
  const parentBtn = () =>
    [...el.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Re-render parent"),
    )!;
  rl.clear();

  // 1) a parent re-render with identical props: memo blocks the card
  for (let i = 0; i < 3; i++) act(() => parentBtn().click());
  expect(updates()).toHaveLength(0);

  // 2) changing the score prop re-renders the card, cause = props
  const score = el.querySelector('input[type="number"]') as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )!.set!;
  act(() => {
    setter.call(score, "42");
    score.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const u = updates();
  expect(u).toHaveLength(1);
  expect(u[0]!.causes.map((c) => c.kind)).toContain("props");

  // 3) "new object every render" + parent re-render: the card re-renders because of theme
  const box = [...el.querySelectorAll("label")]
    .find((l) => l.textContent?.includes("New object"))!
    .querySelector("input")!;
  act(() => box.click());
  rl.clear();
  for (let i = 0; i < 4; i++) act(() => parentBtn().click());
  expect(updates()).toHaveLength(4);
  const themeChange = updates()
    .flatMap((e) => e.causes)
    .flatMap((c) => c.propChanges ?? [])
    .find((p) => p.name === "theme");
  expect(themeChange).toBeTruthy();
  rl.stop();
});
