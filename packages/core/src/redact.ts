import type { PrivacyMode, Redacted, ValueKind } from "./types";

const DEFAULT_SENSITIVE =
  /pass(word)?|token|secret|authorization|cookie|api[-_]?key|session|credential/i;

export interface RedactOptions {
  mode?: PrivacyMode;
  sensitiveKeys?: RegExp;
  maxPreview?: number;
}

export function kindOf(value: unknown): ValueKind {
  if (value === null) return "primitive";
  const t = typeof value;
  if (t === "function") return "function";
  if (t === "object") return Array.isArray(value) ? "array" : "object";
  if (
    t === "string" ||
    t === "number" ||
    t === "boolean" ||
    t === "bigint" ||
    t === "undefined"
  )
    return "primitive";
  return "other"; // symbol
}

export function typeLabel(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return `Array(${value.length})`;
  const t = typeof value;
  if (t === "object") {
    const name = (value as object).constructor?.name;
    return name && name !== "Object" ? name : "object";
  }
  return t;
}

export function isSensitiveKey(
  key: string | undefined,
  re: RegExp = DEFAULT_SENSITIVE,
): boolean {
  return !!key && re.test(key);
}

/**
 * Convert any value to a safe description. Default mode "shape" never includes values.
 * A sensitive key is always masked, even in "values" mode.
 */
export function redact(value: unknown, key?: string, opts: RedactOptions = {}): Redacted {
  const { mode = "shape", sensitiveKeys = DEFAULT_SENSITIVE, maxPreview = 40 } = opts;
  const base: Redacted = { kind: kindOf(value), type: typeLabel(value) };
  if (isSensitiveKey(key, sensitiveKeys)) return { ...base, masked: true };
  if (mode !== "values") return base;
  if (base.kind === "primitive") {
    const s = typeof value === "string" ? JSON.stringify(value) : String(value);
    return { ...base, preview: s.length > maxPreview ? s.slice(0, maxPreview) + "…" : s };
  }
  return base; // objects/functions never previewed
}
