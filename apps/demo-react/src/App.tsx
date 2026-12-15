import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { MemoBugGuide } from "./BugGuide";
import { Playground } from "./Playground";
import "./playground.css";
import "./bugguide.css";

type Product = { id: number; name: string; price: number };
const PRODUCTS: Product[] = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  name: `Product ${i + 1}`,
  price: 10 + i,
}));
const SETTINGS = { currency: "USD", showPrice: true }; // stable reference (the "fix")

// BUG 1 (memo defeated): parent passes a new `settings` object and a new `onSelect` function each render.
// Note: the function is declared separately from the memo() wrapper. Writing
// `const X = memo(function X() {})` makes bundlers rename the inner function (X2),
// which would show up as a wrong component name in the panel.
function ProductCard(props: {
  product: Product;
  settings: { currency: string; showPrice: boolean };
  onSelect: (id: number) => void;
}) {
  const { product, settings, onSelect } = props;
  return (
    <button className="card" onClick={() => onSelect(product.id)}>
      {product.name}
      {settings.showPrice && (
        <span>
          {" "}
          {settings.currency} {product.price}
        </span>
      )}
    </button>
  );
}
const MemoProductCard = memo(ProductCard);

// BUG 2 (parent-driven render): not memoized, receives no props, re-renders whenever App does.
function Header() {
  return (
    <div className="hero">
      <h1>RenderWise demo</h1>
      <p className="lead">
        See exactly why your React components re-render, where, and how to fix it.
      </p>
    </div>
  );
}

// BUG 3 (slow render): heavy synchronous work on every render.
function SlowChart({ n }: { n: number }) {
  let x = 0;
  const end = performance.now() + 18;
  while (performance.now() < end) x += Math.sqrt(n + x);
  return (
    <div className="chart">
      <div className="chart-head">
        <b>Revenue chart</b>
        <span>slow render, about 18 ms</span>
      </div>
      <div className="bars">
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} style={{ height: `${20 + ((Math.round(x) + i * 37) % 75)}%` }} />
        ))}
      </div>
    </div>
  );
}

// BUG 4 (frequent renders): updates 10 times per second.
function Ticker() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((v) => v + 1), 100);
    return () => clearInterval(id);
  }, []);
  return <span className="pill ticker">tick {t}</span>;
}

export function App({ framework = "React + Vite" }: { framework?: string }) {
  const [count, setCount] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [fixed, setFixed] = useState(false);
  const [showTicker, setShowTicker] = useState(false);

  const stableSelect = useCallback((id: number) => setSelected(id), []);
  const settings = fixed ? SETTINGS : { currency: "USD", showPrice: true }; // new object each render when not fixed
  const onSelect = fixed ? stableSelect : (id: number) => setSelected(id); // new function each render when not fixed
  const FixedHeader = useMemo(() => memo(Header), []);
  const HeaderComp = fixed ? FixedHeader : Header;
  const FixedChart = useMemo(() => memo(SlowChart), []);
  const ChartComp = fixed ? FixedChart : SlowChart;

  return (
    <main>
      <div className="topbar">
        <span className="brand">
          <i />
          renderwise
        </span>
        <span className="badge">{framework}</span>
        <kbd>Alt + Shift + R</kbd>
      </div>
      <HeaderComp />
      <ol className="steps">
        <li>
          <span>1</span>
          <div>
            <b>Open the panel</b> with the pill at the bottom, then press{" "}
            <b>Bump counter</b> a few times.
          </div>
        </li>
        <li>
          <span>2</span>
          <div>
            <b>Read the Issues tab.</b> The red notes below say what is wrong on this
            page.
          </div>
        </li>
        <li>
          <span>3</span>
          <div>
            Turn on <b>Apply fixes</b>, press Clear in the panel, bump again and compare.
          </div>
        </li>
      </ol>
      <div className="toolbar">
        <button className="primary" onClick={() => setCount((c) => c + 1)}>
          Bump counter ({count})
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={fixed}
            onChange={(e) => setFixed(e.target.checked)}
          />
          <i /> Apply fixes
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={showTicker}
            onChange={(e) => setShowTicker(e.target.checked)}
          />
          <i /> Ticker
        </label>
        <div className="pills">
          {showTicker && <Ticker />}
          <span className="pill">
            Selected: <b>{selected ?? "none"}</b>
          </span>
        </div>
      </div>
      <div className="sec-title">
        <h2>Slow chart</h2>
        <span>re-renders on every click</span>
      </div>
      <ChartComp n={fixed ? 0 : count} />
      <p className={`note ${fixed ? "good" : "bad"}`}>
        {fixed ? (
          <>
            <b>Fixed:</b> the chart is wrapped in <code>memo</code>, so it no longer
            re-renders on every click.
          </>
        ) : (
          <>
            <b>Wrong:</b> this chart takes ~18 ms to render and re-renders on every click.{" "}
            <b>Fix:</b> wrap it in <code>memo</code> so it only renders when its input
            changes.
          </>
        )}
      </p>
      <p className={`note ${fixed ? "good" : "bad"}`}>
        {fixed ? (
          <>
            <b>Fixed:</b> <code>settings</code> and <code>onSelect</code> keep the same
            reference, so the 24 cards below are skipped by <code>memo</code>. The heading
            above is memoized too.
          </>
        ) : (
          <>
            <b>Wrong:</b> all 24 cards below re-render on every click, even though they
            use <code>memo</code>: the parent passes a new <code>settings</code> object
            and a new <code>onSelect</code> function each time (the heading above also
            re-renders for nothing). <b>Fix:</b> create them once (constant outside,{" "}
            <code>useCallback</code>) and wrap <code>Header</code> in <code>memo</code>.
          </>
        )}
      </p>
      <div className="sec-title">
        <h2>24 memoized cards</h2>
        <span>click one to select it</span>
      </div>
      <section className="grid">
        {PRODUCTS.map((p) => (
          <MemoProductCard
            key={p.id}
            product={p}
            settings={settings}
            onSelect={onSelect}
          />
        ))}
      </section>
      <MemoBugGuide fixed={fixed} />
      <Playground />
      <p className="foot">
        RenderWise is dev-only. Hosted demos force it on so you can try it.
      </p>
    </main>
  );
}
