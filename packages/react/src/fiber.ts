import {
  firstUserFrame,
  type RenderObservation,
  type SourceLocation,
} from "@renderwise/core";

/**
 * Minimal view of a React Fiber. These field names are internal to React and are the
 * fragile part of RenderWise; everything that reads them lives in this file.
 */
export interface Fiber {
  tag: number;
  type: unknown;
  elementType: unknown;
  flags: number;
  child: Fiber | null;
  sibling: Fiber | null;
  return: Fiber | null;
  alternate: Fiber | null;
  memoizedProps: Record<string, unknown> | null;
  memoizedState: unknown;
  dependencies?: { firstContext: ContextDep | null } | null;
  updateQueue?: { memoCache?: unknown } | null;
  actualDuration?: number;
  selfBaseDuration?: number;
  /** React 18 dev builds (needs the JSX source transform): where the element was written. */
  _debugSource?: { fileName?: string; lineNumber?: number; columnNumber?: number } | null;
  /** React 19 dev builds: an Error captured when the element was created. */
  _debugStack?: { stack?: string } | null;
}
interface ContextDep {
  context: unknown;
  memoizedValue: unknown;
  next: ContextDep | null;
}
interface Hook {
  memoizedState: unknown;
  queue: unknown;
  next: Hook | null;
}

// Fiber tags and flags. Same numbers in React 18 and 19 (verified by the test suites in this repo).
export const FunctionComponent = 0;
export const ClassComponent = 1;
export const ForwardRef = 11;
export const MemoComponent = 14;
export const SimpleMemoComponent = 15;
const PerformedWork = 0b1;

export function isUserComponent(f: Fiber): boolean {
  return (
    f.tag === FunctionComponent ||
    f.tag === ClassComponent ||
    f.tag === ForwardRef ||
    f.tag === SimpleMemoComponent
  );
}

export function didRender(f: Fiber): boolean {
  return (f.flags & PerformedWork) === PerformedWork;
}

export function getComponentName(f: Fiber): string {
  const el = f.elementType as {
    displayName?: string;
    name?: string;
    render?: { name?: string; displayName?: string };
    type?: { name?: string; displayName?: string };
  } | null;
  const ty = f.type as {
    displayName?: string;
    name?: string;
    render?: { name?: string; displayName?: string };
  } | null;
  return (
    el?.displayName ||
    ty?.displayName ||
    ty?.render?.displayName ||
    ty?.render?.name ||
    el?.type?.displayName ||
    el?.type?.name ||
    ty?.name ||
    el?.name ||
    "Anonymous"
  );
}

export function isMemoComponent(f: Fiber): boolean {
  return f.tag === SimpleMemoComponent || f.return?.tag === MemoComponent;
}

/** true only when the compiler's memo cache is present; null when we cannot prove it either way. */
export function detectCompilerOptimized(f: Fiber): boolean | null {
  return f.updateQueue && f.updateQueue.memoCache != null ? true : null;
}

/** Hook indexes (useState/useReducer-style hooks only) whose state differs from the previous commit. */
function changedStateHooks(next: Fiber, prev: Fiber): number[] | null {
  if (next.tag === ClassComponent) return null; // class state is a single object: not compared here
  let a = next.memoizedState as Hook | null;
  let b = prev.memoizedState as Hook | null;
  if (a == null || typeof a !== "object" || !("queue" in a)) return [];
  const changed: number[] = [];
  let i = 0;
  while (a && b) {
    if (a.queue !== null && !Object.is(a.memoizedState, b.memoizedState)) changed.push(i);
    a = a.next;
    b = b.next;
    i++;
  }
  return changed;
}

function contextsChanged(next: Fiber, prev: Fiber): boolean | null {
  let a = next.dependencies?.firstContext ?? null;
  if (!a) return false;
  const prevValues = new Map<unknown, unknown>();
  for (let b = prev.dependencies?.firstContext ?? null; b; b = b.next)
    prevValues.set(b.context, b.memoizedValue);
  for (; a; a = a.next) {
    if (
      prevValues.has(a.context) &&
      !Object.is(prevValues.get(a.context), a.memoizedValue)
    )
      return true;
  }
  return false;
}

export function observe(next: Fiber): RenderObservation {
  const prev = next.alternate;
  if (!prev) {
    return {
      phase: "mount",
      propsNext: next.memoizedProps,
      propsObjectChanged: false,
      stateChangedHooks: [],
      contextChanged: false,
    };
  }
  return {
    phase: "update",
    propsPrev: prev.memoizedProps,
    propsNext: next.memoizedProps,
    propsObjectChanged: prev.memoizedProps !== next.memoizedProps,
    stateChangedHooks: changedStateHooks(next, prev),
    contextChanged: contextsChanged(next, prev),
  };
}

const sourceCache = new WeakMap<object, SourceLocation | null>();

/**
 * Where this component is USED (the JSX call site), not where its function is defined.
 * Computed once per component type and cached, because reading an Error stack is slow.
 * React 18: _debugSource (exact, needs the JSX source transform). React 19: _debugStack
 * (frame in bundler output; the panel maps it through the source map).
 */
export function getSource(f: Fiber): SourceLocation | undefined {
  const key = (f.elementType ?? f.type) as object | null;
  const keyOk = typeof key === "function" || (typeof key === "object" && key !== null);
  if (keyOk) {
    const hit = sourceCache.get(key as object);
    if (hit !== undefined) return hit ?? undefined;
  }
  let loc: SourceLocation | null = null;
  try {
    const ds = f._debugSource;
    if (ds && typeof ds.fileName === "string") {
      loc = {
        file: ds.fileName,
        line: ds.lineNumber,
        column: ds.columnNumber,
        tier: "B",
        precision: "call-site",
        mapped: true,
      };
    } else if (typeof f._debugStack?.stack === "string") {
      const fr = firstUserFrame(f._debugStack.stack);
      if (fr)
        loc = {
          file: fr.file,
          line: fr.line,
          column: fr.column,
          tier: "A",
          precision: "call-site",
          mapped: false,
        };
    }
  } catch {
    loc = null;
  }
  if (keyOk) sourceCache.set(key as object, loc);
  return loc ?? undefined;
}
