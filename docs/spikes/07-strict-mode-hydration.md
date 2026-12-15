# Spike 7: Strict Mode and hydration

Result: **pass on React 18.3 and 19 in jsdom. No code change was needed.**

## What was checked

`packages/react/test/strict.ts` (run from `test-react18` and `test-react19`):

- **Strict Mode:** a counter inside `<StrictMode>` is rendered and updated 3 times. React really calls the component function more than 3 times (it double-invokes render in development), but renderwise reports exactly 1 mount and 3 updates, each with the cause `state`. It reads committed fibers, so the discarded extra render is never counted.
- **Hydration in Strict Mode:** the HTML comes from `renderToString`, then `hydrateRoot` attaches. renderwise reports exactly 1 mount (not a duplicate) and counts the later updates correctly.

## Not checked

- Strict Mode's double effects (mount, unmount, mount) with effects that set state. Those would be real, committed updates and are reported as such, but there is no test for it yet.
- A hydration mismatch (server and client HTML differ).
- A real browser.
