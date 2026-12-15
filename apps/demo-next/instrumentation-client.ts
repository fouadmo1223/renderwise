// Runs in the browser before the app. The init import MUST come first (it installs the hook before react-dom).
import "renderwise/init";
import { startRenderWise } from "renderwise";

startRenderWise({
  privacy: "values",
  editor: { name: "vscode", root: process.env.RENDERWISE_ROOT },
});
