import {
  EventStore,
  buildReport,
  buildTimeline,
  detectIssues,
  ruleProblem,
  summarize,
  type CustomRule,
  type EditorId,
  type PrivacyMode,
  type Report,
} from "@renderwise/core";
import { FiberHookSource } from "@renderwise/react";
import { createPanel, type PanelHandle, type PanelOptions } from "./panel";

export interface RenderWiseOptions {
  enabled?: boolean;
  position?: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  theme?: "dark" | "light";
  hotkey?: string;
  privacy?: PrivacyMode;
  maxEvents?: number;
  /** Your own issue rules (see defineRule). */
  rules?: CustomRule[];
  /** Makes "Used at file:line" links open your editor. `root` = absolute folder the dev server serves. */
  editor?: {
    name?: EditorId;
    root?: string;
    endpoint?: string;
    /** "vite" or "next": use that dev server's own open-in-editor address. */
    server?: "vite" | "next";
  };
  /** Receives non-fatal problems (hook not found, unexpected fiber shape, internal errors). */
  onWarning?: (message: string) => void;
  /** Run even in a production build. For public demos only (see OPTION_DOCS). */
  force?: boolean;
}

/** Documentation for every option. Typed as Record<keyof ...>, so a new option must be documented. The README is generated from this. */
export const OPTION_DOCS: Record<
  keyof RenderWiseOptions,
  { type: string; default: string; description: string }
> = {
  enabled: {
    type: "boolean",
    default: "true",
    description:
      "Set false to turn everything off. It is always off in production builds anyway.",
  },
  position: {
    type: '"bottom-right" | "bottom-left" | "top-right" | "top-left"',
    default: '"bottom-right"',
    description:
      "Where the pill starts. Drag the closed pill to the left or right edge; the spot is remembered.",
  },
  theme: { type: '"dark" | "light"', default: '"dark"', description: "Panel colors." },
  hotkey: {
    type: "string",
    default: '"Alt+Shift+R"',
    description: "Opens and closes the panel.",
  },
  privacy: {
    type: '"shape" | "values"',
    default: '"shape"',
    description:
      "shape records only types (safe). values also records short previews, so the panel can show before → after, and the Tree tab can show and change plain values. Sensitive prop names (password, token, secret, …) are always masked.",
  },
  maxEvents: {
    type: "number",
    default: "5000",
    description: "How many renders to keep. The oldest are dropped first.",
  },
  editor: {
    type: '{ name?: EditorId; root?: string; endpoint?: string; server?: "vite" | "next" }',
    default: "none",
    description:
      "Makes the “Used at file:line” links open your editor. name: vscode (default), vscode-insiders, cursor, windsurf, zed or webstorm. The panel also has an “Open with” menu next to each Used-at link, so you can pick the editor yourself (remembered in the browser). root: the absolute folder your dev server serves. server: vite or next, to ask that dev server to open the file instead of using a vscode:// URL. endpoint: your own dev-server URL that opens a file (advanced). The renderwise/vite plugin and the withRenderWise wrapper from renderwise/next set these for you.",
  },
  rules: {
    type: "CustomRule[]",
    default: "none",
    description:
      "Your own issue rules, checked next to the built-in ones. Build each with defineRule({ id, check }). A finding must say how to fix it and when NOT to. A broken rule is skipped with a warning.",
  },
  force: {
    type: "boolean",
    default: "false",
    description:
      "Runs RenderWise even in a production build. For public demos only: production React has no render timings or source info, and your visitors would pay the cost. Never use it in a real app.",
  },
  onWarning: {
    type: "(message: string) => void",
    default: "console.warn",
    description:
      "Receives non-fatal problems (hook not found, unexpected React internals).",
  },
};

// Next.js replaces `process.env.NEXT_PUBLIC_*` written exactly like this at build time (see
// renderwise/next). Elsewhere `process` may not exist, hence the try/catch.
declare const process: { env: Record<string, string | undefined> };
function nextEnv(): { root?: string; server?: string } {
  try {
    return {
      root: process.env.NEXT_PUBLIC_RENDERWISE_ROOT,
      server: process.env.NEXT_PUBLIC_RENDERWISE_SERVER,
    };
  } catch {
    return {};
  }
}

const SERVER_ENDPOINT = {
  vite: "/__open-in-editor",
  next: "/__nextjs_launch-editor",
} as const;

/** Fills editor.root and the open endpoint from the options, the Vite plugin or the Next.js wrapper. */
function resolveEditor(
  editor: RenderWiseOptions["editor"],
): (PanelOptions["editor"] & object) | undefined {
  const injected =
    typeof window !== "undefined"
      ? (window as unknown as { __RENDERWISE__?: { root?: string; endpoint?: string } })
          .__RENDERWISE__
      : undefined;
  const env = nextEnv();
  const server =
    editor?.server ??
    (editor?.endpoint ? undefined : env.server === "next" ? "next" : undefined);
  const root = editor?.root ?? injected?.root ?? env.root;
  const endpoint =
    editor?.endpoint ??
    (server ? SERVER_ENDPOINT[server] : undefined) ??
    injected?.endpoint;
  if (!editor && !root && !endpoint) return undefined;
  return {
    name: editor?.name,
    root,
    endpoint,
    endpointStyle: server === "next" ? "next" : undefined,
  };
}

/** What `renderwise record` reads from the page (window.__RENDERWISE_API__). Dev only. */
export interface RenderWisePageApi {
  /** A report of everything recorded so far, the same one the panel's Export gives. */
  report(label?: string): Report;
  /** Forget what was recorded so far. */
  clear(): void;
}

export interface RenderWiseInstance {
  store: EventStore;
  panel: PanelHandle;
  pause(): void;
  resume(): void;
  clear(): void;
  stop(): void;
}

/**
 * Starts tracking and shows the panel. Returns null (and does nothing) in production,
 * on the server, or when enabled === false. Import "@renderwise/react/init" BEFORE react-dom.
 */
export function startRenderWise(opts: RenderWiseOptions = {}): RenderWiseInstance | null {
  if (opts.enabled === false || typeof document === "undefined") return null;
  const warn = opts.onWarning ?? ((m: string) => console.warn(`[RenderWise] ${m}`));
  const store = new EventStore({ maxEvents: opts.maxEvents ?? 5000 });
  const rules = (opts.rules ?? []).filter((r) => {
    const problem = ruleProblem(r);
    if (problem) warn(problem);
    return !problem;
  });
  const source = new FiberHookSource({
    onBatch: (b) => store.add(b),
    privacy: opts.privacy ?? "shape",
    force: opts.force === true,
    onUnavailable: (r) => warn(`tracking unavailable: ${r}`),
    onError: (e) => warn(`internal error: ${e instanceof Error ? e.message : String(e)}`),
  });
  if (!source.start()) return null;
  let paused = false;
  const controls = {
    pause: () => {
      paused = true;
      source.pause();
      store.pause();
    },
    resume: () => {
      paused = false;
      source.resume();
      store.resume();
    },
    clear: () => store.clear(),
    isPaused: () => paused,
  };
  const panel = createPanel(store, {
    position: opts.position,
    theme: opts.theme,
    hotkey: opts.hotkey,
    inspector: source.inspector(),
    editor: resolveEditor(opts.editor),
    rules,
    onWarning: warn,
    controls,
  });
  const api: RenderWisePageApi = {
    report: (label) => {
      const events = store.snapshot();
      const summaries = summarize(events);
      return buildReport(
        summaries,
        detectIssues(summaries, undefined, { rules, onError: warn }),
        {
          label,
          timeline: buildTimeline(events),
        },
      );
    },
    clear: () => store.clear(),
  };
  const w = window as unknown as { __RENDERWISE_API__?: RenderWisePageApi };
  w.__RENDERWISE_API__ = api;
  return {
    store,
    panel,
    ...controls,
    stop() {
      if (w.__RENDERWISE_API__ === api) delete w.__RENDERWISE_API__;
      source.dispose();
      panel.destroy();
      store.dispose();
    },
  };
}
