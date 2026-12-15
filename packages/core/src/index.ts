export * from "./types";
export { redact, kindOf, typeLabel, isSensitiveKey, type RedactOptions } from "./redact";
export { diffProps, boundedDeepEqual, type CompareLimits } from "./compare";
export { RingBuffer } from "./ring-buffer";
export { EventStore, type StoreOptions, type StoreListener } from "./store";
export { classifyCauses, type RenderObservation } from "./causes";
export { summarize, type ComponentSummary, type PropStat } from "./summary";
export {
  detectIssues,
  DEFAULT_THRESHOLDS,
  ISSUE_RULES,
  type Issue,
  type BuiltinRule,
  type IssueThresholds,
  type Severity,
} from "./issues";
export * from "./locate";
export {
  wastedRenders,
  buildReport,
  compareReports,
  isReport,
  type Report,
  type ReportComponent,
  type ReportIssue,
  type Comparison,
  type ComponentChange,
  type Change,
} from "./report";
export { buildTimeline, bucketOf, type Timeline } from "./timeline";
export {
  buildCommits,
  layoutFlame,
  type Commit,
  type FlameNode,
  type FlameBlock,
} from "./flame";
export { renderHtmlReport } from "./html";
export {
  defineRule,
  runCustomRules,
  ruleProblem,
  type CustomRule,
  type CustomFinding,
} from "./custom-rules";

export * from "./inspect";
