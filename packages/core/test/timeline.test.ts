import { describe, expect, it } from "vitest";
import {
  buildReport,
  buildTimeline,
  detectIssues,
  renderHtmlReport,
  summarize,
  type RenderEvent,
} from "../src";

let n = 0;
const ev = (name: string, ts: number, ms = 1): RenderEvent => ({
  v: 1,
  id: `e${n++}`,
  commitId: n,
  ts,
  component: { id: name, name, parentId: null, isMemo: false, compilerOptimized: null },
  phase: "update",
  duration: { actual: ms, base: null },
  causes: [{ kind: "parent", confidence: "probable" }],
  flags: {},
});

describe("timeline", () => {
  it("is null with nothing recorded and one bucket for a single instant", () => {
    expect(buildTimeline([])).toBeNull();
    const t = buildTimeline([ev("A", 100), ev("A", 100)])!;
    expect(t.renders).toEqual([2]);
  });
  it("counts renders and time per bucket", () => {
    const events = [ev("A", 0, 2), ev("A", 10, 2), ev("B", 990, 5), ev("B", 1000, 1)];
    const t = buildTimeline(events, 10)!;
    expect(t.renders.reduce((a, b) => a + b, 0)).toBe(4);
    expect(t.renders[0]).toBe(2);
    expect(t.renders[t.renders.length - 1]).toBe(2);
    expect(t.ms.reduce((a, b) => a + b, 0)).toBe(10);
    expect(t.spanMs).toBe(1000);
  });
  it("ignores unmounts", () => {
    const u = { ...ev("A", 5), phase: "unmount" as const };
    expect(buildTimeline([u])).toBeNull();
  });
  it("goes into the report only when given", () => {
    const events = [ev("A", 0), ev("A", 100)];
    const s = summarize(events);
    expect(buildReport(s, detectIssues(s)).timeline).toBeUndefined();
    expect(
      buildReport(s, detectIssues(s), { timeline: buildTimeline(events) }).timeline
        ?.renders.length,
    ).toBeGreaterThan(0);
  });
});

describe("html report", () => {
  const events = [
    ev("Card", 0),
    ...Array.from({ length: 8 }, (_, i) => ev("Card", 10 + i * 50)),
  ];
  const s = summarize(events);
  const report = buildReport(s, detectIssues(s), {
    label: "pr-<7>",
    timeline: buildTimeline(events),
  });
  const html = renderHtmlReport(report);

  it("is one standalone page with the numbers, issues, guidance and timeline", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("Card");
    expect(html).toContain("How to fix");
    expect(html).toContain("But not if");
    expect(html).toContain('class="tl"');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/<select/i);
  });
  it("escapes every value", () => {
    expect(html).toContain("pr-&lt;7&gt;");
    expect(html).not.toContain("pr-<7>");
    const evil = buildReport(s, [], { label: '"><img src=x onerror=alert(1)>' });
    evil.components[0]!.name = "<b>x</b>";
    const out = renderHtmlReport(evil);
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<b>x</b>");
  });
  it("works for a report with nothing in it and for an old report without a timeline", () => {
    expect(renderHtmlReport(buildReport([], []))).toContain("No issues were detected");
    const old = { ...report };
    delete old.timeline;
    expect(renderHtmlReport(old)).not.toContain("Renders over time");
  });
});
