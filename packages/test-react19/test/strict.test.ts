/* eslint-disable @typescript-eslint/no-explicit-any */
// The hook MUST be installed before react-dom is evaluated, so react-dom is loaded lazily below.
import "../../react/src/init";
import { runStrictSuite } from "../../react/test/strict";

runStrictSuite("React 19", async () => {
  const React = await import("react");
  const dom = await import("react-dom/client");
  const server = await import("react-dom/server");
  return {
    React,
    act: (fn) => (React as any).act(fn),
    createRoot: (el) => dom.createRoot(el),
    hydrateRoot: (el, n) => dom.hydrateRoot(el, n as any),
    renderToString: (n) => server.renderToString(n as any),
  };
});
