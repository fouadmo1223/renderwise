/* eslint-disable @typescript-eslint/no-explicit-any */
// Spike 6: how much does renderwise slow down a big tree? Skipped unless RENDERWISE_BENCH is set.
//   RENDERWISE_BENCH=off pnpm exec vitest run test/overhead.test.ts   (React only)
//   RENDERWISE_BENCH=on  pnpm exec vitest run test/overhead.test.ts   (React + renderwise)
// Add LEAF=dom to render a real <i> per leaf instead of null.
import { expect, it } from "vitest";

const MODE = process.env.RENDERWISE_BENCH;
const LEAF_DOM = process.env.LEAF === "dom";
const GROUPS = 100;
const PER_GROUP = 50; // 100 x 50 = 5,000 leaves (+100 groups + 1 app)
const RUNS = 12;

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;

it.skipIf(!MODE)("overhead on a 5,000-component tree", async () => {
  // The hook must exist before react-dom loads, so import renderwise/init first.
  if (MODE === "on") await import("renderwise/init");
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const React: any = await import("react");
  const { createRoot } = await import("react-dom/client");
  let rw: any = null;
  if (MODE === "on") {
    const { startRenderWise } = await import("renderwise");
    rw = startRenderWise({ onWarning: () => {} });
    expect(rw).toBeTruthy();
  }

  function Leaf(p: { v: number }) {
    return LEAF_DOM ? React.createElement("i", null, p.v) : null;
  }
  function Group(p: { v: number }) {
    return React.createElement(
      React.Fragment,
      null,
      Array.from({ length: PER_GROUP }, (_, i) =>
        React.createElement(Leaf, { key: i, v: p.v }),
      ),
    );
  }
  function App(p: { v: number }) {
    return React.createElement(
      React.Fragment,
      null,
      Array.from({ length: GROUPS }, (_, i) =>
        React.createElement(Group, { key: i, v: p.v }),
      ),
    );
  }

  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  const time = (fn: () => void) => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  };

  const mount = time(() =>
    React.act(() => root.render(React.createElement(App, { v: 0 }))),
  );
  const updates: number[] = [];
  for (let v = 1; v <= RUNS + 2; v++)
    updates.push(
      time(() => React.act(() => root.render(React.createElement(App, { v })))),
    );
  const measured = updates.slice(2); // drop 2 warm-up runs
  await new Promise((r) => setTimeout(r, 300)); // let renderwise flush
  const events = rw ? rw.store.snapshot().length : 0;
  console.log(
    "BENCH " +
      JSON.stringify({
        mode: MODE,
        leaf: LEAF_DOM ? "dom" : "null",
        components: 1 + GROUPS + GROUPS * PER_GROUP,
        mountMs: +mount.toFixed(1),
        updateMedianMs: +median(measured).toFixed(1),
        updateMinMs: +Math.min(...measured).toFixed(1),
        eventsStored: events,
      }),
  );
  rw?.stop();
});
