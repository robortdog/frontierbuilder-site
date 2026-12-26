# @agentlens/traffic: design conventions

- Every log format is one `parseX(text): ParseResult` in `src/parsers/index.ts`, registered in `LogFormat`, `LOG_FORMATS`, `parseLog` and the CLI help text.
- `LogRecord.headers` keys are **lower-cased**. Formats that log multi-value headers as arrays join the values with `", "` (same as HTTP folding). Use the real client IP when a proxy-resolved field exists, falling back to the socket address.
- Timestamps are converted to ISO 8601 UTC with `parseFlexibleTime` where possible.
- Pure functions in `src/`; side effects (files, console, exit codes) stay in `cli.ts`.
- **Tests**: `node:test` + `node:assert/strict`, run with `npx tsx --test test/*.test.ts`. Every test file starts with `import "./no-network.js";`. Put tests for a module in its existing `test/<module>.test.ts`; create a new file only for a module that has none.
- **No new dependencies** (runtime or dev). Use the Node standard library.
