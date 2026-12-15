# RenderWise

Find out **why** your React components re-render, **where** in your code, **how much** it costs and **how to fix it**, in plain language, inside your app.

The React DevTools Profiler tells you _that_ something rendered. RenderWise tells you _why_, says how sure it is, and explains the fix. It never invents a cause: if it can't tell, it says "unknown".

**Live demos:** [React + Vite](https://renderwise-demo-react.vercel.app) · [Next.js App Router](https://renderwise-demo-next.vercel.app)

> **Status: 1.0, on npm.** Verified on React 18.3 and 19.3 (jsdom tests) and in the Vite demo. Next.js App Router and Pages Router work in tests (see `docs/spikes/`). Development builds only.

## What you get

A small floating panel in your app (press **Alt+Shift+R**) with five tabs:

- **Overview**: a plain verdict ("4 problems found"), tiles for total and wasted renders, time spent, slowest render, and the components that render the most.
- **Components**: every component with renders, **wasted** renders, its main reason, average and total ms. Click one to see stats, a render timeline, why it re-rendered, which props changed, and **every single render** (tap one to see exactly why it happened and, with `privacy: "values"`, the before → after values).
- **Issues**: each problem explained as _what happened, why, what it costs, how to fix it, when NOT to fix it, how to check it worked_.
- **Timeline**: renders over time as bars. The busiest moment is marked in red; tap any bar to see which components rendered then. Under the bars, pick one **commit** (one React update) and see a **flame view**: the components that rendered together, nested like your tree, with a wider block for more time. Red blocks spent 4 ms or more on their own; green blocks rendered for the first time. Only components that rendered appear, because React skipped the rest.
- **Tree**: your whole live component tree, including components that did **not** re-render (a dot marks the ones that rendered in the latest update). Pick one to see its props and its state and hooks. With `privacy: "values"` you can also **change** a string, number or boolean prop, state or class state right there and watch the page update (development builds only). Objects, arrays and functions are shown by type, not edited.

- **Before / after**: save a baseline, make your fix, repeat the same actions, and the Overview tells you what got better or worse and which issues were fixed.
- **Export**: one click downloads a JSON report (counts, causes, issues and how to fix each one: no prop values, no file paths) you can share or attach to a pull request. The **HTML** button next to it downloads the same report as one standalone page (no scripts, nothing external) that anyone can open in a browser.

Every component also shows **Used at file:line**, a link that opens your editor at that line.

"Wasted" means a re-render where nothing meaningful changed for that component: only its parent rendered, or a prop was recreated with identical content.

## Try it

**Live demos** (no install):

- **React + Vite**: https://renderwise-demo-react.vercel.app. A product grid, a slow chart and a props playground where you edit a card's props and watch why it re-rendered.
- **Next.js App Router**: https://renderwise-demo-next.vercel.app. A small store with different problems: a context provider that re-renders every consumer, a search list with an unstable callback, a cart badge re-rendered by its parent, and a note on why Server Components never show up.

Both demos have two tabs: **Demo** (the app to play with) and **Docs** (setup guides for Vite and both Next.js routers, how to read the panel, every issue rule with its fix and when NOT to fix it, every option, custom-rule examples and CI). The Docs tab reads the rule list and the options from the code, so it cannot drift from the package. Link straight to it with `#docs`, or to a section with `#docs/rules`.

The hosted demos force RenderWise on (the `force` option) so you can try it. Hosted builds have no editor links. Every checkbox starts unchecked: tick **Ticker** (React demo) or **Live orders** (Next.js demo) to see a "frequent renders" warning.

Or run it from a clone of the repo. Requirements: Node 20+ and pnpm.

```bash
pnpm install
pnpm dev            # demo at http://localhost:5173
```

In the React demo, bump the counter a few times and read the red notes on the page and the **Issues** tab. Tick **Apply fixes**, press **Clear** in the panel, bump again and compare. The **Playground** at the bottom lets you change a card's props and watch why it re-rendered.

## Use it in your app

### Install

RenderWise is a **development tool**, so install it as a **dev dependency** (`-D`), never as a normal dependency:

```bash
npm i -D renderwise
# or
pnpm add -D renderwise
yarn add -D renderwise
bun add -d renderwise
```

It needs `react` and `react-dom` 18 or 19, which your app already has.

### Set it up

```tsx
// main.tsx. The FIRST import must be the init: it installs the hook before react-dom loads.
import "renderwise/init";
import { startRenderWise } from "renderwise";
import { createRoot } from "react-dom/client";
import { App } from "./App";

startRenderWise({
  privacy: "values", // optional: show before → after values
  editor: { name: "vscode", root: "/absolute/path/to/your/app" }, // optional: open-in-editor links (not needed with the Vite plugin)
});

createRoot(document.getElementById("root")!).render(<App />);
```

`startRenderWise` does nothing in production builds, on the server, or when `enabled: false`, so it can never affect your users. Because it is a dev dependency, make sure your production build does not need it installed: either let your CI install dev dependencies (the usual default), or load it only in development:

```tsx
// main.tsx (Vite). Loads RenderWise only in dev, so production bundles never include it.
// Checked in a Vite 8 production build: RenderWise is left out of every chunk. Not yet checked in a real browser.
if (import.meta.env.DEV) {
  await import("renderwise/init"); // must finish BEFORE react-dom is loaded
  const { startRenderWise } = await import("renderwise");
  startRenderWise();
}
const { createRoot } = await import("react-dom/client");
```


### Next.js (App Router and Pages Router)

The setup is the same for both routers. Create `instrumentation-client.ts` in your project root (Next.js 15.3 or newer). It runs in the browser before your app hydrates:

```ts
import "renderwise/init";
import { startRenderWise } from "renderwise";

startRenderWise();
```

It stays off in `next build` production output, like everywhere else. Do not import `renderwise/init` in `_app.tsx` or a layout: by then react-dom is already loaded and nothing would be observed. Working examples: `apps/demo-next` (App Router) and `apps/demo-next-pages` (Pages Router).

### Next.js: open files in your editor

Wrap your config and the "Used at" links open your editor at that line, with no `editor` option:

```js
// next.config.mjs
import { withRenderWise } from "renderwise/next";

export default withRenderWise({ reactStrictMode: true });
```

It only does something in `next dev`. It passes your project folder to the panel, which then asks Next.js' own `/__nextjs_launch-editor` address to open the file. Next.js opens the editor that is already running; set `REACT_EDITOR` (for example `REACT_EDITOR=code`) in `.env.local` if it picks the wrong one. `withRenderWise` also takes a config function, and `{ root }` as a second argument if the folder is not `process.cwd()`.

### Vite: open files in your editor

Add the plugin and the "Used at" links open your editor at that line, with no `editor` option:

```ts
// vite.config.ts
import renderwise from "renderwise/vite";

export default defineConfig({ plugins: [react(), renderwise()] });
```

It only runs on the dev server. It puts your project folder and Vite's own `/__open-in-editor` address on the page, and the panel asks the dev server to open the file. Vite uses [launch-editor](https://github.com/yyx990803/launch-editor), which opens the editor that is already running (set the `LAUNCH_EDITOR` environment variable if it picks the wrong one). The plugin takes `root` and `endpoint` if you need to change them.

**Choosing the editor:** next to every **Used at** link there is an **Open with** menu. The default is *Dev server default* (the editor the dev server finds). Pick VS Code, VS Code Insiders, Cursor, Windsurf, Zed or WebStorm and the link opens that editor directly through its own link (`zed://file/…`, `cursor://file/…`). Your choice is remembered in the browser. That needs the project folder, which the Vite plugin and `withRenderWise` provide.

### Measure a production build

The dev build of React is slower than production, so timings can look worse than your users see. To measure a production-like app, use React's own **profiling build** (it is production React with timings kept in). It is opt-in and only for you; do not ship it.

```ts
// vite.config.ts
plugins: [react(), renderwise({ profiling: true })];
```

Then `vite build` and `vite preview` (or serve `dist`). The plugin swaps `react-dom/client` for `react-dom/profiling`, keeps component names in the minified bundle, and tells RenderWise it is allowed to run. Keep your `renderwise/init` and `startRenderWise()` lines as they are, and open the panel as usual. For Next.js use `withRenderWise(config, { profiling: true })` and run `next build`; it turns on React's production profiling build (`experimental.reactProductionProfiling`) and the same switch. Without the option, production builds do nothing, as before.

In a profiling build you get real render counts, times, causes and issues, but **no** "Used at" source locations, and the Tree tab cannot change values (production React does not allow it).

### Check reports in CI

Reports from the panel (**Save baseline** / **Export**) are plain JSON with no prop values and no file paths, so they are safe to commit. The `renderwise` command compares two of them and fails the job when things got worse:

```bash
npx renderwise compare reports/baseline.json reports/current.json
```

It prints what was fixed, what is new (with how to fix it and when not to) and which components changed, then exits 0 (fine), 1 (worse) or 2 (bad usage or not a report).

| Option | Default | What it does |
| --- | --- | --- |
| `--fail-on worse` / `mixed` / `never` | `worse` | `worse`: new issues or a clearly higher wasted rate fail the check. `mixed` also fails when some things got better and some worse. `never` only prints. |
| `--format text` / `markdown` / `json` | `text` | `markdown` is meant for a pull request comment or the job summary. |

GitHub Actions example, posting the result to the job summary:

```yaml
- run: npx renderwise compare reports/baseline.json reports/current.json --format markdown >> "$GITHUB_STEP_SUMMARY"
```

### Turn a report into a web page

```bash
npx renderwise html reports/current.json --out reports/current.html
```

The page has the totals, the timeline, each issue with how to fix it and when not to, and a table of components. It is one file with no scripts and no external requests, so it is safe to attach to a pull request or upload as a CI artifact. Reports saved before 1.7.0 work too (they just have no timeline).

### Record a report in CI

`renderwise record` opens your running **dev** app in a headless browser, records the renders and saves a report, so nobody has to export one by hand:

```bash
npm i -D playwright
npx playwright install chromium
npx renderwise record http://localhost:5173 --script scenario.mjs --out reports/current.json --label my-branch
npx renderwise compare reports/baseline.json reports/current.json
```

`scenario.mjs` is a short script that does the same clicks every time (a [Playwright page](https://playwright.dev/docs/api/class-page)):

```js
export default async (page) => {
  await page.click("text=Bump counter");
  await page.fill("input", "shoe");
  await page.waitForTimeout(500);
};
```

| Option | Default | What it does |
| --- | --- | --- |
| `--out <file>` | `renderwise-report.json` | Where the report is written. |
| `--script <file>` | none | The scenario above. Without it the page is just left open for `--wait`. |
| `--wait <ms>` | `3000` | Recording time when there is no script. |
| `--timeout <ms>` | `30000` | How long to wait for the page and for RenderWise to start. |
| `--label <text>` | none | A name stored in the report, for example the branch. |
| `--headed` | off | Shows the browser window. |

The report includes the initial page load, so record the baseline and the current report the same way. Playwright is not bundled: you install it yourself, only where you run `record`. The page must run RenderWise, so use a dev server (a production build has no render information). The page exposes `window.__RENDERWISE_API__` with `report()` and `clear()` for your own tooling.

A baseline and a current report only compare well when the scenario is the same and does not depend on random data or timing.

### Options

<!-- AUTO:options:start -->
| Option | Type | Default | What it does |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | Set false to turn everything off. It is always off in production builds anyway. |
| `position` | `"bottom-right" \| "bottom-left" \| "top-right" \| "top-left"` | `"bottom-right"` | Where the pill starts. Drag the closed pill to the left or right edge; the spot is remembered. |
| `theme` | `"dark" \| "light"` | `"dark"` | Panel colors. |
| `hotkey` | `string` | `"Alt+Shift+R"` | Opens and closes the panel. |
| `privacy` | `"shape" \| "values"` | `"shape"` | shape records only types (safe). values also records short previews, so the panel can show before → after, and the Tree tab can show and change plain values. Sensitive prop names (password, token, secret, …) are always masked. |
| `maxEvents` | `number` | `5000` | How many renders to keep. The oldest are dropped first. |
| `editor` | `{ name?: EditorId; root?: string; endpoint?: string; server?: "vite" \| "next" }` | `none` | Makes the “Used at file:line” links open your editor. name: vscode (default), vscode-insiders, cursor, windsurf, zed or webstorm. The panel also has an “Open with” menu next to each Used-at link, so you can pick the editor yourself (remembered in the browser). root: the absolute folder your dev server serves. server: vite or next, to ask that dev server to open the file instead of using a vscode:// URL. endpoint: your own dev-server URL that opens a file (advanced). The renderwise/vite plugin and the withRenderWise wrapper from renderwise/next set these for you. |
| `rules` | `CustomRule[]` | `none` | Your own issue rules, checked next to the built-in ones. Build each with defineRule({ id, check }). A finding must say how to fix it and when NOT to. A broken rule is skipped with a warning. |
| `force` | `boolean` | `false` | Runs RenderWise even in a production build. For public demos only: production React has no render timings or source info, and your visitors would pay the cost. Never use it in a real app. |
| `onWarning` | `(message: string) => void` | `console.warn` | Receives non-fatal problems (hook not found, unexpected React internals). |
<!-- AUTO:options:end -->

## How the "why" works

RenderWise reads React's own data after each commit (through the DevTools global hook) and only reports what it can see:

| Cause              | How it is known                                 | Confidence |
| ------------------ | ----------------------------------------------- | ---------- |
| Its own state      | a `useState` / `useReducer` value changed       | confirmed  |
| A context it reads | a `useContext` value changed                    | confirmed  |
| Its props          | a prop has a new value or a new reference       | confirmed  |
| Its parent         | the parent rendered and passed a new props object | probable   |
| Unknown            | nothing observable explains the render          | unknown    |

Memoization is never recommended blindly: every fix says when **not** to apply it.

## Issue rules

<!-- AUTO:rules:start -->
| Rule | Severity | Confidence | Fires when |
| --- | --- | --- | --- |
| `unstable-prop` | high | confirmed | a memo component re-rendered at least 3 times because an object/array prop got a new reference with identical content |
| `unstable-callback` | medium | probable | a memo component's function prop changed reference at least 3 times |
| `parent-driven-render` | low / medium | probable | a non-memo component re-rendered at least 3 times only because its parent rendered (medium when it averages 1 ms or more) |
| `frequent-renders` | medium / high | confirmed | a component updated 20 or more times (high at 60+) |
| `slow-render` | medium / high | confirmed | its slowest render took 16 ms or more (high at 48 ms+) |
<!-- AUTO:rules:end -->

### Write your own rules

Add checks for your own team's habits. A rule looks at the numbers recorded for each component and returns a finding or nothing:

```ts
import { defineRule, startRenderWise } from "renderwise";

const noChattyForms = defineRule({
  id: "chatty-form",
  check: (s) =>
    s.name.endsWith("Form") && s.updates >= 30
      ? {
          title: `${s.name} updated ${s.updates} times`,
          what: `${s.name} re-rendered ${s.updates} times in this recording.`,
          fix: "Keep input state in the field component, or use an uncontrolled input.",
          whenNotToFix: "Skip it if the form shows live validation on purpose.",
          evidence: [`${s.updates} updates`],
        }
      : null,
});

startRenderWise({ rules: [noChattyForms] });
```

Your findings show up in the panel's Issues tab, in exported reports, in the HTML report and in `renderwise compare`, next to the built-in ones.

- `check(summary)` runs for every tracked component. It gets names, counts, times and prop kinds, never prop values. Do not change what it is given.
- Return one finding, a list of findings (give each a `key` so their ids differ), or `null`.
- `title`, `what`, `fix` and `whenNotToFix` are required. RenderWise never shows a fix without saying when not to apply it. A finding without all four is skipped with a warning.
- Optional: `why`, `impact`, `verify`, `severity` (default `medium`), `confidence` (default `probable`: use `confirmed` only for what the data proves), `evidence` and `docs`.
- `id` is lower-case letters, digits and dashes, and cannot reuse a built-in rule name.
- A rule that throws is skipped with a warning (once), so a bug in your rule never breaks the panel.

## Privacy

Default mode `shape` records only types (for example "object"), never values. Mode `values` records short previews so the panel can show before → after. Props named like `password`, `token`, `secret`, `authorization`, `cookie`, `api key`, `session` or `credential` are always masked. Everything runs in the browser; nothing is sent anywhere.

## Packages

<!-- AUTO:packages:start -->
| Package | Version | What it is |
| --- | --- | --- |
| `renderwise` | 1.12.0 | Find out why your React components re-render, where, what it costs and how to fix it. Dev-only panel with plain-language explanations. |
| `@renderwise/core` | 0.0.0 | Framework-independent event schema, redaction and store for RenderWise |
| `@renderwise/react` | 0.0.0 | React fiber adapter for RenderWise (dev only). The only package that touches React internals. |
| `@renderwise/panel` | 0.0.0 | Floating developer panel for RenderWise (vanilla DOM in a Shadow root, so it is never tracked itself) |
<!-- AUTO:packages:end -->

## Develop

```bash
pnpm install
pnpm dev        # run the demo
pnpm test       # core, React 18, React 19, panel, both demos, CLI, Vite plugin, README check
pnpm lint
pnpm build
pnpm readme     # regenerate the generated README sections
```

The README tables above are generated from the code. `pnpm test` fails if they are out of date; run `pnpm readme` to fix them.

Releasing: bump `version` in `packages/renderwise/package.json`, run `pnpm readme`, commit, tag `vX.Y.Z`, push both, then `npm publish --access public` from `packages/renderwise` (it builds first).

## Known limitations

- Development builds only, unless you opt in to a profiling build (see "Measure a production build"). Plain production builds do nothing. The Vite profiling build was checked in a real Chromium page on Vite 8 and React 19 (same 2 issues found as in dev, with real timings). The Next.js profiling switch is covered by a config test only: it was not run in a real `next build` yet. Next's minifier may rename components in that build.
- Only committed renders are seen, not renders React discarded.
- Component names come from `displayName` or the function name. Bundlers can rename `const X = memo(function X() {})` to `X2`; declare the function separately instead.
- Hook state changes are reported by hook index, because React does not expose hook names at runtime.
- The **Tree** tab lists your own components, not DOM elements. Hooks are listed by position (React does not expose names); only `useState` and `useReducer` hooks are certain, refs, memos and effects are recognised by their shape and marked "probably". Values are shown and editable only with `privacy: "values"`, and only in development builds (production React cannot change values). The edit works through React Refresh's hook too (Vite, Next.js), checked in a real Chromium page on Vite 8 and React 19.
- **Used at** shows where a component is written in JSX (the call site), not where its function is defined, and only the first place it was used. React 18 needs the JSX source transform (Vite's React plugin adds it in dev).
- The `webstorm://` and `zed://` link formats are not verified yet (the VS Code family is).
- Tested in jsdom only so far. Real-browser behavior is not verified. Next.js needs version 15.3 or newer (for `instrumentation-client.ts`) on both routers.
- Strict Mode and hydration: each committed render is counted once even though React double-invokes render in development (checked on React 18 and 19 in jsdom).
- Overhead: about 2 microseconds per rendered component, so one render of 5,000 components takes roughly 11 ms longer in a jsdom benchmark (`docs/spikes/`). The event buffer holds 5,000 events by default; raise `maxEvents` for huge trees.
- React Compiler: compiled components are recognised and the renders it skips are simply not seen (checked in jsdom, see `docs/spikes/`). Not checked in a full Vite or Next.js build.
- The demos' Docs tab (`apps/docs-ui`) is tested in jsdom and builds in both demos, but its look has not been checked in a real browser.
- Open-in-editor for Next.js was checked against `next dev` 15.5 (the address accepts the request and finds the file). It was not checked with a real editor, and older Next.js versions may differ.
- `renderwise record` is tested with a fake browser only, not yet with a real Playwright browser.

## Roadmap

- Checking App Router and Pages Router in a real browser
- Hook and static analysis

## Links

Source: <https://github.com/fouadmo1223/renderwise> · Demos: [React + Vite](https://renderwise-demo-react.vercel.app) · [Next.js](https://renderwise-demo-next.vercel.app) · License: MIT
