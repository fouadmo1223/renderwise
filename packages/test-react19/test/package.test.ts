/* eslint-disable @typescript-eslint/no-explicit-any */
// Uses the BUILT single package exactly like a user would: renderwise/init first, then renderwise.
import "renderwise/init";
import { expect, it } from "vitest";
import { startRenderWise } from "renderwise";

it("the published package works end to end (init + panel bundled together)", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const rw = startRenderWise({
    privacy: "values",
    onWarning: (m) => {
      throw new Error(m);
    },
  });
  expect(rw).toBeTruthy();
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  function Leaf(p: { n: number }) {
    return React.createElement("i", null, p.n);
  }
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  React.act(() => root.render(React.createElement(Leaf, { n: 1 })));
  React.act(() => root.render(React.createElement(Leaf, { n: 2 })));
  await new Promise((r) => setTimeout(r, 300));
  const pill = document
    .querySelector("[data-renderwise]")!
    .shadowRoot!.querySelector(".pill")!;
  expect(pill.textContent).toMatch(/[1-9]\d* renders/);
  rw?.destroy?.();
});
