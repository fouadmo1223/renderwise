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
  apply: "serve";
  configResolved(config: ResolvedConfigLike): void;
  transformIndexHtml(): TagDescriptor[];
}

export default function renderwise(
  options: RenderWiseViteOptions = {},
): RenderWiseVitePlugin {
  let root = options.root ?? "";
  return {
    name: "renderwise",
    apply: "serve",
    configResolved(config) {
      if (!options.root) root = config.root;
    },
    transformIndexHtml() {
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
