import type { ComponentSummary } from "./summary";
import type { Confidence } from "./types";
import { runCustomRules, type CustomRule } from "./custom-rules";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type BuiltinRule =
  | "unstable-prop"
  | "unstable-callback"
  | "parent-driven-render"
  | "frequent-renders"
  | "slow-render";

export interface Issue {
  id: string;
  /** A built-in rule name, or the id of a custom rule. */
  rule: BuiltinRule | (string & {});
  severity: Severity;
  confidence: Confidence;
  component: string;
  title: string;
  what: string;
  why: string;
  impact: string;
  fix: string;
  whenNotToFix: string;
  verify: string;
  evidence: string[];
  docs: { label: string; url: string }[];
}

export interface IssueThresholds {
  frequentUpdates: number;
  veryFrequentUpdates: number;
  slowMs: number;
  minRepeats: number;
}
export const DEFAULT_THRESHOLDS: IssueThresholds = {
  frequentUpdates: 20,
  veryFrequentUpdates: 60,
  slowMs: 16,
  minRepeats: 3,
};

/**
 * One entry per rule. Typed as Record<rule, ...>, so adding a rule to the Issue type without
 * documenting it here is a compile error. The README rules table is generated from this.
 */
export const ISSUE_RULES: Record<
  BuiltinRule,
  { severity: string; confidence: Confidence; firesWhen: (t: IssueThresholds) => string }
> = {
  "unstable-prop": {
    severity: "high",
    confidence: "confirmed",
    firesWhen: (t) =>
      `a memo component re-rendered at least ${t.minRepeats} times because an object/array prop got a new reference with identical content`,
  },
  "unstable-callback": {
    severity: "medium",
    confidence: "probable",
    firesWhen: (t) =>
      `a memo component's function prop changed reference at least ${t.minRepeats} times`,
  },
  "parent-driven-render": {
    severity: "low / medium",
    confidence: "probable",
    firesWhen: (t) =>
      `a non-memo component re-rendered at least ${t.minRepeats} times only because its parent rendered (medium when it averages 1 ms or more)`,
  },
  "frequent-renders": {
    severity: "medium / high",
    confidence: "confirmed",
    firesWhen: (t) =>
      `a component updated ${t.frequentUpdates} or more times (high at ${t.veryFrequentUpdates}+)`,
  },
  "slow-render": {
    severity: "medium / high",
    confidence: "confirmed",
    firesWhen: (t) =>
      `its slowest render took ${t.slowMs} ms or more (high at ${t.slowMs * 3} ms+)`,
  },
};

const DOC = {
  memo: { label: "React: memo", url: "https://react.dev/reference/react/memo" },
  useMemo: { label: "React: useMemo", url: "https://react.dev/reference/react/useMemo" },
  useCallback: {
    label: "React: useCallback",
    url: "https://react.dev/reference/react/useCallback",
  },
  render: {
    label: "React: Render and commit",
    url: "https://react.dev/learn/render-and-commit",
  },
  compiler: { label: "React Compiler", url: "https://react.dev/learn/react-compiler" },
};

/**
 * Rules only fire on observed evidence and say how sure we are.
 * Memoization is never recommended blindly: each fix says when NOT to apply it.
 */
export function detectIssues(
  summaries: readonly ComponentSummary[],
  t: IssueThresholds = DEFAULT_THRESHOLDS,
  custom?: { rules: readonly CustomRule[]; onError?: (message: string) => void },
): Issue[] {
  const out: Issue[] = [];
  const compilerNote = (s: ComponentSummary) =>
    s.compilerOptimized
      ? " This component appears to be optimized by React Compiler, so manual memoization is probably unnecessary."
      : "";

  for (const s of summaries) {
    // 1) Memoized component re-rendered because a prop is a new reference with equal content.
    if (s.isMemo) {
      for (const p of s.props) {
        if (p.kind !== "object" && p.kind !== "array") continue;
        if (p.sameContent >= t.minRepeats) {
          out.push({
            id: `unstable-prop:${s.name}:${p.name}`,
            rule: "unstable-prop",
            severity: "high",
            confidence: "confirmed",
            component: s.name,
            title: `${s.name} re-renders because "${p.name}" is recreated with the same content`,
            what: `${s.name} is wrapped in memo, but it re-rendered ${p.timesChanged} times because the ${p.kind} prop "${p.name}" got a new reference. In ${p.sameContent} of those, the content was identical.`,
            why: `The parent creates a new ${p.kind} each time it renders (for example an inline { ... } or [ ... ]). memo compares props by reference, so a new reference always counts as a change.`,
            impact: `memo cannot skip these renders, so its work is repeated for no visible change. Cost grows with ${s.instances} instance(s) and the size of the subtree.`,
            fix: `Create the value once: move a constant outside the component, or wrap a value that depends on props/state in useMemo in the parent.`,
            whenNotToFix:
              `If ${s.name} is cheap to render and has few children, the extra memoization is not worth the complexity.` +
              compilerNote(s),
            verify: `Record again after the change: ${s.name} should stop re-rendering when only the parent's unrelated state changes.`,
            evidence: [
              `${p.timesChanged} changes`,
              `${p.sameContent} with identical content`,
              `${s.instances} instance(s)`,
            ],
            docs: [DOC.useMemo, DOC.memo],
          });
        }
      }
      for (const p of s.props) {
        if (p.kind !== "function" || p.timesChanged < t.minRepeats) continue;
        out.push({
          id: `unstable-callback:${s.name}:${p.name}`,
          rule: "unstable-callback",
          severity: "medium",
          confidence: "probable",
          component: s.name,
          title: `${s.name} re-renders because "${p.name}" is a new function each time`,
          what: `${s.name} is wrapped in memo, but the function prop "${p.name}" changed reference ${p.timesChanged} times.`,
          why: `The function is declared during the parent's render, so every render creates a new one. RenderWise cannot compare what a function does, so this is probable, not proven, to be avoidable.`,
          impact: `memo is defeated for this component while the callback keeps changing.`,
          fix: `Wrap the callback in useCallback in the parent (with correct dependencies), or move it outside the component if it uses no props or state.`,
          whenNotToFix:
            `Skip it if ${s.name} is cheap, or if the callback legitimately depends on values that change every render.` +
            compilerNote(s),
          verify: `Record again: ${s.name} should no longer update when the parent re-renders for unrelated reasons.`,
          evidence: [`${p.timesChanged} reference changes`],
          docs: [DOC.useCallback, DOC.memo],
        });
      }
    }

    // 2) Non-memo component repeatedly re-rendered by its parent with identical props.
    if (!s.isMemo && s.parentOnlyUpdates >= t.minRepeats) {
      const heavy = s.avgMs >= 1;
      out.push({
        id: `parent-driven-render:${s.name}`,
        rule: "parent-driven-render",
        severity: heavy ? "medium" : "low",
        confidence: "probable",
        component: s.name,
        title: `${s.name} re-rendered ${s.parentOnlyUpdates} times only because its parent rendered`,
        what: `${s.name} rendered ${s.parentOnlyUpdates} times with no changed props, state or context that RenderWise could observe.`,
        why: `A parent re-rendered and React re-renders its children by default. Nothing about ${s.name}'s own inputs changed.`,
        impact: heavy
          ? `Average render time is ${s.avgMs.toFixed(2)} ms, so this adds up.`
          : `Each render is cheap (${s.avgMs.toFixed(2)} ms on average), so the impact is probably small.`,
        fix: `Best first: move the changing state down into the component that uses it, or pass stable content as children. Use memo on ${s.name} only if its render is expensive.`,
        whenNotToFix:
          `Do not memoize cheap components "just in case": the comparison itself costs work.` +
          compilerNote(s),
        verify: `Record again: ${s.name}'s update count should drop while the parent's unrelated state changes.`,
        evidence: [
          `${s.parentOnlyUpdates} parent-only updates`,
          `${s.avgMs.toFixed(2)} ms average`,
        ],
        docs: [DOC.render, DOC.memo],
      });
    }

    // 3) Many updates.
    if (s.updates >= t.frequentUpdates) {
      out.push({
        id: `frequent-renders:${s.name}`,
        rule: "frequent-renders",
        severity: s.updates >= t.veryFrequentUpdates ? "high" : "medium",
        confidence: "confirmed",
        component: s.name,
        title: `${s.name} updated ${s.updates} times in this recording`,
        what: `${s.name} re-rendered ${s.updates} times across ${s.instances} instance(s).`,
        why: `The count is observed fact. The reason varies: check the cause list for this component (${
          Object.entries(s.causeCounts)
            .map(([k, v]) => `${k} x${v}`)
            .join(", ") || "no updates"
        }).`,
        impact: `Frequent renders keep the main thread busy; the cost depends on how heavy each one is (${s.avgMs.toFixed(2)} ms average).`,
        fix: `Find what changes so often (timers, scroll/mouse handlers, store subscriptions). Throttle it, batch updates, or subscribe only to the slice of state this component needs.`,
        whenNotToFix: `Some components are meant to update often (animations, live clocks). Only act if it affects responsiveness.`,
        verify: `Record the same interaction again and compare the update count.`,
        evidence: [`${s.updates} updates`, `${s.totalMs.toFixed(1)} ms total`],
        docs: [DOC.render],
      });
    }

    // 4) Slow render.
    if (s.maxMs >= t.slowMs) {
      out.push({
        id: `slow-render:${s.name}`,
        rule: "slow-render",
        severity: s.maxMs >= t.slowMs * 3 ? "high" : "medium",
        confidence: "confirmed",
        component: s.name,
        title: `${s.name} had a slow render (${s.maxMs.toFixed(1)} ms)`,
        what: `The slowest observed render of ${s.name} took ${s.maxMs.toFixed(1)} ms (average ${s.avgMs.toFixed(1)} ms over ${s.renders} renders). This time includes its children.`,
        why: `RenderWise measures how long React spent, not which line of code is slow. Common causes are heavy calculations during render, large lists, or many descendants.`,
        impact: `Renders over about ${t.slowMs} ms can drop a 60 fps frame.`,
        fix: `Use the browser Performance profiler to find the hot function. Then consider moving the calculation out of render, memoizing it with useMemo, virtualizing long lists, or splitting the component.`,
        whenNotToFix:
          `Development builds are slower than production, so confirm it also matters in a production build before investing.` +
          compilerNote(s),
        verify: `Compare the maximum and average duration in a new recording.`,
        evidence: [
          `max ${s.maxMs.toFixed(1)} ms`,
          `avg ${s.avgMs.toFixed(1)} ms`,
          `${s.renders} renders`,
        ],
        docs: [DOC.useMemo, DOC.render],
      });
    }
  }
  if (custom?.rules.length)
    out.push(...runCustomRules(summaries, custom.rules, custom.onError));
  const rank: Record<Severity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    info: 4,
  };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
