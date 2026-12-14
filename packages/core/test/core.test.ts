import { describe, expect, it, vi } from "vitest";
import {
  EventStore,
  RingBuffer,
  boundedDeepEqual,
  diffProps,
  redact,
  type RenderEvent,
} from "../src";

const ev = (n: number): RenderEvent => ({
  v: 1,
  id: `e${n}`,
  commitId: n,
  ts: n,
  component: {
    id: "c",
    name: "C",
    parentId: null,
    isMemo: false,
    compilerOptimized: null,
  },
  phase: "update",
  duration: { actual: 1, base: 1 },
  causes: [],
  flags: {},
});

describe("redact", () => {
  it("shape mode never includes values", () => {
    expect(redact("hello", "title")).toEqual({ kind: "primitive", type: "string" });
  });
  it("values mode previews primitives only", () => {
    expect(redact("hi", "t", { mode: "values" }).preview).toBe('"hi"');
    expect(redact({ a: 1 }, "t", { mode: "values" }).preview).toBeUndefined();
  });
  it("always masks sensitive keys, even in values mode", () => {
    for (const k of ["password", "authToken", "apiKey", "Authorization", "sessionId"]) {
      const r = redact("s3cret", k, { mode: "values" });
      expect(r.masked).toBe(true);
      expect(r.preview).toBeUndefined();
    }
  });
  it("labels arrays and classes", () => {
    expect(redact([1, 2, 3]).type).toBe("Array(3)");
    expect(redact(new Map()).type).toBe("Map");
  });
});

describe("boundedDeepEqual", () => {
  it("true for equal content with different references", () => {
    expect(boundedDeepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
  });
  it("false for different content", () => {
    expect(boundedDeepEqual({ a: 1 }, { a: 2 })).toBe(false);
  });
  it("returns null (unknown) when limits are exceeded instead of guessing", () => {
    const big = (): unknown => Array.from({ length: 50 }, (_, i) => ({ i }));
    expect(boundedDeepEqual(big(), big(), { maxDepth: 6, maxNodes: 10 })).toBeNull();
  });
  it("still reports a proven difference when limits are small", () => {
    expect(
      boundedDeepEqual(
        { a: 1, b: { c: 1 } },
        { a: 2, b: { c: 1 } },
        { maxDepth: 6, maxNodes: 1 },
      ),
    ).toBe(false);
  });
  it("handles cycles", () => {
    const a: Record<string, unknown> = { x: 1 };
    a.self = a;
    const b: Record<string, unknown> = { x: 1 };
    b.self = b;
    expect(boundedDeepEqual(a, b)).toBe(true);
  });
  it("treats Map/Set as unknown", () => {
    expect(boundedDeepEqual(new Map([[1, 2]]), new Map([[1, 2]]))).toBeNull();
  });
});

describe("diffProps", () => {
  it("flags the classic unstable-object case: new reference, same content", () => {
    const [c] = diffProps(
      { settings: { currency: "USD" }, id: 1 },
      { settings: { currency: "USD" }, id: 1 },
    );
    expect(c).toMatchObject({
      name: "settings",
      kind: "object",
      referenceChanged: true,
      contentChanged: false,
    });
  });
  it("flags a new inline function as unknown content", () => {
    const [c] = diffProps({ onClick: () => 1 }, { onClick: () => 1 });
    expect(c).toMatchObject({
      kind: "function",
      referenceChanged: true,
      contentChanged: null,
    });
  });
  it("ignores unchanged references and children", () => {
    const o = { a: 1 };
    expect(diffProps({ o, children: 1 }, { o, children: 2 })).toEqual([]);
  });
  it("does not leak values by default and masks sensitive props", () => {
    const [c] = diffProps({ token: "a" }, { token: "b" }, { mode: "values" });
    expect(c?.previous?.masked).toBe(true);
    expect(JSON.stringify(c)).not.toMatch(/"a"|"b"/);
  });
});

describe("RingBuffer", () => {
  it("keeps newest items and counts dropped", () => {
    const r = new RingBuffer<number>(3);
    [1, 2, 3, 4, 5].forEach((n) => r.push(n));
    expect(r.toArray()).toEqual([3, 4, 5]);
    expect(r.dropped).toBe(2);
  });
  it("rejects bad capacity", () => {
    expect(() => new RingBuffer(0)).toThrow(RangeError);
  });
});

describe("EventStore", () => {
  it("batches notifications and respects the memory cap", async () => {
    const s = new EventStore({ maxEvents: 3 });
    const l = vi.fn();
    s.subscribe(l);
    for (let i = 0; i < 5; i++) s.add([ev(i)]);
    await Promise.resolve();
    expect(l).toHaveBeenCalledTimes(1);
    expect(l.mock.calls[0]?.[0]).toHaveLength(5);
    expect(s.snapshot().map((e) => e.commitId)).toEqual([2, 3, 4]);
    expect(s.dropped).toBe(2);
  });
  it("ignores events while paused and after unsubscribe", async () => {
    const s = new EventStore();
    const l = vi.fn();
    const off = s.subscribe(l);
    s.pause();
    s.add([ev(1)]);
    await Promise.resolve();
    expect(l).not.toHaveBeenCalled();
    s.resume();
    off();
    s.add([ev(2)]);
    await Promise.resolve();
    expect(l).not.toHaveBeenCalled();
    expect(s.size).toBe(1);
  });
  it("a throwing listener does not break others", async () => {
    const s = new EventStore();
    const ok = vi.fn();
    s.subscribe(() => {
      throw new Error("boom");
    });
    s.subscribe(ok);
    s.add([ev(1)]);
    await Promise.resolve();
    expect(ok).toHaveBeenCalled();
  });
  it("clear empties buffer and pending", async () => {
    const s = new EventStore();
    const l = vi.fn();
    s.subscribe(l);
    s.add([ev(1)]);
    s.clear();
    await Promise.resolve();
    expect(l).not.toHaveBeenCalled();
    expect(s.size).toBe(0);
  });
});
