import { DEFAULT_THRESHOLDS, ISSUE_RULES, type BuiltinRule } from "@renderwise/core";
import { OPTION_DOCS } from "@renderwise/panel";

export type DocsFramework = "vite" | "next-app" | "next-pages";

export interface Step {
  title: string;
  text: string;
  file?: string;
  code?: string;
}

export const FRAMEWORKS: { id: DocsFramework; label: string }[] = [
  { id: "vite", label: "React + Vite" },
  { id: "next-app", label: "Next.js App Router" },
  { id: "next-pages", label: "Next.js Pages Router" },
];

const INSTALL: Step = {
  title: "Install it as a dev dependency",
  text: "RenderWise is a development tool, so use -D. It needs react and react-dom 18 or 19, which your app already has.",
  code: "npm i -D renderwise\n# or: pnpm add -D renderwise   |   yarn add -D renderwise   |   bun add -d renderwise",
};

const NEXT_START: Step = {
  title: "Start it before your app loads",
  text: "Create instrumentation-client.ts in your project root (Next.js 15.3 or newer). It runs in the browser before hydration. Do not import renderwise/init in a layout or in _app.tsx: react-dom is already loaded by then and nothing would be observed.",
  file: "instrumentation-client.ts",
  code: `import "renderwise/init";
import { startRenderWise } from "renderwise";

startRenderWise();`,
};

const NEXT_EDITOR: Step = {
  title: "Optional: open files in your editor",
  text: "Wrap your config. The “Used at” links then open your editor at that line, in next dev only. Set REACT_EDITOR (for example REACT_EDITOR=code) in .env.local if Next picks the wrong editor.",
  file: "next.config.mjs",
  code: `import { withRenderWise } from "renderwise/next";

export default withRenderWise({ reactStrictMode: true });`,
};

export const GUIDES: Record<DocsFramework, { intro: string; steps: Step[] }> = {
  vite: {
    intro:
      "The setup used by the React demo. The init import must come first, because it installs React's DevTools hook before react-dom loads.",
    steps: [
      INSTALL,
      {
        title: "Start it first in main.tsx",
        text: "The first import must be renderwise/init. startRenderWise does nothing in production builds, on the server, or with enabled: false.",
        file: "src/main.tsx",
        code: `import "renderwise/init";
import { startRenderWise } from "renderwise";
import { createRoot } from "react-dom/client";
import { App } from "./App";

startRenderWise({
  privacy: "values", // optional: show before → after values
});

createRoot(document.getElementById("root")!).render(<App />);`,
      },
      {
        title: "Optional: open files in your editor",
        text: "Add the Vite plugin. It only runs on the dev server and uses Vite's own /__open-in-editor address. Set LAUNCH_EDITOR if it opens the wrong editor.",
        file: "vite.config.ts",
        code: `import renderwise from "renderwise/vite";

export default defineConfig({ plugins: [react(), renderwise()] });`,
      },
    ],
  },
  "next-app": {
    intro:
      'The setup used by the Next.js App Router demo. Only components marked "use client" can be tracked: Server Components render once on the server and never re-render in the browser.',
    steps: [INSTALL, NEXT_START, NEXT_EDITOR],
  },
  "next-pages": {
    intro:
      "The Pages Router needs the same setup as the App Router. A working example lives in apps/demo-next-pages in the repository.",
    steps: [INSTALL, NEXT_START, NEXT_EDITOR],
  },
};

export const PANEL_TABS: { name: string; text: string }[] = [
  {
    name: "Overview",
    text: "Totals for the recording: renders, components, the slowest and the busiest. Start here after you click around.",
  },
  {
    name: "Components",
    text: "Every tracked component. Click one to see why it rendered (its props, state or context changed, or only its parent rendered), where it is used, and how long renders took.",
  },
  {
    name: "Issues",
    text: "Findings with a plain explanation, how to fix it, when NOT to fix it and how to check the fix worked. Open a card to read it.",
  },
  {
    name: "Timeline",
    text: "Renders over time as bars. Click a bar to see which components rendered in that moment, then pick one commit to see a flame view of what rendered together.",
  },
  {
    name: "Tree",
    text: 'Your whole live component tree, including components that did not re-render. Pick one to see props, state and hooks. With privacy: "values" you can change plain values and watch the page update (development only).',
  },
];

/**
 * Fix text and "when not to" for each built-in rule. Typed as Record<BuiltinRule, ...>, so adding
 * a rule without documenting it here is a compile error. RenderWise never gives a fix without
 * saying when not to apply it.
 */
export const RULE_ADVICE: Record<BuiltinRule, { fix: string; whenNot: string }> = {
  "unstable-prop": {
    fix: "Create the value once: a constant outside the component, or useMemo in the parent when it depends on props or state.",
    whenNot:
      "The component is cheap to render and has few children, so the extra memoization is not worth it.",
  },
  "unstable-callback": {
    fix: "Wrap the callback in useCallback in the parent with correct dependencies, or move it outside the component when it uses no props or state.",
    whenNot:
      "The component is cheap, or the callback really depends on values that change on every render.",
  },
  "parent-driven-render": {
    fix: "Best first: move the changing state down into the component that uses it, or pass stable content as children. Use memo only if its render is expensive.",
    whenNot:
      "Do not memoize cheap components “just in case”: the comparison itself costs work.",
  },
  "frequent-renders": {
    fix: "Find what changes so often (timers, scroll or mouse handlers, store subscriptions). Throttle it, batch updates, or subscribe only to the slice of state the component needs.",
    whenNot:
      "Some components are meant to update often (animations, live clocks). Only act if it hurts responsiveness.",
  },
  "slow-render": {
    fix: "Profile first to find the hot function. Then move the work out of render, use useMemo, virtualize long lists, or split the component.",
    whenNot:
      "Development builds are slower than production. Confirm it also matters in a production build first.",
  },
};

export const RULES = (Object.keys(ISSUE_RULES) as BuiltinRule[]).map((id) => ({
  id,
  severity: ISSUE_RULES[id].severity,
  confidence: ISSUE_RULES[id].confidence,
  firesWhen: ISSUE_RULES[id].firesWhen(DEFAULT_THRESHOLDS),
  ...RULE_ADVICE[id],
}));

export const OPTIONS = Object.entries(OPTION_DOCS).map(([name, o]) => ({ name, ...o }));

export const RULE_EXAMPLES: { title: string; text: string; code: string }[] = [
  {
    title: "Flag chatty forms",
    text: "A rule gets the numbers recorded for one component and returns a finding, a list of findings, or nothing.",
    code: `import { defineRule, startRenderWise } from "renderwise";

const chattyForm = defineRule({
  id: "chatty-form",
  check: (s) =>
    s.name.endsWith("Form") && s.updates >= 30
      ? {
          title: \`\${s.name} updated \${s.updates} times\`,
          what: \`\${s.name} re-rendered \${s.updates} times in this recording.\`,
          fix: "Keep input state in the field component, or use an uncontrolled input.",
          whenNotToFix: "Skip it if the form shows live validation on purpose.",
          evidence: [\`\${s.updates} updates\`],
        }
      : null,
});

startRenderWise({ rules: [chattyForm] });`,
  },
  {
    title: "A render budget for slow components",
    text: "Set the severity and confidence yourself. Use confirmed only for what the numbers prove.",
    code: `const budget = defineRule({
  id: "render-budget",
  check: (s) =>
    s.maxMs > 8
      ? {
          title: \`\${s.name} is over the 8 ms budget\`,
          what: \`Its slowest render took \${s.maxMs.toFixed(1)} ms.\`,
          fix: "Profile it, then move work out of render or split the component.",
          whenNotToFix: "Ignore it in a development build if production is fast.",
          severity: "high",
          confidence: "confirmed",
          evidence: [\`max \${s.maxMs.toFixed(1)} ms\`],
        }
      : null,
});`,
  },
  {
    title: "Several findings from one rule",
    text: "Return a list and give each finding its own key, so their ids differ.",
    code: `const noDeepProps = defineRule({
  id: "many-props",
  check: (s) =>
    s.props.length > 12
      ? [
          {
            key: "too-many",
            title: \`\${s.name} receives \${s.props.length} props\`,
            what: "A long prop list is hard to keep stable.",
            fix: "Group related props, or pass children instead.",
            whenNotToFix: "Fine for a leaf component that only displays data.",
          },
        ]
      : null,
});`,
  },
];

export const CI_STEPS: { title: string; text: string; code: string }[] = [
  {
    title: "Save a baseline and a current report",
    text: "In the panel use Save baseline or Export. Reports are plain JSON with no prop values and no file paths, so they are safe to commit. Or record one from a headless browser (needs Playwright, and a dev server):",
    code: "npx renderwise record http://localhost:5173 --out current.json",
  },
  {
    title: "Fail the job when things get worse",
    text: "compare exits 0 when it is fine, 1 when it fails the --fail-on rule, and 2 on a usage error.",
    code: "npx renderwise compare baseline.json current.json --fail-on worse --format markdown",
  },
  {
    title: "Turn a report into a web page",
    text: "One standalone HTML page with no scripts and nothing external. The panel's HTML button makes the same page.",
    code: "npx renderwise html current.json --out report.html",
  },
];

export const LIMITS: string[] = [
  "It needs React's development build. Production React has no render timings or source info, so RenderWise is off there.",
  "Next.js needs version 15.3 or newer (instrumentation-client.ts). Older versions are not tested.",
  "Server Components never re-render in the browser, so there is nothing to track in them.",
  "A cause is only reported when React's own data shows it. When it cannot be known, the panel says “unknown”.",
  "renderwise record is tested with a fake browser and a jsdom page, not yet with a real headless browser in CI.",
];
