// Side-effect entry: import this BEFORE react-dom (top of main.tsx, or instrumentation-client.ts in Next.js).
import { installHook } from "./hook";
installHook();
