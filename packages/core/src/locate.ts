/**
 * Source locations: parse stack frames, resolve them through inline source maps and build
 * editor links. Pure functions, no DOM and no React, so they are easy to test.
 */

export interface Frame {
  file: string;
  line: number;
  column: number;
}

/** Parse the frames of a V8 ("at fn (url:1:2)") or Firefox/Safari ("fn@url:1:2") stack. */
export function parseStackFrames(stack: string): Frame[] {
  const out: Frame[] = [];
  for (const raw of stack.split("\n")) {
    const line = raw.trim();
    let m = /^at (?:.*? \()?(.+?):(\d+):(\d+)\)?$/.exec(line);
    if (!m) m = /^(?:.*?@)?(.+?):(\d+):(\d+)$/.exec(line);
    if (!m) continue;
    const file = m[1]!;
    if (/^(Error|TypeError)\b/.test(file)) continue;
    out.push({ file, line: Number(m[2]), column: Number(m[3]) });
  }
  return out;
}

const INTERNAL = [
  "node_modules",
  "/.vite/deps/",
  "react-jsx-dev-runtime",
  "react_jsx-dev-runtime",
  "react-jsx-runtime",
  "jsx-dev-runtime",
  "@react-refresh",
  "react-stack-top-frame",
];

/** First frame that belongs to the user's code (skips React, bundler deps and dev tooling). */
export function firstUserFrame(stack: string): Frame | null {
  for (const f of parseStackFrames(stack)) {
    if (INTERNAL.some((s) => f.file.includes(s))) continue;
    return f;
  }
  return null;
}

export interface RawSourceMap {
  sources: string[];
  mappings: string;
  sourceRoot?: string;
}

/** Read an inline (data: URI) source map from the end of a JS module. */
export function extractInlineMap(code: string): RawSourceMap | null {
  const i = code.lastIndexOf("sourceMappingURL=");
  if (i < 0) return null;
  const url = code.slice(i + "sourceMappingURL=".length).split(/\s/)[0] ?? "";
  const m = /^data:application\/json(?:;charset=[^;,]+)?(;base64)?,(.*)$/.exec(url);
  if (!m) return null;
  try {
    const body = m[1] ? atob(m[2]!) : decodeURIComponent(m[2]!);
    const map = JSON.parse(body) as RawSourceMap;
    return Array.isArray(map.sources) && typeof map.mappings === "string" ? map : null;
  } catch {
    return null;
  }
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
type Segment = [genCol: number, src: number, line: number, col: number];

function decodeMappings(mappings: string): Segment[][] {
  const lines: Segment[][] = [];
  let src = 0;
  let sl = 0;
  let sc = 0;
  for (const lineStr of mappings.split(";")) {
    const segs: Segment[] = [];
    let genCol = 0;
    for (const part of lineStr.split(",")) {
      if (!part) continue;
      const vals: number[] = [];
      let shift = 0;
      let value = 0;
      for (const ch of part) {
        const d = B64.indexOf(ch);
        if (d < 0) break;
        value += (d & 31) << shift;
        if (d & 32) shift += 5;
        else {
          vals.push(value & 1 ? -(value >> 1) : value >> 1);
          value = 0;
          shift = 0;
        }
      }
      if (vals.length < 4) continue; // generated-only segment: no original position
      genCol += vals[0]!;
      src += vals[1]!;
      sl += vals[2]!;
      sc += vals[3]!;
      segs.push([genCol, src, sl, sc]);
    }
    lines.push(segs);
  }
  return lines;
}

const cache = new WeakMap<object, Segment[][]>();

/** Map a generated position (1-based line and column, like stack traces) to the original one. */
export function originalPosition(
  map: RawSourceMap,
  line: number,
  column: number,
): { source: string; line: number; column: number } | null {
  let lines = cache.get(map);
  if (!lines) {
    lines = decodeMappings(map.mappings);
    cache.set(map, lines);
  }
  const segs = lines[line - 1];
  if (!segs || !segs.length) return null;
  const col0 = column - 1;
  let best: Segment | null = null;
  for (const s of segs) {
    if (s[0] <= col0) best = s;
    else break;
  }
  if (!best) return null;
  const source = map.sources[best[1]];
  if (source === undefined) return null;
  return {
    source: (map.sourceRoot ?? "") + source,
    line: best[2] + 1,
    column: best[3] + 1,
  };
}

/** Turn a stack-frame file (URL or path) into an absolute path on disk, or null if unknown. */
export function toAbsolutePath(file: string, root?: string): string | null {
  const norm = (p: string) => p.replace(/\\/g, "/");
  const winAbs = /^[A-Za-z]:[\\/]/;
  if (file.startsWith("file://")) {
    let p = decodeURIComponent(file.slice("file://".length));
    if (/^\/[A-Za-z]:\//.test(p)) p = p.slice(1);
    return norm(p);
  }
  if (/^https?:\/\//.test(file)) {
    let path: string;
    try {
      path = decodeURIComponent(new URL(file).pathname);
    } catch {
      return null;
    }
    if (path.startsWith("/@fs/")) {
      const rest = path.slice("/@fs".length); // "/E:/x" or "/home/x"
      return norm(/^\/[A-Za-z]:\//.test(rest) ? rest.slice(1) : rest);
    }
    if (!root) return null;
    return norm(root).replace(/\/+$/, "") + path;
  }
  if (winAbs.test(file) || file.startsWith("/")) return norm(file);
  return root ? norm(root).replace(/\/+$/, "") + "/" + file.replace(/^\.?\//, "") : null;
}

export type EditorId =
  "vscode" | "vscode-insiders" | "cursor" | "windsurf" | "zed" | "webstorm";

/**
 * Build a link that opens a file in an editor. The VS Code family (vscode, cursor, windsurf)
 * and Zed use <scheme>://file/<path>:<line>:<col>. Zed's link is not verified on Windows yet,
 * and WebStorm's webstorm://open?file= form is not verified either.
 */
export function editorUrl(
  editor: EditorId,
  absPath: string,
  line?: number,
  column?: number,
): string {
  const p = encodeURI(absPath.startsWith("/") ? absPath : "/" + absPath).replace(
    /#/g,
    "%23",
  );
  if (editor === "webstorm") {
    return `webstorm://open?file=${encodeURIComponent(absPath)}${line ? `&line=${line}` : ""}${column ? `&column=${column}` : ""}`;
  }
  const scheme = editor === "vscode-insiders" ? "vscode-insiders" : editor;
  return `${scheme}://file${p}${line ? `:${line}` : ""}${line && column ? `:${column}` : ""}`;
}
