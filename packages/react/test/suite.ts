import { beforeAll, describe, expect, it } from "vitest";
import type { RenderEvent } from "@renderwise/core";
import { FiberHookSource } from "../src/source";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Libs {
  React: any;
  createRoot: (el: Element) => { render(n: unknown): void; unmount(): void };
  act: (fn: () => void) => void;
}

export function runSuite(label: string, load: () => Promise<Libs>) {
  describe(`fiber adapter on ${label}`, () => {
    let L: Libs;
    beforeAll(async () => {
      (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
      L = await load();
    });

    function setup(privacy: "shape" | "values" = "shape") {
      const events: RenderEvent[] = [];
      const src = new FiberHookSource({
        onBatch: (b) => events.push(...b),
        privacy,
        onError: (e) => {
          throw e;
        },
      });
      expect(src.start()).toBe(true);
      const el = document.createElement("div");
      document.body.appendChild(el);
      const root = L.createRoot(el);
      const render = (n: unknown) => L.act(() => root.render(n));
      return { events, src, root, render, el };
    }
    const byName = (events: RenderEvent[], name: string) =>
      events.filter((e) => e.component.name === name);
    const kinds = (e: RenderEvent) => e.causes.map((c) => `${c.kind}:${c.confidence}`);

    it("reports mount, then a confirmed state cause with the hook index", () => {
      const { React: R } = L;
      let setN!: (n: number) => void;
      function Counter() {
        const [, setOther] = R.useState("x");
        const [n, set] = R.useState(0);
        setN = set;
        void setOther;
        return R.createElement("p", null, n);
      }
      const t = setup();
      t.render(R.createElement(Counter));
      expect(byName(t.events, "Counter")[0]).toMatchObject({ phase: "mount" });
      L.act(() => setN(1));
      const upd = byName(t.events, "Counter")[1]!;
      expect(upd.phase).toBe("update");
      expect(upd.causes).toEqual([
        { kind: "state", confidence: "confirmed", hookIndexes: [1] },
      ]);
      t.src.dispose();
    });

    it("finds the unstable-object prop: new reference, same content, memo child", () => {
      const { React: R } = L;
      let bump!: () => void;
      const Child = R.memo(function ProductCard() {
        return R.createElement("i");
      });
      function Parent() {
        const [, s] = R.useState(0);
        bump = () => s((x: number) => x + 1);
        return R.createElement(Child, { productSettings: { currency: "USD" }, id: 7 });
      }
      const t = setup();
      t.render(R.createElement(Parent));
      L.act(() => bump());
      const upd = byName(t.events, "ProductCard")[1]!;
      expect(upd.component.isMemo).toBe(true);
      expect(kinds(upd)).toEqual(["parent:probable", "props:confirmed"]);
      const pc = upd.causes.find((c) => c.kind === "props")!.propChanges!;
      expect(pc).toHaveLength(1);
      expect(pc[0]).toMatchObject({
        name: "productSettings",
        kind: "object",
        referenceChanged: true,
        contentChanged: false,
      });
      expect(upd.component.parentId).toBe(byName(t.events, "Parent")[0]!.component.id);
      t.src.dispose();
    });

    it("memoized child with equal props does not render (no event)", () => {
      const { React: R } = L;
      let bump!: () => void;
      const Child = R.memo(function Quiet() {
        return R.createElement("i");
      });
      function Parent() {
        const [, s] = R.useState(0);
        bump = () => s((x: number) => x + 1);
        return R.createElement(Child, { id: 1 });
      }
      const t = setup();
      t.render(R.createElement(Parent));
      L.act(() => bump());
      expect(byName(t.events, "Quiet")).toHaveLength(1); // mount only
      t.src.dispose();
    });

    it("non-memo child re-rendered by parent with identical props: parent probable only", () => {
      const { React: R } = L;
      let bump!: () => void;
      function Plain() {
        return R.createElement("i");
      }
      function Parent() {
        const [, s] = R.useState(0);
        bump = () => s((x: number) => x + 1);
        return R.createElement(Plain);
      }
      const t = setup();
      t.render(R.createElement(Parent));
      L.act(() => bump());
      expect(kinds(byName(t.events, "Plain")[1]!)).toEqual(["parent:probable"]);
      t.src.dispose();
    });

    it("context change is confirmed", () => {
      const { React: R } = L;
      const Ctx = R.createContext(0);
      let set!: (n: number) => void;
      function Reader() {
        return R.createElement("b", null, R.useContext(Ctx));
      }
      function Provider() {
        const [v, s] = R.useState(0);
        set = s;
        return R.createElement(Ctx.Provider, { value: v }, R.createElement(Reader));
      }
      const t = setup();
      t.render(R.createElement(Provider));
      L.act(() => set(5));
      const upd = byName(t.events, "Reader")[1]!;
      expect(kinds(upd)).toContain("context:confirmed");
      t.src.dispose();
    });

    it("class forceUpdate with nothing observable is reported as unknown", () => {
      const { React: R } = L;
      let inst: any;
      class K extends R.Component {
        constructor(p: unknown) {
          super(p);
          // eslint-disable-next-line @typescript-eslint/no-this-alias
          inst = this;
        }
        render() {
          return R.createElement("u");
        }
      }
      const t = setup();
      t.render(R.createElement(K));
      L.act(() => inst.forceUpdate());
      expect(kinds(byName(t.events, "K")[1]!)).toEqual(["unknown:unknown"]);
      t.src.dispose();
    });

    it("StrictMode does not duplicate committed render events", () => {
      const { React: R } = L;
      let bump!: () => void;
      function S() {
        const [, s] = R.useState(0);
        bump = () => s((x: number) => x + 1);
        return R.createElement("s");
      }
      const t = setup();
      t.render(R.createElement(R.StrictMode, null, R.createElement(S)));
      L.act(() => bump());
      expect(byName(t.events, "S").map((e) => e.phase)).toEqual(["mount", "update"]);
      t.src.dispose();
    });

    it("provides numeric durations in dev builds (spike 4)", () => {
      const { React: R } = L;
      function Timed() {
        return R.createElement("t");
      }
      const t = setup();
      t.render(R.createElement(Timed));
      const d = byName(t.events, "Timed")[0]!.duration;
      expect(typeof d.actual).toBe("number");
      t.src.dispose();
    });

    it("reports unmount", () => {
      const { React: R } = L;
      function Gone() {
        return R.createElement("g");
      }
      const t = setup();
      t.render(R.createElement(Gone));
      t.render(R.createElement("div"));
      expect(byName(t.events, "Gone").map((e) => e.phase)).toEqual(["mount", "unmount"]);
      t.src.dispose();
    });

    it("never leaks prop values by default, and masks sensitive props", () => {
      const { React: R } = L;
      let bump!: () => void;
      const Child = R.memo(function Secretive() {
        return R.createElement("i");
      });
      function Parent() {
        const [n, s] = R.useState(0);
        bump = () => s((x: number) => x + 1);
        return R.createElement(Child, { authToken: `tok-${n}`, label: `lab-${n}` });
      }
      const t = setup("values");
      t.render(R.createElement(Parent));
      L.act(() => bump());
      const json = JSON.stringify(byName(t.events, "Secretive")[1]);
      expect(json).not.toContain("tok-");
      expect(json).toContain("lab-1"); // opted-in values mode shows non-sensitive primitives
      t.src.dispose();
    });

    it("pause stops events", () => {
      const { React: R } = L;
      let bump!: () => void;
      function P() {
        const [, s] = R.useState(0);
        bump = () => s((x: number) => x + 1);
        return R.createElement("p");
      }
      const t = setup();
      t.render(R.createElement(P));
      t.src.pause();
      L.act(() => bump());
      expect(byName(t.events, "P")).toHaveLength(1);
      t.src.dispose();
    });
  });
}
