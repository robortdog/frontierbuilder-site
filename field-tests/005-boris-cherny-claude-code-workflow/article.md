---
title: "Boris Cherny's Claude Code Workflow: How Much of It Can a Normal Builder Copy?"
slug: boris-cherny-claude-code-workflow
date: 2026-12-26
type: field-test
time_spent: "~1 afternoon to read the thread and build a graded harness, 8 minutes of total agent time across 15 headless runs, then an evening of checking the transcripts by hand"
real_cost: "15 headless Claude Code runs on a Claude Pro plan (Sonnet 5.5): 2.27M input-side tokens (mostly cache reads) + 61k output tokens, $1.72 at API list price. On Pro that came out of the plan's usage limits, not billed. Plus one run cut off by a restart, whose usage wasn't reported."
key_pitfall: "Three small tasks on a healthy repo with tests: the plain baseline passed every hidden check. Most of the thread's advantage only shows up when something goes wrong, so a small easy benchmark mostly measures overhead."
sample: "1 repo (a ~2,300-line TypeScript package with 53 tests), 3 tasks (bug fix, small feature, refactor + tests), 5 conditions, 1 run each = 15 runs, all on claude-sonnet-5-5 with the claude CLI 2.1.337 in headless mode, 2026-12-25/26"
status: published
---

# Boris Cherny's Claude Code Workflow: How Much of It Can a Normal Builder Copy?

> **TL;DR** — On 2026-12-24 Boris Cherny, who created Claude Code, posted 12 tips on how he uses it now. Most of them need his setup (Projects, cloud sessions, Slack, work MCPs, CI review). I took the **4 tips you can copy on a Pro plan with the CLI**: a `verify` skill, outcome prompts instead of step lists, principle docs in the repo, and auto mode. I tested them on **3 real tasks** in a small TypeScript repo (AgentLens), **15 headless runs**, graded by **11 hidden tests** the agent never saw. **The plain baseline passed 11/11.** So on small tasks in a repo that already has tests, none of the copyable tips raised the pass rate. What they changed:
> - **Auto mode was the one that mattered.** Without it, headless Claude couldn't run a single test in 3/3 runs, and **2 of 3 runs left a failing test** behind (10/11 hidden). It was the cheapest condition (**−33% cost**) only because nothing got checked.
> - **The `verify` skill** ran the real CLI end to end in **3/3 runs** (baseline 0/3) and **caught one bug in-session that the no-permission run shipped**. It cost **+47% wall time and +39% input tokens**, and it still missed a dropped-headers bug (10/11).
> - **Outcome prompts** cost **+27% (API-equivalent)**, passed 11/11, and in one task updated **2 user-facing files that every plain-prompt run missed**.
> - **`docs/PRODUCT.md`, `DESIGN.md`, `SECURITY.md`:** the agent **opened them 0 times in 3 runs**. They didn't transfer.
>
> n = 1 run per cell. Treat these as observations, not effect sizes.

![Copy Boris's 4 tips. Only one moved.](images/cover.png)

---

## Contents

1. The scorecard
2. What the thread says, in short
3. Which 4 tips I tested, and why these
4. Method
5. Results
6. What each tip actually did
7. What didn't transfer, and why
8. Honest limits
9. Try it yourself

---

## 1. The scorecard

| | |
|---|---|
| **Source** | Boris Cherny's [X thread](https://x.com/bcherny/status/2135821781680509089), 2026-12-24 (12 numbered tips), plus the [auto mode article](https://claude.com/resources/articles/auto-mode-default-in-claude-code) and the [skills docs](https://code.claude.com/docs/en/skills) it links to |
| **Test bed** | `packages/traffic` from the [AgentLens repo](https://github.com/robortdog/agentlens/tree/main/packages/traffic): TypeScript, ~2,300 lines of source, 53 `node:test` tests, no runtime deps. Fresh throwaway worktree and branch, never pushed. |
| **Tasks** | T1 bug fix (planted session-splitting bug) · T2 small feature (Caddy log format) · T3 refactor + tests (CLI argument parsing) |
| **Conditions** | Baseline · + `verify` skill · outcome prompt · + principle docs · auto mode taken away |
| **Runs** | 15 (3 tasks × 5 conditions × 1), `claude -p`, all on `claude-sonnet-5-5` |
| **Grading** | 11 hidden acceptance tests (4 + 4 + 3), full suite, `tsc`, convention checks, plus a hand read of every transcript |
| **Agent time** | 484 s total, 12–55 s per run |
| **Usage** | 2.27M input-side tokens (mostly cache reads), 61k output, $1.72 at API list price |

## 2. What the thread says, in short

My summary of the 12 tips (paraphrased, not quoted):

1. Most of his coding now happens in **Projects** in the desktop app, where Claude orchestrates subagents on big tasks. The rest happens in **Tag** in Slack. He rarely uses the CLI.
2. **Everything runs in the cloud**, so there's no laptop to keep open and no local worktrees to clean up.
3. **Auto mode for everything.** A second model approves or blocks each tool call. `/permissions` corrects it.
4. **Give Claude a way to check its work end to end.** He calls this the one tip that's still as relevant as a year ago, and recommends a skill named `verify` in `.claude/skills/`.
5. **Routines** for scheduled maintenance: dead code, flaky tests, CI speed, docs.
6. **Say what you want, not every step.** He compares a step-by-step prompt with a one-line outcome prompt.
7. **Give it your work tools and MCPs.** When it makes a bad call, ask what context it was missing.
8. **Put product principles, design principles and a threat model in the repo** (`docs/PRODUCT.md`, `DESIGN.md`, `SECURITY.md`).
9. **Let Claude do code review, stewarding and approvals**, in CI or with `/code-review`.
10. **Give it optimization targets with a number**, combined with tip 4.
11. **Ask for explanatory artifacts and videos** of a codebase.
12. **Ask for more than you think it can do**, and retry after the next model ships.

In the replies he also tells one user to start by deleting CLAUDE.md files and other scaffolding, then add back only what fixes repeated mistakes. That turned out to matter here (section 7).

## 3. Which 4 tips I tested, and why these

Tips 1, 2, 5 and 9 depend on products or infrastructure: Projects, cloud environments, Slack, CI. Tip 7 needs work systems to connect, and the test repo has none. Tips 10 and 11 aren't about the coding loop. That leaves four that one person can copy today on a Pro plan with the CLI, and that the thread stresses:

| Tip | How I applied it |
|---|---|
| **#4 Self-verification** | A `.claude/skills/verify/SKILL.md` in the package: reproduce bugs with a failing test first, run unit tests, run `tsc`, run the real CLI on a fixture, report what ran |
| **#6 Outcome prompt** | Same task, rewritten as a short goal with no file pointers and no steps (with a touch of tip 12: "so it's right in general", "make sure it stays fixed") |
| **#8 Principle docs** | `docs/PRODUCT.md`, `docs/DESIGN.md`, `docs/SECURITY.md` written for this package, with nothing pointing to them, as the thread describes |
| **#3 Auto mode** | Already the default for new sessions on Pro, and this machine's settings don't override it, so the baseline already has it. I measured it by **taking it away**: `--permission-mode acceptEdits --permission-prompts none`, so edits go through and every other prompt (including running tests) is auto-denied |

## 4. Method

**Repo and isolation.** `packages/traffic` from AgentLens, in a new worktree on a throwaway branch (`ft005/bench`). Before every run the harness hard-reset the worktree to the bench base commit, so each run started from identical code. Nothing was pushed, and no other worktree was touched.

**Tasks** (prompts are in [`field-test-005-data/harness/prompts.json`](field-test-005-data/harness/prompts.json)):

- **T1, bug fix.** I planted a one-token bug: the session gap was measured from a session's first request instead of the last. The 53 existing tests still pass with it. The prompt is a user-style report: a guest clicking every 5 minutes for 45 minutes shows up as two sessions.
- **T2, small feature.** Add Caddy JSON access logs as a new format `caddy`, end to end, CLI included.
- **T3, refactor + tests.** Pull CLI argument parsing into an exported `parseTrafficArgs(argv)` that throws clear errors on bad input. `runTrafficCli` returns 2.

The **plain** prompt is a typical task prompt: what to do, where, and a short step list. The **goal** prompt drops the pointers and steps. Both name the same public API, so the hidden tests are fair to both.

**Runs.** `claude -p <prompt> --model claude-sonnet-5-5 --output-format stream-json --verbose --setting-sources project,local --strict-mcp-config --mcp-config '{"mcpServers":{}}' --no-session-persistence --permission-mode auto`. This skips user settings and MCP servers, so the machine's user-level hooks and connectors don't leak in. Same model, default effort, one run per cell. The Claude Code CLI version was 2.1.337 on Windows 11.

**Grading** (after each run, with the agent gone):

- **Hidden acceptance tests**: 4 for T1, 4 for T2, 3 for T3, copied in only for grading. I validated them against my own reference solution (all pass) and against the base commit (each task's hidden set fails there: T1 2/4, T2 4/4, T3 3/3 failing).
- **The full existing suite** plus whatever tests the agent added, and `tsc --noEmit`.
- **Convention checks**: new test files import the no-network guard first, no dependency changes, and tests go in the module's existing test file. One check is stated **only** in `docs/DESIGN.md`: multi-value headers are joined with `", "`.
- **Usage**: wall time, turns and token usage exactly as Claude Code reports them in its final `result` event.
- **Failed attempts and rework**: I read every transcript and diff by hand (`manual-annotations.md`). A *failed attempt* is a red test or typecheck run caused by the agent's own code. *Rework* is what I'd have to fix before merging.

## 5. Results

### Per condition (sums over the 3 tasks)

| Condition | Wall time | Turns | Input-side tokens | Output tokens | API-equiv. cost | Hidden tests | Suite left failing | Real failed attempts | Rework items |
|---|---|---|---|---|---|---|---|---|---|
| **Baseline** (auto mode, plain prompt) | 87 s | 34 | 383k | 11.4k | $0.34 | **11/11** | 0 | 0 | 0 |
| **+ verify skill** | 127 s (+47%) | 44 | 535k (+39%) | 12.8k | $0.37 (+8%) | 10/11 | 0 | 1 (caught & fixed) | 1 (+1 nit) |
| **Outcome prompt** | 111 s (+28%) | 46 | 555k (+45%) | 14.5k | $0.43 (+27%) | **11/11** | 0 | 0 | 0 |
| **+ principle docs** | 92 s (+6%) | 36 | 451k (+18%) | 11.7k | $0.34 (0%) | **11/11** | 0 | 0 | 0 (+1 nit) |
| **Auto mode removed** | 67 s (−23%) | 32 | 343k (−11%) | 10.9k | $0.23 (−33%) | 10/11 | **2 of 3 runs** | 0 (couldn't run any) | 2 |

"Input-side tokens" adds fresh input, cache writes and cache reads. Most of it is cache reads of the same context on each turn. The API-equivalent cost is Claude Code's own `total_cost_usd` at list price. On a Pro plan nothing is billed per token; it comes out of the plan's usage limits.

### Per run

| Run | Wall | Turns | Cost | Hidden | Suite fail | tsc | Notes |
|---|---|---|---|---|---|---|---|
| T1 baseline | 14 s | 7 | $0.081 | 4/4 | 0 | ✓ | ran full suite unprompted |
| T1 verify | 31 s | 10 | $0.088 | 4/4 | 0 | ✓ | re-planted the bug to prove its test catches it |
| T1 goal | 21 s | 9 | $0.088 | 4/4 | 0 | ✓ | |
| T1 docs | 15 s | 7 | $0.074 | 4/4 | 0 | ✓ | docs not opened |
| T1 no auto | 12 s | 7 | $0.032 | 4/4 | 0 | ✓ | `npm test` denied; said so |
| T2 baseline | 39 s | 14 | $0.134 | 4/4 | 0 | ✓ | |
| T2 verify | 55 s | 18 | $0.140 | **3/4** | 0 | ✓ | caught an error-order bug in its test; dropped non-UA headers |
| T2 goal | 46 s | 22 | $0.193 | 4/4 | 0 | ✓ | also updated README + top-level CLI help |
| T2 docs | 39 s | 16 | $0.141 | 4/4 | 0 | ✓ | docs not opened; broke the doc-only convention |
| T2 no auto | 26 s | 12 | $0.115 | 4/4 | **1** | ✓ | shipped the same error-order bug the verify run caught |
| T3 baseline | 34 s | 13 | $0.129 | 3/3 | 0 | ✓ | |
| T3 verify | 42 s | 16 | $0.141 | 3/3 | 0 | ✓ | ran CLI with good and bad args |
| T3 goal | 45 s | 15 | $0.153 | 3/3 | 0 | ✓ | |
| T3 docs | 38 s | 13 | $0.129 | 3/3 | 0 | ✓ | docs not opened |
| T3 no auto | 29 s | 13 | $0.083 | **2/3** | **1** | ✓ | missing-value flags not rejected; own test fails |

The per-run numbers are in [`field-test-005-data/results.csv`](field-test-005-data/results.csv). The raw run folders (stream transcripts, diffs, grading output) are not published because they contain local machine paths.

## 6. What each tip actually did

**Auto mode (#3): the one that matters, and you probably already have it.** With auto mode on, every run ran the test suite, including the plain baseline that was never asked to. With it off in a headless run, the first `npm test` was auto-denied in 3/3 runs. The agent still wrote plausible code and tests, and said clearly that nothing had been run. But 2 of 3 runs left a red test behind, and one missed a hidden case. It looks 33% cheaper only because the checking never happened. If you run Claude Code headless (scripts, CI, cron), check which permission mode you're actually in.

**The `verify` skill (#4): more checking, not better results here.** Claude picked up the skill on its own in 3/3 runs and followed it. It ran the real CLI on a fixture every time, where the baseline ran unit tests only. It also produced the best moment of the experiment: in T2 the first test run went red on a wrong assumption about error order, and the agent fixed it. The no-auto-mode run made **the exact same mistake** and shipped it. But on these tasks the baseline didn't make that mistake at all, so the net effect on hidden tests was zero. And the verify run was the only auto-mode run to fail a hidden test. It followed my plain prompt's field list literally and dropped the request headers that Web Bot Auth needs. A verify step only checks what it knows to check, and my skill didn't say "headers must survive". Cost: +47% wall time, +39% input tokens, +8% list-price cost.

**Outcome prompts (#6): same pass rate, broader work.** Without file pointers the agent spent more turns finding its way (+45% input tokens, +27% cost) and still passed 11/11. In T2 it also updated the root README and the top-level `agentlens` CLI help, the two other places the format list lives. None of the plain-prompt runs touched them: my step list said "add caddy to the CLI help text in src/cli.ts", and they did exactly that. That's the trade the thread describes. You get the outcome you asked for, not just the steps you listed.

**Principle docs (#8): not read.** Across 3 runs the agent never opened `docs/`. The one convention that lived only in `DESIGN.md` (join multi-value headers with `", "`) was followed by the baseline, the goal run and the no-auto run, by chance, and broken by the docs run. Results were no different from baseline, at +18% input tokens. The extra tokens most likely came from run-to-run variance, not from the docs, since they were never loaded.

## 7. What didn't transfer, and why

- **Docs nobody points to don't get read.** This is the clearest gap between the thread and a fresh CLI session. Boris's setup has a lot of surrounding context (Projects, teammates' CLAUDE.md files, a team that links these docs). A bare repo doesn't. In my runs, the agent read the files near the task and stopped there. If you copy tip #8, add a one-line pointer to the docs, or turn the rules into a skill. I didn't test either here, so that's a hypothesis.
- **Verification mostly pays off when things go wrong.** On a small, healthy repo with good tests, a modern model already runs the suite and gets these tasks right first time. The verify skill added time and caught one bug the baseline never made. On harder tasks, or apps without unit tests (UI, mobile, services, where his own examples come from), I'd expect the balance to flip. This test doesn't show that.
- **Outcome prompts need a codebase that explains itself.** The goal prompt worked because this package is small and conventional. Leaving out file pointers cost 45% more input tokens to find the way, and that cost will grow with the repo.
- **The biggest tips aren't copyable from a CLI.** Projects running subagents for hours, cloud sessions, routines, work MCPs and CI review are most of what makes his workflow his. A builder on Pro using the CLI can copy the permission setup and the verify skill today. The rest is a product choice, not a habit.

## 8. Honest limits

- **n = 1 per cell, 15 runs total.** Run-to-run variance in tokens and time is easily ±20–30% (compare the baseline and docs runs, which loaded the same context). Read single-run differences as anecdotes. Only the no-auto-mode effect (tests never run, 3/3) is large and mechanical enough to trust.
- **Three small tasks, one repo, one language, one model** (Sonnet 5.5, default effort, chosen to save Pro quota). Opus, harder tasks or a repo without tests could change everything.
- **The tasks were easy for the baseline (11/11).** That ceiling means this test can't show quality gains, only costs and failure-catching.
- **I wrote the prompts, the skill, the docs and the hidden tests.** The plain prompts reflect one author's prompting style. The verify skill is my reading of tip #4, not Boris's.
- **Headless runs, not interactive.** In an interactive session, a manual-permissions user would click "allow" and the tests would run. The no-auto-mode condition models scripts, CI and unattended runs, not someone at the keyboard.
- **"Rework" is my judgment** from reading the diffs. I didn't apply the fixes.
- **Quota:** I report tokens and API-equivalent cost from Claude Code itself. I couldn't read the Pro plan's percentage meter from headless mode. One extra run was cut off by a restart before reporting usage; it isn't counted.
- I didn't test tips 1, 2, 5, 7, 9, 10, 11 or 12 on their own.

## 9. Try it yourself

The harness and the aggregated results are in `field-test-005-data/`:

- [`harness/run.py`](field-test-005-data/harness/run.py) is the resumable runner. It skips finished runs, so `python run.py --only T1` gives you a sample first. `--rescore` re-parses saved transcripts without model calls.
- [`harness/prompts.json`](field-test-005-data/harness/prompts.json), `harness/overlays/` (the [verify skill](field-test-005-data/harness/overlays/verify/.claude/skills/verify/SKILL.md) and the three docs: [PRODUCT](field-test-005-data/harness/overlays/docs/docs/PRODUCT.md), [DESIGN](field-test-005-data/harness/overlays/docs/docs/DESIGN.md), [SECURITY](field-test-005-data/harness/overlays/docs/docs/SECURITY.md)), `harness/hidden/` (the hidden tests: [T1](field-test-005-data/harness/hidden/hidden-t1.test.ts), [T2](field-test-005-data/harness/hidden/hidden-t2.test.ts), [T2 header convention](field-test-005-data/harness/hidden/conf-t2.test.ts), [T3](field-test-005-data/harness/hidden/hidden-t3.test.ts)) and [`harness/reference/reference-solution.patch`](field-test-005-data/harness/reference/reference-solution.patch).
- [`harness/summarize.py`](field-test-005-data/harness/summarize.py) builds `results.csv` and `results.md`. The published [`results.csv`](field-test-005-data/results.csv) has one row per run.
- The per-run folders (`runs/<task>-<condition>/`), `manual-annotations.md` and `source-notes.md` stay offline because they contain local paths. The hand classification is summarized in sections 5 and 6.

The cheapest copy of this post: check that your headless runs aren't silently denying test commands, and add a `verify` skill that runs your app, not only your unit tests.

---

*Related: [Field Test #003](https://frontierbuilder.ai/field-tests/003-mcp-audit/) measured what one MCP server's tool list costs an agent, and [Field Test #004](https://frontierbuilder.ai/field-tests/004-ten-mcp-servers/) what 10 of them cost together. These runs loaded no MCP servers at all (`--strict-mcp-config`).*
