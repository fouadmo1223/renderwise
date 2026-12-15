// Runs in the browser before the app. The init import MUST come first (it installs the hook before react-dom).
import "renderwise/init";
import { startRenderWise } from "renderwise";

startRenderWise({
  privacy: "values",
  // Only hosted demos and the jsdom probe set this (Next.js always builds production code there).
  force: process.env.RENDERWISE_FORCE === "1",
  editor: { name: "vscode", root: process.env.RENDERWISE_ROOT || undefined },
});
