import { diffProps, type CompareLimits } from "./compare";
import type { RedactOptions } from "./redact";
import type { RenderCause } from "./types";

/** Plain facts read from the renderer for one component commit. No React types here. */
export interface RenderObservation {
  phase: "mount" | "update";
  propsPrev?: Record<string, unknown> | null;
  propsNext?: Record<string, unknown> | null;
  /** The props object itself is a new reference (a parent produced a new element). */
  propsObjectChanged: boolean;
  /** Hook indexes whose state changed; null = not observable (e.g. class component). */
  stateChangedHooks: number[] | null;
  /** null = not observable. */
  contextChanged: boolean | null;
}

/**
 * Explain an update. Rules:
 *  - "confirmed" only when we observed the change directly (state value, context value, prop reference).
 *  - "parent" is "probable": a new props object implies a parent rendered, but we did not see the parent's cause.
 *  - If nothing explains the render, the answer is "unknown", never a guess.
 */
export function classifyCauses(
  obs: RenderObservation,
  opts: RedactOptions & { limits?: CompareLimits } = {},
): RenderCause[] {
  if (obs.phase === "mount") return [];
  const causes: RenderCause[] = [];

  if (obs.stateChangedHooks && obs.stateChangedHooks.length > 0) {
    causes.push({
      kind: "state",
      confidence: "confirmed",
      hookIndexes: obs.stateChangedHooks,
    });
  }
  if (obs.contextChanged === true) {
    causes.push({ kind: "context", confidence: "confirmed" });
  }
  if (obs.propsObjectChanged) {
    causes.push({ kind: "parent", confidence: "probable" });
    const propChanges = diffProps(obs.propsPrev, obs.propsNext, opts);
    if (propChanges.length > 0) {
      causes.push({ kind: "props", confidence: "confirmed", propChanges });
    }
  }
  if (causes.length === 0) causes.push({ kind: "unknown", confidence: "unknown" });
  return causes;
}
