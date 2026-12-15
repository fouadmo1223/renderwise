import type { Issue } from "./issues";
import type { ComponentSummary } from "./summary";
import type { Timeline } from "./timeline";

/**
 * "Wasted" = re-renders that very likely changed nothing for this component:
 * (a) only its parent re-rendered, or (b) a prop got a new reference but identical content.
 * Max over props avoids double counting when several props change in one render.
 */
export function wastedRenders(s: ComponentSummary): number {
  const same = s.props.reduce((m, p) => Math.max(m, p.sameContent), 0);
  return Math.min(s.updates, s.parentOnlyUpdates + same);
}

export interface ReportComponent {
  name: string;
  isMemo: boolean;
  renders: number;
  updates: number;
  wasted: number;
  totalMs: number;
  maxMs: number;
  avgMs: number;
  /** cause kind -> count */
  causes: Record<string, number>;
}
export interface ReportIssue {
  id: string;
  rule: Issue["rule"]; // a built-in rule name, or the id of a custom rule
  severity: Issue["severity"];
  confidence: Issue["confidence"];
  component: string;
  title: string;
  /** Plain-language guidance, same text as the panel. Absent in reports saved before 1.4.0. */
  why?: string;
  impact?: string;
  fix?: string;
  whenNotToFix?: string;
  verify?: string;
}
/** A shareable, privacy-safe snapshot. Contains no prop values and no file paths. */
export interface Report {
  format: "renderwise-report";
  version: 1;
  createdAt: string;
  label?: string;
  totals: {
    renders: number;
    updates: number;
    wasted: number;
    totalMs: number;
    maxMs: number;
    components: number;
    issues: number;
  };
  components: ReportComponent[];
  issues: ReportIssue[];
  /** Renders over time. Absent in reports saved before 1.7.0 and when nothing was recorded. */
  timeline?: Timeline;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function buildReport(
  summaries: readonly ComponentSummary[],
  issues: readonly Issue[],
  opts: { label?: string; now?: Date; timeline?: Timeline | null } = {},
): Report {
  const components = summaries
    .map<ReportComponent>((s) => ({
      name: s.name,
      isMemo: s.isMemo,
      renders: s.renders,
      updates: s.updates,
      wasted: wastedRenders(s),
      totalMs: round(s.totalMs),
      maxMs: round(s.maxMs),
      avgMs: round(s.avgMs),
      causes: { ...s.causeCounts },
    }))
    .sort((a, b) => b.renders - a.renders || a.name.localeCompare(b.name));
  return {
    format: "renderwise-report",
    version: 1,
    createdAt: (opts.now ?? new Date()).toISOString(),
    ...(opts.label ? { label: opts.label } : {}),
    totals: {
      renders: components.reduce((a, c) => a + c.renders, 0),
      updates: components.reduce((a, c) => a + c.updates, 0),
      wasted: components.reduce((a, c) => a + c.wasted, 0),
      totalMs: round(components.reduce((a, c) => a + c.totalMs, 0)),
      maxMs: round(components.reduce((m, c) => Math.max(m, c.maxMs), 0)),
      components: components.length,
      issues: issues.length,
    },
    components,
    ...(opts.timeline ? { timeline: opts.timeline } : {}),
    issues: issues.map((i) => ({
      id: i.id,
      rule: i.rule,
      severity: i.severity,
      confidence: i.confidence,
      component: i.component,
      title: i.title,
      why: i.why,
      impact: i.impact,
      fix: i.fix,
      whenNotToFix: i.whenNotToFix,
      verify: i.verify,
    })),
  };
}

export type Change = "better" | "worse" | "same" | "new" | "gone";
export interface ComponentChange {
  name: string;
  change: Change;
  /** share of updates that were wasted, 0..100, before and after (null = no updates) */
  wastedPctBefore: number | null;
  wastedPctAfter: number | null;
  rendersBefore: number;
  rendersAfter: number;
  avgMsBefore: number;
  avgMsAfter: number;
}
export interface Comparison {
  fixed: ReportIssue[];
  introduced: ReportIssue[];
  remaining: ReportIssue[];
  components: ComponentChange[];
  /** Raw counts depend on how long you recorded, so a verdict only uses rates and issues. */
  verdict: "better" | "worse" | "mixed" | "same";
}

const pct = (c: { wasted: number; updates: number }) =>
  c.updates ? Math.round((c.wasted / c.updates) * 100) : null;

/** Compare a baseline with a newer report. Uses rates (wasted %, avg ms) and issues, not raw counts. */
export function compareReports(base: Report, now: Report): Comparison {
  const baseIssues = new Map(base.issues.map((i) => [i.id, i]));
  const nowIssues = new Map(now.issues.map((i) => [i.id, i]));
  const fixed = base.issues.filter((i) => !nowIssues.has(i.id));
  const introduced = now.issues.filter((i) => !baseIssues.has(i.id));
  const remaining = now.issues.filter((i) => baseIssues.has(i.id));

  const key = (c: ReportComponent) => `${c.name}|${c.isMemo ? "memo" : ""}`;
  const before = new Map(base.components.map((c) => [key(c), c]));
  const after = new Map(now.components.map((c) => [key(c), c]));
  const names = new Set([...before.keys(), ...after.keys()]);
  const components: ComponentChange[] = [];
  for (const k of names) {
    const b = before.get(k);
    const a = after.get(k);
    const name = (a ?? b)!.name;
    let change: Change = "same";
    if (!b) change = "new";
    else if (!a) change = "gone";
    else {
      const pb = pct(b);
      const pa = pct(a);
      const dPct = pb !== null && pa !== null ? pa - pb : 0;
      const dMs = a.avgMs - b.avgMs;
      const slower = dMs >= 2 && a.avgMs >= b.avgMs * 1.25;
      const faster = dMs <= -2 && a.avgMs <= b.avgMs * 0.8;
      if (dPct >= 15 || (slower && dPct > -15)) change = "worse";
      else if (dPct <= -15 || (faster && dPct < 15)) change = "better";
      else if (introduced.some((i) => i.component === name)) change = "worse";
      else if (fixed.some((i) => i.component === name)) change = "better";
    }
    components.push({
      name,
      change,
      wastedPctBefore: b ? pct(b) : null,
      wastedPctAfter: a ? pct(a) : null,
      rendersBefore: b?.renders ?? 0,
      rendersAfter: a?.renders ?? 0,
      avgMsBefore: b?.avgMs ?? 0,
      avgMsAfter: a?.avgMs ?? 0,
    });
  }
  const rank: Record<Change, number> = { worse: 0, better: 1, new: 2, gone: 3, same: 4 };
  components.sort(
    (x, y) => rank[x.change] - rank[y.change] || x.name.localeCompare(y.name),
  );

  const worse = introduced.length > 0 || components.some((c) => c.change === "worse");
  const better = fixed.length > 0 || components.some((c) => c.change === "better");
  const verdict =
    worse && better ? "mixed" : worse ? "worse" : better ? "better" : "same";
  return { fixed, introduced, remaining, components, verdict };
}

/** True when the value looks like a Report made by this library (used before loading a saved one). */
export function isReport(x: unknown): x is Report {
  const r = x as Report | null;
  return (
    !!r &&
    r.format === "renderwise-report" &&
    r.version === 1 &&
    Array.isArray(r.components) &&
    Array.isArray(r.issues)
  );
}
