"use client";
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { StoreGuide } from "./StoreGuide";

type Product = { id: number; name: string; price: number };
const KINDS = ["Sneaker", "Backpack", "Watch", "Cap"];
const PRODUCTS: Product[] = Array.from({ length: 120 }, (_, i) => ({
  id: i,
  name: `${KINDS[i % 4]} ${Math.floor(i / 4) + 1}`,
  price: 20 + (i % 9) * 5,
}));

type Theme = { mode: string; accent: string };
const STABLE_THEME: Theme = { mode: "Dark", accent: "#7c8cff" }; // one object, created once (the "fix")
const ThemeContext = createContext<Theme>(STABLE_THEME);

// Note: each function is declared separately from its memo() wrapper so bundlers keep the
// real component name (otherwise the panel could show a renamed one).

// EXAMPLE 1 (context): the provider value is a new object on every render.
// React compares context values by reference, so every consumer re-renders, even inside memo().
function Swatch({ label }: { label: string }) {
  const theme = useContext(ThemeContext);
  return (
    <span className="pill swatch">
      <i style={{ background: theme.accent }} />
      {label} · {theme.mode}
    </span>
  );
}
const MemoSwatch = memo(Swatch);

// EXAMPLE 2 (unstable callback): the parent creates a new onAdd function on every render.
function ProductRow(props: { product: Product; onAdd: (id: number) => void }) {
  const { product, onAdd } = props;
  return (
    <li className="row">
      <span className="name">{product.name}</span>
      <span className="price">${product.price}</span>
      <button onClick={() => onAdd(product.id)}>Add</button>
    </li>
  );
}
const MemoProductRow = memo(ProductRow);

// EXAMPLE 3 (parent-driven render): no memo, so it re-renders whenever Store does,
// even though the cart count did not change.
function CartBadge({ count }: { count: number }) {
  return (
    <span className="pill">
      Cart <b>{count}</b>
    </span>
  );
}

// EXAMPLE 4 (frequent renders, by design): a live feed that updates 4 times a second.
function LiveOrders() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((v) => v + 1), 250);
    return () => clearInterval(id);
  }, []);
  return <span className="pill ticker">orders today {1280 + n}</span>;
}

const SWATCHES = ["Header", "Sidebar", "Cards", "Buttons", "Footer", "Modal"];

export function Store() {
  const [count, setCount] = useState(0);
  const [query, setQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const [fixed, setFixed] = useState(false);
  const [live, setLive] = useState(false);

  const stableAdd = useCallback((id: number) => {
    setLastAdded(id);
    setCartCount((n) => n + 1);
  }, []);
  const onAdd = fixed
    ? stableAdd
    : (id: number) => {
        setLastAdded(id);
        setCartCount((n) => n + 1);
      }; // new function each render when not fixed
  const theme: Theme = fixed ? STABLE_THEME : { mode: "Dark", accent: "#7c8cff" }; // new object each render when not fixed
  const FixedBadge = useMemo(() => memo(CartBadge), []);
  const BadgeComp = fixed ? FixedBadge : CartBadge;

  const q = query.trim().toLowerCase();
  const results = PRODUCTS.filter((p) => p.name.toLowerCase().includes(q));
  const shown = results.slice(0, 12);

  return (
    <>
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
            checked={live}
            onChange={(e) => setLive(e.target.checked)}
          />
          <i /> Live orders
        </label>
        <div className="pills">
          {live && <LiveOrders />}
          <BadgeComp count={cartCount} />
          <span className="pill">
            Last added: <b>{lastAdded === null ? "none" : PRODUCTS[lastAdded]!.name}</b>
          </span>
        </div>
      </div>

      <div className="sec-title">
        <h2>1. Theme context</h2>
        <span>six consumers read one provider</span>
      </div>
      <ThemeContext.Provider value={theme}>
        <div className="swatches">
          {SWATCHES.map((label) => (
            <MemoSwatch key={label} label={label} />
          ))}
        </div>
      </ThemeContext.Provider>
      <p className={`note ${fixed ? "good" : "bad"}`}>
        {fixed ? (
          <>
            <b>Fixed:</b> the provider value is the same object every time, so memo can
            skip all six swatches.
          </>
        ) : (
          <>
            <b>Wrong:</b> the provider gets a new <code>{"{ mode, accent }"}</code> object
            on every render, so all six swatches re-render on every click, even inside{" "}
            <code>memo</code>. In the panel the cause says “Its context changed”.{" "}
            <b>Fix:</b> create the value once (constant or <code>useMemo</code>).
          </>
        )}
      </p>

      <div className="sec-title">
        <h2>2. Search the catalog</h2>
        <span>
          {results.length} of {PRODUCTS.length} products
        </span>
      </div>
      <input
        className="search"
        type="text"
        placeholder="Search sneaker, backpack, watch, cap…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {shown.length === 0 ? (
        <p className="empty">Nothing matches “{query}”.</p>
      ) : (
        <ul className="rows">
          {shown.map((p) => (
            <MemoProductRow key={p.id} product={p} onAdd={onAdd} />
          ))}
        </ul>
      )}
      <p className={`note ${fixed ? "good" : "bad"}`}>
        {fixed ? (
          <>
            <b>Fixed:</b> <code>onAdd</code> is wrapped in <code>useCallback</code>, so
            rows only re-render when their own product changes.
          </>
        ) : (
          <>
            <b>Wrong:</b> every click and every keystroke gives the rows a new{" "}
            <code>onAdd</code> function, so <code>memo</code> cannot skip them.{" "}
            <b>Fix:</b> wrap it in <code>useCallback</code>.
          </>
        )}
      </p>

      <StoreGuide fixed={fixed} />
    </>
  );
}
