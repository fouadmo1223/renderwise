# Spike 8: Next.js Pages Router

Result: **pass in jsdom on Next.js 15.5 with the same `instrumentation-client.ts` setup as the App Router. No code change was needed.**

## What was checked

`apps/demo-next-pages` is a small Pages Router app (`pages/_app.tsx`, `pages/index.tsx` with `getStaticProps`, a memo component with an unstable object and function). It was built with `RENDERWISE_HOSTED=1` (React's development build, unminified, `force` on), served with `next start`, and loaded in jsdom with scripts enabled by `packages/test-react19/test/next-probe.test.ts`:

- The pill appears after hydration: **17 renders, 0 issues**.
- After 3 clicks on the button: **38 renders, 2 issues** (the unstable object and function props).
- No script errors in jsdom.

Run it yourself:

```bash
cd apps/demo-next-pages
RENDERWISE_HOSTED=1 pnpm build
pnpm start -p 3101 &
cd ../../packages/test-react19
PROBE_URL=http://localhost:3101 pnpm exec vitest run test/next-probe.test.ts
```

## Things learned

- `instrumentation-client.ts` (Next.js 15.3+) also runs before hydration on the Pages Router, so there is nothing router-specific to configure.
- Importing `renderwise/init` from `pages/_app.tsx` is too late: react-dom is already evaluated by then.
- Older Next.js versions (before 15.3) have no `instrumentation-client.ts`, so they are not supported.

## Not checked

- A real browser.
- Next.js `next dev` (the checks above use a production build with the development React swapped in).
- Mixed apps that use both `app/` and `pages/` at once.
