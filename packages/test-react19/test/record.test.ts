/* eslint-disable @typescript-eslint/no-explicit-any */
// `renderwise record`, with a fake browser. (No real browser runs in this suite.)
import { expect, it } from "vitest";
import { main, type CliIo } from "../../renderwise/src/cli";
import type { BrowserLike, PageLike } from "../../renderwise/src/record";

const REPORT = {
  format: "renderwise-report",
  version: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  totals: {
    renders: 9,
    updates: 8,
    wasted: 8,
    totalMs: 9,
    maxMs: 1,
    components: 1,
    issues: 1,
  },
  components: [],
  issues: [],
};

function setup(
  opts: { apiMissing?: boolean; badReport?: boolean; script?: boolean } = {},
) {
  const log = {
    goto: [] as string[],
    waits: [] as number[],
    closed: 0,
    evaluated: "",
    scenario: 0,
  };
  const page: PageLike = {
    goto: async (u) => void log.goto.push(u),
    waitForFunction: async () => {
      if (opts.apiMissing) throw new Error("timeout");
    },
    evaluate: async (fn: string) => {
      log.evaluated = fn;
      return (opts.badReport ? { nope: 1 } : REPORT) as any;
    },
    waitForTimeout: async (ms) => void log.waits.push(ms),
    on: () => {},
  };
  const browser: BrowserLike = {
    newPage: async () => page,
    close: async () => void log.closed++,
  };
  const files: Record<string, string> = {};
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    readFile: () => "",
    writeFile: (p, t) => void (files[p] = t),
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
    warn: (t) => void err.push(t),
    launch: async () => browser,
    loadScript: async () => async () => void log.scenario++,
  };
  return { io, log, files, out, err };
}

it("opens the page, waits, and saves the report the page built", async () => {
  const s = setup();
  const code = await main(
    [
      "record",
      "http://localhost:5173",
      "--out",
      "r.json",
      "--wait",
      "10",
      "--label",
      "pr-7",
    ],
    s.io,
  );
  expect(code).toBe(0);
  expect(s.log.goto).toEqual(["http://localhost:5173"]);
  expect(s.log.waits).toEqual([10]);
  expect(s.log.evaluated).toContain("__RENDERWISE_API__.report(");
  expect(s.log.evaluated).toContain("pr-7");
  expect(JSON.parse(s.files["r.json"]!).format).toBe("renderwise-report");
  expect(s.out.join("\n")).toContain("Saved r.json: 9 renders");
  expect(s.log.closed).toBe(1);
});

it("runs the scenario script instead of just waiting", async () => {
  const s = setup();
  expect(await main(["record", "http://localhost:5173", "--script", "s.mjs"], s.io)).toBe(
    0,
  );
  expect(s.log.scenario).toBe(1);
  expect(s.log.waits).toEqual([]);
  expect(s.files["renderwise-report.json"]).toBeTruthy();
});

it("explains what to do when RenderWise did not start, and still closes the browser", async () => {
  const s = setup({ apiMissing: true });
  expect(await main(["record", "http://localhost:5173"], s.io)).toBe(2);
  expect(s.err.join("\n")).toContain("RenderWise did not start");
  expect(s.err.join("\n")).toContain("dev server");
  expect(s.log.closed).toBe(1);
  expect(Object.keys(s.files)).toHaveLength(0);
});

it("refuses a page that returns something that is not a report", async () => {
  const s = setup({ badReport: true });
  expect(await main(["record", "http://localhost:5173"], s.io)).toBe(2);
  expect(s.err.join("\n")).toContain("not a report");
  expect(Object.keys(s.files)).toHaveLength(0);
});

it("rejects bad usage", async () => {
  const s = setup();
  expect(await main(["record"], s.io)).toBe(2);
  expect(await main(["record", "localhost:5173"], s.io)).toBe(2);
  expect(await main(["record", "http://x", "--wait", "soon"], s.io)).toBe(2);
  expect(await main(["record", "http://x", "--nope"], s.io)).toBe(2);
});
