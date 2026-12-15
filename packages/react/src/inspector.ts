import {
  redact,
  type EditableKind,
  type EditTarget,
  type Inspected,
  type InspectedHook,
  type InspectedValue,
  type Inspector,
  type LiveTree,
  type PrivacyMode,
  type TreeNode,
} from "@renderwise/core";
import {
  ClassComponent,
  getComponentName,
  isMemoComponent,
  isUserComponent,
  type Fiber,
} from "./fiber";

const MAX_NODES = 4000;

interface HookCell {
  memoizedState: unknown;
  queue: unknown;
  next: HookCell | null;
}
interface Renderer {
  overrideHookState?: (
    fiber: Fiber,
    index: number,
    path: string[],
    value: unknown,
  ) => void;
  overrideProps?: (fiber: Fiber, path: string[], value: unknown) => void;
}
interface ClassInstance {
  setState?: (patch: Record<string, unknown>) => void;
}

export interface InspectorHost {
  roots(): { root: { current: Fiber }; rendererId: number }[];
  idOf(f: Fiber): string;
  renderer(rendererId: number): unknown;
  privacy(): PrivacyMode;
}

const editableKind = (v: unknown): EditableKind | undefined =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean"
    ? (typeof v as EditableKind)
    : undefined;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function valueOf(name: string, v: unknown, mode: PrivacyMode): InspectedValue {
  const value = redact(v, name, { mode });
  const out: InspectedValue = { name, value };
  if (mode === "values" && !value.masked && value.preview !== undefined) {
    const k = editableKind(v);
    if (k) {
      out.editable = k;
      out.text = String(v);
    }
  }
  return out;
}

/** Recognises a hook's kind from the shape React gives it. Only state is certain. */
function hookKind(h: HookCell): Pick<InspectedHook, "kind" | "confidence"> {
  if (h.queue !== null) return { kind: "state", confidence: "confirmed" };
  const s = h.memoizedState;
  if (Array.isArray(s) && s.length === 2 && (s[1] === null || Array.isArray(s[1])))
    return { kind: "memo", confidence: "probable" };
  if (isPlainObject(s)) {
    const keys = Object.keys(s);
    if (keys.length === 1 && keys[0] === "current")
      return { kind: "ref", confidence: "probable" };
    if ("create" in s && "deps" in s && "tag" in s)
      return { kind: "effect", confidence: "probable" };
  }
  return { kind: "other", confidence: "probable" };
}

export class FiberInspector implements Inspector {
  constructor(private host: InspectorHost) {}

  private walkUser(
    f: Fiber | null,
    rendererId: number,
    visit: (fiber: Fiber, rendererId: number) => TreeNode | null,
    into: TreeNode[],
    counter: { n: number },
  ): void {
    for (let c = f; c; c = c.sibling) {
      if (counter.n >= MAX_NODES) return;
      if (isUserComponent(c)) {
        counter.n++;
        const node = visit(c, rendererId);
        if (node) {
          into.push(node);
          this.walkUser(c.child, rendererId, visit, node.children, counter);
          continue;
        }
      }
      this.walkUser(c.child, rendererId, visit, into, counter);
    }
  }

  tree(): LiveTree {
    const counter = { n: 0 };
    const roots: TreeNode[] = [];
    for (const { root, rendererId } of this.host.roots()) {
      this.walkUser(
        root.current.child,
        rendererId,
        (f) => ({
          id: this.host.idOf(f),
          name: getComponentName(f),
          isMemo: isMemoComponent(f),
          children: [],
        }),
        roots,
        counter,
      );
    }
    return { roots, truncated: counter.n >= MAX_NODES };
  }

  /** Finds the current fiber for an id by walking the live tree again (fibers swap every commit). */
  private find(id: string): { fiber: Fiber; rendererId: number } | null {
    let found: { fiber: Fiber; rendererId: number } | null = null;
    const counter = { n: 0 };
    for (const { root, rendererId } of this.host.roots()) {
      this.walkUser(
        root.current.child,
        rendererId,
        (f, r) => {
          if (!found && this.host.idOf(f) === id) found = { fiber: f, rendererId: r };
          return { id: "", name: "", isMemo: false, children: [] };
        },
        [],
        counter,
      );
      if (found) break;
    }
    return found;
  }

  inspect(id: string): Inspected | null {
    const hit = this.find(id);
    if (!hit) return null;
    const { fiber: f, rendererId } = hit;
    const mode = this.host.privacy();
    const isClass = f.tag === ClassComponent;
    const props = Object.keys(f.memoizedProps ?? {})
      .filter((k) => k !== "children")
      .map((k) => valueOf(k, (f.memoizedProps as Record<string, unknown>)[k], mode));
    const hooks: InspectedHook[] = [];
    const classState: InspectedValue[] = [];
    if (isClass) {
      const st = f.memoizedState;
      if (isPlainObject(st))
        for (const k of Object.keys(st)) classState.push(valueOf(k, st[k], mode));
    } else {
      let h = f.memoizedState as HookCell | null;
      let i = 0;
      while (h && typeof h === "object" && "queue" in h && i < 200) {
        const kind = hookKind(h);
        const entry: InspectedHook = { index: i, ...kind };
        if (kind.kind === "state") {
          const v = valueOf(`hook ${i}`, h.memoizedState, mode);
          entry.value = v.value;
          if (v.editable) {
            entry.editable = v.editable;
            entry.text = v.text;
          }
        }
        hooks.push(entry);
        h = h.next;
        i++;
      }
    }
    let contexts = 0;
    for (let d = f.dependencies?.firstContext ?? null; d; d = d.next) contexts++;
    const r = this.host.renderer(rendererId) as Renderer | undefined;
    return {
      id,
      name: getComponentName(f),
      isMemo: isMemoComponent(f),
      isClass,
      props,
      hooks,
      classState,
      contexts,
      canEdit: !!r && typeof r.overrideHookState === "function",
      valuesVisible: mode === "values",
    };
  }

  edit(id: string, target: EditTarget, value: string | number | boolean): string | null {
    const hit = this.find(id);
    if (!hit) return "That component is not on the page any more.";
    const { fiber, rendererId } = hit;
    try {
      if (target.type === "classState") {
        const inst = (fiber as unknown as { stateNode?: ClassInstance }).stateNode;
        if (!inst?.setState) return "Could not reach this class component.";
        inst.setState({ [target.name]: value });
        return null;
      }
      const r = this.host.renderer(rendererId) as Renderer | undefined;
      if (target.type === "hook") {
        if (!r?.overrideHookState)
          return "This React build cannot change values (production builds cannot).";
        r.overrideHookState(fiber, target.index, [], value);
        return null;
      }
      if (!r?.overrideProps)
        return "This React build cannot change props (production builds cannot).";
      r.overrideProps(fiber, [target.name], value);
      return null;
    } catch (e) {
      return `React refused the change: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
}
