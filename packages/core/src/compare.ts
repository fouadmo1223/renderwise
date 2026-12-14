import { kindOf, redact, type RedactOptions } from "./redact";
import type { PropChange } from "./types";

export interface CompareLimits {
  maxDepth: number;
  maxNodes: number;
}
const DEFAULT_LIMITS: CompareLimits = { maxDepth: 6, maxNodes: 2000 };

/** Bounded deep equality. Returns null when limits are hit (unknown), never guesses. */
export function boundedDeepEqual(
  a: unknown,
  b: unknown,
  limits: CompareLimits = DEFAULT_LIMITS,
): boolean | null {
  let nodes = 0;
  let exceeded = false;
  const seen = new WeakMap<object, object>();

  const eq = (x: unknown, y: unknown, depth: number): boolean => {
    if (Object.is(x, y)) return true;
    if (typeof x === "function" || typeof y === "function") return false; // different refs = different fn
    if (typeof x !== "object" || typeof y !== "object" || x === null || y === null)
      return false;
    if (++nodes > limits.maxNodes || depth > limits.maxDepth) {
      exceeded = true;
      return true; // result discarded below
    }
    if (seen.get(x) === y) return true; // cycle already being compared
    seen.set(x, y);
    if (Array.isArray(x) !== Array.isArray(y)) return false;
    if (Object.getPrototypeOf(x) !== Object.getPrototypeOf(y)) return false;
    if (x instanceof Date && y instanceof Date) return x.getTime() === y.getTime();
    if (x instanceof Map || x instanceof Set || ArrayBuffer.isView(x)) {
      exceeded = true; // not supported precisely: report unknown
      return true;
    }
    const kx = Object.keys(x);
    const ky = Object.keys(y);
    if (kx.length !== ky.length) return false;
    for (const k of kx) {
      if (!Object.prototype.hasOwnProperty.call(y, k)) return false;
      if (
        !eq(
          (x as Record<string, unknown>)[k],
          (y as Record<string, unknown>)[k],
          depth + 1,
        )
      )
        return false;
    }
    return true;
  };

  const result = eq(a, b, 0);
  if (!result) return false; // a proven difference is valid even if we stopped elsewhere
  return exceeded ? null : true;
}

/** Compare two props objects and describe only the props whose reference changed. */
export function diffProps(
  prev: Record<string, unknown> | null | undefined,
  next: Record<string, unknown> | null | undefined,
  opts: RedactOptions & { limits?: CompareLimits } = {},
): PropChange[] {
  const p = prev ?? {};
  const n = next ?? {};
  const names = new Set([...Object.keys(p), ...Object.keys(n)]);
  const out: PropChange[] = [];
  for (const name of names) {
    if (name === "children") continue; // React elements are compared elsewhere
    const a = p[name];
    const b = n[name];
    if (Object.is(a, b)) continue;
    const kind = kindOf(b !== undefined ? b : a);
    let contentChanged: boolean | null;
    if (kind === "primitive") contentChanged = true;
    else if (kind === "function")
      contentChanged = null; // closures cannot be compared
    else {
      const equal = boundedDeepEqual(a, b, opts.limits);
      contentChanged = equal === null ? null : !equal;
    }
    out.push({
      name,
      kind,
      referenceChanged: true,
      contentChanged,
      previous: redact(a, name, opts),
      current: redact(b, name, opts),
    });
  }
  return out;
}
