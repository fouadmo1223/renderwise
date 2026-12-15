"use client";
import { memo } from "react";

type Item = {
  id: string;
  name: string;
  status: "bug" | "by-design";
  title: string;
  wrong: string;
  why: string;
  fix: string;
  before: string;
  after: string;
  find: string;
};

const ITEMS: Item[] = [
  {
    id: "swatch",
    name: "Swatch",
    status: "bug",
    title: "All six swatches re-render on every click",
    wrong:
      "The provider gets a brand-new `{ mode, accent }` object every time the store renders. React compares context values by reference, so every component that reads the context re-renders, and memo cannot stop it.",
    why: "One unrelated click re-renders every consumer. In a real app that can be hundreds of components reading a theme, user or settings context.",
    fix: "Create the context value once: a constant outside the component, or useMemo when it depends on state.",
    before: `<ThemeContext.Provider value={{ mode: "Dark", accent }}>  // new object every render`,
    after: `const value = useMemo(() => ({ mode: "Dark", accent }), [accent]);
<ThemeContext.Provider value={value}>`,
    find: "Components → Swatch → the cause reads “Its context changed”",
  },
  {
    id: "row",
    name: "ProductRow",
    status: "bug",
    title: "The product rows re-render on every click and keystroke",
    wrong:
      "ProductRow is wrapped in memo, but the parent passes a new `onAdd` function every time it renders. memo compares props by reference, so it sees a change.",
    why: "Twelve rows here, but a real catalog page has hundreds. Typing in a search box would redo all of that work on every key.",
    fix: "Wrap the callback in useCallback so its reference stays the same.",
    before: `const onAdd = (id) => { setLastAdded(id); setCartCount((n) => n + 1); };  // new function every render`,
    after: `const onAdd = useCallback((id) => {
  setLastAdded(id);
  setCartCount((n) => n + 1);
}, []);`,
    find: "Issues → “ProductRow re-renders because onAdd is a new function each time”",
  },
  {
    id: "badge",
    name: "CartBadge",
    status: "bug",
    title: "The cart badge re-renders although the cart did not change",
    wrong:
      "CartBadge only shows a number, but it is not memoized, so React re-renders it every time Store renders (every click, every keystroke).",
    why: "It is cheap on its own, so this is small. It is here to show a “parent only” render, where nothing about the component's own inputs changed.",
    fix: "Wrap it in memo, or move the changing state down so Store does not re-render. Do not memoize every tiny component by habit.",
    before: `function CartBadge({ count }) { return <span>Cart {count}</span>; }`,
    after: `const MemoCartBadge = memo(CartBadge); // skips renders when count is the same`,
    find: "Issues → “CartBadge re-rendered … only because its parent rendered”",
  },
  {
    id: "orders",
    name: "LiveOrders",
    status: "by-design",
    title: "The live feed re-renders 4 times a second",
    wrong:
      "A setInterval updates state every 250 ms, so only LiveOrders re-renders (its parent does not) and it is cheap. This is not a bug: it shows what a “frequent renders” warning looks like.",
    why: "Harmless here. The same pattern on a heavy component would keep the main thread busy.",
    fix: "Update less often, or only when the value really changes. Tick Live orders to see it, untick it to stop.",
    before: `setInterval(() => setN((v) => v + 1), 250); // 4x per second`,
    after: `setInterval(() => setN((v) => v + 1), 2000); // every 2 seconds`,
    find: "Issues → “LiveOrders updated N times in this recording”",
  },
  {
    id: "server",
    name: "Server Components",
    status: "by-design",
    title: "The heading, steps and footer never show up in RenderWise",
    wrong:
      "Nothing is wrong. The page itself is a Server Component: it runs on the server and is never re-rendered in the browser. Only components marked with 'use client' (here: Store and everything inside it) can re-render, so they are the only ones RenderWise can see.",
    why: "It is the cheapest fix there is: static content that stays on the server can never cause a wasted re-render.",
    fix: "Keep static content in Server Components and mark only the interactive parts with 'use client'. Push 'use client' as far down the tree as you can.",
    before: `"use client"  // at the top of the page: the whole page can now re-render`,
    after: `// page.tsx stays a Server Component and renders <Store /> (the only "use client" part)`,
    find: "Components → there is no Page entry, only Store and its children",
  },
];

function StoreGuideView({ fixed }: { fixed: boolean }) {
  return (
    <section className="bugguide">
      <h2>What is wrong on this page, and the fix</h2>
      <p className="hint">
        {fixed
          ? "Apply fixes is ON: the fixed code below is the code that is running now. Press Clear in the RenderWise panel, bump the counter, and compare."
          : "Apply fixes is OFF: the bugs below are really running. Bump the counter, type in the search box, read the RenderWise panel, then tick Apply fixes."}
      </p>
      <div className="bg-items">
        {ITEMS.map((it) => {
          const state = it.status === "by-design" ? "design" : fixed ? "fixed" : "bug";
          return (
            <article key={it.id} className={`bg-item ${state}`}>
              <header>
                <code>{it.name}</code>
                <span className={`bg-chip ${state}`}>
                  {state === "design" ? "By design" : state === "fixed" ? "Fixed" : "Bug"}
                </span>
              </header>
              <h3>{it.title}</h3>
              <div className="bg-sec">
                <b>What is wrong</b>
                <p>{it.wrong}</p>
              </div>
              <div className="bg-sec">
                <b>Why it matters</b>
                <p>{it.why}</p>
              </div>
              <div className="bg-sec fix">
                <b>The fix</b>
                <p>{it.fix}</p>
              </div>
              <div className="bg-code">
                <div className={fixed && state !== "design" ? "" : "on"}>
                  <span>Before {fixed && state !== "design" ? "" : "(running now)"}</span>
                  <pre>{it.before}</pre>
                </div>
                <div className={fixed && state !== "design" ? "on" : ""}>
                  <span>After {fixed && state !== "design" ? "(running now)" : ""}</span>
                  <pre>{it.after}</pre>
                </div>
              </div>
              <p className="bg-find">Find it in RenderWise: {it.find}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export const StoreGuide = memo(StoreGuideView);
