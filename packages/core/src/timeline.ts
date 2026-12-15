import type { RenderEvent } from "./types";

/** Renders and render time per slice of the recording. Contains no names, values or paths. */
export interface Timeline {
  /** Time between the first and the last render, in ms. */
  spanMs: number;
  /** Length of one bucket, in ms. */
  bucketMs: number;
  /** Renders in each bucket. */
  renders: number[];
  /** Summed render time in each bucket, in ms. */
  ms: number[];
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Index of the bucket an event falls in (shared by the panel, so both agree). */
export function bucketOf(
  ts: number,
  t0: number,
  bucketMs: number,
  count: number,
): number {
  return Math.max(0, Math.min(count - 1, Math.floor((ts - t0) / bucketMs)));
}

/** Splits the recording into about `buckets` equal slices of time. Null when nothing was recorded. */
export function buildTimeline(
  events: readonly RenderEvent[],
  buckets = 48,
): Timeline | null {
  const list = events.filter((e) => e.phase !== "unmount");
  if (!list.length) return null;
  let t0 = Infinity;
  let t1 = -Infinity;
  for (const e of list) {
    if (e.ts < t0) t0 = e.ts;
    if (e.ts > t1) t1 = e.ts;
  }
  const span = t1 - t0;
  const bucketMs = Math.max(1, span / buckets);
  const count = Math.max(1, Math.min(buckets, Math.ceil(span / bucketMs) || 1));
  const renders = new Array<number>(count).fill(0);
  const ms = new Array<number>(count).fill(0);
  for (const e of list) {
    const i = bucketOf(e.ts, t0, bucketMs, count);
    renders[i]! += 1;
    ms[i]! += e.duration?.actual ?? 0;
  }
  return { spanMs: round(span), bucketMs: round(bucketMs), renders, ms: ms.map(round) };
}
