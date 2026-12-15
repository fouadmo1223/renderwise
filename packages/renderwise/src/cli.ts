import {
  compareReports,
  isReport,
  renderHtmlReport,
  type Comparison,
  type Report,
} from "@renderwise/core";
import { RecordError, recordReport, type RecordDeps } from "./record";

export const USAGE = `renderwise html <report.json> [--out report.html]

Turns a saved report into one standalone HTML page (no scripts, nothing external).
Default output: the report's name with .html.

renderwise record <url> [options]

Opens your running DEV app in a headless browser, lets it run (or runs your scenario),
and saves a report you can pass to compare. Needs Playwright: npm i -D playwright

Options:
  --out <file>        Where to write the report. Default: renderwise-report.json
  --script <file>     A module whose default export is async (page) => { ... } that clicks
                      through your app. Without it, the page is just left open for --wait.
  --wait <ms>         Recording time without a script. Default: 3000.
  --timeout <ms>      Wait for the page and for RenderWise to start. Default: 30000.
  --label <text>      A name stored in the report (for example the branch).
  --headed            Show the browser window.

renderwise compare <baseline.json> <current.json> [options]

Compares two reports saved from the panel (Export / Save baseline) and exits 1
when things got worse, so a CI job can fail the build.

Options:
  --fail-on <worse|mixed|never>  When to exit with code 1. Default: worse.
                                 worse: new issues or a clearly higher wasted rate.
                                 mixed: also when some things got better and some worse.
  --format <text|markdown|json>  How to print the result. Default: text.
  -h, --help                     Show this help.

Exit codes: 0 ok, 1 failed the check, 2 bad usage or unreadable report.`;

export interface CliIo extends RecordDeps {
  readFile(path: string): string;
  writeFile(path: string, text: string): void;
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
export async function main(argv: string[], io: CliIo): Promise<number> {
  if (argv.includes("-h") || argv.includes("--help") || argv.length === 0) {
    io.out(USAGE);
    return argv.length === 0 ? 2 : 0;
  }
  const [cmd, ...rest] = argv;
  if (cmd === "record") return runRecord(rest, io);
  if (cmd === "html") return runHtml(rest, io);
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

const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : null);

async function runRecord(args: string[], io: CliIo): Promise<number> {
  let url: string | undefined;
  let out = "renderwise-report.json";
  let script: string | undefined;
  let label: string | undefined;
  let waitMs = 3000;
  let timeoutMs = 30000;
  let headed = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--headed") headed = true;
    else if (a === "--out" || a === "--script" || a === "--label") {
      const v = args[++i];
      if (!v) {
        io.err(`Missing value for ${a}\n\n${USAGE}`);
        return 2;
      }
      if (a === "--out") out = v;
      else if (a === "--script") script = v;
      else label = v;
    } else if (a === "--wait" || a === "--timeout") {
      const n = num(args[++i]);
      if (n === null) {
        io.err(`${a} needs a number of milliseconds\n\n${USAGE}`);
        return 2;
      }
      if (a === "--wait") waitMs = n;
      else timeoutMs = n;
    } else if (a.startsWith("-")) {
      io.err(`Unknown option ${a}\n\n${USAGE}`);
      return 2;
    } else if (!url) url = a;
    else {
      io.err(`Only one URL is allowed.\n\n${USAGE}`);
      return 2;
    }
  }
  if (!url || !/^https?:\/\//.test(url)) {
    io.err(
      `Give the address of your running dev app, for example http://localhost:5173\n\n${USAGE}`,
    );
    return 2;
  }
  try {
    const report = await recordReport(
      { url, label, waitMs, timeoutMs, headed, script },
      io,
    );
    io.writeFile(out, JSON.stringify(report, null, 2) + "\n");
    io.out(
      `Saved ${out}: ${report.totals.renders} renders in ${report.totals.components} components, ` +
        `${report.totals.wasted} wasted, ${report.totals.issues} issue(s).`,
    );
    return 0;
  } catch (e) {
    io.err(e instanceof RecordError || e instanceof Error ? e.message : String(e));
    return 2;
  }
}

function runHtml(args: string[], io: CliIo): number {
  let file: string | undefined;
  let out: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--out") {
      out = args[++i];
      if (!out) {
        io.err(`Missing value for --out\n\n${USAGE}`);
        return 2;
      }
    } else if (a.startsWith("-")) {
      io.err(`Unknown option ${a}\n\n${USAGE}`);
      return 2;
    } else if (!file) file = a;
    else {
      io.err(`Give exactly one report file.\n\n${USAGE}`);
      return 2;
    }
  }
  if (!file) {
    io.err(`Give the report file to convert.\n\n${USAGE}`);
    return 2;
  }
  try {
    const report = load(file, io);
    const target = out ?? file.replace(/\.json$/i, "") + ".html";
    io.writeFile(target, renderHtmlReport(report));
    io.out(`Saved ${target}`);
    return 0;
  } catch (e) {
    io.err((e as Error).message);
    return 2;
  }
}
