/* eslint-disable @typescript-eslint/no-explicit-any */
// Keeps the README honest. The tables between <!-- AUTO:x:start/end --> markers are generated
// from the code (rules, options, package.json). Run `pnpm readme` to regenerate them;
// without UPDATE_README this test FAILS when the README is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { DEFAULT_THRESHOLDS, ISSUE_RULES } from "@renderwise/core";
import { OPTION_DOCS } from "@renderwise/panel";

// vitest runs with cwd = apps/demo-react
const root = resolve(process.cwd(), "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
const table = (head: string[], rows: string[][]) =>
  [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`),
  ].join("\n");

function blocks(): Record<string, string> {
  const pkgs = ["renderwise", "core", "react", "panel"].map((n) =>
    JSON.parse(read(`packages/${n}/package.json`)),
  );
  return {
    options: table(
      ["Option", "Type", "Default", "What it does"],
      Object.entries(OPTION_DOCS).map(([k, v]) => [
        `\`${k}\``,
        `\`${v.type}\``,
        `\`${v.default}\``,
        v.description,
      ]),
    ),
    rules: table(
      ["Rule", "Severity", "Confidence", "Fires when"],
      Object.entries(ISSUE_RULES).map(([id, r]) => [
        `\`${id}\``,
        r.severity,
        r.confidence,
        r.firesWhen(DEFAULT_THRESHOLDS),
      ]),
    ),
    packages: table(
      ["Package", "Version", "What it is"],
      pkgs.map((p: any) => [`\`${p.name}\``, p.version, p.description ?? ""]),
    ),
  };
}

it("README generated sections match the code", () => {
  let readme = read("README.md");
  for (const [name, body] of Object.entries(blocks())) {
    const re = new RegExp(
      `(<!-- AUTO:${name}:start -->)[\\s\\S]*?(<!-- AUTO:${name}:end -->)`,
    );
    expect(re.test(readme), `README is missing the AUTO:${name} markers`).toBe(true);
    const next = readme.replace(re, `$1\n${body}\n$2`);
    if (process.env.UPDATE_README) readme = next;
    else
      expect(next, `README section "${name}" is out of date. Run: pnpm readme`).toBe(
        readme,
      );
  }
  if (process.env.UPDATE_README) writeFileSync(resolve(root, "README.md"), readme);
});
