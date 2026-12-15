/* eslint-disable @typescript-eslint/no-explicit-any */
// Uses the BUILT package: renderwise/vite is a separate entry.
import { expect, it } from "vitest";
import renderwise from "renderwise/vite";

it("injects the project root and Vite's open endpoint into the page", () => {
  const plugin = renderwise();
  expect(plugin.apply({}, { command: "serve" })).toBe(true);
  expect(plugin.apply({}, { command: "build" })).toBe(false); // dev only unless you ask for profiling
  plugin.configResolved({ root: "E:/my proj/app", command: "serve" });
  const [tag] = plugin.transformIndexHtml();
  expect(tag.tag).toBe("script");
  expect(tag.injectTo).toBe("head-prepend");
  const w: Record<string, unknown> = {};
  new Function("window", tag.children)(w);
  expect(w.__RENDERWISE__).toEqual({
    root: "E:/my proj/app",
    endpoint: "/__open-in-editor",
  });
});

it("options win over what Vite reports, and the script cannot be closed by a path", () => {
  const plugin = renderwise({ root: "/x</script><b>", endpoint: "/open" });
  plugin.configResolved({ root: "/ignored", command: "serve" });
  const [tag] = plugin.transformIndexHtml();
  expect(tag.children).not.toContain("</script>");
  const w: Record<string, unknown> = {};
  new Function("window", tag.children)(w);
  expect(w.__RENDERWISE__).toEqual({ root: "/x</script><b>", endpoint: "/open" });
});

it("profiling: also runs in vite build, swaps in React's profiling build and flags the page", () => {
  const plugin = renderwise({ profiling: true });
  expect(plugin.apply({}, { command: "build" })).toBe(true);
  const cfg = plugin.config({}, { command: "build" }) as any;
  const alias = cfg.resolve.alias[0];
  expect("react-dom/client".replace(alias.find, alias.replacement)).toBe(
    "react-dom/profiling",
  );
  expect("react-dom".replace(alias.find, alias.replacement)).toBe("react-dom"); // only the client entry
  expect(cfg.esbuild.keepNames).toBe(true);
  plugin.configResolved({ root: "/p", command: "build" });
  const [tag] = plugin.transformIndexHtml();
  const w: Record<string, unknown> = {};
  new Function("window", tag.children)(w);
  expect(w.__RENDERWISE_PROFILING__).toBe(true);
  expect(w.__RENDERWISE__).toBeUndefined(); // no dev server, so no open-in-editor address
});

it("profiling off: the plugin changes nothing about a build", () => {
  const plugin = renderwise();
  expect(plugin.config({}, { command: "build" })).toBeUndefined();
  expect(plugin.config({}, { command: "serve" })).toBeUndefined();
});
