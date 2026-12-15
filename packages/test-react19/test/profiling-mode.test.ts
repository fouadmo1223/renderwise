/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, expect, it } from "vitest";
import { installHook, isProfilingMode } from "../../react/src/hook";

const g = globalThis as any;
afterEach(() => {
  delete g.__RENDERWISE_PROFILING__;
  delete g.__REACT_DEVTOOLS_GLOBAL_HOOK__;
});

it("profiling flag: off by default, on when the page sets it", () => {
  expect(isProfilingMode()).toBe(false);
  g.__RENDERWISE_PROFILING__ = true;
  expect(isProfilingMode()).toBe(true);
});

it("a production build installs the hook only in profiling mode", () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    delete g.__REACT_DEVTOOLS_GLOBAL_HOOK__;
    expect(installHook()).toBeNull(); // plain production: does nothing
    g.__RENDERWISE_PROFILING__ = true;
    expect(installHook()).not.toBeNull(); // profiling build: installs
  } finally {
    process.env.NODE_ENV = prev;
  }
});
