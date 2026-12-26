---
title: "Did Bun 1.5's AOT Compiler Really Cut Claude Code's Memory and CPU by 40%? (Windows)"
slug: quick-bun-claude-code
date: 2026-12-26
type: quick-test
time_spent: "1 short session of benchmark runs: 3 builds x (--version x15, --help x15, 30 s idle x7, tiny prompt x5)"
real_cost: "10 short Sonnet calls, API-equivalent $0.08. Everything else ran locally."
key_pitfall: "The ~40% holds for short sessions on Windows, but 2.1.337 (JIT) and 2.1.339 (AOT) are adjacent releases, not one codebase compiled two ways, and long sessions were not tested."
sample: "Claude Code 2.1.337 (last JIT), 2.1.339 (first AOT), 2.1.340; official win32-x64 npm packages; one Windows 11 PC; n=5-15 per condition."
harness: "frontierbuilder-mcp repo, field-tests/bun-claude-code/ (PR #5)"
status: published
---

# Did Bun 1.5's AOT Compiler Really Cut Claude Code's Memory and CPU by 40%? (Windows)

## The claim
Bun's v1.5 release post (2026-12-18) says Claude Code "used to run on Bun's JIT. In v2.1.339, it switched to Bun's ahead-of-time (AOT) compiler." It also says that "compiling Claude Code ahead of time cut its memory and CPU usage by 40%." The post lists four numbers: 40% less memory, 40% less CPU, 20% faster startup and a 22% smaller binary.

The post does not say what workload, OS or session length these numbers come from. Bun is owned by Anthropic, so these are first-party numbers. The Product Hunt launch for Bun 1.5 (2026-12-25, #2 of the day) has only the tagline "Compile TypeScript and JavaScript to native executables" and makes no Claude Code claim. The 40% figure comes from Bun's blog and the press coverage that repeated it.

## Method
- **Builds:** I compared Claude Code 2.1.337, the last JIT build, with 2.1.339, the first AOT build. Version 2.1.338 was never published. I added 2.1.340 as a second AOT data point. All three are the official `@anthropic-ai/claude-code-win32-x64` npm packages, extracted to a temp folder. The global install, PATH and settings were not touched, and auto-updates were disabled.
- **Confirming the switch:** the 2.1.337 binary contains 4,240 embedded `// @bun` JS modules and 2.1.339 contains 7.
- **Workloads:**
    - `--version` ×15
    - `--help` ×15, used as the cold-startup proxy
    - a headless session that starts and then idles for 30 s, ×7, with no model call
    - a tiny `claude -p` "reply OK" prompt on Sonnet, ×5 per build
- **Isolation:** no MCP servers, no user hooks or plugins, an empty working directory, and builds run interleaved.
- **Measurement:** each run happens inside a Windows Job Object, which captures CPU time for the whole process tree, peak working set (RSS) and the average of RSS samples taken every 50 ms.
- **Quota used:** 10 short Sonnet calls (reported API-equivalent cost $0.08).

## Claim vs measured (medians, Windows 11, 2.1.337 → 2.1.339)
| | Bun's claim | Measured here |
|---|---|---|
| Memory | −40% | Peak RSS −39% (idle) / −41% (prompt). Average RSS −36% (idle) / −33% (prompt). |
| CPU | −40% | −37% (30 s idle) / −47% (tiny prompt) / −56% (`--help`) |
| Startup | −20% faster | `--help` 212 → 135 ms (−36%). `--version` is a fast path (−4%). |
| Binary size | −22% | 381.0 → 298.6 MB (−21.6%) |

Spread:
- Memory was very tight, with an idle peak-RSS IQR of 206.0–206.6 MB vs 125.6–127.0 MB.
- CPU was noisier. The idle IQR was 813–1188 ms vs 406–688 ms, but the ranges did not overlap on the prompt runs.
- 2.1.340 matched 2.1.339 within noise.
- The end-to-end time for a prompt barely moved (−7%), because API latency dominates it.

**Verdict:** on this Windows PC, for short sessions, the claim holds. The memory and CPU cuts are about 40%, startup improved more than the claimed 20%, and the binary size cut matches exactly.

## Limits
- The JIT and AOT builds are adjacent Claude Code releases, not the same code compiled two ways, so app changes in 2.1.338 and 2.1.339 are mixed in.
- I only tested short sessions. Long interactive sessions, heavy tool use, the TUI and heap growth over hours were not tested. Bun's own server benchmarks show the JIT catching up after warm-up, so long-run CPU could come out differently.
- One machine with n=5–15 per condition. Windows counts CPU time in 15.6 ms ticks.

Scripts and raw data: [`frontierbuilder-mcp/field-tests/bun-claude-code/`](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/bun-claude-code-field-test/field-tests/bun-claude-code) ([PR #5](https://github.com/robortdog/frontierbuilder-mcp/pull/5)). `bench.py` runs the workloads, `summarize.py` builds the tables, and the per-run rows are in `raw/*.csv`.
