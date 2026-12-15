// Runs in the browser before the app. The init import MUST come first (it installs the hook before react-dom).
import "renderwise/init";
import { startRenderWise } from "renderwise";

startRenderWise({
  privacy: "values",
  // Only the public Vercel demo sets this (Next.js always builds production code there).
  force: process.env.RENDERWISE_FORCE === "1",
  // No editor option: withRenderWise() in next.config.mjs makes the "Used at" links open your editor.
});
