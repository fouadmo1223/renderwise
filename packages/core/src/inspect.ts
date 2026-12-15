import type { Redacted } from "./types";

/** One component in the live tree. Holds no values. */
export interface TreeNode {
  /** Same id the render events use, so the panel can match them. */
  id: string;
  name: string;
  isMemo: boolean;
  children: TreeNode[];
}

export interface LiveTree {
  roots: TreeNode[];
  /** true when the tree was cut because it is very large. */
  truncated: boolean;
}

/** What kind of plain value can be typed back in. Objects, arrays and functions are shown, not edited. */
export type EditableKind = "string" | "number" | "boolean";

export interface InspectedValue {
  name: string;
  value: Redacted;
  /** Set only for a plain string, number or boolean whose value is visible. */
  editable?: EditableKind;
  /** The visible value as text (only with privacy "values"). */
  text?: string;
}

export interface InspectedHook {
  /** Position in the component's hook list (0 = first hook). React does not expose hook names. */
  index: number;
  /** state = useState/useReducer (confirmed). The others are recognised by their shape: probable. */
  kind: "state" | "ref" | "memo" | "effect" | "other";
  confidence: "confirmed" | "probable";
  value?: Redacted;
  editable?: EditableKind;
  text?: string;
}

export interface Inspected {
  id: string;
  name: string;
  isMemo: boolean;
  isClass: boolean;
  props: InspectedValue[];
  hooks: InspectedHook[];
  /** Class components only. */
  classState: InspectedValue[];
  /** How many contexts this component reads. */
  contexts: number;
  /** true when this React build lets values be changed (development builds do). */
  canEdit: boolean;
  /** true when values are recorded (privacy: "values"). With "shape" only types are shown. */
  valuesVisible: boolean;
}

export type EditTarget =
  | { type: "prop"; name: string }
  | { type: "hook"; index: number }
  | { type: "classState"; name: string };

/** Reads the live component tree and, in development builds, changes plain values. */
export interface Inspector {
  tree(): LiveTree;
  inspect(id: string): Inspected | null;
  /** Returns null on success, or a short reason it did not work. */
  edit(id: string, target: EditTarget, value: string | number | boolean): string | null;
}

/** Turns what was typed into the kind of value being edited. Null when it does not fit. */
export function parseEdit(
  kind: EditableKind,
  text: string,
): string | number | boolean | null {
  if (kind === "string") return text;
  if (kind === "boolean") return text === "true" ? true : text === "false" ? false : null;
  const t = text.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
