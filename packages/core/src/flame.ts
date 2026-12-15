import type { RenderEvent } from "./types";

/** One component that rendered in a commit. Holds no values and no paths. */
export interface FlameNode {
  id: string;
  name: string;
  phase: "mount" | "update";
  isMemo: boolean;
  /** Time React spent on this component and everything under it, in ms (0 when not measured). */
  ms: number;
  /** Time spent on this component alone (its own time minus what its children took), in ms. */
  selfMs: number;
  children: FlameNode[];
}

/** One React commit: the components that rendered together, as a tree. */
export interface Commit {
  commitId: number;
  ts: number;
  /** Sum of the top-level components' time, in ms. */
  totalMs: number;
  /** How many components rendered in this commit. */
  count: number;
  roots: FlameNode[];
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Groups the recording by commit and builds the tree of components that rendered in each.
 * Only components that actually rendered appear: React skipped the rest, so they are not in the data.
 * A component whose parent did not render in that commit becomes a top-level node.
 */
export function buildCommits(events: readonly RenderEvent[]): Commit[] {
  const byCommit = new Map<number, RenderEvent[]>();
  for (const e of events) {
    if (e.phase === "unmount") continue;
    const list = byCommit.get(e.commitId);
    if (list) list.push(e);
    else byCommit.set(e.commitId, [e]);
  }
  const commits: Commit[] = [];
  for (const [commitId, list] of byCommit) {
    const nodes = new Map<string, FlameNode>();
    for (const e of list)
      nodes.set(e.component.id, {
        id: e.component.id,
        name: e.component.name,
        phase: e.phase === "mount" ? "mount" : "update",
        isMemo: e.component.isMemo,
        ms: e.duration?.actual ?? 0,
        selfMs: 0,
        children: [],
      });
    const roots: FlameNode[] = [];
    for (const e of list) {
      const node = nodes.get(e.component.id)!;
      const parent = e.component.parentId ? nodes.get(e.component.parentId) : undefined;
      if (parent && parent !== node) parent.children.push(node);
      else roots.push(node);
    }
    const settle = (n: FlameNode): void => {
      let kids = 0;
      for (const c of n.children) {
        settle(c);
        kids += c.ms;
      }
      // React's time for a component includes its children. If a child reports more, keep the parent honest.
      if (kids > n.ms) n.ms = kids;
      n.selfMs = round(Math.max(0, n.ms - kids));
      n.ms = round(n.ms);
    };
    roots.forEach(settle);
    commits.push({
      commitId,
      ts: Math.min(...list.map((e) => e.ts)),
      totalMs: round(roots.reduce((a, r) => a + r.ms, 0)),
      count: list.length,
      roots,
    });
  }
  return commits.sort((a, b) => a.commitId - b.commitId);
}

/** A block in the flame view: where it sits (0 to 1 of the commit's width) and which row. */
export interface FlameBlock {
  node: FlameNode;
  depth: number;
  left: number;
  width: number;
}

/** Lays a commit out as rows of blocks. Each child sits inside its parent, left to right. */
export function layoutFlame(commit: Commit): FlameBlock[] {
  const total = commit.totalMs;
  const out: FlameBlock[] = [];
  const place = (n: FlameNode, depth: number, left: number, width: number): void => {
    out.push({ node: n, depth, left, width });
    let x = left;
    const kidsMs = n.children.reduce((a, c) => a + c.ms, 0);
    for (const c of n.children) {
      const w =
        kidsMs > 0 ? (width * c.ms) / Math.max(n.ms, kidsMs) : width / n.children.length;
      place(c, depth + 1, x, w);
      x += w;
    }
  };
  let x = 0;
  for (const r of commit.roots) {
    const w = total > 0 ? r.ms / total : 1 / commit.roots.length;
    place(r, 0, x, w);
    x += w;
  }
  return out;
}
