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
    // Only names, counts and rule text: no source locations and no recorded prop values.
    expect(Object.keys(r.components[0]!).sort()).toEqual(
      [
        "avgMs",
        "causes",
        "isMemo",
        "maxMs",
        "name",
        "renders",
        "totalMs",
        "updates",
        "wasted",
      ].sort(),
    );
    expect(JSON.stringify(r)).not.toMatch(/"source"|"file"|"preview"/i);
    expect(isReport({})).toBe(false);
  });

  it("carries the fix guidance so a report alone says what to do", () => {
    const issues = report(bad).issues;
    expect(issues.length).toBeGreaterThan(0);
    for (const i of issues) {
      expect(i.fix).toBeTruthy();
      expect(i.whenNotToFix).toBeTruthy();
      expect(i.verify).toBeTruthy();
      expect(i.why).toBeTruthy();
      expect(i.impact).toBeTruthy();
    }
  });

  it("compare still works on a report saved before the guidance existed", () => {
    const old = report(good);
    const oldBad = report(bad);
    for (const i of oldBad.issues) {
      delete i.fix;
      delete i.whenNotToFix;
      delete i.why;
      delete i.impact;
      delete i.verify;
    }
    expect(compareReports(old, oldBad).verdict).toBe("worse");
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
