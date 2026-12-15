# Notes for Claude (and other coding agents)

This project is **renderwise**, an npm package that explains why React components re-render.

**Keep the README up to date.** Whenever you add or change a feature, option, issue rule, package or known limitation:

1. Update the hand-written parts of `README.md` (What you get, Known limitations, Roadmap).
2. Document new options in `OPTION_DOCS` (`packages/panel/src/start.ts`) and new rules in `ISSUE_RULES` (`packages/core/src/issues.ts`) and `RULE_ADVICE` (`apps/docs-ui/src/content.ts`, the demos' Docs tab). TypeScript forces this.
3. Run `pnpm readme` to regenerate the tables, then `pnpm test`. The README test fails if a generated section is stale.

Other rules: never invent a render cause (say "unknown"); never recommend `memo`/`useMemo`/`useCallback` blindly (say when NOT to use them); web UI must use custom-styled dropdowns (no native `<select>`) and themed scrollbars; commit messages are short and human-sounding with no AI attribution.
