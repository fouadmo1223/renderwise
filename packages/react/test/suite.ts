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

    describe("inspector", () => {
      const names = (nodes: { name: string; children: any[] }[]): string[] =>
        nodes.flatMap((n) => [n.name, ...names(n.children)]);

      it("lists the whole tree, including components that did not re-render", () => {
        const { React: R } = L;
        let bump!: () => void;
        const QuietBox = R.memo(function Quiet() {
          return R.createElement("i");
        });
        function Page() {
          const [, s] = R.useState(0);
          bump = () => s((x: number) => x + 1);
          return R.createElement("div", null, R.createElement(QuietBox));
        }
        const t = setup();
        t.render(R.createElement(Page));
        const before = t.events.length;
        L.act(() => bump());
        const rendered = t.events.slice(before).map((e) => e.component.name);
        expect(rendered).toContain("Page");
        expect(rendered).not.toContain("Quiet"); // React skipped it...
        const tree = t.src.inspector().tree();
        expect(names(tree.roots)).toEqual(expect.arrayContaining(["Page", "Quiet"])); // ...but the tree has it
        const page = tree.roots.find((n) => n.name === "Page")!;
        expect(page.children[0]!.isMemo).toBe(true);
        t.src.dispose();
      });

      it("uses the same ids as the render events", () => {
        const { React: R } = L;
        function Solo() {
          return R.createElement("i");
        }
        const t = setup();
        t.render(R.createElement(Solo));
        const evId = byName(t.events, "Solo")[0]!.component.id;
        expect(names(t.src.inspector().tree().roots)).toContain("Solo");
        expect(
          t.src
            .inspector()
            .tree()
            .roots.find((n) => n.name === "Solo")!.id,
        ).toBe(evId);
        t.src.dispose();
      });

      it("shows props and state as types only by default, values with privacy: values", () => {
        const { React: R } = L;
        function Card(props: { label: string; password: string }) {
          const [n] = R.useState(7);
          return R.createElement("p", null, props.label + n);
        }
        const shape = setup("shape");
        shape.render(R.createElement(Card, { label: "hi", password: "p4ss" }));
        const id1 = shape.src.inspector().tree().roots[0]!.id;
        const d1 = shape.src.inspector().inspect(id1)!;
        expect(d1.props.find((p) => p.name === "label")!.value.preview).toBeUndefined();
        expect(d1.props.every((p) => !p.editable)).toBe(true);
        shape.src.dispose();

        const vals = setup("values");
        vals.render(R.createElement(Card, { label: "hi", password: "p4ss" }));
        const id2 = vals.src.inspector().tree().roots[0]!.id;
        const d2 = vals.src.inspector().inspect(id2)!;
        expect(d2.props.find((p) => p.name === "label")).toMatchObject({
          editable: "string",
          text: "hi",
        });
        const pw = d2.props.find((p) => p.name === "password")!;
        expect(pw.value.masked).toBe(true);
        expect(pw.editable).toBeUndefined();
        expect(d2.hooks[0]).toMatchObject({
          kind: "state",
          confidence: "confirmed",
          text: "7",
          editable: "number",
        });
        vals.src.dispose();
      });

      it("changes a state value in a development build, and the page updates", () => {
        const { React: R } = L;
        function Counter() {
          const [, other] = R.useState("x");
          const [n] = R.useState(1);
          void other;
          return R.createElement("p", null, `n=${n}`);
        }
        const t = setup("values");
        t.render(R.createElement(Counter));
        const insp = t.src.inspector();
        const id = insp.tree().roots[0]!.id;
        expect(insp.inspect(id)!.canEdit).toBe(true);
        L.act(() => {
          expect(insp.edit(id, { type: "hook", index: 1 }, 42)).toBeNull();
        });
        expect(t.el.textContent).toBe("n=42");
        t.src.dispose();
      });

      it("changes a prop the parent gave, until the parent renders again", () => {
        const { React: R } = L;
        function Label(props: { text: string }) {
          return R.createElement("p", null, props.text);
        }
        const t = setup("values");
        t.render(R.createElement(Label, { text: "old" }));
        const insp = t.src.inspector();
        const id = insp.tree().roots[0]!.id;
        L.act(() => {
          expect(insp.edit(id, { type: "prop", name: "text" }, "new")).toBeNull();
        });
        expect(t.el.textContent).toBe("new");
        t.src.dispose();
      });

      it("changes class state with setState", () => {
        const { React: R } = L;
        class Box extends R.Component {
          state = { open: false };
          render() {
            return R.createElement("p", null, String((this as any).state.open));
          }
        }
        const t = setup("values");
        t.render(R.createElement(Box));
        const insp = t.src.inspector();
        const id = insp.tree().roots[0]!.id;
        const d = insp.inspect(id)!;
        expect(d.isClass).toBe(true);
        expect(d.classState[0]).toMatchObject({
          name: "open",
          editable: "boolean",
          text: "false",
        });
        L.act(() => {
          expect(insp.edit(id, { type: "classState", name: "open" }, true)).toBeNull();
        });
        expect(t.el.textContent).toBe("true");
        t.src.dispose();
      });

      it("says so when the component is gone", () => {
        const { React: R } = L;
        function Gone() {
          return R.createElement("i");
        }
        const t = setup("values");
        t.render(R.createElement(Gone));
        const insp = t.src.inspector();
        const id = insp.tree().roots[0]!.id;
        t.render(R.createElement("span"));
        expect(insp.inspect(id)).toBeNull();
        expect(insp.edit(id, { type: "prop", name: "x" }, 1)).toMatch(/not on the page/);
        t.src.dispose();
      });
    });
  });
}
