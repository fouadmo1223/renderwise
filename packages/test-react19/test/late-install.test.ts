/* eslint-disable @typescript-eslint/no-explicit-any */
// Spike 1 negative control: if the hook is installed AFTER react-dom loaded, nothing is observed.
import { expect, it } from "vitest";
import { FiberHookSource } from "../../react/src/source";
import { installHook } from "../../react/src/hook";
import type { RenderEvent } from "@renderwise/core";

it("late hook install observes nothing (so init must run first)", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  delete (globalThis as any).__REACT_DEVTOOLS_GLOBAL_HOOK__;
  const React: any = await import("react");
  const dom = await import("react-dom/client"); // evaluated with NO hook present
  installHook();
  const events: RenderEvent[] = [];
  new FiberHookSource({ onBatch: (b) => events.push(...b) }).start();
  const root = dom.createRoot(document.body.appendChild(document.createElement("div")));
  React.act(() => root.render(React.createElement("p")));
  expect(events).toHaveLength(0);
});
