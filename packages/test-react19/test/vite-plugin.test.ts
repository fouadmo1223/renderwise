// Uses the BUILT package: renderwise/vite is a separate entry.
import { expect, it } from "vitest";
import renderwise from "renderwise/vite";

it("injects the project root and Vite's open endpoint into the page", () => {
  const plugin = renderwise();
  expect(plugin.apply).toBe("serve");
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
