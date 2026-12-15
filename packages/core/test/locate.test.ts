import { describe, expect, it } from "vitest";
import {
  editorUrl,
  extractInlineMap,
  firstUserFrame,
  originalPosition,
  parseStackFrames,
  toAbsolutePath,
} from "../src";

// tiny VLQ encoder, only for building a test map
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const vlq = (n: number) => {
  let v = n < 0 ? (-n << 1) | 1 : n << 1;
  let s = "";
  do {
    let d = v & 31;
    v >>>= 5;
    if (v) d |= 32;
    s += B64[d];
  } while (v);
  return s;
};

describe("stack parsing", () => {
  it("parses V8 and Firefox frames", () => {
    const v8 = `Error: x\n    at jsxDEV (http://localhost:5173/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=1:10:5)\n    at App (http://localhost:5173/src/App.tsx?t=123:110:7)`;
    expect(parseStackFrames(v8)).toHaveLength(2);
    expect(firstUserFrame(v8)).toEqual({
      file: "http://localhost:5173/src/App.tsx?t=123",
      line: 110,
      column: 7,
    });
    const ff = `jsxDEV@http://localhost:5173/node_modules/react.js:1:1\nApp@http://localhost:5173/src/App.tsx:5:3`;
    expect(firstUserFrame(ff)?.line).toBe(5);
  });
  it("skips React internals and returns null when only internals are present", () => {
    expect(
      firstUserFrame("Error\n    at x (/app/node_modules/react/index.js:1:1)"),
    ).toBeNull();
  });
});

describe("source maps", () => {
  it("maps a generated position back to the original line", () => {
    // generated line 3, col 4 -> original line 10 (0-based 9), col 2 (0-based 1) of source 0
    const mappings = ";;" + vlq(4) + vlq(0) + vlq(9) + vlq(1);
    const map = { sources: ["App.tsx"], mappings };
    expect(originalPosition(map, 3, 5)).toEqual({
      source: "App.tsx",
      line: 10,
      column: 2,
    });
    expect(originalPosition(map, 1, 1)).toBeNull();
  });
  it("reads an inline base64 map from a module", () => {
    const json = JSON.stringify({ version: 3, sources: ["a.ts"], mappings: "AAAA" });
    const code = `console.log(1)\n//# sourceMappingURL=data:application/json;base64,${btoa(json)}\n`;
    expect(extractInlineMap(code)?.sources).toEqual(["a.ts"]);
    expect(extractInlineMap("no map here")).toBeNull();
  });
});

describe("paths and editor links", () => {
  it("builds absolute paths from dev-server URLs", () => {
    expect(toAbsolutePath("http://localhost:5173/src/App.tsx?t=1", "E:\\proj\\app")).toBe(
      "E:/proj/app/src/App.tsx",
    );
    expect(toAbsolutePath("http://localhost:5173/@fs/E:/proj/pkg/x.ts")).toBe(
      "E:/proj/pkg/x.ts",
    );
    expect(toAbsolutePath("http://localhost:5173/@fs/home/me/x.ts")).toBe(
      "/home/me/x.ts",
    );
    expect(toAbsolutePath("file:///E:/a%20b/x.ts")).toBe("E:/a b/x.ts");
    expect(toAbsolutePath("http://localhost:5173/src/App.tsx")).toBeNull(); // root unknown
  });
  it("builds editor URLs", () => {
    expect(editorUrl("vscode", "E:/my proj/src/App.tsx", 12, 3)).toBe(
      "vscode://file/E:/my%20proj/src/App.tsx:12:3",
    );
    expect(editorUrl("cursor", "/home/me/a.ts", 5)).toBe("cursor://file/home/me/a.ts:5");
    expect(editorUrl("zed", "E:/my proj/a.ts", 4, 2)).toBe(
      "zed://file/E:/my%20proj/a.ts:4:2",
    );
  });
});
