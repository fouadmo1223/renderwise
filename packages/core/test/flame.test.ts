import { describe, expect, it } from "vitest";
import { buildCommits, layoutFlame, type RenderEvent } from "../src";

let n = 0;
function ev(
  commitId: number,
  id: string,
  name: string,
  parentId: string | null,
  actual: number | null,
  phase: RenderEvent["phase"] = "update",
): RenderEvent {
  return {
    v: 1,
    id: `e${++n}`,
    commitId,
    ts: 1000 + commitId * 10,
    component: { id, name, parentId, isMemo: false, compilerOptimized: null },
    phase,
    duration: { actual, base: null },
    causes: [],
    flags: {},
  };
}

describe("buildCommits", () => {
  it("groups events by commit and nests children under their parent", () => {
    const commits = buildCommits([
      ev(1, "a", "App", null, 10),
      ev(1, "b", "List", "a", 6),
      ev(1, "c", "Item", "b", 2),
      ev(2, "c", "Item", "b", 1),
    ]);
    expect(commits.map((c) => c.commitId)).toEqual([1, 2]);
    const c1 = commits[0]!;
    expect(c1.count).toBe(3);
    expect(c1.totalMs).toBe(10);
    expect(c1.roots[0]!.children[0]!.children[0]!.name).toBe("Item");
    expect(c1.roots[0]!.selfMs).toBe(4);
    expect(c1.roots[0]!.children[0]!.selfMs).toBe(4);
  });

  it("makes a component a top-level node when its parent did not render", () => {
    const [c] = buildCommits([ev(1, "c", "Item", "b", 1)]);
    expect(c!.roots.map((r) => r.name)).toEqual(["Item"]);
  });

  it("ignores unmounts and treats a missing time as 0", () => {
    const commits = buildCommits([
      ev(1, "a", "App", null, null),
      ev(1, "b", "Gone", "a", 3, "unmount"),
    ]);
    expect(commits[0]!.count).toBe(1);
    expect(commits[0]!.totalMs).toBe(0);
  });

  it("never lets a parent report less time than its children", () => {
    const [c] = buildCommits([ev(1, "a", "App", null, 1), ev(1, "b", "Kid", "a", 5)]);
    expect(c!.roots[0]!.ms).toBe(5);
    expect(c!.roots[0]!.selfMs).toBe(0);
  });

  it("returns nothing for an empty recording", () => {
    expect(buildCommits([])).toEqual([]);
  });
});

describe("layoutFlame", () => {
  it("places children inside their parent and widths add up", () => {
    const [c] = buildCommits([
      ev(1, "a", "App", null, 10),
      ev(1, "b", "Left", "a", 4),
      ev(1, "c", "Right", "a", 5),
    ]);
    const blocks = layoutFlame(c!);
    const app = blocks.find((b) => b.node.name === "App")!;
    const left = blocks.find((b) => b.node.name === "Left")!;
    const right = blocks.find((b) => b.node.name === "Right")!;
    expect(app.width).toBeCloseTo(1);
    expect(left.depth).toBe(1);
    expect(left.left).toBeCloseTo(0);
    expect(right.left).toBeCloseTo(left.width);
    expect(left.width + right.width).toBeLessThanOrEqual(app.width + 1e-9);
  });

  it("splits space evenly when nothing was timed", () => {
    const [c] = buildCommits([ev(1, "a", "A", null, null), ev(1, "b", "B", null, null)]);
    const blocks = layoutFlame(c!);
    expect(blocks[0]!.width).toBeCloseTo(0.5);
    expect(blocks[1]!.left).toBeCloseTo(0.5);
  });
});
