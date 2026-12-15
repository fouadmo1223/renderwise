/* global process */
import { withRenderWise } from "renderwise/next";

// RENDERWISE_HOSTED=1 is set only for the public Vercel demo. RenderWise is a dev tool and turns itself
// off in production builds, so the hosted demo ships React's DEVELOPMENT build and unminified code.
const hosted = process.env.RENDERWISE_HOSTED === "1";

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  transpilePackages: ["@renderwise/docs-ui"], // the shared Docs tab ships as TypeScript source
  env: { RENDERWISE_FORCE: hosted ? "1" : "" },
  webpack(config, { isServer, dev }) {
    if (!hosted || dev || isServer) return config;
    config.optimization.minimize = false; // keep real component names
    for (const p of config.plugins) {
      if (
        p?.constructor?.name === "DefinePlugin" &&
        p.definitions &&
        "process.env.NODE_ENV" in p.definitions
      ) {
        p.definitions["process.env.NODE_ENV"] = JSON.stringify("development");
      }
    }
    return config;
  },
};

// In `next dev` this lets the "Used at" links open your editor (nothing changes in builds).
export default withRenderWise(config);
