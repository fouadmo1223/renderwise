"use client";
import { memo, useState } from "react";

// Bug on purpose: a new object and function every render break memo().
const Card = memo(function Card({
  title,
  style,
  onPick,
}: {
  title: string;
  style: { a: number };
  onPick: () => void;
}) {
  return (
    <button onClick={onPick}>
      {title} {style.a}
    </button>
  );
});

export function Counter() {
  const [n, setN] = useState(0);
  return (
    <div>
      <button onClick={() => setN(n + 1)}>Bump ({n})</button>
      {[1, 2, 3].map((i) => (
        <Card key={i} title={`Card ${i}`} style={{ a: i }} onPick={() => setN(i)} />
      ))}
    </div>
  );
}
