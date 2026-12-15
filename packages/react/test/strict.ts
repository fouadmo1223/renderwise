import { beforeAll, describe, expect, it } from "vitest";
import type { RenderEvent } from "@renderwise/core";
import { FiberHookSource } from "../src/source";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface StrictLibs {
  React: any;
  act: (fn: () => void) => void;
  createRoot: (el: Element) => { render(n: unknown): void; unmount(): void };
  hydrateRoot: (el: Element, n: unknown) => { unmount(): void };
  renderToString: (n: unknown) => string;
}

// Spike 7: React Strict Mode double-invokes render functions in development, and hydration
// mounts components that already exist as server HTML. renderwise must count each commit once.
export function runStrictSuite(label: string, load: () => Promise<StrictLibs>) {
  describe(`StrictMode and hydration on ${label}`, () => {
    let L: StrictLibs;
    beforeAll(async () => {
      (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
      L = await load();
    });

    function collect() {
      const events: RenderEvent[] = [];
      const src = new FiberHookSource({
        onBatch: (b) => events.push(...b),
        onError: (e) => {
          throw e;
        },
      });
      expect(src.start()).toBe(true);
      const el = document.createElement("div");
      document.body.appendChild(el);
      return { events, src, el };
    }
    const named = (events: RenderEvent[], name: string, phase: string) =>
      events.filter((e) => e.component.name === name && e.phase === phase);

    function makeCounter() {
      const { React: R } = L;
      const state = { renders: 0, set: null as null | ((n: number) => void) };
      function Counter() {
        state.renders++;
        const [n, set] = R.useState(0);
        state.set = set;
        return R.createElement("button", null, n);
      }
      return { Counter, state };
    }

    it("StrictMode renders twice, but each commit is counted once", () => {
      const { React: R } = L;
      const { Counter, state } = makeCounter();
      const t = collect();
      const root = L.createRoot(t.el);
      L.act(() =>
        root.render(R.createElement(R.StrictMode, null, R.createElement(Counter))),
      );
      expect(named(t.events, "Counter", "mount")).toHaveLength(1);

      state.renders = 0;
      for (let i = 1; i <= 3; i++) L.act(() => state.set!(i));
      // React really did run the function more than 3 times (double invoke) ...
      expect(state.renders).toBeGreaterThan(3);
      // ... but renderwise reports exactly the 3 committed updates.
      const updates = named(t.events, "Counter", "update");
      expect(updates).toHaveLength(3);
      expect(updates[0]!.causes.map((c) => c.kind)).toEqual(["state"]);
      t.src.dispose();
      L.act(() => root.unmount());
    });

    it("hydrating server HTML inside StrictMode: one mount, then counted updates", () => {
      const { React: R } = L;
      const { Counter, state } = makeCounter();
      const tree = () => R.createElement(R.StrictMode, null, R.createElement(Counter));
      const t = collect();
      t.el.innerHTML = L.renderToString(tree());
      expect(t.el.innerHTML).toContain("<button>0</button>");
      state.renders = 0;
      let root!: { unmount(): void };
      L.act(() => {
        root = L.hydrateRoot(t.el, tree());
      });
      expect(named(t.events, "Counter", "mount")).toHaveLength(1);
      for (let i = 1; i <= 2; i++) L.act(() => state.set!(i));
      expect(named(t.events, "Counter", "update")).toHaveLength(2);
      expect(t.el.innerHTML).toContain("<button>2</button>");
      t.src.dispose();
      L.act(() => root.unmount());
    });
  });
}
