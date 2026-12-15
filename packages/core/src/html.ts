import type { Report } from "./report";

const ESC: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]!);
const num = (n: number) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "0");

const CSS = `
:root{color-scheme:light dark;--bg:#fff;--fg:#16181d;--muted:#667085;--surface:#f6f7f9;--line:#e3e6eb;--accent:#4f5bd5;--bad:#d92d20;--warn:#b54708;--ok:#067647}
@media (prefers-color-scheme:dark){:root{--bg:#0f1117;--fg:#e8eaf0;--muted:#98a2b3;--surface:#171a22;--line:#262b36;--accent:#8e9bff;--bad:#f97066;--warn:#fdb022;--ok:#47cd89}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:36px 0 12px}
.muted{color:var(--muted)}.small{font-size:13px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:20px}
.tile{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.tile b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.tile span{color:var(--muted);font-size:13px}
.tile.bad b{color:var(--bad)}
.issue{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:10px 0}
.issue h3{font-size:15px;margin:0 0 8px}
.sev{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;border-radius:6px;padding:2px 7px;margin-right:8px;border:1px solid currentColor}
.sev.high,.sev.critical{color:var(--bad)}.sev.medium{color:var(--warn)}.sev.low,.sev.info{color:var(--muted)}
.issue dl{margin:0;display:grid;grid-template-columns:max-content 1fr;gap:4px 14px}
.issue dt{color:var(--muted);font-size:13px}.issue dd{margin:0}
.scroll{overflow:auto;border:1px solid var(--line);border-radius:12px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.scroll::-webkit-scrollbar{height:10px;width:10px}.scroll::-webkit-scrollbar-thumb{background:var(--line);border-radius:8px}.scroll::-webkit-scrollbar-track{background:transparent}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:8px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
th:first-child,td:first-child{text-align:left}th{color:var(--muted);font-weight:600;font-size:13px;background:var(--surface);position:sticky;top:0}
tr:last-child td{border-bottom:0}
.tl{display:flex;align-items:flex-end;gap:2px;height:120px;padding:10px;background:var(--surface);border:1px solid var(--line);border-radius:12px}
.tl i{flex:1;min-width:2px;background:var(--accent);border-radius:3px 3px 0 0;opacity:.85}
.tl i.peak{background:var(--bad);opacity:1}
footer{margin-top:40px;color:var(--muted);font-size:13px}
`;

/**
 * A standalone HTML page for one report: no scripts, no external files, every value escaped.
 * Like the JSON report it holds names, counts and guidance only (no prop values, no file paths).
 */
export function renderHtmlReport(report: Report): string {
  const t = report.totals;
  const wastedPct = t.updates ? Math.round((t.wasted / t.updates) * 100) : 0;
  const title = `RenderWise report${report.label ? `: ${report.label}` : ""}`;

  const tiles = `<div class="tiles">
<div class="tile"><b>${t.renders}</b><span>renders</span></div>
<div class="tile ${wastedPct >= 50 && t.wasted >= 3 ? "bad" : ""}"><b>${t.wasted}</b><span>wasted renders${t.updates ? ` (${wastedPct}%)` : ""}</span></div>
<div class="tile"><b>${t.components}</b><span>components</span></div>
<div class="tile ${t.issues ? "bad" : ""}"><b>${t.issues}</b><span>issues</span></div>
<div class="tile"><b>${num(t.totalMs)}<small> ms</small></b><span>time rendering</span></div>
<div class="tile"><b>${num(t.maxMs)}<small> ms</small></b><span>slowest render</span></div>
</div>`;

  const issues = report.issues.length
    ? report.issues
        .map((i) => {
          const row = (k: string, v?: string) =>
            v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : "";
          return `<section class="issue"><h3><span class="sev ${esc(i.severity)}">${esc(i.severity)}</span>${esc(i.title)}</h3><dl>${row("Why", i.why)}${row("Impact", i.impact)}${row("How to fix", i.fix)}${row("But not if", i.whenNotToFix)}${row("Check it worked", i.verify)}<dt>Confidence</dt><dd>${esc(i.confidence)} · rule ${esc(i.rule)}</dd></dl></section>`;
        })
        .join("\n")
    : `<p class="muted">No issues were detected. Issues appear only when there is evidence (repeated renders).</p>`;

  const rows = report.components
    .map((c) => {
      const w = c.updates ? `${Math.round((c.wasted / c.updates) * 100)}%` : "–";
      const causes = Object.entries(c.causes)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${esc(k)} ${n}`)
        .join(", ");
      return `<tr><td>${esc(c.name)}${c.isMemo ? ' <span class="muted small">memo</span>' : ""}</td><td>${c.renders}</td><td>${c.updates}</td><td>${c.wasted} (${w})</td><td>${num(c.avgMs)}</td><td>${num(c.maxMs)}</td><td style="text-align:left;white-space:normal">${causes || "–"}</td></tr>`;
    })
    .join("\n");

  let timeline = "";
  if (report.timeline && report.timeline.renders.length) {
    const tl = report.timeline;
    const max = Math.max(1, ...tl.renders);
    const bars = tl.renders
      .map((n, i) => {
        const from = (i * tl.bucketMs) / 1000;
        const label = `${n} renders, ${num(tl.ms[i] ?? 0)} ms, from ${num(from)} s`;
        return `<i class="${n === max && max > 1 ? "peak" : ""}" style="height:${Math.max(2, Math.round((n / max) * 100))}%" title="${esc(label)}"></i>`;
      })
      .join("");
    timeline = `<h2>Renders over time</h2><div class="tl" role="img" aria-label="Renders over ${num(tl.spanMs / 1000)} seconds">${bars}</div><p class="muted small">Each bar is ${num(tl.bucketMs)} ms. The red bar is the busiest moment (${max} renders). Hover a bar for details.</p>`;
  }

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head>
<body><main>
<h1>${esc(title)}</h1>
<p class="muted">Recorded ${esc(report.createdAt)}</p>
${tiles}
${timeline}
<h2>Issues</h2>
${issues}
<h2>Components</h2>
<div class="scroll"><table><thead><tr><th>Component</th><th>Renders</th><th>Updates</th><th>Wasted</th><th>Avg ms</th><th>Max ms</th><th style="text-align:left">Causes</th></tr></thead><tbody>
${rows}
</tbody></table></div>
<footer>Made by RenderWise. This file holds names, counts and guidance only: no prop values and no file paths.</footer>
</main></body></html>
`;
}
