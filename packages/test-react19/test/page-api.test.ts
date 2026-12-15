/* eslint-disable @typescript-eslint/no-explicit-any */
// The page side of `renderwise record`: window.__RENDERWISE_API__.
import "renderwise/init";
import { expect, it } from "vitest";
import { startRenderWise } from "renderwise";

it("exposes a report API while running and removes it on stop", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const w = window as any;
  expect(w.__RENDERWISE_API__).toBeUndefined();
  const rw = startRenderWise({
    onWarning: (m) => {
      throw new Error(m);
    },
  })!;
  expect(typeof w.__RENDERWISE_API__.report).toBe("function");

  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  const Leaf = (p: { n: number }) => React.createElement("i", null, p.n);
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  React.act(() => root.render(React.createElement(Leaf, { n: 1 })));
  React.act(() => root.render(React.createElement(Leaf, { n: 2 })));
  await new Promise((r) => setTimeout(r, 100));

  const report = w.__RENDERWISE_API__.report("pr-1");
  expect(report.format).toBe("renderwise-report");
  expect(report.label).toBe("pr-1");
  expect(report.components.some((c: any) => c.name === "Leaf")).toBe(true);
  w.__RENDERWISE_API__.clear();
  expect(w.__RENDERWISE_API__.report().totals.renders).toBe(0);

  React.act(() => root.unmount());
  rw.stop();
  expect(w.__RENDERWISE_API__).toBeUndefined();
});
