export type Confidence = "confirmed" | "probable" | "unknown";
export type ValueKind = "primitive" | "object" | "array" | "function" | "other";
export type PrivacyMode = "shape" | "values";

/** A value that is safe to store/export. Never holds the original reference. */
export interface Redacted {
  kind: ValueKind;
  /** typeof-style label, e.g. "string", "Array(3)", "Map" */
  type: string;
  /** Only present when privacy mode is "values" and the key is not sensitive. */
  preview?: string;
  masked?: boolean;
}

export interface PropChange {
  name: string;
  kind: ValueKind;
  referenceChanged: boolean;
  /** null = not computed because a size/depth limit was hit */
  contentChanged: boolean | null;
  previous?: Redacted;
  current?: Redacted;
}

export type CauseKind =
  "props" | "state" | "context" | "parent" | "store" | "remount" | "unknown";

export interface RenderCause {
  kind: CauseKind;
  confidence: Confidence;
  propChanges?: PropChange[];
  /** Hook index only: runtime cannot see hook names. */
  hookIndexes?: number[];
}

export type SourceTier = "A" | "B" | "C" | "D";
export type SourcePrecision = "component" | "call-site" | "exact";

export interface SourceLocation {
  file: string;
  line?: number;
  column?: number;
  tier: SourceTier;
  precision: SourcePrecision;
  /** false = line/column are in bundler output; a source map is needed to find the original line. */
  mapped?: boolean;
}

export interface RenderEvent {
  v: 1;
  id: string;
  commitId: number;
  ts: number;
  component: {
    id: string;
    name: string;
    parentId: string | null;
    isMemo: boolean;
    compilerOptimized: boolean | null;
  };
  phase: "mount" | "update" | "unmount";
  duration: { actual: number | null; base: number | null };
  causes: RenderCause[];
  source?: SourceLocation;
  flags: { strictModeDev?: boolean; domChanged?: boolean | null };
}
