import {
  buildReport,
  buildTimeline,
  buildCommits,
  layoutFlame,
  bucketOf,
  renderHtmlReport,
  compareReports,
  isReport,
  wastedRenders,
  detectIssues,
  type CustomRule,
  type Inspector,
  type EditTarget,
  parseEdit,
  type Comparison,
  type Report,
  summarize,
  type ComponentSummary,
  type EventStore,
  type Issue,
  type RenderEvent,
  type SourceLocation,
  type EditorId,
  editorUrl,
  extractInlineMap,
  originalPosition,
  toAbsolutePath,
} from "@renderwise/core";
import { CSS } from "./styles";

export interface PanelOptions {
  position?: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  theme?: "dark" | "light";
  hotkey?: string; // e.g. "Alt+Shift+R"
  /** Reads the live component tree and edits plain values. Without it the Tree tab says it is unavailable. */
  inspector?: Inspector;
  /** Where to open files. `root` is the absolute folder the dev server serves (needed to build editor links). */
  editor?: {
    name?: EditorId;
    root?: string;
    endpoint?: string;
    /** How the endpoint wants the file: Vite's `file=path:line:col` or Next.js' `file`, `line1`, `column1`. */
    endpointStyle?: "vite" | "next";
  };
  /** Your own issue rules, checked next to the built-in ones. */
  rules?: CustomRule[];
  /** Where problems with a custom rule are reported (once each). Default: console.warn. */
  onWarning?: (message: string) => void;
  controls: { pause(): void; resume(): void; clear(): void; isPaused(): boolean };
}
export interface PanelHandle {
  destroy(): void;
  toggle(): void;
}

const esc = (s: unknown) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string,
  );
const ms = (n: number) =>
  n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2);
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

type Sort = "renders" | "wasted" | "avg" | "total" | "name";
const SORTS: { id: Sort; label: string }[] = [
  { id: "renders", label: "Most renders" },
  { id: "wasted", label: "Most wasted renders" },
  { id: "total", label: "Most total time" },
  { id: "avg", label: "Slowest average" },
  { id: "name", label: "Name (A–Z)" },
];
type Tab = "overview" | "components" | "issues" | "timeline" | "tree";

/** Plain-language names for the cause kinds RenderWise reports. */
const CAUSES: Record<string, { label: string; tip: string }> = {
  state: {
    label: "Its own state changed",
    tip: "A useState/useReducer value inside this component changed. Observed directly.",
  },
  context: {
    label: "A context it reads changed",
    tip: "A value from useContext changed. Observed directly.",
  },
  props: {
    label: "Its props changed",
    tip: "At least one prop is a different value or a new reference. Observed directly.",
  },
  parent: {
    label: "Its parent re-rendered",
    tip: "React re-renders children when the parent renders. Probable: a new props object implies the parent ran.",
  },
  unknown: {
    label: "Unknown reason",
    tip: "Nothing RenderWise can observe explains this render. It never guesses.",
  },
};
const causeText = (key: string) =>
  key
    .split("+")
    .map((k) => CAUSES[k]?.label ?? k)
    .join(" and ");
const causeShort = (key: string) =>
  key
    .split("+")
    .map((k) => (k === "unknown" ? "unknown" : k))
    .join(" + ");

const wasted = wastedRenders;
function dominantCause(s: ComponentSummary): string | null {
  const e = Object.entries(s.causeCounts).sort((a, b) => b[1] - a[1])[0];
  return e ? e[0] : null;
}
function statusOf(s: ComponentSummary, issues: Issue[]): "bad" | "warn" | "ok" {
  const mine = issues.filter((i) => i.component === s.name);
  if (mine.some((i) => i.severity === "critical" || i.severity === "high")) return "bad";
  if (mine.length) return "warn";
  return "ok";
}
const SEV_WORD: Record<string, string> = {
  critical: "Critical",
  high: "Serious",
  medium: "Worth fixing",
  low: "Minor",
  info: "Info",
};

export type EditorChoice = EditorId | "auto";
export const EDITOR_CHOICES: { id: EditorChoice; label: string }[] = [
  { id: "auto", label: "Dev server default" },
  { id: "vscode", label: "VS Code" },
  { id: "vscode-insiders", label: "VS Code Insiders" },
  { id: "cursor", label: "Cursor" },
  { id: "windsurf", label: "Windsurf" },
  { id: "zed", label: "Zed" },
  { id: "webstorm", label: "WebStorm" },
];

/** Builds the dev-server URL that opens "path:line:col" in the editor. */
export function openUrl(
  endpoint: string,
  target: string,
  style: "vite" | "next" = "vite",
): string {
  const sep = endpoint.includes("?") ? "&" : "?";
  if (style === "next") {
    const m = /^(.*):(\d+):(\d+)$/.exec(target);
    const [file, line, col] = m ? [m[1]!, m[2]!, m[3]!] : [target, "1", "1"];
    // line1/column1 are what Next.js 15 reads; lineNumber/column are what older versions read.
    return `${endpoint}${sep}file=${encodeURIComponent(file)}&line1=${line}&column1=${col}&lineNumber=${line}&column=${col}`;
  }
  return `${endpoint}${sep}file=${encodeURIComponent(target)}`;
}

export function createPanel(store: EventStore, opts: PanelOptions): PanelHandle {
  const host = document.createElement("div");
  host.setAttribute("data-renderwise", "");
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = CSS;
  const root = document.createElement("div");
  root.className = `rl ${opts.theme === "light" ? "light" : ""}`;
  root.dataset.pos = opts.position ?? "bottom-right";
  shadow.append(style, root);
  document.body.appendChild(host);

  let open = false;
  let tab: Tab = "overview";
  let sort: Sort = "renders";
  let ddOpen = false;
  let selected: string | null = null;
  let selBucket: number | null = null;
  let selCommit: number | null = null;
  let treeSel: string | null = null;
  const treeCollapsed = new Set<string>();
  let editMsg: string | null = null;
  let openIssue: string | null = null;
  let openRender: string | null = null;
  const srcByName = new Map<string, SourceLocation>();
  const editorName: EditorId = opts.editor?.name ?? "vscode";
  const editorRoot = opts.editor?.root;
  const editorEndpoint = opts.editor?.endpoint;
  // "Open with" choice: "auto" asks the dev server (it opens the editor it finds), anything else
  // builds that editor's own link. Remembered in the browser.
  let edOpen = false;
  let editorChoice: EditorChoice | null = null;
  try {
    const saved = localStorage.getItem("renderwise:editor");
    if (saved && EDITOR_CHOICES.some((c) => c.id === saved))
      editorChoice = saved as EditorChoice;
  } catch {
    /* storage can be blocked */
  }
  function currentChoice(): EditorChoice {
    const c = editorChoice ?? (editorEndpoint ? "auto" : editorName);
    return c === "auto" && !editorEndpoint ? editorName : c;
  }
  interface Resolved {
    path: string | null;
    line: number;
    column: number;
    mapped: boolean;
  }
  const resolvedCache = new Map<string, Resolved>();
  const pendingMaps = new Set<string>();
  /** Absolute path now; the exact original line arrives later, once the source map is read. */
  function resolveSource(l: SourceLocation): Resolved {
    const key = `${l.file}:${l.line}:${l.column}`;
    const hit = resolvedCache.get(key);
    if (hit) return hit;
    const r: Resolved = {
      path: toAbsolutePath(l.file, editorRoot),
      line: l.line ?? 1,
      column: l.column ?? 1,
      mapped: l.mapped !== false,
    };
    resolvedCache.set(key, r);
    if (
      !r.mapped &&
      /^https?:\/\//.test(l.file) &&
      typeof fetch === "function" &&
      !pendingMaps.has(key)
    ) {
      pendingMaps.add(key);
      fetch(l.file)
        .then((res) => res.text())
        .then((code) => {
          const map = extractInlineMap(code);
          const pos = map && originalPosition(map, r.line, r.column);
          if (pos) {
            r.line = pos.line;
            r.column = pos.column;
            r.mapped = true;
            schedule();
          }
        })
        .catch(() => {});
    }
    return r;
  }
  function shortPath(r: Resolved, l: SourceLocation): string {
    let p = r.path ?? l.file.replace(/^https?:\/\/[^/]+/, "").replace(/\?.*$/, "");
    const root = editorRoot?.replace(/\\/g, "/").replace(/\/+$/, "");
    if (root && p.startsWith(root + "/")) p = p.slice(root.length + 1);
    else p = p.split("/").slice(-2).join("/");
    return `${p}:${r.line}:${r.column}`;
  }
  /** "Used at src/App.tsx:110:7 [Open] [Copy]" for one component. */
  function sourceRow(name: string): string {
    const l = srcByName.get(name);
    if (!l)
      return `<div class="src-row muted small">Source location not available. React 19 dev builds (or React 18 with the JSX source transform) record where a component is used.</div>`;
    const r = resolveSource(l);
    const text = shortPath(r, l);
    const choice = currentChoice();
    const url =
      r.path && choice !== "auto" ? editorUrl(choice, r.path, r.line, r.column) : null;
    const viaServer = !!(choice === "auto" && editorEndpoint && r.path);
    const choices = EDITOR_CHOICES.filter((c) => c.id !== "auto" || editorEndpoint);
    const picker = r.path
      ? `<span class="muted small">Open with</span><div class="dd"><button class="dd-btn" data-act="eddd" aria-haspopup="listbox" aria-expanded="${edOpen}">${esc(choices.find((c) => c.id === choice)?.label ?? choice)}</button><ul class="dd-menu" role="listbox" ${edOpen ? "" : "hidden"}>${choices.map((c) => `<li class="dd-opt" role="option" tabindex="0" data-editor="${c.id}" aria-selected="${c.id === choice}">${esc(c.label)}</li>`).join("")}</ul></div>`
      : "";
    const approx = r.mapped
      ? ""
      : ' <span class="muted small" title="Position in the bundled code. The original line appears once the source map loads.">(approximate)</span>';
    const copy = `${r.path ?? l.file}:${r.line}:${r.column}`;
    return `<div class="src-row"><span class="lbl-inline" title="Where this component is written in JSX (the call site), not where the function is defined.">Used at</span>${viaServer ? `<a class="src" role="button" tabindex="0" data-open="${esc(copy)}" title="Open in your editor">${esc(text)}</a>` : url ? `<a class="src" href="${esc(url)}" title="Open in ${esc(choice)}">${esc(text)}</a>` : `<code>${esc(text)}</code>`}${approx}<button class="mini" data-copy="${esc(copy)}">Copy</button>${picker}${url || viaServer ? "" : '<span class="muted small">Pass <code>editor: { root }</code> to enable the open link.</span>'}</div>`;
  }
  let scheduled = false;
  let dead = false;
  let lastRun = 0;
  let lastTab: Tab | null = null;
  // Cards animate in only when the user just opened them, never on live data refreshes.
  let enterKey: string | null = null;
  let revealDetail = false;
  let pillEl: HTMLElement | null = null;
  let winEl: HTMLElement | null = null;
  let hdEl: HTMLElement;
  let tabsEl: HTMLElement;
  let barEl: HTMLElement;
  let bodyEl: HTMLElement;
  const lastHtml = new WeakMap<HTMLElement, string>();
  /** Only touch the DOM when the markup really changed: no flicker, hover/scroll/selection survive. */
  const setHtml = (el: HTMLElement, html: string): boolean => {
    if (lastHtml.get(el) === html) return false;
    lastHtml.set(el, html);
    el.innerHTML = html;
    return true;
  };
  const FOCUS_ATTRS = [
    "data-comp",
    "data-issue",
    "data-tab",
    "data-act",
    "data-sort",
    "data-goissue",
    "data-gocomp",
    "data-render",
    "data-commit",
    "data-tnode",
  ];
  const focusSelector = (): string | null => {
    const ae = shadow.activeElement as HTMLElement | null;
    if (!ae || !root.contains(ae)) return null;
    for (const a of FOCUS_ATTRS) {
      const v = ae.getAttribute(a);
      if (v !== null) return `[${a}="${v.replace(/["\\]/g, "\\$&")}"]`;
    }
    return null;
  };
  // Saved baseline for before/after comparison (kept for this browser tab only).
  let baseline: Report | null = null;
  try {
    const raw = JSON.parse(sessionStorage.getItem("renderwise:baseline") || "null");
    if (isReport(raw)) baseline = raw;
  } catch {
    /* storage can be unavailable */
  }
  const saveBaseline = (r: Report | null) => {
    baseline = r;
    try {
      if (r) sessionStorage.setItem("renderwise:baseline", JSON.stringify(r));
      else sessionStorage.removeItem("renderwise:baseline");
    } catch {
      /* ignore */
    }
  };
  const currentReport = () =>
    buildReport(summaries, issues, { timeline: buildTimeline(events) });
  const download = (name: string, mime: string, text: string) => {
    try {
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      shadow.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL?.(url), 1000);
    } catch {
      /* downloads can be blocked */
    }
  };
  const stamp = (r: Report) => r.createdAt.slice(0, 16).replace(/[-:T]/g, "");
  const exportReport = () => {
    const r = currentReport();
    download(
      `renderwise-report-${stamp(r)}.json`,
      "application/json",
      JSON.stringify(r, null, 2),
    );
  };
  const exportHtml = () => {
    const r = currentReport();
    download(`renderwise-report-${stamp(r)}.html`, "text/html", renderHtmlReport(r));
  };
  let events: RenderEvent[] = [];
  let summaries: ComponentSummary[] = [];
  let issues: Issue[] = [];
  let total = 0;

  const warned = new Set<string>();
  const recompute = () => {
    events = store.snapshot() as RenderEvent[];
    srcByName.clear();
    for (const e of events)
      if (e.source && !srcByName.has(e.component.name))
        srcByName.set(e.component.name, e.source);
    summaries = summarize(events);
    issues = detectIssues(summaries, undefined, {
      rules: opts.rules ?? [],
      onError: (m) => {
        if (warned.has(m)) return;
        warned.add(m);
        (opts.onWarning ?? ((x: string) => console.warn(`[RenderWise] ${x}`)))(m);
      },
    });
    total = events.filter((e) => e.phase !== "unmount").length;
  };
  const MIN_GAP = 200; // ms between live refreshes: readable numbers, no strobing
  const schedule = () => {
    if (scheduled || dead) return;
    scheduled = true;
    const run = () =>
      requestAnimationFrame(() => {
        scheduled = false;
        if (dead) return;
        lastRun = performance.now();
        recompute();
        render();
      });
    const wait = Math.max(0, MIN_GAP - (performance.now() - lastRun));
    if (wait === 0) run();
    else setTimeout(run, wait);
  };

  function sorted(): ComponentSummary[] {
    const a = [...summaries];
    if (sort === "renders") a.sort((x, y) => y.renders - x.renders);
    else if (sort === "wasted") a.sort((x, y) => wasted(y) - wasted(x));
    else if (sort === "total") a.sort((x, y) => y.totalMs - x.totalMs);
    else if (sort === "avg") a.sort((x, y) => y.avgMs - x.avgMs);
    else a.sort((x, y) => x.name.localeCompare(y.name));
    return a;
  }

  /** Little bar chart of when a component rendered (buckets across the recording). */
  function spark(name: string): string {
    const mine = events.filter((e) => e.component.name === name && e.phase !== "unmount");
    if (mine.length < 2) return "";
    const t0 = mine[0]!.ts;
    const t1 = mine[mine.length - 1]!.ts;
    const n = 36;
    const span = Math.max(1, t1 - t0);
    const buckets = new Array<number>(n).fill(0);
    for (const e of mine) {
      const i = Math.min(n - 1, Math.floor(((e.ts - t0) / span) * n));
      buckets[i] = (buckets[i] ?? 0) + 1;
    }
    const max = Math.max(...buckets);
    const secs = span / 1000;
    return `<div class="lbl">When it rendered</div>
      <div class="spark" role="img" aria-label="Render activity over time">${buckets
        .map(
          (b) =>
            `<i style="height:${b ? Math.max(8, Math.round((b / max) * 100)) : 3}%" class="${b ? "on" : ""}"></i>`,
        )
        .join("")}</div>
      <div class="muted small spread"><span>start</span><span>${secs >= 1 ? `${secs.toFixed(1)} s later` : "just now"}</span></div>`;
  }

  function causeBars(s: ComponentSummary): string {
    const entries = Object.entries(s.causeCounts).sort((a, b) => b[1] - a[1]);
    if (!entries.length)
      return '<p class="muted">No re-renders yet, only the first render. Interact with your app.</p>';
    return entries
      .map(([k, v]) => {
        const pct = Math.round((v / Math.max(1, s.updates)) * 100);
        const tip = k
          .split("+")
          .map((x) => CAUSES[x]?.tip ?? "")
          .join(" ");
        return `<div class="bar-row" title="${esc(tip)}"><div class="bar-top"><span>${esc(causeText(k))}</span><span class="num">${v}× · ${pct}%</span></div><div class="track"><div class="fill ${k.includes("unknown") ? "unk" : ""}" style="width:${pct}%"></div></div></div>`;
      })
      .join("");
  }

  function propsTable(s: ComponentSummary): string {
    if (!s.props.length) return "";
    const rows = s.props
      .map((p) => {
        let meaning: string;
        let cls = "";
        if (p.kind === "function") {
          meaning = `New function ${p.timesChanged}× (can't compare what it does)`;
          cls = "warn";
        } else if (p.sameContent > 0 && p.sameContent === p.timesChanged) {
          meaning = `New ${p.kind} every time, but identical content. Wasteful.`;
          cls = "bad";
        } else if (p.sameContent > 0) {
          meaning = `${p.sameContent} of ${p.timesChanged} changes had identical content`;
          cls = "warn";
        } else if (p.unknownContent === p.timesChanged) {
          meaning = "Changed (content too large to compare)";
        } else {
          meaning = "Value really changed";
          cls = "ok";
        }
        return `<tr><td><code>${esc(p.name)}</code> <span class="muted small">${esc(p.kind)}</span></td><td class="num r">${p.timesChanged}×</td><td class="${cls}">${esc(meaning)}</td></tr>`;
      })
      .join("");
    return `<div class="lbl">Props that changed</div><table><tr><th>prop</th><th class="r">times</th><th>what it means</th></tr>${rows}</table>`;
  }

  const CONF_TIP: Record<string, string> = {
    confirmed: "RenderWise saw this directly in React's data.",
    probable: "Inferred from what was observed, not seen directly.",
    unknown: "Nothing observable explains it.",
  };

  /** Explain ONE render: what triggered it, which props/state changed, and what to do. */
  function renderWhy(e: RenderEvent, num: number): string {
    const t0 = events[0]?.ts ?? e.ts;
    const when = `+${((e.ts - t0) / 1000).toFixed(2)} s`;
    const dur = e.duration.actual;
    const meta = `<div class="muted small">Render #${num} · ${when}${dur !== null ? ` · took ${ms(dur)} ms` : ""}${e.flags.strictModeDev ? " · StrictMode (dev)" : ""}</div>`;
    if (e.phase === "mount") {
      return `${meta}<p class="verdict">First render: the component just appeared on screen.</p>
        <p class="muted">There is no “cause” to blame for a first render. If this component keeps mounting again and again, check for a changing <code>key</code> or a parent that conditionally shows and hides it.</p>`;
    }
    let showHiddenNote = false;
    const kinds = e.causes.map((c) => c.kind);
    const parentOnly = kinds.length === 1 && kinds[0] === "parent";
    const blocks = (
      e.causes.length ? e.causes : [{ kind: "unknown", confidence: "unknown" } as const]
    )
      .map((c) => {
        const info = CAUSES[c.kind];
        const label = info?.label ?? c.kind;
        const badge = `<span class="badge conf conf-${c.confidence}" title="${esc(CONF_TIP[c.confidence] ?? "")}">${esc(c.confidence)}</span>`;
        let detail = "";
        if (c.kind === "state") {
          const hooks = (c.hookIndexes ?? []).map((i) => `#${i + 1}`).join(", ");
          detail = `<p>A <code>useState</code> / <code>useReducer</code> value inside this component was set to a new value${hooks ? ` (hook ${esc(hooks)} counting every hook from the top of the component)` : ""}.</p>`;
        } else if (c.kind === "context") {
          detail = `<p>A value it reads with <code>useContext</code> changed, so React re-rendered it.</p>`;
        } else if (c.kind === "parent") {
          detail = parentOnly
            ? `<p>Its parent re-rendered. <b>None of its props, state or context changed</b>, so this render probably did not need to happen.</p>`
            : `<p>Its parent re-rendered and passed it a new props object.</p>`;
        } else if (c.kind === "props") {
          const rows = (c.propChanges ?? [])
            .map((p) => {
              let what = "Value changed";
              let cls = "ok";
              if (p.kind === "function") {
                what = "New function (what it does can't be compared)";
                cls = "warn";
              } else if (p.referenceChanged && p.contentChanged === false) {
                what = `New ${p.kind}, identical content. Wasteful.`;
                cls = "bad";
              } else if (p.contentChanged === null) {
                what = "Changed (too large to compare)";
              }
              const pv = p.previous;
              const cv = p.current;
              let vals: string;
              if (pv?.masked || cv?.masked)
                vals = '<span class="muted">hidden (sensitive name)</span>';
              else if (pv?.preview !== undefined || cv?.preview !== undefined)
                vals = `<code>${esc(pv?.preview ?? pv?.type ?? "?")}</code> → <code>${esc(cv?.preview ?? cv?.type ?? "?")}</code>`;
              else {
                showHiddenNote = true;
                vals = `<span class="muted">${esc(pv?.type ?? p.kind)} → ${esc(cv?.type ?? p.kind)}</span>`;
              }
              return `<tr><td><code>${esc(p.name)}</code></td><td class="${cls}">${esc(what)}</td><td>${vals}</td></tr>`;
            })
            .join("");
          detail = rows
            ? `<table><tr><th>prop</th><th>what happened</th><th>before → after</th></tr>${rows}</table>`
            : '<p class="muted">The props object changed.</p>';
        } else if (c.kind === "unknown") {
          detail = `<p class="muted">RenderWise could not observe anything that explains this render, and it will not guess.</p>`;
        }
        return `<div class="why-block"><div class="why-h"><b>${esc(label)}</b>${badge}</div>${detail}</div>`;
      })
      .join("");
    const wastefulProp = e.causes.some((c) =>
      (c.propChanges ?? []).some((p) => p.referenceChanged && p.contentChanged === false),
    );
    const realChange = e.causes.some(
      (c) =>
        c.kind === "state" ||
        c.kind === "context" ||
        (c.propChanges ?? []).some(
          (p) => p.contentChanged !== false && p.kind !== "function",
        ),
    );
    const tip = parentOnly
      ? "Likely avoidable: move the changing state down into the component that uses it, or wrap this component in <code>memo</code> if its render is expensive."
      : wastefulProp
        ? "Likely avoidable: create the object/array once (constant outside the component, or <code>useMemo</code> in the parent) so its reference stays the same."
        : realChange
          ? "This render was needed: something real changed. Only act if it happens far too often."
          : "";
    const mine = issues.filter((i) => i.component === e.component.name);
    return `${meta}${blocks}${showHiddenNote ? '<p class="muted small">Values are hidden by default for privacy. To see before → after values, start with <code>startRenderWise({ privacy: "values" })</code>.</p>' : ""}${tip ? `<div class="sec fix"><div class="lbl">What you can do</div><p>${tip}</p></div>` : ""}${mine[0] ? `<button class="link-issue" data-goissue="${esc(mine[0].id)}"><span class="sev ${mine[0].severity}">${SEV_WORD[mine[0].severity] ?? mine[0].severity}</span> ${esc(mine[0].title)} →</button>` : ""}`;
  }

  /** Every render of one component, newest first. Tap one to see exactly why it happened. */
  function renderHistory(s: ComponentSummary): string {
    const mine = events.filter(
      (e) =>
        e.component.name === s.name &&
        e.component.isMemo === s.isMemo &&
        e.phase !== "unmount",
    );
    if (!mine.length) return "";
    const LIMIT = 40;
    const t0 = events[0]?.ts ?? 0;
    const shown = mine.slice(-LIMIT);
    const firstNum = mine.length - shown.length + 1;
    const rows = shown
      .map((e, idx) => ({ e, num: firstNum + idx }))
      .reverse()
      .map(({ e, num }) => {
        const open = openRender === e.id;
        const kinds = [...new Set(e.causes.map((c) => c.kind))];
        const chips = kinds.length
          ? kinds.map((k) => `<span class="chip c-${esc(k)}">${esc(k)}</span>`).join("")
          : e.phase === "mount"
            ? '<span class="chip">first render</span>'
            : '<span class="chip c-unknown">unknown</span>';
        const dur = e.duration.actual;
        const head = `<div class="rrow" role="button" tabindex="0" data-render="${esc(e.id)}" aria-expanded="${open}"><span class="num muted">#${num}</span><span class="num muted">+${((e.ts - t0) / 1000).toFixed(1)}s</span><span class="rc">${chips}</span><span class="num r muted">${dur !== null ? ms(dur) : "–"} ms</span><span class="chev">${open ? "▾" : "▸"}</span></div>`;
        return `<div class="rwrap${open ? " open" : ""}">${head}${open ? `<div class="rbody${enterKey === e.id ? " enter" : ""}">${renderWhy(e, num)}</div>` : ""}</div>`;
      })
      .join("");
    return `<div class="lbl">Every render <span class="muted">· tap one to see why it happened</span></div>
      <div class="rlist">${rows}</div>
      ${mine.length > LIMIT ? `<div class="muted small">Showing the latest ${LIMIT} of ${mine.length}.</div>` : ""}`;
  }

  function componentDetail(s: ComponentSummary): string {
    const mine = issues.filter((i) => i.component === s.name);
    const w = wasted(s);
    const wastePct = s.updates ? Math.round((w / s.updates) * 100) : 0;
    const verdict = !s.updates
      ? "Only rendered once so far."
      : w >= 3 && wastePct >= 50
        ? `${wastePct}% of its re-renders (${w} of ${s.updates}) look wasted: nothing meaningful changed for it.`
        : `${plural(s.updates, "re-render")}, ${w} of them look wasted.`;
    return `<div class="card detail${enterKey === s.key ? " enter" : ""}"><div class="d-head"><h4>${esc(s.name)}</h4>${s.isMemo ? '<span class="badge">memo</span>' : ""}${s.compilerOptimized ? '<span class="badge">compiler</span>' : ""}<span class="sp"></span><button class="x" data-act="unselect" aria-label="Close details">×</button></div>
      ${sourceRow(s.name)}
      <p class="verdict ${wastePct >= 50 && w >= 3 ? "bad" : ""}">${esc(verdict)}</p>
      <div class="stats">
        <div><b class="num">${s.renders}</b><span>renders</span></div>
        <div><b class="num">${s.mounts}</b><span>first renders</span></div>
        <div><b class="num">${s.updates}</b><span>re-renders</span></div>
        <div><b class="num">${s.instances}</b><span>on screen</span></div>
        <div><b class="num">${ms(s.avgMs)}</b><span>avg ms</span></div>
        <div><b class="num">${ms(s.maxMs)}</b><span>slowest ms</span></div>
        <div><b class="num">${ms(s.totalMs)}</b><span>total ms</span></div>
        <div><b class="num">${s.unmounts}</b><span>removed</span></div>
      </div>
      ${spark(s.name)}
      <div class="lbl">Why it re-rendered (summary)</div>${causeBars(s)}
      ${renderHistory(s)}
      ${propsTable(s)}
      ${mine.length ? `<div class="lbl">Problems found here</div>${mine.map((i) => `<button class="link-issue" data-goissue="${esc(i.id)}"><span class="sev ${i.severity}">${SEV_WORD[i.severity] ?? i.severity}</span> ${esc(i.title)} →</button>`).join("")}` : ""}
    </div>`;
  }

  function issueCard(i: Issue): string {
    const expanded = openIssue === i.id;
    const head = `<div class="row-i" data-issue="${esc(i.id)}" tabindex="0" role="button" aria-expanded="${expanded}"><span class="sev ${i.severity}">${SEV_WORD[i.severity] ?? i.severity}</span><span class="badge" title="How sure RenderWise is">${esc(i.confidence)}</span><span class="chev">${expanded ? "▾" : "▸"}</span><h4>${esc(i.title)}</h4>${expanded ? "" : `<p class="muted clamp">${esc(i.what)}</p>`}</div>`;
    if (!expanded) return `<div class="card issue">${head}</div>`;
    return `<div class="card issue open${enterKey === i.id ? " enter" : ""}">${head}
      <div class="sec"><div class="lbl">What happened</div><p>${esc(i.what)}</p></div>
      <div class="sec"><div class="lbl">Why it happens</div><p>${esc(i.why)}</p></div>
      <div class="sec"><div class="lbl">What it costs you</div><p>${esc(i.impact)}</p></div>
      <div class="sec fix"><div class="lbl">How to fix it</div><p>${esc(i.fix)}</p></div>
      <div class="sec"><div class="lbl">When NOT to fix it</div><p>${esc(i.whenNotToFix)}</p></div>
      <div class="sec"><div class="lbl">How to check it worked</div><p>${esc(i.verify)}</p></div>
      <div class="sec"><div class="lbl">Where</div>${sourceRow(i.component)}</div>
      <div class="lbl">Evidence</div><div class="ev">${i.evidence.map((e) => `<span class="badge">${esc(e)}</span>`).join("")}</div>
      <p class="links">${i.docs.map((d) => `<a href="${esc(d.url)}" target="_blank" rel="noreferrer noopener">${esc(d.label)}</a>`).join(" · ")}<button class="link" data-gocomp="${esc(summaries.find((s) => s.name === i.component)?.key ?? "")}">Show component data →</button></p></div>`;
  }

  const CHG: Record<string, string> = {
    better: "Better",
    worse: "Worse",
    same: "Same",
    new: "New",
    gone: "Gone",
  };
  const pctTxt = (n: number | null) => (n === null ? "–" : `${n}%`);
  function compareSection(): string {
    if (!baseline)
      return `<div class="sech">Before / after <span class="muted">(prove a fix worked)</span></div>
        <div class="card cmp"><p>1. Do some actions in your app, then press <b>Save baseline</b>.<br/>2. Press <b>Clear</b>, make your fix, and do the <b>same actions</b> again.<br/>3. Come back here to see what got better or worse.</p>
        <div class="btnrow"><button data-act="baseline">Save baseline</button></div></div>`;
    const c: Comparison = compareReports(baseline, currentReport());
    const verdict = {
      better: ["ok", "Better than the baseline"],
      worse: ["bad", "Worse than the baseline"],
      mixed: ["warn", "Mixed: some things improved, some got worse"],
      same: ["", "No clear change yet"],
    }[c.verdict];
    const list = (title: string, arr: { title: string }[], cls: string) =>
      arr.length
        ? `<div class="cmp-l"><b class="${cls}">${title} (${arr.length})</b>${arr
            .slice(0, 5)
            .map((i) => `<div class="small">${esc(i.title)}</div>`)
            .join("")}</div>`
        : "";
    const rows = c.components
      .filter((x) => x.change !== "same")
      .slice(0, 8)
      .map(
        (x) =>
          `<div class="cmp-row"><span class="name">${esc(x.name)}</span><span class="muted small num">wasted ${pctTxt(x.wastedPctBefore)} → ${pctTxt(x.wastedPctAfter)}</span><span class="chg ${x.change}">${CHG[x.change]}</span></div>`,
      )
      .join("");
    return `<div class="sech">Before / after <span class="muted">(vs. baseline saved ${esc(baseline.createdAt.slice(11, 16))} UTC)</span></div>
      <div class="hero ${verdict[0]}"><b>${verdict[1]}</b><span>Baseline: ${baseline.totals.renders} renders, ${baseline.totals.wasted} wasted, ${baseline.totals.issues} issues · Now: ${currentReport().totals.renders} renders, ${currentReport().totals.wasted} wasted, ${currentReport().totals.issues} issues</span></div>
      <div class="card cmp">${list("Fixed", c.fixed, "good-t")}${list("New problems", c.introduced, "bad-t")}${list("Still there", c.remaining, "muted")}${rows ? `<div class="cmp-l"><b>Components</b>${rows}</div>` : ""}
      <p class="muted small">Fair comparison: repeat the same actions in both runs. Counts depend on how long you record, so the verdict uses rates and issues.</p>
      <div class="btnrow"><button data-act="baseline">Replace baseline</button><button data-act="baseline-clear">Remove baseline</button></div></div>`;
  }

  function overview(): string {
    if (!summaries.length)
      return `<div class="empty"><b>Waiting for renders…</b><br/>Click around in your app. Every time a component re-renders it shows up here with the reason.</div>${baseline ? compareSection() : ""}`;
    const wasteTotal = summaries.reduce((a, s) => a + wasted(s), 0);
    const updates = summaries.reduce((a, s) => a + s.updates, 0);
    const timeTotal = summaries.reduce((a, s) => a + s.totalMs, 0);
    const slowest = [...summaries].sort((a, b) => b.maxMs - a.maxMs)[0];
    const last = events.length ? events[events.length - 1]!.ts : 0;
    const recent = events.filter(
      (e) => e.phase !== "unmount" && last - e.ts <= 5000,
    ).length;
    const bad = issues.filter(
      (i) => i.severity === "critical" || i.severity === "high",
    ).length;
    const headline = issues.length
      ? `<div class="hero ${bad ? "bad" : "warn"}"><b>${plural(issues.length, "problem")} found</b><span>${bad ? `${plural(bad, "serious one")}. Start with the top of the list below.` : "Nothing serious, but worth a look."}</span></div>`
      : `<div class="hero ok"><b>No problems found yet</b><span>That only means there is not enough evidence so far. Keep using the app, then check again.</span></div>`;
    const wastePct = updates ? Math.round((wasteTotal / updates) * 100) : 0;
    const tiles = `<div class="tiles">
      <div class="tile" title="Every time a component function ran and React applied the result to the screen."><b class="num">${total}</b><span>renders in total</span></div>
      <div class="tile ${wastePct >= 50 && wasteTotal >= 3 ? "bad" : ""}" title="Re-renders where nothing meaningful changed: only the parent rendered, or a prop was recreated with identical content."><b class="num">${wasteTotal}</b><span>wasted renders${updates ? ` (${wastePct}%)` : ""}</span></div>
      <div class="tile" title="Different component names tracked."><b class="num">${summaries.length}</b><span>components</span></div>
      <div class="tile" title="Sum of React render time. Includes children, so numbers overlap."><b class="num">${ms(timeTotal)}<small> ms</small></b><span>time spent rendering</span></div>
      <div class="tile ${slowest && slowest.maxMs >= 16 ? "warn" : ""}" title="Longest single render seen. Over about 16 ms can drop a frame."><b class="num">${slowest ? ms(slowest.maxMs) : "0"}<small> ms</small></b><span>slowest render${slowest ? ` · ${esc(slowest.name)}` : ""}</span></div>
      <div class="tile" title="Renders in the last 5 seconds of activity."><b class="num">${recent}</b><span>renders, last 5 s</span></div>
    </div>`;
    const top = [...summaries].sort((a, b) => b.renders - a.renders).slice(0, 6);
    const max = Math.max(1, ...top.map((s) => s.renders));
    const bars = top
      .map((s) => {
        const w = wasted(s);
        return `<div class="hb" data-gocomp="${esc(s.key)}" role="button" tabindex="0"><div class="bar-top"><span class="name">${esc(s.name)}</span><span class="num muted">${s.renders} renders${w ? ` · <span class="bad-t">${w} wasted</span>` : ""}</span></div><div class="track"><div class="fill ${w >= 3 && s.updates && w / s.updates >= 0.5 ? "bad" : ""}" style="width:${Math.round((s.renders / max) * 100)}%"></div></div></div>`;
      })
      .join("");
    const probs = issues
      .slice(0, 5)
      .map(
        (i) =>
          `<button class="prob" data-goissue="${esc(i.id)}"><span class="sev ${i.severity}">${SEV_WORD[i.severity] ?? i.severity}</span><span class="pt">${esc(i.title)}</span><span class="go">fix →</span></button>`,
      )
      .join("");
    return `${headline}${tiles}
      ${issues.length ? `<div class="sech">Top problems <span class="muted">(tap one to see how to fix it)</span></div>${probs}${issues.length > 5 ? `<button class="link" data-tab="issues">See all ${issues.length} →</button>` : ""}` : ""}
      <div class="sech">Components that render the most <span class="muted">(tap for details)</span></div>${bars}
      ${compareSection()}
      <details class="guide"><summary>How to read this</summary>
        <ul><li><b>Render</b> = React ran the component and updated the screen.</li>
        <li><b>Wasted</b> = it re-rendered but nothing meaningful changed for it (only its parent rendered, or a prop was recreated with the same content).</li>
        <li><b>Why</b> comes from what RenderWise can really see: state, context, props, parent. If it can't tell, it says “unknown” and never guesses.</li>
        <li><b>ms</b> is time React spent rendering (dev build, includes children).</li></ul></details>`;
  }

  function componentsTab(list: ComponentSummary[], sel: ComponentSummary | undefined) {
    const maxR = Math.max(1, ...list.map((s) => s.renders));
    const head = `<div class="row head"><span title="Component name. “memo” = wrapped in React.memo. ×N = number of copies on screen.">Component</span><span class="r" title="Total renders, first render + re-renders">Renders</span><span class="r" title="Re-renders where nothing meaningful changed">Wasted</span><span title="Most common reason it re-rendered">Main reason</span><span class="r" title="Average render time in ms">Avg ms</span><span class="r" title="Total render time in ms">Total ms</span></div>`;
    const rows = list.length
      ? list
          .map((s) => {
            const st = statusOf(s, issues);
            const w = wasted(s);
            const dc = dominantCause(s);
            return `<div class="row" tabindex="0" role="button" data-comp="${esc(s.key)}" aria-selected="${s.key === selected}"><i class="bg" style="width:${Math.round((s.renders / maxR) * 100)}%"></i><span class="name"><i class="st ${st}" title="${st === "bad" ? "Serious problem" : st === "warn" ? "Has a warning" : "No problems found"}"></i>${esc(s.name)}${s.isMemo ? '<span class="badge">memo</span>' : ""}${s.instances > 1 ? `<span class="badge">×${s.instances}</span>` : ""}</span><span class="r num">${s.renders}</span><span class="r num ${w >= 3 && s.updates && w / s.updates >= 0.5 ? "bad-t" : ""}">${w || "–"}</span><span class="why">${dc ? `<span class="chip c-${esc(dc.split("+")[0])}" title="${esc(causeText(dc))}">${esc(causeShort(dc))}</span>` : '<span class="muted">first render</span>'}</span><span class="r num">${ms(s.avgMs)}</span><span class="r num">${ms(s.totalMs)}</span></div>`;
          })
          .join("")
      : '<div class="empty">Waiting for renders… interact with your app.</div>';
    return head + rows + (sel ? componentDetail(sel) : "");
  }

  /** "Renders over time": one bar per slice of the recording; tap a bar to see what rendered then. */
  function timelineTab(): string {
    const tl = buildTimeline(events);
    if (!tl) return '<div class="empty">Nothing recorded yet.</div>';
    const list = events.filter((e) => e.phase !== "unmount");
    const t0 = Math.min(...list.map((e) => e.ts));
    const n = tl.renders.length;
    const max = Math.max(1, ...tl.renders);
    const peak = tl.renders.indexOf(max);
    const sel = selBucket !== null && selBucket < n ? selBucket : peak;
    const sec = (i: number) =>
      `${(Math.round(((i * tl.bucketMs) / 1000) * 10) / 10).toFixed(1)} s`;
    const bars = tl.renders
      .map(
        (c, i) =>
          `<button class="tlb ${i === sel ? "sel" : ""} ${c === max && max > 1 ? "peak" : ""}" data-bucket="${i}" style="height:${Math.max(3, Math.round((c / max) * 100))}%" title="${c} renders from ${sec(i)}" aria-label="${c} renders from ${sec(i)}"></button>`,
      )
      .join("");
    const counts = new Map<string, number>();
    for (const e of list)
      if (bucketOf(e.ts, t0, tl.bucketMs, n) === sel)
        counts.set(e.component.name, (counts.get(e.component.name) ?? 0) + 1);
    const rows = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, c]) => {
        const s = summaries.find((x) => x.name === name);
        return `<div class="hb" ${s ? `data-gocomp="${esc(s.key)}" role="button" tabindex="0"` : ""}><div class="bar-top"><span class="name">${esc(name)}</span><span class="num muted">${c} renders</span></div></div>`;
      })
      .join("");
    return `<div class="sech">Renders over ${(tl.spanMs / 1000).toFixed(1)} s <span class="muted">(tap a bar)</span></div>
      <div class="tl" role="group" aria-label="Renders over time">${bars}</div>
      <div class="tl-axis muted small"><span>0 s</span><span>${sec(n)}</span></div>
      <div class="sech">${tl.renders[sel]} renders, ${Math.round((tl.ms[sel] ?? 0) * 10) / 10} ms, from ${sec(sel)}${sel === peak && max > 1 ? ' <span class="bad-t">busiest moment</span>' : ""}</div>${rows}${flameSection(list, t0, tl.bucketMs, n, sel)}`;
  }

  /** The commits inside the chosen slice, and the tree of what rendered in the chosen commit. */
  function flameSection(
    list: readonly RenderEvent[],
    t0: number,
    bucketMs: number,
    n: number,
    sel: number,
  ): string {
    const inSlice = list.filter((e) => bucketOf(e.ts, t0, bucketMs, n) === sel);
    const commits = buildCommits(inSlice).sort(
      (a, b) => b.totalMs - a.totalMs || b.count - a.count,
    );
    if (!commits.length) return "";
    const shown = commits.slice(0, 8);
    const cur = shown.find((c) => c.commitId === selCommit) ?? shown[0]!;
    const chips = shown
      .map(
        (c) =>
          `<button class="chipbtn ${c.commitId === cur.commitId ? "sel" : ""}" data-commit="${c.commitId}" title="Commit ${c.commitId}: ${c.count} components, ${ms(c.totalMs)} ms">${c.count} comp · ${ms(c.totalMs)} ms</button>`,
      )
      .join("");
    const blocks = layoutFlame(cur);
    const rowsN = Math.max(...blocks.map((b) => b.depth)) + 1;
    const html = blocks
      .map((b) => {
        const s = summaries.find((x) => x.name === b.node.name);
        const w = Math.max(b.width * 100, 0.8);
        const tip = `${b.node.name}${b.node.phase === "mount" ? " (first render)" : ""}: ${ms(b.node.ms)} ms total, ${ms(b.node.selfMs)} ms on its own`;
        return `<div class="fb ${b.node.phase === "mount" ? "mount" : ""} ${b.node.selfMs >= 4 ? "slow" : ""}" style="left:${(b.left * 100).toFixed(2)}%;width:${w.toFixed(2)}%;top:${b.depth * 24}px" title="${esc(tip)}" ${s ? `data-gocomp="${esc(s.key)}" role="button" tabindex="0"` : ""}><span>${esc(b.node.name)}</span></div>`;
      })
      .join("");
    return `<div class="sech">What rendered together <span class="muted">(one React commit; pick one)</span></div>
      <div class="chips">${chips}</div>
      <div class="flame" style="height:${rowsN * 24 + 4}px" role="group" aria-label="Components that rendered in this commit">${html}</div>
      <p class="muted small">Wider block = more time (its own time plus its children). Only components that rendered are shown; React skipped the rest. Tap a block to open the component.</p>`;
  }

  /** The whole live tree, including components that did not re-render, with props and state of the one you pick. */
  function treeTab(): string {
    const insp = opts.inspector;
    if (!insp)
      return '<div class="empty">The component tree is not available here.</div>';
    const lt = insp.tree();
    if (!lt.roots.length) return '<div class="empty">No components found yet.</div>';
    let last = -1;
    for (const e of events) if (e.commitId > last) last = e.commitId;
    const recent = new Set(
      events
        .filter((e) => e.commitId === last && e.phase !== "unmount")
        .map((e) => e.component.id),
    );
    const rows: string[] = [];
    const walk = (nodes: typeof lt.roots, depth: number) => {
      for (const n of nodes) {
        const kids = n.children.length > 0;
        const closed = treeCollapsed.has(n.id);
        rows.push(
          `<div class="trow" style="padding-left:${6 + depth * 14}px" role="button" tabindex="0" data-tnode="${esc(n.id)}" aria-selected="${n.id === treeSel}">${kids ? `<button class="tcol" data-tcol="${esc(n.id)}" aria-label="${closed ? "Expand" : "Collapse"}" aria-expanded="${!closed}">${closed ? "▸" : "▾"}</button>` : '<span class="tcol"></span>'}<span class="tname">${esc(n.name)}</span>${n.isMemo ? '<span class="badge">memo</span>' : ""}${recent.has(n.id) ? '<i class="tdot" title="Rendered in the latest update"></i>' : ""}</div>`,
        );
        if (kids && !closed) walk(n.children, depth + 1);
      }
    };
    walk(lt.roots, 0);
    const detail = treeSel ? treeDetail(insp, treeSel) : "";
    return `<div class="tree" role="tree" aria-label="Component tree">${rows.join("")}</div>${lt.truncated ? '<p class="muted small">The tree is very large, so only the first part is shown.</p>' : ""}<p class="muted small">A dot marks components that rendered in the latest update. Only your own components are listed, not DOM elements.</p>${detail}`;
  }

  function valueRow(
    group: string,
    key: string,
    name: string,
    v: {
      value: { type: string; preview?: string; masked?: boolean };
      editable?: string;
      text?: string;
    },
    canEdit: boolean,
  ): string {
    const shown = v.value.masked
      ? '<span class="muted">hidden (sensitive name)</span>'
      : v.value.preview !== undefined
        ? `<code>${esc(v.value.preview)}</code>`
        : `<span class="muted">${esc(v.value.type)}</span>`;
    let control = "";
    if (canEdit && v.editable === "boolean")
      control = `<button class="mini" data-flip="${group}|${esc(key)}" data-cur="${esc(v.text ?? "")}">Set ${v.text === "true" ? "false" : "true"}</button>`;
    else if (canEdit && v.editable)
      control = `<input class="edit" data-edit="${group}|${esc(key)}" data-kind="${v.editable}" value="${esc(v.text ?? "")}" aria-label="New value for ${esc(name)}" spellcheck="false" />`;
    return `<div class="vrow"><span class="vname">${esc(name)}</span><span class="vval">${shown}</span>${control}</div>`;
  }

  function treeDetail(insp: Inspector, id: string): string {
    const d = insp.inspect(id);
    if (!d)
      return '<div class="card detail"><p class="muted">That component is not on the page any more.</p></div>';
    const props = d.props.length
      ? d.props.map((p) => valueRow("prop", p.name, p.name, p, d.canEdit)).join("")
      : '<p class="muted small">No props.</p>';
    const hooks = d.hooks.length
      ? d.hooks
          .map((h) => {
            const label =
              h.kind === "state" ? "state" : h.kind === "other" ? "hook" : h.kind;
            const tag = `${label} #${h.index}${h.confidence === "probable" ? " (probably)" : ""}`;
            if (h.kind === "state" && h.value)
              return valueRow(
                "hook",
                String(h.index),
                tag,
                { value: h.value, editable: h.editable, text: h.text },
                d.canEdit,
              );
            return `<div class="vrow"><span class="vname">${esc(tag)}</span><span class="vval muted">value not shown</span></div>`;
          })
          .join("")
      : "";
    const cls = d.classState
      .map((p) => valueRow("cls", p.name, p.name, p, d.canEdit))
      .join("");
    const hint = d.valuesVisible
      ? ""
      : '<p class="muted small">Set <code>privacy: "values"</code> to see and change values. By default only types are shown.</p>';
    const canNote = d.canEdit
      ? ""
      : '<p class="muted small">This React build cannot change values (production builds cannot).</p>';
    return `<div class="card detail"><div class="d-head"><h4>${esc(d.name)}</h4>${d.isMemo ? '<span class="badge">memo</span>' : ""}<span class="sp"></span><button class="x" data-act="tunselect" aria-label="Close details">×</button></div>
      ${editMsg ? `<p class="bad-t small" role="alert">${esc(editMsg)}</p>` : ""}${hint}${canNote}
      <div class="sech">Props</div>${props}
      ${d.isClass ? `<div class="sech">State</div>${cls || '<p class="muted small">No state.</p>'}` : `<div class="sech">Hooks</div>${hooks || '<p class="muted small">No hooks.</p>'}<p class="muted small">React does not tell us hook names, so they are listed by position. Only state hooks (useState, useReducer) are certain.</p>`}
      ${d.contexts ? `<p class="muted small">Reads ${d.contexts} context${d.contexts === 1 ? "" : "s"}.</p>` : ""}</div>`;
  }

  /** Applies a typed value to a prop, hook state or class state, then lets the app re-render. */
  function applyEdit(raw: string, kind: string, text: string | boolean) {
    if (!treeSel || !opts.inspector) return;
    const [group, key] = [
      raw.slice(0, raw.indexOf("|")),
      raw.slice(raw.indexOf("|") + 1),
    ];
    const parsed =
      typeof text === "boolean"
        ? text
        : parseEdit(kind as "string" | "number" | "boolean", text);
    if (parsed === null) {
      editMsg = kind === "number" ? "That is not a number." : "That value does not fit.";
      render();
      return;
    }
    const target: EditTarget =
      group === "prop"
        ? { type: "prop", name: key }
        : group === "hook"
          ? { type: "hook", index: Number(key) }
          : { type: "classState", name: key };
    editMsg = opts.inspector.edit(treeSel, target, parsed);
    render();
  }

  function render() {
    renderInner();
    place();
  }

  function renderInner() {
    const paused = opts.controls.isPaused();
    if (!open) {
      if (winEl) {
        winEl.remove();
        winEl = null;
      }
      if (!pillEl) {
        pillEl = document.createElement("div");
        pillEl.className = "pill enter";
        pillEl.setAttribute("role", "button");
        pillEl.setAttribute("tabindex", "0");
        pillEl.setAttribute("data-act", "open");
        pillEl.setAttribute("aria-label", "Open RenderWise");
        root.append(pillEl);
      }
      setHtml(
        pillEl,
        `<span class="dot ${paused ? "paused" : ""}"></span><span class="num">${total} renders</span><span class="num ${issues.length ? "alert" : ""}">${issues.length} issue${issues.length === 1 ? "" : "s"}</span>`,
      );
      return;
    }
    if (pillEl) {
      pillEl.remove();
      pillEl = null;
    }
    if (!winEl) {
      winEl = document.createElement("div");
      winEl.className = "win enter";
      winEl.setAttribute("role", "dialog");
      winEl.setAttribute("aria-label", "RenderWise");
      hdEl = document.createElement("div");
      hdEl.className = "hd";
      tabsEl = document.createElement("div");
      tabsEl.className = "tabs";
      tabsEl.setAttribute("role", "tablist");
      barEl = document.createElement("div");
      barEl.className = "bar";
      bodyEl = document.createElement("div");
      bodyEl.className = "body";
      winEl.append(hdEl, tabsEl, barEl, bodyEl);
      root.append(winEl);
      lastTab = null;
    }
    const list = sorted();
    const sel = summaries.find((s) => s.key === selected);
    let body: string;
    if (tab === "overview") body = overview();
    else if (tab === "components") body = componentsTab(list, sel);
    else if (tab === "timeline") body = timelineTab();
    else if (tab === "tree") body = treeTab();
    else
      body = issues.length
        ? issues.map(issueCard).join("")
        : '<div class="empty">No issues detected yet. Issues appear only when there is evidence (repeated renders).</div>';
    const bar =
      tab === "components"
        ? `Sort by <div class="dd"><button class="dd-btn" data-act="dd" aria-haspopup="listbox" aria-expanded="${ddOpen}">${esc(SORTS.find((x) => x.id === sort)?.label)}</button><ul class="dd-menu" role="listbox" ${ddOpen ? "" : "hidden"}>${SORTS.map((x) => `<li class="dd-opt" role="option" tabindex="0" data-sort="${x.id}" aria-selected="${x.id === sort}">${x.label}</li>`).join("")}</ul></div><span class="muted small">Tap a row for details</span>`
        : tab === "issues"
          ? "Tap a problem to read why it happens and how to fix it."
          : tab === "tree"
            ? "Tap a component to see its props and state."
            : "";
    const T = (id: Tab, label: string, extra = "") =>
      `<button class="tab" role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}${extra}</button>`;

    const focusSel = focusSelector();
    setHtml(
      hdEl,
      `<span class="dot ${paused ? "paused" : ""}"></span><span class="title">RenderWise</span><span class="muted num">${total} renders${paused ? " · paused" : ""}</span><span class="sp"></span><button data-act="pause" title="Stop recording renders">${paused ? "Resume" : "Pause"}</button><button data-act="export" title="Download a JSON report (no prop values, no file paths)">Export</button><button data-act="export-html" title="Download a standalone HTML report you can open or share (no prop values, no file paths)">HTML</button><button data-act="clear" title="Forget everything recorded so far">Clear</button><button data-act="close" aria-label="Minimize">–</button>`,
    );
    setHtml(
      tabsEl,
      `${T("overview", "Overview")}${T("components", "Components", ` <span class="count">${summaries.length}</span>`)}${T("issues", "Issues", ` <span class="count ${issues.length ? "alert" : ""}">${issues.length}</span>`)}${T("timeline", "Timeline")}${T("tree", "Tree")}`,
    );
    setHtml(barEl, bar);
    barEl.hidden = !bar;

    const tabChanged = lastTab !== tab;
    const prevScroll = bodyEl.scrollTop;
    if (setHtml(bodyEl, body) || tabChanged) {
      bodyEl.scrollTop = tabChanged ? 0 : prevScroll;
    }
    if (tabChanged && lastTab !== null) {
      bodyEl.classList.remove("fade");
      void bodyEl.offsetWidth; // restart the short fade, only when the tab switches
      bodyEl.classList.add("fade");
    }
    lastTab = tab;
    if (revealDetail) {
      revealDetail = false;
      bodyEl.querySelector(".enter")?.scrollIntoView?.({ block: "nearest" });
    }
    enterKey = null;
    if (focusSel) {
      (shadow.querySelector(focusSel) as HTMLElement | null)?.focus({
        preventScroll: true,
      });
    }
  }

  const onClick = (ev: Event) => {
    if (justDragged) return;
    const target = ev.target as HTMLElement;
    const t = target.closest<HTMLElement>(
      "[data-act],[data-tab],[data-comp],[data-issue],[data-sort],[data-editor],[data-goissue],[data-gocomp],[data-render],[data-copy],[data-open],[data-bucket],[data-commit],[data-tnode],[data-tcol],[data-flip]",
    );
    const outsideDd = (ddOpen || edOpen) && !target.closest(".dd");
    if (outsideDd) ddOpen = edOpen = false; // click anywhere else closes the dropdown
    if (!t) {
      if (outsideDd) render();
      return;
    }
    if (t.dataset.open !== undefined) {
      if (editorEndpoint && typeof fetch === "function") {
        fetch(openUrl(editorEndpoint, t.dataset.open, opts.editor?.endpointStyle)).catch(
          () => {},
        );
      }
      return;
    }
    if (t.dataset.copy !== undefined) {
      void navigator.clipboard?.writeText(t.dataset.copy).catch(() => {});
      t.textContent = "Copied";
      setTimeout(() => {
        if (t.isConnected) t.textContent = "Copy";
      }, 1200);
      return;
    }
    if (t.dataset.flip !== undefined) {
      applyEdit(t.dataset.flip, "boolean", t.dataset.cur !== "true");
      return;
    }
    const act = t.dataset.act;
    if (t.dataset.tcol !== undefined) {
      if (treeCollapsed.has(t.dataset.tcol)) treeCollapsed.delete(t.dataset.tcol);
      else treeCollapsed.add(t.dataset.tcol);
    } else if (t.dataset.tnode !== undefined) {
      treeSel = treeSel === t.dataset.tnode ? null : t.dataset.tnode;
      editMsg = null;
    } else if (act === "tunselect") {
      treeSel = null;
      editMsg = null;
    } else if (act === "open") open = true;
    else if (act === "close") open = false;
    else if (act === "pause") {
      if (opts.controls.isPaused()) opts.controls.resume();
      else opts.controls.pause();
    } else if (act === "clear") {
      opts.controls.clear();
      selBucket = null;
      selected = null;
      openIssue = null;
      openRender = null;
    } else if (act === "export") exportReport();
    else if (act === "export-html") exportHtml();
    else if (act === "baseline") saveBaseline(currentReport());
    else if (act === "baseline-clear") saveBaseline(null);
    else if (act === "unselect") {
      selected = null;
      openRender = null;
    } else if (act === "dd") {
      edOpen = false;
      ddOpen = !ddOpen;
    } else if (act === "eddd") {
      ddOpen = false;
      edOpen = !edOpen;
    } else if (t.dataset.editor) {
      editorChoice = t.dataset.editor as EditorChoice;
      edOpen = false;
      try {
        localStorage.setItem("renderwise:editor", editorChoice);
      } catch {
        /* storage can be blocked */
      }
    } else if (t.dataset.sort) {
      sort = t.dataset.sort as Sort;
      ddOpen = false;
    } else if (t.dataset.goissue) {
      tab = "issues";
      openIssue = t.dataset.goissue;
      enterKey = openIssue;
      revealDetail = true;
    } else if (t.dataset.gocomp) {
      tab = "components";
      selected = t.dataset.gocomp;
      enterKey = selected;
      revealDetail = true;
    } else if (t.dataset.bucket !== undefined) {
      selBucket = Number(t.dataset.bucket);
      selCommit = null;
    } else if (t.dataset.commit !== undefined) selCommit = Number(t.dataset.commit);
    else if (t.dataset.tab) tab = t.dataset.tab as Tab;
    else if (t.dataset.comp) {
      selected = selected === t.dataset.comp ? null : t.dataset.comp;
      openRender = null;
      enterKey = selected;
      revealDetail = selected !== null;
    } else if (t.dataset.render) {
      openRender = openRender === t.dataset.render ? null : t.dataset.render;
      enterKey = openRender;
      revealDetail = false;
    } else if (t.dataset.issue) {
      openIssue = openIssue === t.dataset.issue ? null : t.dataset.issue;
      enterKey = openIssue;
    }
    recompute();
    render();
  };
  const onKey = (ev: KeyboardEvent) => {
    if (
      (ev.key === "Enter" || ev.key === " ") &&
      (ev.target as HTMLElement).matches("[role=button],[role=option]")
    ) {
      ev.preventDefault();
      onClick(ev);
    } else if (ev.key === "Escape") {
      ddOpen = edOpen = false;
      open = false;
      render();
    }
  };
  root.addEventListener("change", (ev) => {
    const el = ev.target as HTMLInputElement;
    if (el?.dataset?.edit !== undefined)
      applyEdit(el.dataset.edit, el.dataset.kind ?? "string", el.value);
  });
  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKey);

  // The closed pill can be dragged; on release it snaps to the left or right edge.
  // The open panel is fixed: it opens on the same side, at the same height.
  type Pos = { side: "left" | "right"; top: number };
  let pos: Pos | null = null;
  try {
    const raw = JSON.parse(localStorage.getItem("renderwise:pos") || "null");
    if (
      raw &&
      (raw.side === "left" || raw.side === "right") &&
      typeof raw.top === "number"
    )
      pos = raw;
  } catch {
    /* storage can be unavailable */
  }
  const place = () => {
    if (!pos) return;
    const h = open
      ? Math.min(window.innerHeight * 0.78, 720)
      : pillEl?.offsetHeight || 38;
    const top = Math.max(8, Math.min(window.innerHeight - h - 8, pos.top));
    const st = root.style;
    st.top = `${top}px`;
    st.bottom = "auto";
    st.left = pos.side === "left" ? "16px" : "auto";
    st.right = pos.side === "right" ? "16px" : "auto";
  };
  let drag: { dx: number; dy: number; x0: number; y0: number; on: boolean } | null = null;
  let justDragged = false;
  const onDown = (e: PointerEvent) => {
    if (open || e.button !== 0) return;
    if (!(e.target as HTMLElement).closest(".pill")) return;
    const r = root.getBoundingClientRect();
    drag = {
      dx: e.clientX - r.left,
      dy: e.clientY - r.top,
      x0: e.clientX,
      y0: e.clientY,
      on: false,
    };
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
      drag.on = true;
      root.classList.add("dragging");
    }
    const st = root.style;
    st.right = "auto";
    st.bottom = "auto";
    st.left = `${Math.max(0, Math.min(window.innerWidth - 40, e.clientX - drag.dx))}px`;
    st.top = `${Math.max(0, Math.min(window.innerHeight - 30, e.clientY - drag.dy))}px`;
  };
  const onUp = () => {
    if (!drag) return;
    const moved = drag.on;
    drag = null;
    if (!moved) return;
    root.classList.remove("dragging");
    const r = root.getBoundingClientRect();
    pos = {
      side: r.left + r.width / 2 < window.innerWidth / 2 ? "left" : "right",
      top: r.top,
    };
    try {
      localStorage.setItem("renderwise:pos", JSON.stringify(pos));
    } catch {
      /* ignore */
    }
    justDragged = true; // swallow the click that follows a drag
    setTimeout(() => (justDragged = false), 0);
    place();
  };
  const onResize = () => place();
  root.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("resize", onResize);

  const hotkey = (opts.hotkey ?? "Alt+Shift+R").toLowerCase().split("+");
  const onHot = (e: KeyboardEvent) => {
    const want = (m: string) => hotkey.includes(m);
    if (
      e.altKey === want("alt") &&
      e.shiftKey === want("shift") &&
      e.ctrlKey === want("ctrl") &&
      e.metaKey === want("meta") &&
      e.key.toLowerCase() === hotkey[hotkey.length - 1]
    ) {
      e.preventDefault();
      open = !open;
      recompute();
      render();
    }
  };
  window.addEventListener("keydown", onHot);

  const unsub = store.subscribe(schedule);
  recompute();
  render();

  return {
    toggle() {
      open = !open;
      recompute();
      render();
    },
    destroy() {
      dead = true;
      unsub();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onHot);
      host.remove();
    },
  };
}
