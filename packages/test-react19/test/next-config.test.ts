// Uses the BUILT package: renderwise/next is a separate entry.
import { expect, it } from "vitest";
import { withRenderWise } from "renderwise/next";

it("adds the project folder and the Next open endpoint in next dev only", async () => {
  const cfg = withRenderWise(
    { reactStrictMode: true, env: { A: "1" } },
    { root: "/proj" },
  );
  const dev = await cfg("phase-development-server", {});
  expect(dev.reactStrictMode).toBe(true);
  expect(dev.env).toEqual({
    A: "1",
    NEXT_PUBLIC_RENDERWISE_ROOT: "/proj",
    NEXT_PUBLIC_RENDERWISE_SERVER: "next",
  });
  const build = await cfg("phase-production-build", {});
  expect(build.env).toEqual({ A: "1" });
});

it("accepts a config function and keeps what it returns", async () => {
  const cfg = withRenderWise(async (phase: string) => ({ env: { PHASE: phase } }), {
    root: "/p",
  });
  const dev = await cfg("phase-development-server", {});
  expect(dev.env?.PHASE).toBe("phase-development-server");
  expect(dev.env?.NEXT_PUBLIC_RENDERWISE_ROOT).toBe("/p");
});

it("defaults the root to the current folder", async () => {
  const dev = await withRenderWise({})("phase-development-server", {});
  expect(dev.env?.NEXT_PUBLIC_RENDERWISE_ROOT).toBe(process.cwd());
});

it("profiling: in next build turns on React's production profiling build and flags the page", async () => {
  const cfg = withRenderWise(
    { experimental: { ppr: true }, env: { A: "1" } },
    { profiling: true },
  );
  const build = await cfg("phase-production-build", {});
  expect(build.env).toEqual({ A: "1", NEXT_PUBLIC_RENDERWISE_PROFILING: "1" });
  expect(build.experimental).toEqual({ ppr: true, reactProductionProfiling: true });
  const dev = await cfg("phase-development-server", {});
  expect(dev.env?.NEXT_PUBLIC_RENDERWISE_PROFILING).toBeUndefined();
  const off = await withRenderWise({}, {})("phase-production-build", {});
  expect(off.env).toBeUndefined();
});
