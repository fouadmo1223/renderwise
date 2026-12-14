/* eslint-disable @typescript-eslint/no-explicit-any */
// The hook MUST be installed before react-dom is evaluated, so react-dom is loaded lazily below.
import "../../react/src/init";
import { runSuite } from "../../react/test/suite";

runSuite("React " + "18", async () => {
  const React = await import("react");
  const dom = await import("react-dom/client");
  return {
    React,
    createRoot: (el) => dom.createRoot(el),
    act: (fn) => (React as any).act(fn),
  };
});
