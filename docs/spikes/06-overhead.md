# Spike 6: overhead on a big tree

Result: **about 2 microseconds of extra work per rendered component. A full re-render of 5,100 components takes about 11 ms longer with renderwise on.** Measured in jsdom on a shared VM, so treat the numbers as relative, not absolute.

## How it was measured

`packages/test-react19/test/overhead.test.ts` (skipped unless `RENDERWISE_BENCH` is set) renders one app with 100 groups of 50 leaves (5,101 components) and re-renders all of them with a new prop 12 times (after 2 warm-up runs). It times `act(() => root.render(...))`, which includes the work renderwise does while React commits. Run it with:

```bash
cd packages/test-react19
RENDERWISE_BENCH=off pnpm exec vitest run test/overhead.test.ts   # React only
RENDERWISE_BENCH=on  pnpm exec vitest run test/overhead.test.ts   # React + renderwise
LEAF=dom RENDERWISE_BENCH=on pnpm exec vitest run test/overhead.test.ts   # real <i> per leaf
```

## Results (median of 12 updates, ms)

| Leaves                                  | Off: mount | On: mount | Off: update | On: update | Extra per update   |
| --------------------------------------- | ---------- | --------- | ----------- | ---------- | ------------------ |
| Return `null` (worst case: no DOM work) | 74         | 94 to 102 | 18          | 29 to 30   | about 11 ms (+60%) |
| Real `<i>` per leaf                     | 356        | 369       | 44          | 56         | about 12 ms (+28%) |

## Things learned

- The extra time is roughly constant (about 11 ms), so the relative cost is smaller when components do real work or touch the DOM.
- At 60 fps the frame budget is 16 ms, so on a tree this large and a render this broad, renderwise can by itself cause a dropped frame. That is the reason it is development-only.
- The event store is a ring buffer of 5,000 events (`maxEvents`). One full update of this tree fills it, so for huge trees keep recordings short or raise `maxEvents`.

## Not checked

- A real browser (V8 JIT, real layout): jsdom and a shared VM change absolute numbers.
- React 18 (this run used React 19).
- Memory use over a long session.
