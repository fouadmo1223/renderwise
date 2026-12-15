import { classifyCauses, type PrivacyMode, type RenderEvent } from "@renderwise/core";
import {
  detectCompilerOptimized,
  didRender,
  getComponentName,
  isMemoComponent,
  isUserComponent,
  observe,
  type Fiber,
  getSource,
} from "./fiber";
import { getHookState, getRenderer, installHook, type CommitListener } from "./hook";
import { FiberInspector } from "./inspector";
import type { Inspector } from "@renderwise/core";

export interface FiberSourceOptions {
  onBatch: (events: RenderEvent[]) => void;
  privacy?: PrivacyMode;
  /** Called with a reason when the adapter cannot work (no hook, unexpected fiber shape). */
  onUnavailable?: (reason: string) => void;
  /** Receives errors thrown while reading fibers. They never reach the host app. */
  onError?: (error: unknown) => void;
  now?: () => number;
  /** Run even in a production build. Only for public demos. */
  force?: boolean;
}

interface FiberRoot {
  current: Fiber;
}

/**
 * Reads committed renders from the React DevTools hook. Reports commits only:
 * renders React started but discarded (concurrent) are not observable here.
 */
export class FiberHookSource implements CommitListener {
  readonly capabilities = {
    commits: true,
    propsDiff: true,
    hookIndexDiff: true,
    contextDiff: true,
    durations: true,
    sourceStacks: false,
  } as const;

  private ids = new WeakMap<object, string>();
  private nextId = 1;
  private commitId = 0;
  private eventId = 0;
  private paused = false;
  private started = false;
  private failed = false;
  private liveRoots = new Map<FiberRoot, number>();
  private inspectorInstance: Inspector | null = null;

  constructor(private opts: FiberSourceOptions) {}

  start(): boolean {
    if (this.started) return true;
    const state = getHookState() ?? installHook({ force: this.opts.force });
    if (!state) {
      this.opts.onUnavailable?.("disabled (production build or no window)");
      return false;
    }
    state.listeners.add(this);
    this.started = true;
    return true;
  }
  pause(): void {
    this.paused = true;
  }
  resume(): void {
    this.paused = false;
  }
  dispose(): void {
    getHookState()?.listeners.delete(this);
    this.started = false;
  }

  idOf(f: Fiber): string {
    const existing =
      this.ids.get(f) ?? (f.alternate ? this.ids.get(f.alternate) : undefined);
    if (existing) {
      this.ids.set(f, existing);
      return existing;
    }
    const id = `c${this.nextId++}`;
    this.ids.set(f, id);
    if (f.alternate) this.ids.set(f.alternate, id);
    return id;
  }

  private parentComponentId(f: Fiber): string | null {
    for (let p = f.return; p; p = p.return) if (isUserComponent(p)) return this.idOf(p);
    return null;
  }

  /** The live component tree and (in development builds) editing of plain values. */
  inspector(): Inspector {
    return (this.inspectorInstance ??= new FiberInspector({
      roots: () =>
        [...this.liveRoots].map(([root, rendererId]) => ({ root, rendererId })),
      idOf: (f) => this.idOf(f),
      renderer: getRenderer,
      privacy: () => this.opts.privacy ?? "shape",
    }));
  }

  onCommit(rendererId: number, rootUnknown: unknown): void {
    const tracked = rootUnknown as FiberRoot;
    if (tracked?.current && typeof tracked.current.tag === "number") {
      // Keep the roots even while paused, so the Tree tab always shows the live page.
      if (tracked.current.child) this.liveRoots.set(tracked, rendererId);
      else this.liveRoots.delete(tracked);
    }
    if (this.paused || this.failed) return;
    const root = rootUnknown as FiberRoot;
    if (!root?.current || typeof root.current.tag !== "number") {
      this.failed = true;
      this.opts.onUnavailable?.("unexpected fiber root shape");
      return;
    }
    try {
      const events: RenderEvent[] = [];
      const commitId = ++this.commitId;
      const ts = (this.opts.now ?? (() => performance.now()))();
      this.walk(root.current, root.current.alternate, commitId, ts, events);
      if (events.length) this.opts.onBatch(events);
    } catch (error) {
      this.opts.onError?.(error);
    }
  }

  onUnmount(_rendererId: number, fiberUnknown: unknown): void {
    if (this.paused || this.failed) return;
    const f = fiberUnknown as Fiber;
    if (!f || !isUserComponent(f)) return;
    const ts = (this.opts.now ?? (() => performance.now()))();
    this.opts.onBatch([this.makeEvent(f, "unmount", this.commitId, ts)]);
  }

  /** Visit fibers that changed in this commit. Subtrees React reused untouched are skipped. */
  private walk(
    next: Fiber,
    prev: Fiber | null,
    commitId: number,
    ts: number,
    out: RenderEvent[],
  ): void {
    if (isUserComponent(next)) {
      const mounted = prev === null;
      if (mounted || didRender(next))
        out.push(this.makeEvent(next, mounted ? "mount" : "update", commitId, ts));
    }
    if (next.child !== null && (prev === null || next.child !== prev.child)) {
      for (let c: Fiber | null = next.child; c; c = c.sibling)
        this.walk(c, c.alternate, commitId, ts, out);
    }
  }

  private makeEvent(
    f: Fiber,
    phase: "mount" | "update" | "unmount",
    commitId: number,
    ts: number,
  ): RenderEvent {
    const causes =
      phase === "unmount"
        ? []
        : classifyCauses(observe(f), { mode: this.opts.privacy ?? "shape" });
    const source = phase === "unmount" ? undefined : getSource(f);
    return {
      v: 1,
      id: `e${++this.eventId}`,
      commitId,
      ts,
      component: {
        id: this.idOf(f),
        name: getComponentName(f),
        parentId: this.parentComponentId(f),
        isMemo: isMemoComponent(f),
        compilerOptimized: detectCompilerOptimized(f),
      },
      phase,
      duration: {
        actual: typeof f.actualDuration === "number" ? f.actualDuration : null,
        base: typeof f.selfBaseDuration === "number" ? f.selfBaseDuration : null,
      },
      causes,
      ...(phase !== "unmount" && source ? { source } : {}),
      flags: {},
    };
  }
}
