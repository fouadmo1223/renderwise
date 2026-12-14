import { describe, expect, it } from "vitest";
import { detectIssues, summarize, type RenderEvent, type RenderCause } from "../src";

let n = 0;
const ev = (
  name: string,
  o: {
    memo?: boolean;
    phase?: "mount" | "update";
    causes?: RenderCause[];
    ms?: number;
    id?: string;
  } = {},
): RenderEvent => ({
  v: 1,
  id: `e${n++}`,
  commitId: n,
  ts: n,
  component: {
    id: o.id ?? name,
    name,
    parentId: null,
    isMemo: !!o.memo,
    compilerOptimized: null,
  },
  phase: o.phase ?? "update",
  duration: { actual: o.ms ?? 0.5, base: null },
  causes: o.causes ?? [],
  flags: {},
});
const sameObj: RenderCause[] = [
  { kind: "parent", confidence: "probable" },
  {
    kind: "props",
    confidence: "confirmed",
    propChanges: [
      { name: "settings", kind: "object", referenceChanged: true, contentChanged: false },
    ],
  },
];
const fnProp: RenderCause[] = [
  { kind: "parent", confidence: "probable" },
  {
    kind: "props",
    confidence: "confirmed",
    propChanges: [
      {
        name: "onSelect",
        kind: "function",
        referenceChanged: true,
        contentChanged: null,
      },
    ],
  },
];
const parentOnly: RenderCause[] = [{ kind: "parent", confidence: "probable" }];

describe("summarize", () => {
  it("groups instances by name and counts phases", () => {
    const s = summarize([
      ev("A", { phase: "mount", id: "1" }),
      ev("A", { phase: "mount", id: "2" }),
      ev("A", { id: "1", causes: parentOnly }),
    ]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({
      name: "A",
      instances: 2,
      mounts: 2,
      updates: 1,
      renders: 3,
      parentOnlyUpdates: 1,
    });
  });
  it("tracks prop stats", () => {
    const s = summarize([
      ev("A", { memo: true, causes: sameObj }),
      ev("A", { memo: true, causes: sameObj }),
    ])[0]!;
    expect(s.props[0]).toMatchObject({
      name: "settings",
      timesChanged: 2,
      sameContent: 2,
    });
  });
});

describe("detectIssues", () => {
  it("flags an unstable object prop on a memo component with a fix and when-not-to-fix", () => {
    const events = Array.from({ length: 4 }, () =>
      ev("ProductCard", { memo: true, causes: sameObj }),
    );
    const issues = detectIssues(summarize(events));
    const i = issues.find((x) => x.rule === "unstable-prop")!;
    expect(i).toMatchObject({
      severity: "high",
      confidence: "confirmed",
      component: "ProductCard",
    });
    expect(i.fix).toMatch(/useMemo/);
    expect(i.whenNotToFix.length).toBeGreaterThan(10);
    expect(i.docs.length).toBeGreaterThan(0);
  });
  it("does NOT flag a new object prop on a non-memo component (memo would not help)", () => {
    const events = Array.from({ length: 5 }, () => ev("Plain", { causes: sameObj }));
    expect(detectIssues(summarize(events)).some((x) => x.rule === "unstable-prop")).toBe(
      false,
    );
  });
  it("flags new function props on memo as probable, not confirmed", () => {
    const events = Array.from({ length: 3 }, () =>
      ev("Row", { memo: true, causes: fnProp }),
    );
    const i = detectIssues(summarize(events)).find(
      (x) => x.rule === "unstable-callback",
    )!;
    expect(i.confidence).toBe("probable");
  });
  it("parent-driven render is low severity when cheap, medium when expensive", () => {
    const cheap = detectIssues(
      summarize(
        Array.from({ length: 3 }, () => ev("Header", { causes: parentOnly, ms: 0.1 })),
      ),
    );
    const heavy = detectIssues(
      summarize(
        Array.from({ length: 3 }, () => ev("Chart", { causes: parentOnly, ms: 3 })),
      ),
    );
    expect(cheap.find((x) => x.rule === "parent-driven-render")?.severity).toBe("low");
    expect(heavy.find((x) => x.rule === "parent-driven-render")?.severity).toBe("medium");
  });
  it("does not report below the repeat threshold", () => {
    expect(
      detectIssues(
        summarize([ev("A", { causes: parentOnly }), ev("A", { causes: parentOnly })]),
      ),
    ).toEqual([]);
  });
  it("frequent and slow render rules use observed numbers", () => {
    const frequent = detectIssues(
      summarize(
        Array.from({ length: 25 }, () =>
          ev("Ticker", {
            causes: [{ kind: "state", confidence: "confirmed", hookIndexes: [0] }],
          }),
        ),
      ),
    );
    expect(frequent.find((x) => x.rule === "frequent-renders")).toMatchObject({
      severity: "medium",
      confidence: "confirmed",
    });
    const slow = detectIssues(summarize([ev("Chart", { ms: 30 })]));
    expect(slow.find((x) => x.rule === "slow-render")?.evidence.join()).toMatch(
      /30\.0 ms/,
    );
  });
  it("sorts by severity", () => {
    const events = [
      ...Array.from({ length: 3 }, () => ev("Header", { causes: parentOnly })),
      ...Array.from({ length: 4 }, () => ev("Card", { memo: true, causes: sameObj })),
    ];
    const sev = detectIssues(summarize(events)).map((i) => i.severity);
    expect(sev[0]).toBe("high");
  });
});
