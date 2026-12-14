import type { RenderEvent } from "./types";

export interface PropStat {
  name: string;
  timesChanged: number;
  /** changes where the new value was deep-equal to the old one */
  sameContent: number;
  /** changes where content could not be compared (functions, size limits) */
  unknownContent: number;
  kind: string;
}

export interface ComponentSummary {
  key: string;
  name: string;
  isMemo: boolean;
  compilerOptimized: boolean;
  instances: number;
  renders: number;
  mounts: number;
  updates: number;
  unmounts: number;
  totalMs: number;
  maxMs: number;
  avgMs: number;
  lastTs: number;
  /** updates whose only observed cause was "parent re-rendered" with no changed prop */
  parentOnlyUpdates: number;
  causeCounts: Record<string, number>;
  props: PropStat[];
}

/** Group events by component name (+memo flag). Pure; safe to call on every UI frame. */
export function summarize(events: readonly RenderEvent[]): ComponentSummary[] {
  const map = new Map<
    string,
    ComponentSummary & { ids: Set<string>; propMap: Map<string, PropStat> }
  >();
  for (const e of events) {
    const key = `${e.component.name}|${e.component.isMemo ? "memo" : ""}`;
    let s = map.get(key);
    if (!s) {
      s = {
        key,
        name: e.component.name,
        isMemo: e.component.isMemo,
        compilerOptimized: false,
        instances: 0,
        renders: 0,
        mounts: 0,
        updates: 0,
        unmounts: 0,
        totalMs: 0,
        maxMs: 0,
        avgMs: 0,
        lastTs: 0,
        parentOnlyUpdates: 0,
        causeCounts: {},
        props: [],
        ids: new Set(),
        propMap: new Map(),
      };
      map.set(key, s);
    }
    s.ids.add(e.component.id);
    s.lastTs = Math.max(s.lastTs, e.ts);
    if (e.component.compilerOptimized) s.compilerOptimized = true;
    if (e.phase === "unmount") {
      s.unmounts++;
      continue;
    }
    s.renders++;
    if (e.phase === "mount") s.mounts++;
    else s.updates++;
    const ms = e.duration.actual ?? 0;
    s.totalMs += ms;
    s.maxMs = Math.max(s.maxMs, ms);
    if (e.phase === "update") {
      const kinds = e.causes.map((c) => c.kind);
      const label = kinds.join("+") || "unknown";
      s.causeCounts[label] = (s.causeCounts[label] ?? 0) + 1;
      if (kinds.length === 1 && kinds[0] === "parent") s.parentOnlyUpdates++;
      for (const c of e.causes) {
        for (const p of c.propChanges ?? []) {
          let ps = s.propMap.get(p.name);
          if (!ps) {
            ps = {
              name: p.name,
              timesChanged: 0,
              sameContent: 0,
              unknownContent: 0,
              kind: p.kind,
            };
            s.propMap.set(p.name, ps);
          }
          ps.timesChanged++;
          if (p.contentChanged === false) ps.sameContent++;
          else if (p.contentChanged === null) ps.unknownContent++;
        }
      }
    }
  }
  return [...map.values()].map((s) => {
    const { ids, propMap, ...rest } = s;
    return {
      ...rest,
      instances: ids.size,
      avgMs: s.renders ? s.totalMs / s.renders : 0,
      props: [...propMap.values()],
    };
  });
}
