/**
 * Next.js config wrapper: lets the panel's "Used at" links open your editor, in `next dev` only.
 * It hands the panel your project folder and tells it to use Next's own `/__nextjs_launch-editor`.
 *
 *   // next.config.mjs
 *   import { withRenderWise } from "renderwise/next";
 *   export default withRenderWise({ ...your config });
 */
// Minimal shapes, so this package does not depend on next's types.
type NextConfigObject = { env?: Record<string, string>; [key: string]: unknown };
type NextConfigFn = (
  phase: string,
  ctx: unknown,
) => NextConfigObject | Promise<NextConfigObject>;

const DEV_PHASE = "phase-development-server";
const BUILD_PHASE = "phase-production-build";

export function withRenderWise(
  config: NextConfigObject | NextConfigFn = {},
  options: {
    root?: string;
    /**
     * Also work in `next build`: turns on React's production profiling build, so you can measure a
     * production-like app. Real render times; no source locations, and values cannot be changed.
     * Do not ship this build to users.
     */
    profiling?: boolean;
  } = {},
): NextConfigFn {
  return async (phase, ctx) => {
    const resolved = typeof config === "function" ? await config(phase, ctx) : config;
    if (phase === BUILD_PHASE && options.profiling) {
      const experimental = (resolved.experimental ?? {}) as Record<string, unknown>;
      return {
        ...resolved,
        env: { ...resolved.env, NEXT_PUBLIC_RENDERWISE_PROFILING: "1" },
        experimental: { ...experimental, reactProductionProfiling: true },
      } as NextConfigObject;
    }
    if (phase !== DEV_PHASE) return resolved;
    return {
      ...resolved,
      env: {
        ...resolved.env,
        NEXT_PUBLIC_RENDERWISE_ROOT: options.root ?? process.cwd(),
        NEXT_PUBLIC_RENDERWISE_SERVER: "next",
      },
    };
  };
}

export default withRenderWise;
