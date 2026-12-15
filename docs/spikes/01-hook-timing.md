# Spike 1: hook timing (can renderwise install the hook before react-dom?)

Result: **pass in jsdom for Vite (React 18 and 19) and Next.js 15 App Router. Real browsers: not checked yet. Pages Router: see `08-next-pages-router.md`.**

## What was checked

- **Vite, React 18/19:** `import "renderwise/init"` first in `main.tsx`; the end-to-end tests see renders and causes.
- **Next.js 15.5 App Router:** `instrumentation-client.ts` runs before `hydrate()`, which loads react-dom lazily, so the hook is in place in time. Checked by building the app, serving it with `next start`, loading it in jsdom with scripts enabled, and confirming the panel pill appears after hydration and counts clicks (38 renders, 6 issues; 42 and 8 after three clicks).

## Things learned

- Next.js bundles `process.env.NODE_ENV` for the app code to the literal `"production"` in `next build`, so RenderWise correctly turns itself off in a normal Next production build.
- For the **public hosted demo** only, `startRenderWise({ force: true })` overrides that, and `next.config.mjs` swaps in React's development build and disables minification (`RENDERWISE_HOSTED=1`). Never use `force` in a real app.
- In that hosted build there is no `jsxDEV`, so "Used at file:line" links do not appear in the Next demo (they do in the Vite demo).

## Not checked

- A real browser (only jsdom).
- Strict Mode and hydration: see `07-strict-mode-hydration.md` (pass in jsdom).
