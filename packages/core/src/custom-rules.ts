import type { Issue, Severity } from "./issues";
import { ISSUE_RULES } from "./issues";
import type { ComponentSummary } from "./summary";
import type { Confidence } from "./types";

/** What a custom rule reports for one component. */
export interface CustomFinding {
  /** One line, shown in the issue list. */
  title: string;
  /** What happened, in plain words. */
  what: string;
  /** How to fix it. */
  fix: string;
  /** When fixing is NOT worth it. Required: RenderWise never gives a fix without it. */
  whenNotToFix: string;
  why?: string;
  impact?: string;
  /** How to check the fix worked. */
  verify?: string;
  /** Default: "medium". */
  severity?: Severity;
  /** Default: "probable". Use "confirmed" only for what the data proves. */
  confidence?: Confidence;
  /** Short facts that led to the finding, for example "42 updates". */
  evidence?: string[];
  docs?: { label: string; url: string }[];
  /** Tells apart several findings of one rule on one component. */
  key?: string;
}

/**
 * Your own check. `check` runs for every tracked component and returns a finding, a list of
 * findings, or nothing. It gets recorded names and counts only (no prop values) and must not
 * change what it is given.
 */
export interface CustomRule {
  /** Lower-case letters, digits and dashes, for example "too-many-updates". */
  id: string;
  check(
    summary: ComponentSummary,
  ): CustomFinding | CustomFinding[] | null | undefined | false;
}

const ID = /^[a-z][a-z0-9-]*$/;
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** Why a rule cannot be used, or null when it is fine. */
export function ruleProblem(rule: unknown): string | null {
  const r = rule as Partial<CustomRule> | null;
  if (!r || typeof r !== "object")
    return "a rule must be an object with an id and a check function";
  if (typeof r.id !== "string" || !ID.test(r.id))
    return `rule id ${JSON.stringify(r.id)} must be lower-case letters, digits and dashes, starting with a letter`;
  if (r.id in ISSUE_RULES) return `rule id "${r.id}" is already used by a built-in rule`;
  if (typeof r.check !== "function") return `rule "${r.id}" needs a check function`;
  return null;
}

/** Identity helper that gives you types and throws early on a broken rule. */
export function defineRule(rule: CustomRule): CustomRule {
  const problem = ruleProblem(rule);
  if (problem) throw new Error(`[RenderWise] ${problem}`);
  return rule;
}

/**
 * Runs custom rules over the summaries. A rule that throws, or a finding that is missing a
 * required text, is skipped and reported through `onError`: it never breaks the panel.
 */
export function runCustomRules(
  summaries: readonly ComponentSummary[],
  rules: readonly CustomRule[],
  onError?: (message: string) => void,
): Issue[] {
  const out: Issue[] = [];
  const seen = new Set<string>();
  for (const rule of rules) {
    const problem = ruleProblem(rule);
    if (problem) {
      onError?.(problem);
      continue;
    }
    for (const s of summaries) {
      let result: ReturnType<CustomRule["check"]>;
      try {
        result = rule.check(s);
      } catch (e) {
        onError?.(
          `rule "${rule.id}" threw for ${s.name}: ${e instanceof Error ? e.message : String(e)}`,
        );
        continue;
      }
      if (!result) continue;
      for (const f of Array.isArray(result) ? result : [result]) {
        if (
          !f ||
          !text(f.title) ||
          !text(f.what) ||
          !text(f.fix) ||
          !text(f.whenNotToFix)
        ) {
          onError?.(
            `rule "${rule.id}" returned a finding for ${s.name} without title, what, fix and whenNotToFix (all are required)`,
          );
          continue;
        }
        const id = `${rule.id}:${s.name}${f.key ? `:${f.key}` : ""}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({
          id,
          rule: rule.id,
          severity: f.severity ?? "medium",
          confidence: f.confidence ?? "probable",
          component: s.name,
          title: f.title,
          what: f.what,
          why: f.why ?? "",
          impact: f.impact ?? "",
          fix: f.fix,
          whenNotToFix: f.whenNotToFix,
          verify:
            f.verify ?? "Record again after the change and check the finding is gone.",
          evidence: f.evidence ?? [],
          docs: f.docs ?? [],
        });
      }
    }
  }
  return out;
}
