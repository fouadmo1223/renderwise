/**
 * Installs (or chains onto) the React DevTools global hook. React renderers register
 * with this hook when react-dom is first evaluated, so this MUST run before react-dom loads.
 * This is the same contract React DevTools uses; React does not document it as public API.
 */
export interface CommitListener {
  onCommit(rendererId: number, root: unknown): void;
  onUnmount(rendererId: number, fiber: unknown): void;
}

interface RenderWiseHookState {
  listeners: Set<CommitListener>;
  chained: boolean;
  /** Renderers (react-dom) by id. Kept here because some hooks (React Refresh's) forget them. */
  renderers: Map<number, unknown>;
}

type AnyHook = Record<string, unknown> & {
  __renderwise?: RenderWiseHookState;
};

const GLOBAL_KEY = "__REACT_DEVTOOLS_GLOBAL_HOOK__";

function getGlobal(): Record<string, unknown> | null {
  if (typeof globalThis !== "undefined")
    return globalThis as unknown as Record<string, unknown>;
  return null;
}

declare const process: { env: Record<string, string | undefined> };

/**
 * Written as the exact expression `process.env.NODE_ENV` so bundlers (Vite, webpack, Next.js)
 * replace it at build time. Optional chaining or a `typeof process` guard would defeat that
 * and leave tracking ON in production. Without a bundler the ReferenceError is caught.
 */
export function isProductionBuild(): boolean {
  try {
    return process.env.NODE_ENV === "production";
  } catch {
    return false;
  }
}

/**
 * true when this is a production build that was set up for profiling (renderwise/vite with
 * `profiling: true`, or renderwise/next with `profiling: true`, or window.__RENDERWISE_PROFILING__ = true).
 * Written as the exact expression Next.js replaces at build time.
 */
export function isProfilingMode(): boolean {
  try {
    if (
      (globalThis as { __RENDERWISE_PROFILING__?: unknown }).__RENDERWISE_PROFILING__ ===
      true
    )
      return true;
  } catch {
    /* ignore */
  }
  try {
    return process.env.NEXT_PUBLIC_RENDERWISE_PROFILING === "1";
  } catch {
    return false;
  }
}

export function getHookState(): RenderWiseHookState | null {
  const g = getGlobal();
  const hook = g?.[GLOBAL_KEY] as AnyHook | undefined;
  return hook?.__renderwise ?? null;
}

/** Idempotent. Returns the state holder, or null when disabled (SSR / production). */
export function installHook(opts: { force?: boolean } = {}): RenderWiseHookState | null {
  const g = getGlobal();
  if (!g || typeof (g as { window?: unknown }).window === "undefined") return null;
  if (isProductionBuild() && !opts.force && !isProfilingMode()) return null;

  const existing = g[GLOBAL_KEY] as AnyHook | undefined;
  if (existing?.__renderwise) return existing.__renderwise;

  const state: RenderWiseHookState = {
    listeners: new Set(),
    chained: false,
    renderers: new Map(),
  };

  const emitCommit = (rendererId: number, root: unknown) => {
    for (const l of [...state.listeners]) {
      try {
        l.onCommit(rendererId, root);
      } catch {
        /* never let tracking break the host app */
      }
    }
  };
  const emitUnmount = (rendererId: number, fiber: unknown) => {
    for (const l of [...state.listeners]) {
      try {
        l.onUnmount(rendererId, fiber);
      } catch {
        /* ignore */
      }
    }
  };

  if (existing && typeof existing === "object") {
    // Real DevTools (or another tool) already installed a hook: wrap its methods.
    const origCommit = existing.onCommitFiberRoot as
      ((...a: unknown[]) => unknown) | undefined;
    const origUnmount = existing.onCommitFiberUnmount as
      ((...a: unknown[]) => unknown) | undefined;
    existing.onCommitFiberRoot = function (this: unknown, ...args: unknown[]) {
      emitCommit(args[0] as number, args[1]);
      return origCommit?.apply(this, args);
    };
    existing.onCommitFiberUnmount = function (this: unknown, ...args: unknown[]) {
      emitUnmount(args[0] as number, args[1]);
      return origUnmount?.apply(this, args);
    };
    // React Refresh (Vite, Next) installs a stub whose inject() drops the renderer. Remember it here:
    // it is what lets the Tree tab change state and props.
    const origInject = existing.inject as ((...a: unknown[]) => unknown) | undefined;
    existing.inject = function (this: unknown, ...args: unknown[]) {
      const id = origInject?.apply(this, args);
      if (typeof id === "number") state.renderers.set(id, args[0]);
      return id;
    };
    // react-dom may already have registered before RenderWise loaded: keep what the hook knows.
    const known = existing.renderers as Map<number, unknown> | undefined;
    if (known instanceof Map) for (const [k, v] of known) state.renderers.set(k, v);
    state.chained = true;
    existing.__renderwise = state;
    return state;
  }

  const renderers = state.renderers;
  let nextId = 1;
  const hook: AnyHook = {
    supportsFiber: true,
    renderers,
    isDisabled: false,
    inject(renderer: unknown) {
      const id = nextId++;
      renderers.set(id, renderer);
      return id;
    },
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberRoot(rendererId: number, root: unknown) {
      emitCommit(rendererId, root);
    },
    onPostCommitFiberRoot() {},
    onCommitFiberUnmount(rendererId: number, fiber: unknown) {
      emitUnmount(rendererId, fiber);
    },
    __renderwise: state,
  };
  Object.defineProperty(g, GLOBAL_KEY, {
    value: hook,
    configurable: true,
    writable: true,
  });
  return state;
}

/** The renderer object React registered (react-dom). Works with RenderWise's own hook and with React DevTools'. */
export function getRenderer(rendererId: number): unknown {
  return getHookState()?.renderers.get(rendererId);
}
