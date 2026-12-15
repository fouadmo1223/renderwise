import { isReport, type Report } from "@renderwise/core";

/** The few Playwright page methods we use, so tests can pass a fake page. */
export interface PageLike {
  goto(url: string, opts?: { timeout?: number }): Promise<unknown>;
  waitForFunction(
    fn: string,
    arg?: unknown,
    opts?: { timeout?: number },
  ): Promise<unknown>;
  evaluate<T>(fn: string): Promise<T>;
  waitForTimeout(ms: number): Promise<void>;
  on(event: "pageerror", cb: (e: Error) => void): void;
}
export interface BrowserLike {
  newPage(): Promise<PageLike>;
  close(): Promise<void>;
}

export interface RecordOptions {
  url: string;
  label?: string;
  /** How long to keep recording when there is no scenario script (ms). */
  waitMs: number;
  /** How long to wait for the page and for RenderWise to start (ms). */
  timeoutMs: number;
  headed: boolean;
  /** Path to a module whose default export is async (page) => {...}. */
  script?: string;
}
export interface RecordDeps {
  launch(opts: { headed: boolean }): Promise<BrowserLike>;
  loadScript(path: string): Promise<(page: PageLike) => Promise<void> | void>;
  warn(text: string): void;
}

// Strings, not functions: the code runs in the page, and must not be touched by a bundler.
const HAS_API = "!!window.__RENDERWISE_API__";
const GET_REPORT = (label?: string) =>
  `window.__RENDERWISE_API__.report(${JSON.stringify(label ?? null)} ?? undefined)`;

export class RecordError extends Error {}

/** Opens the page, runs the scenario, and returns the report RenderWise built in the page. */
export async function recordReport(
  opts: RecordOptions,
  deps: RecordDeps,
): Promise<Report> {
  const scenario = opts.script ? await deps.loadScript(opts.script) : null;
  const browser = await deps.launch({ headed: opts.headed });
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => deps.warn(`page error: ${e.message}`));
    try {
      await page.goto(opts.url, { timeout: opts.timeoutMs });
    } catch (e) {
      throw new RecordError(`Could not open ${opts.url}: ${(e as Error).message}`);
    }
    try {
      await page.waitForFunction(HAS_API, undefined, { timeout: opts.timeoutMs });
    } catch {
      throw new RecordError(
        `RenderWise did not start on ${opts.url}. Record against a dev server (not a production build), ` +
          `with renderwise/init imported before react-dom and startRenderWise() called.`,
      );
    }
    if (scenario) await scenario(page);
    else await page.waitForTimeout(opts.waitMs);
    const report = await page.evaluate<unknown>(GET_REPORT(opts.label));
    if (!isReport(report))
      throw new RecordError("The page returned something that is not a report.");
    return report;
  } finally {
    await browser.close().catch(() => {});
  }
}
