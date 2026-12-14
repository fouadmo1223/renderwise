import { describe, expect, it } from "vitest";
import { classifyCauses, type RenderObservation } from "../src";

const base: RenderObservation = {
  phase: "update",
  propsObjectChanged: false,
  stateChangedHooks: [],
  contextChanged: false,
};

describe("classifyCauses", () => {
  it("mount has no cause", () => {
    expect(classifyCauses({ ...base, phase: "mount" })).toEqual([]);
  });
  it("state change is confirmed with hook index", () => {
    expect(classifyCauses({ ...base, stateChangedHooks: [2] })).toEqual([
      { kind: "state", confidence: "confirmed", hookIndexes: [2] },
    ]);
  });
  it("context change is confirmed", () => {
    expect(classifyCauses({ ...base, contextChanged: true })[0]).toMatchObject({
      kind: "context",
      confidence: "confirmed",
    });
  });
  it("new props object with a changed reference: parent probable + props confirmed", () => {
    const c = classifyCauses({
      ...base,
      propsObjectChanged: true,
      propsPrev: { s: { a: 1 } },
      propsNext: { s: { a: 1 } },
    });
    expect(c.map((x) => [x.kind, x.confidence])).toEqual([
      ["parent", "probable"],
      ["props", "confirmed"],
    ]);
    expect(c[1]?.propChanges?.[0]).toMatchObject({ name: "s", contentChanged: false });
  });
  it("new props object with nothing different: parent probable only (wasted render candidate)", () => {
    const c = classifyCauses({
      ...base,
      propsObjectChanged: true,
      propsPrev: { a: 1 },
      propsNext: { a: 1 },
    });
    expect(c).toEqual([{ kind: "parent", confidence: "probable" }]);
  });
  it("nothing observable explains it: unknown", () => {
    expect(
      classifyCauses({ ...base, stateChangedHooks: null, contextChanged: null }),
    ).toEqual([{ kind: "unknown", confidence: "unknown" }]);
  });
  it("can report several causes at once", () => {
    const c = classifyCauses({ ...base, stateChangedHooks: [0], contextChanged: true });
    expect(c.map((x) => x.kind)).toEqual(["state", "context"]);
  });
});
