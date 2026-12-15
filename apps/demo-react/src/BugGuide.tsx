import { memo } from "react";
import "./bugguide.css";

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
    id: "card",
    name: "ProductCard",
    status: "bug",
    title: "All 24 product cards re-render on every click",
    wrong:
      "ProductCard is wrapped in memo, but the parent gives it a brand-new `settings` object and a brand-new `onSelect` function every time it renders. memo compares props by reference, so it thinks something changed.",
    why: "24 cards x every click = hundreds of wasted renders. This is the big “Wasted” number in RenderWise.",
    fix: "Create the object and the function once, so their reference stays the same.",
    before: `const settings = { currency: "USD", showPrice: true }; // new object every render
const onSelect = (id) => setSelected(id);              // new function every render`,
    after: `const SETTINGS = { currency: "USD", showPrice: true };  // outside the component
const onSelect = useCallback((id) => setSelected(id), []);`,
    find: "Components → ProductCard (Wasted column), Issues → “settings is recreated…” and “onSelect is a new function…”",
  },
  {
    id: "header",
    name: "Header",
    status: "bug",
    title: "Header re-renders for no reason",
    wrong:
      "Header has no props and never changes, but it is not memoized, so React re-renders it every time App renders.",
    why: "Cheap on its own, but it is pure waste and it grows with the size of the component.",
    fix: "Wrap it in memo (or move the changing state down so App does not re-render at all).",
    before: `function Header() { return <h1>RenderWise demo</h1>; }`,
    after: `function Header() { return <h1>RenderWise demo</h1>; }
const MemoHeader = memo(Header); // skips renders when props are the same`,
    find: "Issues → “Header re-rendered … only because its parent rendered”",
  },
  {
    id: "chart",
    name: "SlowChart",
    status: "bug",
    title: "The chart takes about 18 ms to render, on every click",
    wrong:
      "SlowChart does heavy work while rendering, and it runs again on every click even when the chart's own input did not change.",
    why: "A render over about 16 ms can drop a frame, so clicks feel sluggish.",
    fix: "Skip the render when its input is the same (memo). In real code also move the heavy calculation out of render or cache it with useMemo.",
    before: `<SlowChart n={count} />   // re-renders on every click`,
    after: `const MemoChart = memo(SlowChart);
<MemoChart n={0} />       // only re-renders when n really changes`,
    find: "Components → SlowChart (Avg ms / Total ms), Issues → “SlowChart had a slow render”",
  },
  {
    id: "ticker",
    name: "Ticker",
    status: "by-design",
    title: "The ticker re-renders 10 times a second",
    wrong:
      "A setInterval sets state every 100 ms, so Ticker re-renders 10 times per second. Only Ticker re-renders (its parent does not), and it is cheap, so this is not a real bug. It is here to show what a “frequent renders” warning looks like.",
    why: "Harmless here, but the same pattern on a heavy component would keep the main thread busy.",
    fix: "Update less often, or only when the value really changes. Tick Ticker to see it, untick it to stop.",
    before: `setInterval(() => setT((v) => v + 1), 100); // 10x per second`,
    after: `setInterval(() => setT((v) => v + 1), 1000); // 1x per second`,
    find: "Issues → “Ticker updated N times in this recording”",
  },
];

function BugGuide({ fixed }: { fixed: boolean }) {
  return (
    <section className="bugguide">
      <h2>What is wrong on this page, and the fix</h2>
      <p className="hint">
        {fixed
          ? "Apply fixes is ON: the fixed code below is the code that is running now. Press Clear in the RenderWise panel, bump the counter, and compare."
          : "Apply fixes is OFF: the bugs below are really running. Bump the counter, read the RenderWise panel, then tick Apply fixes."}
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

export const MemoBugGuide = memo(BugGuide);
