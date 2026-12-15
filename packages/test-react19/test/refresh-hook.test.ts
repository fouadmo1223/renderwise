/* eslint-disable @typescript-eslint/no-explicit-any */
// Vite and Next install React Refresh's stub hook before RenderWise loads. Its inject() returns an id
// and forgets the renderer, which is the object React edits state through. RenderWise must keep it.
import { expect, it } from "vitest";
import { FiberHookSource } from "../../react/src/source";
import { installHook } from "../../react/src/hook";

it("keeps the renderer when React Refresh's stub hook was there first, so edits still work", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  let next = 0;
  (globalThis as any).__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    renderers: new Map(), // stays empty, like React Refresh's
    supportsFiber: true,
    inject: () => next++,
    onScheduleFiberRoot() {},
    onCommitFiberRoot() {},
    onCommitFiberUnmount() {},
  };
  installHook();
  const React: any = await import("react");
  const dom = await import("react-dom/client");
  const src = new FiberHookSource({ onBatch: () => {}, privacy: "values" });
  expect(src.start()).toBe(true);
  function Counter() {
    const [n] = React.useState(1);
    return React.createElement("p", null, `n=${n}`);
  }
  const el = document.body.appendChild(document.createElement("div"));
  const root = dom.createRoot(el);
  React.act(() => root.render(React.createElement(Counter)));
  expect((globalThis as any).__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers.size).toBe(0);
  const insp = src.inspector();
  const id = insp.tree().roots[0]!.id;
  expect(insp.inspect(id)!.canEdit).toBe(true);
  React.act(() => {
    expect(insp.edit(id, { type: "hook", index: 0 }, 5)).toBeNull();
  });
  expect(el.textContent).toBe("n=5");
  src.dispose();
});
