import { describe, expect, it } from "vitest";
import {
  buildReport,
  compareReports,
  isReport,
  summarize,
  detectIssues,
  type RenderEvent,
} from "../src";

let n = 0;
const ev = (name: string, phase: "mount" | "update", ms = 1): RenderEvent => ({
  v: 1,
  id: `e${n++}`,
  commitId: n,
  ts: n,
  component: { id: name, name, parentId: null, isMemo: false, compilerOptimized: null },
  phase,
  duration: { actual: ms, base: null },
  causes: phase === "update" ? [{ kind: "parent", confidence: "probable" }] : [],
  flags: {},
});
const report = (events: RenderEvent[]) => {
  const s = summarize(events);
  return buildReport(s, detectIssues(s), { now: new Date("2026-01-01T00:00:00Z") });
};

describe("report", () => {
  const bad = [
    ev("Card", "mount"),
    ...Array.from({ length: 8 }, () => ev("Card", "update")),
  ];
  const good = [ev("Card", "mount"), ev("Card", "update")];

  it("builds a privacy-safe snapshot", () => {
    const r = report(bad);
    expect(isReport(r)).toBe(true);
    expect(r.totals.renders).toBe(9);
    expect(r.totals.wasted).toBe(8);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(r)).not.toMatch(/source|file|value/i);
    expect(isReport({})).toBe(false);
  });

  it("compare: an issue that went away is 'fixed' and the verdict is better", () => {
    const c = compareReports(report(bad), report(good));
    expect(c.fixed.length).toBeGreaterThan(0);
    expect(c.introduced).toHaveLength(0);
    expect(c.verdict).toBe("better");
    expect(c.components[0]!.change).toBe("better");
  });

  it("compare: the reverse is worse, and identical reports are the same", () => {
    expect(compareReports(report(good), report(bad)).verdict).toBe("worse");
    expect(compareReports(report(bad), report(bad)).verdict).toBe("same");
  });

  it("compare: new and removed components are labeled", () => {
    const c = compareReports(report(good), report([ev("Other", "mount")]));
    expect(c.components.map((x) => x.change).sort()).toEqual(["gone", "new"]);
  });
});
