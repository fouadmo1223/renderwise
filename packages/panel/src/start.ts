import {
  EventStore,
  buildReport,
  detectIssues,
  summarize,
  type EditorId,
  type PrivacyMode,
  type Report,
} from "@renderwise/core";
import { FiberHookSource } from "@renderwise/react";
import { createPanel, type PanelHandle } from "./panel";

export interface RenderWiseOptions {
  enabled?: boolean;
  position?: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  theme?: "dark" | "light";
  hotkey?: string;
  privacy?: PrivacyMode;
  maxEvents?: number;
  /** Makes "Used at file:line" links open your editor. `root` = absolute folder the dev server serves. */
  editor?: { name?: EditorId; root?: string; endpoint?: string };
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
      "shape records only types (safe). values also records short previews, so the panel can show before → after. Sensitive prop names (password, token, secret, …) are always masked.",
  },
  maxEvents: {
    type: "number",
    default: "5000",
    description: "How many renders to keep. The oldest are dropped first.",
  },
  editor: {
    type: "{ name?: EditorId; root?: string; endpoint?: string }",
    default: "none",
    description:
      "Makes the “Used at file:line” links open your editor. name: vscode (default), vscode-insiders, cursor, windsurf or webstorm. root: the absolute folder your dev server serves. endpoint: a dev-server URL that opens a file (Vite has /__open-in-editor); the link then asks the server instead of using a vscode:// URL. The renderwise/vite plugin sets root and endpoint for you.",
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

/** Fills editor.root / editor.endpoint from what the renderwise/vite plugin put on the page. */
function resolveEditor(editor: RenderWiseOptions["editor"]): RenderWiseOptions["editor"] {
  const injected =
    typeof window !== "undefined"
      ? (window as unknown as { __RENDERWISE__?: { root?: string; endpoint?: string } })
          .__RENDERWISE__
      : undefined;
  if (!injected) return editor;
  return {
    ...editor,
    root: editor?.root ?? injected.root,
    endpoint: editor?.endpoint ?? injected.endpoint,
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
    editor: resolveEditor(opts.editor),
    controls,
  });
  const api: RenderWisePageApi = {
    report: (label) => {
      const summaries = summarize(store.snapshot());
      return buildReport(summaries, detectIssues(summaries), { label });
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
