/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from "vitest";
import { EventStore, type RenderEvent } from "@renderwise/core";
import { createPanel, openUrl, type PanelHandle } from "../src/panel";

let n = 0;
const ev = (
  name: string,
  phase: "mount" | "update" = "update",
  memo = false,
): RenderEvent => ({
  v: 1,
  id: `e${n++}`,
  commitId: n,
  ts: n,
  component: { id: name, name, parentId: null, isMemo: memo, compilerOptimized: null },
  phase,
  duration: { actual: 1.5, base: null },
  causes: phase === "update" ? [{ kind: "parent", confidence: "probable" }] : [],
  flags: {},
});
const tick = () => new Promise((r) => setTimeout(r, 40));

let handle: PanelHandle | null = null;
afterEach(() => {
  handle?.destroy();
  handle = null;
});

function mount(
  store: EventStore,
  extra: Partial<Parameters<typeof createPanel>[1]> = {},
) {
  let paused = false;
  handle = createPanel(store, {
    ...extra,
    controls: {
      pause: () => ((paused = true), void 0),
      resume: () => ((paused = false), void 0),
      clear: () => store.clear(),
      isPaused: () => paused,
    },
  });
  const host = document.querySelector("[data-renderwise]") as HTMLElement;
  return host.shadowRoot!;
}
const click = (el: Element | null) =>
  (el as HTMLElement).dispatchEvent(
    new MouseEvent("click", { bubbles: true, composed: true }),
  );

describe("panel", () => {
  it("shows a pill with live counts, expands, and lists components", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("Header", "mount"), ev("Header"), ev("Header")]);
    await tick();
    expect(sr.querySelector(".pill")?.textContent).toContain("3 renders");
    click(sr.querySelector("[data-act=open]"));
    expect(sr.querySelector(".win")).toBeTruthy();
    click(sr.querySelector("[data-tab=components]"));
    expect(sr.querySelector(".row .name")?.textContent).toContain("Header");
  });
  it("escapes component names (no HTML injection)", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev('<img src=x onerror="alert(1)">', "mount")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    expect(sr.querySelector("img")).toBeNull();
    expect(sr.querySelector(".name")?.textContent).toContain("<img");
  });
  it("shows an issue with full explanation after repeated parent-only renders", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add(Array.from({ length: 4 }, () => ev("Plain")));
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=issues]"));
    click(sr.querySelector("[data-issue]"));
    const text = sr.querySelector(".body")?.textContent ?? "";
    expect(text).toContain("How to fix it");
    expect(text).toContain("When NOT to fix it");
  });
  it("uses a custom dropdown instead of a native select, and themes the scrollbar", () => {
    const store = new EventStore();
    const sr = mount(store);
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    expect(sr.querySelector("select")).toBeNull();
    expect(sr.querySelector(".dd-btn")).toBeTruthy();
    expect(sr.querySelector("style")?.textContent).toMatch(/::-webkit-scrollbar/);
    expect(sr.querySelector("style")?.textContent).toMatch(/scrollbar-color/);
  });
  it("overview explains problems in plain words and links to the fix", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add(Array.from({ length: 5 }, () => ev("Plain")));
    await tick();
    click(sr.querySelector("[data-act=open]"));
    const text = sr.querySelector(".body")?.textContent ?? "";
    expect(text).toContain("problem");
    expect(text).toContain("wasted renders");
    expect(text).toContain("How to read this");
    click(sr.querySelector("[data-goissue]"));
    expect(sr.querySelector(".issue.open")).toBeTruthy();
    expect(sr.querySelector(".body")?.textContent).toContain("How to fix it");
  });
  it("component details show cause bars and stats", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("Card", "mount"), ev("Card"), ev("Card"), ev("Card")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
    const text = sr.querySelector(".detail")?.textContent ?? "";
    expect(text).toContain("Its parent re-rendered");
    expect(text).toContain("total ms");
    expect(sr.querySelector(".spark")).toBeTruthy();
  });
  it("live updates don't rebuild the window (no flashing) and keep the open details", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("Card", "mount"), ev("Card"), ev("Card")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
    const win = sr.querySelector(".win");
    const detail = sr.querySelector(".detail");
    expect(detail?.classList.contains("enter")).toBe(true);
    await new Promise((r) => setTimeout(r, 250)); // clear the refresh throttle
    store.add([ev("Card"), ev("Card")]);
    await new Promise((r) => setTimeout(r, 300));
    expect(sr.querySelector(".win")).toBe(win); // same element: nothing was torn down
    expect(sr.querySelector(".detail")).toBeTruthy(); // still open
    expect(sr.querySelector(".detail")?.classList.contains("enter")).toBe(false); // no replayed animation
    expect(sr.querySelector(".detail")?.textContent).toContain("5");
  });
  it("identical data does not touch the DOM", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("A", "mount")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    const row = sr.querySelector("[data-comp]");
    click(sr.querySelector("[data-tab=components]")); // re-render with the same markup
    expect(sr.querySelector("[data-comp]")).toBe(row);
  });
  it("clicking outside the dropdown closes it", () => {
    const store = new EventStore();
    const sr = mount(store);
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-act=dd]"));
    expect(sr.querySelector(".dd-menu")?.hasAttribute("hidden")).toBe(false);
    click(sr.querySelector(".hd .title"));
    expect(sr.querySelector(".dd-menu")?.hasAttribute("hidden")).toBe(true);
  });
  it("tapping a single render explains why it happened, with before and after values", async () => {
    const store = new EventStore();
    const sr = mount(store);
    const upd = (n: number): RenderEvent => ({
      ...ev("Card"),
      causes: [
        { kind: "parent", confidence: "probable" },
        {
          kind: "props",
          confidence: "confirmed",
          propChanges: [
            {
              name: "score",
              kind: "primitive",
              referenceChanged: true,
              contentChanged: true,
              previous: { kind: "primitive", type: "number", preview: String(n) },
              current: { kind: "primitive", type: "number", preview: String(n + 1) },
            },
          ],
        },
      ],
    });
    store.add([ev("Card", "mount"), upd(7), upd(8)]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
    const rows = sr.querySelectorAll("[data-render]");
    expect(rows.length).toBe(3); // one row per render
    expect(sr.querySelector(".rbody")).toBeNull(); // collapsed until tapped
    click(rows[0]!); // newest first
    const text = sr.querySelector(".rbody")?.textContent ?? "";
    expect(text).toContain("Its props changed");
    expect(text).toContain("score");
    expect(text).toContain("8 → 9");
    expect(text).toContain("Its parent re-rendered");
    click(sr.querySelector("[data-render]")); // tap again closes it
    expect(sr.querySelector(".rbody")).toBeNull();
    click(sr.querySelectorAll("[data-render]")[2]!); // oldest = the first render
    expect(sr.querySelector(".rbody")?.textContent).toContain("First render");
  });
  it("hides values when only the shape is recorded, and says how to show them", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([
      {
        ...ev("Card"),
        causes: [
          {
            kind: "props",
            confidence: "confirmed",
            propChanges: [
              {
                name: "theme",
                kind: "object",
                referenceChanged: true,
                contentChanged: false,
                previous: { kind: "object", type: "Object" },
                current: { kind: "object", type: "Object" },
              },
            ],
          },
        ],
      },
    ]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
    click(sr.querySelector("[data-render]"));
    const text = sr.querySelector(".rbody")?.textContent ?? "";
    expect(text).toContain("identical content");
    expect(text).toContain('privacy: "values"');
  });
  it("shows where a component is used and links to the editor", async () => {
    const store = new EventStore();
    const sr = mount(store, { editor: { name: "vscode", root: "E:\\my proj\\app" } });
    store.add([
      {
        ...ev("Card", "mount"),
        source: {
          file: "http://localhost:5173/src/App.tsx?t=1",
          line: 110,
          column: 7,
          tier: "A",
          precision: "call-site",
          mapped: true,
        },
      },
    ]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
    const a = sr.querySelector("a.src") as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe(
      "vscode://file/E:/my%20proj/app/src/App.tsx:110:7",
    );
    expect(a.textContent).toBe("src/App.tsx:110:7");
  });
  it("with an endpoint, clicking the source asks the dev server to open the file", async () => {
    const calls: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = ((u: string) => {
      calls.push(String(u));
      return Promise.resolve(new Response(""));
    }) as typeof fetch;
    try {
      const store = new EventStore();
      const sr = mount(store, {
        editor: { root: "/proj", endpoint: "/__open-in-editor" },
      });
      store.add([
        {
          ...ev("Card", "mount"),
          source: {
            file: "http://localhost:5173/src/App.tsx",
            line: 12,
            column: 5,
            tier: "A",
            precision: "call-site",
            mapped: true,
          },
        },
      ]);
      await tick();
      click(sr.querySelector("[data-act=open]"));
      click(sr.querySelector("[data-tab=components]"));
      click(sr.querySelector("[data-comp]"));
      const a = sr.querySelector("a.src") as HTMLAnchorElement;
      expect(a.getAttribute("href")).toBeNull();
      expect(sr.querySelector(".src-row")?.textContent).not.toContain("editor: { root }");
      click(a);
      expect(calls).toEqual([
        "/__open-in-editor?file=" + encodeURIComponent("/proj/src/App.tsx:12:5"),
      ]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
  it("has a Timeline tab: bars, the busiest moment, and what rendered then", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([
      { ...ev("Calm", "mount"), ts: 0 },
      ...Array.from({ length: 6 }, () => ({ ...ev("Busy"), ts: 5000 })),
      { ...ev("Calm"), ts: 10000 },
    ]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=timeline]"));
    const bars = sr.querySelectorAll(".tlb");
    expect(bars.length).toBeGreaterThan(3);
    expect(sr.querySelector(".tlb.peak")).toBeTruthy();
    expect(sr.querySelector(".body")?.textContent).toContain("busiest moment");
    expect(sr.querySelector(".body")?.textContent).toContain("Busy");
    expect(sr.querySelector(".body")?.textContent).toContain("6 renders");
    click(bars[0]!); // the first bar holds only the first Calm render
    expect(sr.querySelector(".body")?.textContent).not.toContain("busiest moment");
    expect(sr.querySelector(".body")?.textContent).toContain("Calm");
  });
  it("Timeline shows what rendered together in one commit, as nested blocks", async () => {
    const store = new EventStore();
    const sr = mount(store);
    const at = (
      commitId: number,
      id: string,
      parentId: string | null,
      actual: number,
    ): RenderEvent => ({
      ...ev(id),
      commitId,
      ts: 100,
      component: { id, name: id, parentId, isMemo: false, compilerOptimized: null },
      duration: { actual, base: null },
    });
    store.add([
      at(1, "App", null, 9),
      at(1, "List", "App", 6),
      at(1, "Row", "List", 2),
      at(2, "Row", "List", 1),
    ]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=timeline]"));
    const chips = sr.querySelectorAll("[data-commit]");
    expect(chips.length).toBe(2);
    // the slowest commit (3 components, 9 ms) is picked first
    expect(sr.querySelectorAll(".fb").length).toBe(3);
    expect(sr.querySelector(".flame")?.textContent).toContain("App");
    expect(sr.querySelector(".flame")?.textContent).toContain("Row");
    click(chips[1]!); // the small commit holds just Row
    expect(sr.querySelectorAll(".fb").length).toBe(1);
  });
  it("Tree tab: lists the live tree, shows props and state, and applies an edit", async () => {
    const store = new EventStore();
    const calls: any[] = [];
    const inspector = {
      tree: () => ({
        truncated: false,
        roots: [
          {
            id: "a",
            name: "App",
            isMemo: false,
            children: [{ id: "b", name: "Quiet", isMemo: true, children: [] }],
          },
        ],
      }),
      inspect: (id: string) =>
        id === "a"
          ? {
              id,
              name: "App",
              isMemo: false,
              isClass: false,
              props: [
                {
                  name: "title",
                  value: { kind: "primitive", type: "string", preview: '"hi"' },
                  editable: "string",
                  text: "hi",
                },
                {
                  name: "password",
                  value: { kind: "primitive", type: "string", masked: true },
                },
              ],
              hooks: [
                {
                  index: 0,
                  kind: "state",
                  confidence: "confirmed",
                  value: { kind: "primitive", type: "number", preview: "3" },
                  editable: "number",
                  text: "3",
                },
                { index: 1, kind: "ref", confidence: "probable" },
              ],
              classState: [],
              contexts: 0,
              canEdit: true,
              valuesVisible: true,
            }
          : null,
      edit: (id: string, target: unknown, value: unknown) => {
        calls.push([id, target, value]);
        return null;
      },
    };
    const sr = mount(store, { inspector } as any);
    store.add([
      {
        ...ev("App", "mount"),
        component: {
          id: "a",
          name: "App",
          parentId: null,
          isMemo: false,
          compilerOptimized: null,
        },
      },
    ]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=tree]"));
    const body = () => sr.querySelector(".body")!;
    expect(body().textContent).toContain("App");
    expect(body().textContent).toContain("Quiet"); // never re-rendered, still listed
    expect(body().querySelectorAll(".tdot").length).toBe(1); // only App rendered
    click(sr.querySelector('[data-tnode="a"]'));
    expect(body().textContent).toContain("title");
    expect(body().textContent).toContain("hidden (sensitive name)");
    expect(body().textContent).toContain("probably"); // the ref hook is a guess, and says so
    const num = sr.querySelector('input[data-edit="hook|0"]') as HTMLInputElement;
    num.value = "9";
    num.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    expect(calls[0]).toEqual(["a", { type: "hook", index: 0 }, 9]);
    const str = sr.querySelector('input[data-edit="prop|title"]') as HTMLInputElement;
    str.value = "yo";
    str.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    expect(calls[1]).toEqual(["a", { type: "prop", name: "title" }, "yo"]);
    const bad = sr.querySelector('input[data-edit="hook|0"]') as HTMLInputElement;
    bad.value = "abc";
    bad.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    expect(calls.length).toBe(2); // not a number: nothing sent
    expect(body().textContent).toContain("not a number");
    click(sr.querySelector('[data-tcol="a"]')); // collapse App
    expect(body().textContent).not.toContain("Quiet");
  });
  it("Tree tab says so when there is no inspector", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("X", "mount")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=tree]"));
    expect(sr.querySelector(".body")?.textContent).toContain("not available");
  });
  it("downloads a standalone HTML report from the HTML button", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("Card", "mount"), ev("Card"), ev("Card")]);
    await tick();
    let blobText = "";
    const realCreate = URL.createObjectURL;
    const RealBlob = globalThis.Blob;
    globalThis.Blob = class extends RealBlob {
      constructor(parts: BlobPart[], o?: BlobPropertyBag) {
        super(parts, o);
        blobText = String(parts[0]);
      }
    } as typeof Blob;
    const realRevoke = URL.revokeObjectURL;
    const realClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {}; // jsdom cannot navigate to a download
    try {
      click(sr.querySelector("[data-act=open]"));
      click(sr.querySelector("[data-act=export-html]"));
    } finally {
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
      HTMLAnchorElement.prototype.click = realClick;
      globalThis.Blob = RealBlob;
    }
    expect(blobText.startsWith("<!doctype html>")).toBe(true);
    expect(blobText).toContain("Card");
  });
  it("shows issues from custom rules, and warns once about a broken one", async () => {
    const warnings: string[] = [];
    const store = new EventStore();
    const sr = mount(store, {
      rules: [
        {
          id: "no-updates-please",
          check: (s) =>
            s.updates >= 2
              ? {
                  title: `${s.name} updated too often`,
                  what: "w",
                  fix: "Do less.",
                  whenNotToFix: "If it is meant to.",
                }
              : null,
        },
        {
          id: "broken",
          check: () => {
            throw new Error("bad rule");
          },
        },
      ],
      onWarning: (m) => warnings.push(m),
    });
    store.add([ev("Card", "mount"), ev("Card"), ev("Card")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=issues]"));
    expect(sr.querySelector(".body")?.textContent).toContain("Card updated too often");
    click(sr.querySelector("[data-issue]")); // open the card to read the fix
    const body = sr.querySelector(".body")?.textContent ?? "";
    expect(body).toContain("Do less.");
    expect(body).toContain("If it is meant to.");
    await tick();
    expect(warnings.filter((m) => m.includes('rule "broken"'))).toHaveLength(1);
  });
  it("builds the open URL for Vite and for Next.js", () => {
    expect(openUrl("/__open-in-editor", "/p/src/App.tsx:12:5")).toBe(
      "/__open-in-editor?file=" + encodeURIComponent("/p/src/App.tsx:12:5"),
    );
    // Windows paths contain a colon: only the last two numbers are line and column.
    const u = openUrl("/__nextjs_launch-editor", "E:/my app/app/page.tsx:7:3", "next");
    expect(u).toBe(
      "/__nextjs_launch-editor?file=" +
        encodeURIComponent("E:/my app/app/page.tsx") +
        "&line1=7&column1=3&lineNumber=7&column=3",
    );
  });
  it("without a root it shows the path and explains how to enable the link", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([
      {
        ...ev("Card", "mount"),
        source: {
          file: "http://localhost:5173/src/App.tsx",
          line: 3,
          column: 1,
          tier: "A",
          precision: "call-site",
          mapped: true,
        },
      },
    ]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
    expect(sr.querySelector("a.src")).toBeNull();
    expect(sr.querySelector(".src-row")?.textContent).toContain("editor: { root }");
  });
  it("loads the source map to find the original line", async () => {
    const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const vlq = (n: number) => {
      let v = n < 0 ? (-n << 1) | 1 : n << 1;
      let o = "";
      do {
        let d = v & 31;
        v >>>= 5;
        if (v) d |= 32;
        o += B64[d];
      } while (v);
      return o;
    };
    // generated line 5, col 3 -> original line 42, col 9
    const map = {
      version: 3,
      sources: ["App.tsx"],
      mappings: ";;;;" + vlq(2) + vlq(0) + vlq(41) + vlq(8),
    };
    const code = `x\n//# sourceMappingURL=data:application/json;base64,${btoa(JSON.stringify(map))}`;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
      text: async () => code,
    })) as unknown as typeof fetch;
    try {
      const store = new EventStore();
      const sr = mount(store, { editor: { root: "/proj" } });
      store.add([
        {
          ...ev("Card", "mount"),
          source: {
            file: "http://localhost:5173/src/App.tsx",
            line: 5,
            column: 3,
            tier: "A",
            precision: "call-site",
            mapped: false,
          },
        },
      ]);
      await tick();
      click(sr.querySelector("[data-act=open]"));
      click(sr.querySelector("[data-tab=components]"));
      click(sr.querySelector("[data-comp]"));
      expect(sr.querySelector(".src-row")?.textContent).toContain("(approximate)");
      await new Promise((r) => setTimeout(r, 450));
      expect(sr.querySelector("a.src")?.textContent).toBe("src/App.tsx:42:9");
    } finally {
      globalThis.fetch = realFetch;
    }
  });
  it("clear empties the list and destroy removes the host", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("A", "mount")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-act=clear]"));
    expect(sr.querySelector(".empty")).toBeTruthy();
    handle!.destroy();
    handle = null;
    expect(document.querySelector("[data-renderwise]")).toBeNull();
  });

  it("closed pill drags and snaps to a side; open panel does not move", async () => {
    localStorage.clear();
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("A", "mount")]);
    await tick();
    const root = sr.querySelector(".rl") as HTMLElement;
    const pill = sr.querySelector(".pill") as HTMLElement;
    const pe = (type: string, x: number, y: number, t: EventTarget) =>
      t.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          composed: true,
          clientX: x,
          clientY: y,
          button: 0,
        }),
      );
    pe("pointerdown", 900, 700, pill);
    pe("pointermove", 100, 300, window);
    pe("pointerup", 100, 300, window);
    expect(root.style.left).toBe("16px");
    expect(root.style.right).toBe("auto");
    expect(JSON.parse(localStorage.getItem("renderwise:pos")!).side).toBe("left");
    // the click after a drag must not open the panel
    click(pill);
    expect(sr.querySelector(".win")).toBeNull();
    await new Promise((r) => setTimeout(r, 5));
    click(sr.querySelector("[data-act=open]"));
    expect(sr.querySelector(".win")).toBeTruthy();
    expect(root.style.left).toBe("16px");
    // dragging the header does nothing
    const before = root.style.top;
    pe("pointerdown", 50, 50, sr.querySelector(".hd")!);
    pe("pointermove", 800, 400, window);
    pe("pointerup", 800, 400, window);
    expect(root.style.top).toBe(before);
    expect(root.style.left).toBe("16px");
  });

  it("before/after: save a baseline, fix, and the overview says Better", async () => {
    sessionStorage.clear();
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("Card", "mount"), ...Array.from({ length: 8 }, () => ev("Card"))]);
    await new Promise((r) => setTimeout(r, 260));
    click(sr.querySelector("[data-act=open]"));
    expect(sr.querySelector(".cmp")?.textContent).toContain("Save baseline");
    click(sr.querySelector("[data-act=baseline]"));
    expect(sessionStorage.getItem("renderwise:baseline")).toContain("renderwise-report");
    click(sr.querySelector("[data-act=clear]"));
    store.add([ev("Card", "mount"), ev("Card")]);
    await new Promise((r) => setTimeout(r, 260));
    const text = sr.querySelector(".body")?.textContent ?? "";
    expect(text).toContain("Better than the baseline");
    expect(text).toContain("Fixed");
    click(sr.querySelector("[data-act=baseline-clear]"));
    expect(sessionStorage.getItem("renderwise:baseline")).toBeNull();
  });

  it("export downloads a JSON report without throwing", async () => {
    const store = new EventStore();
    const sr = mount(store);
    store.add([ev("Card", "mount"), ev("Card")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    const made: Blob[] = [];
    (URL as any).createObjectURL = (b: Blob) => (made.push(b), "blob:x");
    (URL as any).revokeObjectURL = () => undefined;
    const names: string[] = [];
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      names.push(this.download);
    };
    click(sr.querySelector("[data-act=export]"));
    expect(names[0]).toMatch(/^renderwise-report-\d+\.json$/);
    expect(made).toHaveLength(1);
    const text = await new Promise<string>((res) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.readAsText(made[0]!);
    });
    const json = JSON.parse(text);
    expect(json.format).toBe("renderwise-report");
    expect(json.components[0].name).toBe("Card");
  });
});

describe("editor choice", () => {
  const withSource = (name: string): RenderEvent => ({
    ...ev(name, "mount"),
    source: { file: "src/App.tsx", line: 13, column: 34 },
  });
  const openDetail = async (store: EventStore, sr: ShadowRoot) => {
    store.add([withSource("Header")]);
    await tick();
    click(sr.querySelector("[data-act=open]"));
    click(sr.querySelector("[data-tab=components]"));
    click(sr.querySelector("[data-comp]"));
  };
  afterEach(() => localStorage.removeItem("renderwise:editor"));

  it("lets you pick which editor the Used-at link opens, and remembers it", async () => {
    localStorage.removeItem("renderwise:editor");
    const store = new EventStore();
    const sr = mount(store, {
      editor: { root: "E:/proj", endpoint: "/__open-in-editor" },
    });
    await openDetail(store, sr);
    expect(sr.querySelector("[data-open]")).toBeTruthy(); // default: ask the dev server
    click(sr.querySelector("[data-act=eddd]"));
    const labels = [...sr.querySelectorAll("[data-editor]")].map((e) => e.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(["Dev server default", "VS Code", "Zed"]),
    );
    click(sr.querySelector("[data-editor=zed]"));
    expect(sr.querySelector("a.src")?.getAttribute("href")).toBe(
      "zed://file/E:/proj/src/App.tsx:13:34",
    );
    expect(sr.querySelector("[data-open]")).toBeNull();
    expect(localStorage.getItem("renderwise:editor")).toBe("zed");
    click(sr.querySelector("[data-act=eddd]"));
    click(sr.querySelector("[data-editor=auto]"));
    expect(sr.querySelector("[data-open]")).toBeTruthy();
  });
  it("starts from a remembered choice", async () => {
    localStorage.setItem("renderwise:editor", "cursor");
    const store = new EventStore();
    const sr = mount(store, {
      editor: { root: "E:/proj", endpoint: "/__open-in-editor" },
    });
    await openDetail(store, sr);
    expect(sr.querySelector("a.src")?.getAttribute("href")).toBe(
      "cursor://file/E:/proj/src/App.tsx:13:34",
    );
  });
  it("has no 'Dev server default' choice without a dev server", async () => {
    localStorage.removeItem("renderwise:editor");
    const store = new EventStore();
    const sr = mount(store, { editor: { root: "E:/proj" } });
    await openDetail(store, sr);
    click(sr.querySelector("[data-act=eddd]"));
    const labels = [...sr.querySelectorAll("[data-editor]")].map((e) => e.textContent);
    expect(labels).not.toContain("Dev server default");
    expect(sr.querySelector("a.src")?.getAttribute("href")).toBe(
      "vscode://file/E:/proj/src/App.tsx:13:34",
    );
  });
});
