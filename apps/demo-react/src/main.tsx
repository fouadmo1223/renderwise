// 1) The hook must exist BEFORE react-dom is evaluated. Keep this import first.
import "@renderwise/react/init";
import { startRenderWise } from "@renderwise/panel";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";

declare const __PROJECT_ROOT__: string; // injected by vite.config.ts

// 2) Start tracking + the floating panel (dev only; does nothing in production builds).
//    privacy: "values" shows before → after prop values in the panel (default is "shape": types only).
startRenderWise({
  position: "bottom-right",
  theme: "dark",
  privacy: "values",
  // "Used at src/App.tsx:110" links open this editor at that line.
  editor: __PROJECT_ROOT__ ? { name: "vscode", root: __PROJECT_ROOT__ } : undefined,
});

createRoot(document.getElementById("root")!).render(<App />);
