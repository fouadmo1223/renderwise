// Only what bin.ts uses, so this package does not need @types/node just to build its types.
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
}
declare const process: { argv: string[]; exitCode?: number };
