// Only what bin.ts uses, so this package does not need @types/node just to build its types.
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function writeFileSync(path: string, data: string): void;
}
declare module "node:path" {
  export function resolve(...paths: string[]): string;
}
declare module "node:url" {
  export function pathToFileURL(path: string): { href: string };
}
declare const process: { argv: string[]; exitCode?: number; cwd(): string };
