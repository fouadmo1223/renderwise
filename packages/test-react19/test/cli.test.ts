// Runs the BUILT command line tool like CI would.
import { afterAll, beforeAll, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// vitest runs with this package as the working directory
const bin = path.resolve(process.cwd(), "../renderwise/dist/bin.js");

const comp = (name: string, updates: number, wasted: number, avgMs = 1) => ({
  name,
  isMemo: false,
  renders: updates + 1,
  updates,
  wasted,
  totalMs: avgMs * (updates + 1),
  maxMs: avgMs,
  avgMs,
  causes: { parent: wasted },
});
const issue = (component: string) => ({
  id: `unstable-prop:${component}`,
  rule: "unstable-prop" as const,
  severity: "warning" as const,
  confidence: "certain" as const,
  component,
  title: `${component} gets a new object every render`,
  fix: "Create the value once, outside the component.",
  whenNotToFix: "If the component is cheap, leave it.",
});
const report = (
  label: string,
  components: ReturnType<typeof comp>[],
  issues: ReturnType<typeof issue>[],
) => ({
  format: "renderwise-report",
  version: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  label,
  totals: {
    renders: 0,
    updates: 0,
    wasted: 0,
    totalMs: 0,
    maxMs: 0,
    components: components.length,
    issues: issues.length,
  },
  components,
  issues,
});

let dir = "";
const file = (name: string, r: unknown) => {
  const p = path.join(dir, name);
  writeFileSync(p, JSON.stringify(r));
  return p;
};
const run = (...args: string[]) =>
  spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "rw-cli-"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it("exits 0 and says better when an issue was fixed", () => {
  const a = file("a.json", report("main", [comp("Card", 10, 9)], [issue("Card")]));
  const b = file("b.json", report("pr", [comp("Card", 10, 0)], []));
  const r = run("compare", a, b);
  expect(r.status).toBe(0);
  expect(r.stdout).toContain("renderwise: better");
  expect(r.stdout).toContain("fixed: Card gets a new object every render");
});

it("exits 1 when a new issue appears, unless --fail-on never", () => {
  const a = file("a.json", report("main", [comp("Card", 10, 0)], []));
  const b = file("b.json", report("pr", [comp("Card", 10, 9)], [issue("Card")]));
  const r = run("compare", a, b);
  expect(r.status).toBe(1);
  expect(r.stdout).toContain("renderwise: worse");
  expect(r.stdout).toContain("new: Card gets a new object every render");
  expect(r.stdout).toContain("how to fix: Create the value once, outside the component.");
  expect(r.stdout).toContain("but not if: If the component is cheap, leave it.");
  expect(run("compare", a, b, "--fail-on", "never").status).toBe(0);
});

it("prints markdown and json", () => {
  const a = file("a.json", report("main", [comp("Card", 10, 0)], []));
  const b = file("b.json", report("pr", [comp("Card", 10, 9)], [issue("Card")]));
  expect(run("compare", a, b, "--format", "markdown").stdout).toContain(
    "### renderwise: worse",
  );
  const json = JSON.parse(run("compare", a, b, "--format", "json").stdout);
  expect(json.verdict).toBe("worse");
  expect(json.introduced).toHaveLength(1);
});

it("exits 2 for a file that is not a report, a missing file, or bad usage", () => {
  const junk = file("junk.json", { hello: 1 });
  const ok = file("ok.json", report("x", [], []));
  const bad = run("compare", junk, ok);
  expect(bad.status).toBe(2);
  expect(bad.stderr).toContain("is not a RenderWise report");
  expect(run("compare", path.join(dir, "nope.json"), ok).status).toBe(2);
  expect(run("compare", ok).status).toBe(2);
  expect(run("explode").status).toBe(2);
  expect(run("--help").status).toBe(0);
});

it("record explains how to install Playwright when it is missing", () => {
  const r = run("record", "http://localhost:1", "--timeout", "1000");
  expect(r.status).toBe(2);
  expect(r.stderr).toContain("Playwright is not installed");
});

it("html turns a report into a standalone page", () => {
  const a = file("h.json", report("pr", [comp("Card", 10, 9)], [issue("Card")]));
  const out = path.join(dir, "h.html");
  const r = run("html", a, "--out", out);
  expect(r.status).toBe(0);
  const html = readFileSync(out, "utf8");
  expect(html).toContain("RenderWise report: pr");
  expect(html).toContain("How to fix");
  expect(run("html", path.join(dir, "nope.json")).status).toBe(2);
  expect(run("html").status).toBe(2);
});
