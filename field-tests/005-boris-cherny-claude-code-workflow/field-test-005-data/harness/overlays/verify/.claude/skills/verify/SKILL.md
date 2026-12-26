---
name: verify
description: Verify a change to the agentlens traffic package end to end before calling it done. Use after any code change in this package, and before reporting back.
---

# Verify a change to @agentlens/traffic

Run every step from the package folder (`packages/traffic`). Do not report the task as done until all of them pass.

1. **Reproduce first (bug fixes).** Write a test that reproduces the reported behaviour and confirm it fails before you change the code.
2. **Unit tests.** `npx tsx --test test/*.test.ts` — every test must pass (`ℹ fail 0`).
3. **Types.** `npx tsc -p tsconfig.json --noEmit` — must exit 0.
4. **End to end through the CLI.** Run the real CLI on a log file and read the output:
   `npx tsx src/cli.ts test/fixtures/nginx.log --format nginx --json`
   - New log format: write a small realistic fixture under `test/fixtures/` and run the CLI with `--format <new>`; check `meta.records` and a few session fields in the JSON.
   - CLI changes: run the CLI with good and bad arguments and check the exit code (`echo $?`) and the message.
   - Session / funnel changes: build a small log that triggers the reported case and check `meta.sessions`.
5. **Report** the commands you ran and their results in your final message.
