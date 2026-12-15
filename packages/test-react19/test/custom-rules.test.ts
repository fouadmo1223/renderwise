/* eslint-disable @typescript-eslint/no-explicit-any */
// Custom rules through the BUILT package, the way a user writes them.
import "renderwise/init";
import { expect, it } from "vitest";
import { defineRule, startRenderWise } from "renderwise";

it("a custom rule shows up in the report the page builds", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const warnings: string[] = [];
  const rw = startRenderWise({
    onWarning: (m) => warnings.push(m),
    rules: [
      defineRule({
        id: "leaf-updates",
        check: (s) =>
          s.name === "Leaf" && s.updates >= 2
            ? {
                title: "Leaf updates a lot",
                what: "Leaf re-rendered at least twice.",
                fix: "Find what changes it.",
                whenNotToFix: "Not if the updates are expected.",
              }
            : null,
      }),
      { id: "Not Valid", check: () => null } as any,
    ],
  })!;
  expect(warnings.some((m) => m.includes("lower-case"))).toBe(true);

  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const Leaf = (p: { n: number }) => React.createElement("i", null, p.n);
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  for (let i = 0; i < 3; i++)
    React.act(() => root.render(React.createElement(Leaf, { n: i })));
  await new Promise((r) => setTimeout(r, 100));

  const report = (window as any).__RENDERWISE_API__.report();
  const mine = report.issues.find((i: any) => i.rule === "leaf-updates");
  expect(mine.title).toBe("Leaf updates a lot");
  expect(mine.fix).toBe("Find what changes it.");
  expect(mine.whenNotToFix).toContain("expected");

  React.act(() => root.unmount());
  rw.stop();
});
