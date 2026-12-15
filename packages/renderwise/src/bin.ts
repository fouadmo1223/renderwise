#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { main } from "./cli";

process.exitCode = main(process.argv.slice(2), {
  readFile: (p) => readFileSync(p, "utf8"),
  out: (t) => console.log(t),
  err: (t) => console.error(t),
});
