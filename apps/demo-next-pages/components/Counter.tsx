import { memo, useState } from "react";

// Bug on purpose: a new object and a new function on every render break memo().
// The function is declared separately from memo() so bundlers keep the real name.
function ProductCard(props: {
  title: string;
  style: { badge: number };
  onPick: () => void;
}) {
  return (
    <button className="card" onClick={props.onPick}>
      {props.title} <span>#{props.style.badge}</span>
    </button>
  );
}
const MemoProductCard = memo(ProductCard);

export function Counter() {
  const [count, setCount] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <section>
      <div className="toolbar">
        <button className="primary" onClick={() => setCount((c) => c + 1)}>
          Bump counter ({count})
        </button>
        <span className="pill">
          Picked: <b>{picked ?? "none"}</b>
        </span>
      </div>
      <div className="grid">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <MemoProductCard
            key={i}
            title={`Product ${i}`}
            style={{ badge: i }}
            onPick={() => setPicked(i)}
          />
        ))}
      </div>
    </section>
  );
}
