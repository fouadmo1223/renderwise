/**
 * Vite plugin: tells the panel where your project lives and how to open a file,
 * so "Used at src/App.tsx:12:5" opens your editor with one click. Dev server only.
 *
 * It adds no server code of its own: Vite already serves `/__open-in-editor`
 * (it uses launch-editor, which finds the editor that is running).
 */
export interface RenderWiseViteOptions {
  /** Absolute project folder. Default: the folder Vite runs in (its `root`). */
  root?: string;
  /** Dev-server URL that opens a file. Default: Vite's own `/__open-in-editor`. */
  endpoint?: string;
  /**
   * Also work in `vite build`: use React's profiling build and keep component names, so you can measure
   * a production-like app. You get real render times; there are no source locations, and values cannot
   * be changed. Do not ship this build to users.
   */
  profiling?: boolean;
}

// Minimal shapes, so this package does not depend on vite's types.
interface ResolvedConfigLike {
  root: string;
  command: string;
}
interface TagDescriptor {
  tag: string;
  children: string;
  injectTo: "head-prepend";
}

export interface RenderWiseVitePlugin {
  name: string;
  apply(config: unknown, env: { command: string }): boolean;
  config(config: unknown, env: { command: string }): Record<string, unknown> | undefined;
  configResolved(config: ResolvedConfigLike): void;
  transformIndexHtml(): TagDescriptor[];
}

export default function renderwise(
  options: RenderWiseViteOptions = {},
): RenderWiseVitePlugin {
  let root = options.root ?? "";
  let building = false;
  return {
    name: "renderwise",
    // Dev server always. The build only when you ask for a profiling build.
    apply: (_config, env) =>
      env.command === "serve" || (env.command === "build" && options.profiling === true),
    config(_config, env) {
      if (env.command !== "build" || options.profiling !== true) return undefined;
      return {
        resolve: {
          alias: [{ find: /^react-dom\/client$/, replacement: "react-dom/profiling" }],
        },
        // The profiling build is minified; keep function names so the panel can show them.
        esbuild: { keepNames: true },
        build: { rollupOptions: { output: { keepNames: true } } },
      };
    },
    configResolved(config) {
      building = config.command === "build";
      if (!options.root) root = config.root;
    },
    transformIndexHtml() {
      if (building)
        return [
          {
            tag: "script",
            children: "window.__RENDERWISE_PROFILING__=true;",
            injectTo: "head-prepend",
          },
        ];
      const data = { root, endpoint: options.endpoint ?? "/__open-in-editor" };
      // "<" is escaped so a path can never close the script tag.
      const json = JSON.stringify(data).replace(/</g, "\\u003c");
      return [
        {
          tag: "script",
          children: `window.__RENDERWISE__=${json};`,
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

export { renderwise };
