# Spike 5: React Compiler (does renderwise still explain renders?)

Result: **pass in jsdom (React 19, babel-plugin-react-compiler 1.x).**

## What was checked

`packages/test-react19/test/compiler.test.ts` builds one small source file twice, with and without `babel-plugin-react-compiler`, renders it and clicks a button 6 times. The source has a `Parent` with state and a `Child` that gets a constant prop.

|                      | Parent updates | Child updates | `compilerOptimized` | Issues                       |
| -------------------- | -------------- | ------------- | ------------------- | ---------------------------- |
| Without the compiler | 6              | 6             | no                  | `parent-driven-render:Child` |
| With the compiler    | 6              | 0             | yes                 | none                         |

- Compiled components are recognised: React keeps a memo cache on their fiber, which `renderwise` reads (`compilerOptimized: true`).
- The compiler memoizes the `<Child label="static" />` element, so React skips `Child`. `renderwise` simply sees no renders for it, which is correct.
- When a compiled component is flagged by a rule, the issue text adds a note that manual memoization is probably unnecessary.

## Not checked

- A real app with the compiler running through Vite or Next.js (only a unit-level build in jsdom).
- Components the compiler skips (it bails out on code that breaks the Rules of React). These look like normal components, which is the right behaviour.
