import { RingBuffer } from "./ring-buffer";
import type { RenderEvent } from "./types";

export interface StoreOptions {
  maxEvents?: number;
  /** Controls when listeners run; default batches into one microtask. Injectable for tests. */
  schedule?: (fn: () => void) => void;
}

export type StoreListener = (events: readonly RenderEvent[]) => void;

/**
 * Collects events and notifies listeners in batches, so the UI re-renders once
 * per batch instead of once per event. Has no dependency on React.
 */
export class EventStore {
  private buffer: RingBuffer<RenderEvent>;
  private listeners = new Set<StoreListener>();
  private pending: RenderEvent[] = [];
  private scheduled = false;
  private paused = false;
  private schedule: (fn: () => void) => void;

  constructor(opts: StoreOptions = {}) {
    this.buffer = new RingBuffer(opts.maxEvents ?? 5000);
    this.schedule = opts.schedule ?? ((fn) => queueMicrotask(fn));
  }

  get isPaused(): boolean {
    return this.paused;
  }
  get dropped(): number {
    return this.buffer.dropped;
  }
  get size(): number {
    return this.buffer.size;
  }

  add(events: readonly RenderEvent[]): void {
    if (this.paused || events.length === 0) return;
    for (const e of events) {
      this.buffer.push(e);
      this.pending.push(e);
    }
    if (!this.scheduled) {
      this.scheduled = true;
      this.schedule(() => this.flush());
    }
  }

  private flush(): void {
    this.scheduled = false;
    const batch = this.pending;
    this.pending = [];
    if (batch.length === 0) return;
    for (const l of [...this.listeners]) {
      try {
        l(batch);
      } catch {
        /* a failing listener must never break the host app or other listeners */
      }
    }
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): RenderEvent[] {
    return this.buffer.toArray();
  }
  pause(): void {
    this.paused = true;
  }
  resume(): void {
    this.paused = false;
  }
  clear(): void {
    this.buffer.clear();
    this.pending = [];
  }
  dispose(): void {
    this.listeners.clear();
    this.clear();
  }
}
