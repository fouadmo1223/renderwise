// 1) The hook must exist BEFORE react-dom is evaluated. Keep this import first.
import "@renderwise/react/init";
import { startRenderWise } from "@renderwise/panel";
import { createRoot } from "react-dom/client";
import { DemoDocsTabs } from "@renderwise/docs-ui";
import { App } from "./App";
import "./style.css";
import "@renderwise/docs-ui/docs.css";

// 2) Start tracking + the floating panel (dev only; does nothing in production builds).
//    privacy: "values" shows before → after prop values in the panel (default is "shape": types only).
startRenderWise({
  position: "bottom-right",
  theme: "dark",
  privacy: "values",
  // No editor option needed: the renderwise/vite plugin (see vite.config.ts) makes the
  // "Used at src/App.tsx:110" links open your editor at that line.
});

// The page has two tabs: Demo (this app) and Docs (guides, rules, options, custom rules).
createRoot(document.getElementById("root")!).render(
  <DemoDocsTabs framework="vite">
    <App />
  </DemoDocsTabs>,
);
