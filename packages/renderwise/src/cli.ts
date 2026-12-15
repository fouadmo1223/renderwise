import { compareReports, isReport, type Comparison, type Report } from "@renderwise/core";

export const USAGE = `renderwise compare <baseline.json> <current.json> [options]

Compares two reports saved from the panel (Export / Save baseline) and exits 1
when things got worse, so a CI job can fail the build.

Options:
  --fail-on <worse|mixed|never>  When to exit with code 1. Default: worse.
                                 worse: new issues or a clearly higher wasted rate.
                                 mixed: also when some things got better and some worse.
  --format <text|markdown|json>  How to print the result. Default: text.
  -h, --help                     Show this help.

Exit codes: 0 ok, 1 failed the check, 2 bad usage or unreadable report.`;

export interface CliIo {
  readFile(path: string): string;
  out(text: string): void;
  err(text: string): void;
}

type FailOn = "worse" | "mixed" | "never";
type Format = "text" | "markdown" | "json";

const arrow = (a: number | null, b: number | null) =>
  a === null || b === null ? "n/a" : `${a}% → ${b}%`;
const ms = (n: number) => `${Math.round(n * 100) / 100}ms`;

export function formatComparison(
  cmp: Comparison,
  base: Report,
  now: Report,
  format: Exclude<Format, "json">,
): string {
  const md = format === "markdown";
  const h = (t: string) => (md ? `### ${t}` : t);
  const b = (t: string) => (md ? `- ${t}` : `  ${t}`);
  const lines: string[] = [];
  lines.push(h(`renderwise: ${cmp.verdict}`));
  lines.push(
    `${base.label ?? "baseline"} → ${now.label ?? "current"}: ` +
      `${cmp.fixed.length} fixed, ${cmp.introduced.length} new, ${cmp.remaining.length} remaining issues`,
  );
  for (const i of cmp.introduced) {
    lines.push(b(`new: ${i.title} (${i.component}, ${i.severity})`));
    // The guidance is plain text from the rule, so it is shown as is. Older reports have none.
    const sub = md ? "  - " : "      ";
    if (i.fix) lines.push(`${sub}how to fix: ${i.fix}`);
    if (i.whenNotToFix) lines.push(`${sub}but not if: ${i.whenNotToFix}`);
  }
  for (const i of cmp.fixed) lines.push(b(`fixed: ${i.title} (${i.component})`));
  const changed = cmp.components.filter((c) => c.change !== "same");
  if (changed.length) {
    lines.push(h("Components"));
    for (const c of changed) {
      if (c.change === "new") lines.push(b(`new: ${c.name}`));
      else if (c.change === "gone") lines.push(b(`gone: ${c.name}`));
      else
        lines.push(
          b(
            `${c.change}: ${c.name}, wasted ${arrow(c.wastedPctBefore, c.wastedPctAfter)}, avg ${ms(c.avgMsBefore)} → ${ms(c.avgMsAfter)}`,
          ),
        );
    }
  }
  return lines.join("\n");
}

function load(path: string, io: CliIo): Report {
  let raw: unknown;
  try {
    raw = JSON.parse(io.readFile(path));
  } catch (e) {
    throw new Error(`Cannot read ${path}: ${(e as Error).message}`);
  }
  if (!isReport(raw))
    throw new Error(`${path} is not a RenderWise report (export one from the panel).`);
  return raw;
}

/** Returns the process exit code. */
export function main(argv: string[], io: CliIo): number {
  if (argv.includes("-h") || argv.includes("--help") || argv.length === 0) {
    io.out(USAGE);
    return argv.length === 0 ? 2 : 0;
  }
  const [cmd, ...rest] = argv;
  if (cmd !== "compare") {
    io.err(`Unknown command "${cmd}".\n\n${USAGE}`);
    return 2;
  }
  const files: string[] = [];
  let failOn: FailOn = "worse";
  let format: Format = "text";
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === "--fail-on" || a === "--format") {
      const v = rest[++i];
      if (a === "--fail-on" && (v === "worse" || v === "mixed" || v === "never"))
        failOn = v;
      else if (a === "--format" && (v === "text" || v === "markdown" || v === "json"))
        format = v;
      else {
        io.err(`Bad value for ${a}: ${v ?? "(missing)"}\n\n${USAGE}`);
        return 2;
      }
    } else if (a.startsWith("-")) {
      io.err(`Unknown option ${a}\n\n${USAGE}`);
      return 2;
    } else files.push(a);
  }
  if (files.length !== 2) {
    io.err(`Give exactly two report files.\n\n${USAGE}`);
    return 2;
  }
  let base: Report, now: Report;
  try {
    base = load(files[0]!, io);
    now = load(files[1]!, io);
  } catch (e) {
    io.err((e as Error).message);
    return 2;
  }
  const cmp = compareReports(base, now);
  io.out(
    format === "json"
      ? JSON.stringify(cmp, null, 2)
      : formatComparison(cmp, base, now, format),
  );
  const fail =
    failOn === "never"
      ? false
      : cmp.verdict === "worse" || (failOn === "mixed" && cmp.verdict === "mixed");
  return fail ? 1 : 0;
}
