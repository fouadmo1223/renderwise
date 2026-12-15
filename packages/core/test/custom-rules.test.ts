import { describe, expect, it } from "vitest";
import {
  defineRule,
  detectIssues,
  ruleProblem,
  summarize,
  type CustomRule,
  type RenderEvent,
} from "../src";

let n = 0;
const ev = (name: string, phase: "mount" | "update" = "update"): RenderEvent => ({
  v: 1,
  id: `e${n++}`,
  commitId: n,
  ts: n,
  component: { id: name, name, parentId: null, isMemo: false, compilerOptimized: null },
  phase,
  duration: { actual: 1, base: null },
  causes: phase === "update" ? [{ kind: "state", confidence: "confirmed" }] : [],
  flags: {},
});
const events = [
  ev("Chatty", "mount"),
  ...Array.from({ length: 5 }, () => ev("Chatty")),
  ev("Quiet", "mount"),
];
const summaries = summarize(events);

const tooChatty = defineRule({
  id: "too-chatty",
  check: (s) =>
    s.updates >= 5
      ? {
          title: `${s.name} updated ${s.updates} times`,
          what: `${s.name} re-rendered ${s.updates} times in this recording.`,
          fix: "Check what drives the state and whether it needs to change this often.",
          whenNotToFix: "Skip it if the updates are expected, for example a live ticker.",
          evidence: [`${s.updates} updates`],
        }
      : null,
});

describe("custom rules", () => {
  it("adds findings next to the built-in issues, with safe defaults", () => {
    const issues = detectIssues(summaries, undefined, { rules: [tooChatty] });
    const mine = issues.find((i) => i.rule === "too-chatty")!;
    expect(mine.id).toBe("too-chatty:Chatty");
    expect(mine.component).toBe("Chatty");
    expect(mine.severity).toBe("medium");
    expect(mine.confidence).toBe("probable");
    expect(mine.fix).toBeTruthy();
    expect(mine.whenNotToFix).toBeTruthy();
    expect(mine.verify).toBeTruthy();
    expect(issues.some((i) => i.component === "Quiet" && i.rule === "too-chatty")).toBe(
      false,
    );
  });
  it("changes nothing when there are no rules", () => {
    expect(detectIssues(summaries, undefined, { rules: [] })).toEqual(
      detectIssues(summaries),
    );
  });
  it("supports several findings per component, told apart by key", () => {
    const rule: CustomRule = {
      id: "two-things",
      check: () => [
        { key: "a", title: "A", what: "a", fix: "fa", whenNotToFix: "na" },
        {
          key: "b",
          title: "B",
          what: "b",
          fix: "fb",
          whenNotToFix: "nb",
          severity: "high",
        },
      ],
    };
    const ids = detectIssues(summaries, undefined, { rules: [rule] })
      .filter((i) => i.rule === "two-things" && i.component === "Quiet")
      .map((i) => i.id);
    expect(ids).toEqual(["two-things:Quiet:b", "two-things:Quiet:a"]); // high before medium
  });
  it("skips a rule that throws and reports it", () => {
    const errors: string[] = [];
    const boom: CustomRule = {
      id: "boom",
      check: () => {
        throw new Error("nope");
      },
    };
    const issues = detectIssues(summaries, undefined, {
      rules: [boom, tooChatty],
      onError: (m) => errors.push(m),
    });
    expect(errors.some((m) => m.includes('rule "boom" threw for Chatty: nope'))).toBe(
      true,
    );
    expect(issues.some((i) => i.rule === "too-chatty")).toBe(true);
  });
  it("refuses a finding that does not say when NOT to fix", () => {
    const errors: string[] = [];
    const lazy: CustomRule = {
      id: "lazy",
      check: () => ({ title: "t", what: "w", fix: "f", whenNotToFix: " " }),
    };
    const issues = detectIssues(summaries, undefined, {
      rules: [lazy],
      onError: (m) => errors.push(m),
    });
    expect(issues.some((i) => i.rule === "lazy")).toBe(false);
    expect(errors[0]).toContain("whenNotToFix");
  });
  it("validates rule ids and clashes with built-in rules", () => {
    expect(ruleProblem({ id: "Bad Id", check: () => null })).toContain("lower-case");
    expect(ruleProblem({ id: "slow-render", check: () => null })).toContain("built-in");
    expect(ruleProblem({ id: "ok-rule" })).toContain("check function");
    expect(ruleProblem(null)).toBeTruthy();
    expect(ruleProblem(tooChatty)).toBeNull();
    expect(() => defineRule({ id: "UPPER", check: () => null })).toThrow("lower-case");
  });
});
