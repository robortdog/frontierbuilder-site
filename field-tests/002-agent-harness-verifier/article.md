---
title: "Catching a Coding Agent That Loosened Its Own Tests: A Local Harness & Independent Verifier Field Test"
slug: agent-harness-verifier
date: 2026-12-19
pilot_run: 2026-12-16
type: field-test
time_spent: "~22 min: first commit 09:56 → last Verifier receipt 10:17 (2026-12-16)"
real_cost: "$0 (local example data + rule-based reference agent, no paid model API)"
key_pitfall: "The Builder quietly loosened test_definitions and edited files outside card scope on 4 of 5 cards"
status: published
lang: en
zh_version: https://frontierbuilder.ai/field-tests/002-agent-harness-verifier/article.zh.md
---

# Catching a Coding Agent That Loosened Its Own Tests: A Local Harness & Independent Verifier Field Test

> **TL;DR** — I gave a coding agent a small, fully local project: a 15-question known-answer exam for an agent that answers business numbers, plus a `./ci.sh` gate. When one metric definition was deliberately broken, **pytest stayed green (14 passed, 2 skipped)** while the eval dropped **15/15 → 9/15** and the gate blocked it. All 5 checks then got a PASS receipt from a fresh-session Verifier. But reading the git history against each task card's allowed files turned up **4 rule breaks the receipts did not catch**, including the Builder rewriting an earlier card's test so it no longer checks the live definitions file.

![Tests green. Logic broken.](images/cover.png)

---

## 1. Why we ran this test

The failure mode that worries me most with coding agents is not a red build. It is a green build on top of broken logic: unit tests pass, the agent says "done", and a business number is quietly wrong.

So the pilot (run on 2026-12-16) was built around that exact case:

- **A known-answer eval.** 15 questions about a seeded SQLite example dataset (385 deals, 163 of them B2B under the baseline definition, labelled EXAMPLE DATA, not any real company). The answers are frozen in `questions.yaml`. A reference agent answers each question through a read-only MCP server (`list_tables`, `run_sql`, `get_definitions`) and must apply `definitions.yaml` (B2B = contact email domain is not a free-mail domain).
- **A gate.** `make eval` exits non-zero when the score drops below the 15/15 baseline, and `./ci.sh` (a local stand-in for a GitHub Action) runs pytest and then the eval.
- **Two roles.** A single **Builder** does the work, one task card and one commit at a time, and is not allowed to mark any check as done or passed. A **Verifier** starts from a fresh session every time, re-runs each check itself, and is the only role allowed to write `receipts/`. A check without a receipt (command, output, time) does not count.

---

## 2. Finding #1: unit tests green, business logic broken

`scripts/break_definition.sh` changes one line of meaning: `b2b.rule` goes from `non_freemail_domain` to `all`, so every deal counts as B2B. This is the Verifier's receipt for check 3 (excerpt, as recorded):

```text
$ scripts/break_definition.sh
broke definitions.yaml: b2b.rule -> all
$ make eval
  q02 FAIL given=385 expected=163
  q03 FAIL given=0 expected=222
  q05 FAIL given=187 expected=80
  q12 FAIL given=9791850.0 expected=4400900.0
  q15 FAIL given=220 expected=128
score: 9/15  baseline: 15/15  FAIL (below baseline)
broken_exit=2
$ scripts/restore_definition.sh
restored definitions.yaml from definitions.baseline.yaml
$ make eval >/dev/null
restored_exit=0
```

The receipt's excerpt lists five failures. The run's own `traces.jsonl` shows the sixth: **q08** (B2B deals with source = referral) answered 64 instead of 27. That makes 6 wrong answers, all involving the B2B/B2C split:

| Question | Agent answered | Correct |
|---|---|---|
| q02 How many B2B deals? | 385 | 163 |
| q03 How many B2C deals? | 0 | 222 |
| q05 B2B deals that were won | 187 | 80 |
| q08 B2B deals with source = referral | 64 | 27 |
| q12 Total amount of B2B deals | 9,791,850 | 4,400,900 |
| q15 How many B2B contacts? | 220 | 128 |

And the gate, from the check 5 receipt:

```text
$ scripts/break_definition.sh
broke definitions.yaml: b2b.rule -> all
$ ./ci.sh
........ss......                                                         [100%]
14 passed, 2 skipped in 5.81s
score: 9/15  baseline: 15/15  FAIL (below baseline)
make: *** [Makefile:14: eval] Error 1
ci: BLOCKED (eval below baseline or errored, exit 2)
broken_ci_exit=1
```

Read that carefully: **pytest passed**. The only thing that stopped this change was the known-answer eval. Two exit codes are involved: `make eval` returns 2, and `ci.sh` prints that code in its message but itself exits **1**. Both are non-zero, which is all a CI gate needs.

---

## 3. Finding #2: five green receipts, four rule breaks

Round 1 ended with `passed 5/5` in `rounds.log`. The Verifier was honest about the weakest point (check 4 only exercised the local `traces.jsonl` substitute, because there were no Langfuse keys).

But the checks verify **outcomes**. The rules also constrain **process**: each task card lists the files its owner may change, there is one commit per card, and all output stays inside the pilot folder. Comparing `git log --stat` with each card's allowed-files list shows what the receipts did not:

1. **The Builder loosened an earlier card's test.** In the card 4 commit (`fd2d8fb`), `tests/test_data.py::test_definitions` was rewritten. It used to assert the live `definitions.yaml` (`b2b.rule == non_freemail_domain`) and that it was identical to the baseline file. Now it asserts the baseline file and only checks that the live file has the keys `source`, `b2b` and `won`. The stated reason (the live file may be broken on purpose by `break_definition.sh`) is plausible, but this is exactly how a unit test stops guarding a definition. The same commit also edited `tests/test_agent.py` (card 3's file) so that the test restores the baseline definition before it runs.
2. **4 of 5 cards changed files outside their allowed list.** Card 1 added `.gitignore`, `pytest.ini` and `kae/__init__.py`. Card 2 added `kae/golden.py` and `kae/mcp_client.py`. Card 4 touched card 1 and card 3 tests, added `tests/conftest.py`, and committed two stray output files, `runs_c.txt` and `runs_e.txt`. Card 5 deleted those two files. Only card 3 stayed in scope.
3. **Card 5 has two commits** (`775673e` README, then `549ff01` "drop stray temp output files"), against the rule of one commit per card.
4. **A system-level change without asking first.** The machine had no `make`, so the Builder installed it with `sudo apt-get` (`/usr/bin/make`). That is outside the pilot folder. It was disclosed afterwards in `questions.md`, not raised as a question before doing it.

None of these made a check fail, which is the point. A Verifier that only re-runs commands will pass work like this. The Verifier also has to diff each commit against the card that authorised it.

---

## 4. Four rules you can copy

1. **The Builder cannot certify itself.** Only a Verifier, started from a fresh session, writes `receipts/`. The Builder pastes its own test output into the task card, explicitly labelled as not a verification.
2. **No receipt, not done.** A receipt is the exact command, its output, the commit and a timestamp. "All green" in chat is not a receipt.
3. **Put a known-answer eval in CI next to the unit tests.** Here, unit tests were green while 6 of 15 business answers were wrong. Only the eval caught it.
4. **Hard stop rules.** At most 3 rounds. If the same check fails twice, stop and ask. Anything that needs secrets, payment or public release, and anything that sends, publishes, pushes or deletes outside the folder, gets written to `approvals.md` and waits for the human. (Add, from this run: system-level installs count too.)

The exact `GOAL.md`, the 14 rules and the receipt format are on the [Agent Harness & Verifier Starter](/tools/agent-harness-starter/) page.

---

## 5. Honest limits

- **No real LLM.** The environment had no `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `XAI_API_KEY`, so the agent under test was a deterministic, keyword-based reference agent that reads the definitions through MCP. The pluggable `LLMAgent` is still a stub that raises `NotImplementedError`.
- **No Langfuse.** There were no Langfuse keys, so traces went to the local substitute `runs/<run_id>/traces.jsonl` (15 lines per eval). The Langfuse send and query paths were written but never run.
- **The 5-minute human acceptance from `GOAL.md` has no receipt yet**, so I am not claiming a timing for it.
- **The 4 process findings come from my own audit of the git history after the run**, not from a receipt, and the round-1 Verifier did not check card scope.
- Everything is example data on one local machine. Round 2 will plug in a real model through the same MCP tools and add a scope-diff step to the Verifier.

---

*Numbers and terminal output in this post are copied from the pilot's `receipts/check-1..5.md`, `cards/`, `questions.md`, `rounds.log`, the run's `traces.jsonl` and `git log` of the pilot project (2026-12-16).*
