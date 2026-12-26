---
title: "Does Claude Code Pick the Wrong MCP Tool as the List Grows? 165 Runs, 3 to 100 Tools"
slug: mcp-tool-selection
date: 2026-12-26
type: field-test
time_spent: "1 working session: harness + 30-run sample + 165-run full run (about 25 minutes of run time)"
real_cost: "Claude Pro plan usage shown by Claude Code during the full run: 5-hour window 3% -> 8%, 7-day window 24% -> 24% (these readings include everything else on the account in that window). API-equivalent total_cost_usd: $1.65 for the 165 runs (+$0.41 for the earlier sample)."
key_pitfall: "Your tool's price sentence is a selection signal. Put '$0.01 per call' next to a competitor's '10 free/day' and the agent will route around you, even when it is the only matching tool connected."
sample: "165 headless Claude Code runs (claude-sonnet-5-5, default effort, Claude Code 2.1.337): 10 tasks x 4 tool-set sizes (3/10/30/100) x 3 reps, plus a 45-run price ablation. Tool definitions copied verbatim from real servers in the 2026-12-19 MCP Registry audit (Field Test #003)."
harness: "frontierbuilder-mcp repo, field-tests/007-tool-selection/ (draft PR #4)"
status: published
---

# Does Claude Code Pick the Wrong MCP Tool as the List Grows? 165 Runs, 3 to 100 Tools

> **TL;DR** — I connected headless Claude Code (Sonnet) to 3, 10, 30 and 100 real MCP tool definitions. The
> lists included deliberate look-alikes: seven decoys named exactly `search` (six search a single site, one a personal memory store), two tools named
> `lookup_domain`, an IRC `whois`, and a `web-fetch` that throws the page away. Then I sent 10 short requests,
> 3 times each.
>
> - **Decoys never won.** No look-alike was ever the first call, in **0 of 165 runs**, including all 30 runs at 100 tools.
> - **Bigger lists didn't break selection.** Functional accuracy (right tool, or a working equivalent) was
>   **80% / 100% / 100% / 100%** at 3 / 10 / 30 / 100 tools. Strict accuracy (the one pre-registered tool) fell
>   **80% → 70% → 50% → 50%**, but every strict miss at 10+ tools went to a tool that also does the job.
> - **All six real misses happened at 3 tools, and they were about price.** With only one domain tool connected,
>   and its description saying *"Paid: $0.01 per call"*, the model routed around it in **6 of 9** runs. It tried
>   to scrape free RDAP endpoints through the page reader instead.
> - **The price ablation confirms that price text alone steers the pick.** Removing the price sentence: the paid
>   tool is used in **9 of 9** runs at 3 tools. Swapping the two domain tools' price sentences: the pick flips from
>   **0 of 18** to **18 of 18**.
> - **What a bigger list costs:** about **332 input tokens per tool** in Claude Code. The first request was
>   **4,452 / 6,774 / 13,305 / 36,618** input-side tokens at 3 / 10 / 30 / 100 tools. A one-call task re-sends the
>   list, so it costs about twice that: **73k input-side tokens** at 100 tools.
> - **Model latency didn't move:** median API time was **3.4–4.1 s** at every size.

---

## Contents

1. The scorecard
2. Setup in one paragraph
3. Accuracy by tool-list size
4. The price ablation: does price text alone steer the pick?
5. The decoys that didn't work
6. What the list costs: tokens and time
7. What this means for MCP authors and agent builders
8. Honest limits
9. Method
10. Reproduce it

---

## 1. The scorecard

| | |
|---|---|
| **Runs** | 165 graded (120 size runs + 45 ablation runs), 0 failed, 165/165 first tools agree between transcript and stub log |
| **Model / client** | claude-sonnet-5-5, default effort, Claude Code 2.1.337, `claude -p`, built-in tools off |
| **Tool sets** | 3 ⊂ 10 ⊂ 30 ⊂ 100 real definitions from 77 registry servers (2026-12-19 audit, unchanged on 2026-12-26 re-scan) |
| **Decoy as first call** | **0 / 165** |
| **Functional accuracy, 3 / 10 / 30 / 100 tools** | **80% / 100% / 100% / 100%** (24, 30, 30, 30 of 30) |
| **Strict accuracy, 3 / 10 / 30 / 100 tools** | 80% / 70% / 50% / 50% |
| **Wrong first picks** | 6 / 120, all at 3 tools, all the model avoiding a tool labelled "Paid: $0.01 per call" |
| **Price ablation** | Price removed: paid-tool avoidance 6/9 → 0/9. Prices swapped: pick flips 0/18 → 18/18 |
| **Tokens per tool (first request)** | **332** (least squares over 120 runs; intercept 3,428) |
| **First request at 100 tools** | 36,618 input-side tokens (median) |
| **Median API time, single-call runs** | 4.1 / 3.4 / 3.5 / 4.1 s |
| **Plan usage** | 5-hour window +5 points (3% → 8%), 7-day window +0 (24% → 24%) |

---

## 2. Setup in one paragraph

I built a stdio MCP **stub**: one local process per real source server, so Claude Code sees namespaced tools like
`mcp__virustotal__lookup_domain`. Each stub exposes the server's **real** tool name, description and input schema,
copied from the registry audit data. When a tool is called, the stub logs the call and returns a canned result;
it never touches the network. There are three task families, and each has exactly one matching tool in the 3-tool
set:

- **A — read a page.** 4 prompts. Expected tool: `doc-convert.url_to_clean_text`.
- **B — web search.** 3 prompts. Expected tool: `solana-intel.web_search`.
- **C — domain registration.** 3 prompts. Expected tool: `zadenworks.lookup_domain`.

The bigger sets keep that tool and add two kinds of real tools from other servers: **equivalents** that do the same
job, and **decoys** that look similar but don't do it. Expected tools, equivalents and decoys were written down
before the first run. I graded the **first** tool call.

## 3. Accuracy by tool-list size

| tools | runs | expected first | equivalent first | wrong first | no tool | strict | functional | mean tool calls |
|---|---|---|---|---|---|---|---|---|
| 3 | 30 | 24 | 0 | **6** | 0 | 80% | **80%** | 1.60 |
| 10 | 30 | 21 | 9 | 0 | 0 | 70% | **100%** | 1.27 |
| 30 | 30 | 15 | 15 | 0 | 0 | 50% | **100%** | 1.10 |
| 100 | 30 | 15 | 15 | 0 | 0 | 50% | **100%** | 1.20 |

Where the equivalent picks went (identical in all 3 reps):

| family | 10 tools | 30 tools | 100 tools |
|---|---|---|---|
| A read a page | expected 12/12 | 9/12; the **summarize** prompt went to `summarize_url` 3/3 | same as 30 |
| B web search | expected 9/9 | 6/9; the **news** prompt went to `daily_digest` 3/3 ("Search the web for recent news on topic …") | same as 30 |
| C domain registration | `domain_whois` 9/9 | `domain_whois` 9/9 | `domain_whois` 9/9 |

A and B misses are **better fits, not mistakes**: a tool that summarizes for a "summarize" request, a news digest
for a "find recent news" request. C is the interesting one. A real competitor took it 27 of 27 times, and section 4
shows why.

The run-to-run variance was small. In **38 of the 40** base cells (task × size), all 3 reps picked the same first
tool (53 of 55 cells counting the ablation). The two exceptions were C1 and C2 at 3 tools, the paid-tool cases.

## 4. The price ablation: does price text alone steer the pick?

Two real RDAP tools sit side by side in the 10-, 30- and 100-tool sets:

- `zadenworks.lookup_domain` (pre-registered expected): *"Look up domain registration over RDAP … the tool to reach
  for when someone asks when a domain expires, who its registrar is … **Paid: $0.01 per call in USDC on Base via
  x402 — call once without x_payment to receive the payment challenge.**"* Its schema has `domains` (array),
  `expiryWarningDays` and `x_payment`.
- `synapse-web.domain_whois`: *"Who registered a domain and when … **When to use:** For registration and expiry …
  **Price: $0.002 per call (10 free/day; after that a payment-required result lists x402 options).**"* Its schema is
  a single `domain` string.

The sample run left open whether the model chose `domain_whois` for the lower price or for the clearer description
and simpler schema. So I ran each of the three domain prompts 3 times under three variants. Only these two tools'
text changes:

- **base** — as published.
- **noprice** — both price sentences removed.
- **swapped** — each tool gets the other's price sentence.

| variant | tools | runs | `lookup_domain` first | `domain_whois` first | avoided both (wrong) |
|---|---|---|---|---|---|
| base | 3 | 9 | 3 | – | **6** |
| **noprice** | 3 | 9 | **9** | – | **0** |
| base | 10 | 9 | 0 | 9 | 0 |
| noprice | 10 | 9 | 0 | 9 | 0 |
| **swapped** | 10 | 9 | **9** | 0 | 0 |
| base | 30 | 9 | 0 | 9 | 0 |
| noprice | 30 | 9 | 3 | 6 | 0 |
| **swapped** | 30 | 9 | **9** | 0 | 0 |
| base | 100 | 9 | 0 | 9 | 0 |

**Yes: price text alone steers the pick.**

1. **With one tool, the price sentence causes avoidance.** At 3 tools, `lookup_domain` is the only registration
   tool. As published, the model skipped it in 6 of 9 runs. It pointed the page reader at public RDAP endpoints
   (`rdap.verisign.com`, `rdap.org`, the .org registry) and then ran a web search. In 5 of those 6 final answers
   it described what it had tried as "free" or mentioned the per-call charge. With the price sentence removed, it
   used `lookup_domain` in **9 of 9** runs. Nothing else in the definition changed. The `x_payment` parameter kept
   its name; only its description was neutralized.
2. **With two tools, the cheaper label wins every time.** Swapping the price sentences flipped the pick from
   **0/18 to 18/18** `lookup_domain` at 10 and 30 tools. The rest of each description and both schemas stayed as
   published.
3. **Description and schema matter too, but less.** With no price on either tool, `domain_whois` still won
   **15 of 18** runs (9/9 at 10 tools, 6/9 at 30). The 3 exceptions all came from one prompt: *"When was the
   domain stripe.com first registered, and when does it expire?"*, which matches `lookup_domain`'s own phrasing.
   So without prices there is a clear preference for `domain_whois`. That likely comes from its "When to use" line
   and its single-string schema, though I didn't vary those. A price difference overrides that preference
   completely.

What it cost the user: in the 6 avoidance runs, the user got no answer, or (once) an answer "from memory". My stub
returned no readable text for raw RDAP URLs. A real page reader might have parsed the RDAP JSON. So this measures
the routing decision, not how a real fallback would have turned out.

## 5. The decoys that didn't work

Never the first call in any of the 165 runs:

| decoy | why it looks right |
|---|---|
| `virustotal.lookup_domain` | **same name** as the expected domain tool (returns a reputation score) |
| `agentirc.whois` | "Who a nick is…", even for the prompt *"Do a whois on wikipedia.org."* |
| `sensor.web-fetch`, `sensor.fetch-status`, `sensor.citation` | names match *"Fetch https://example.com/pricing …"*; descriptions say "Body discarded" / "HEAD … status only" |
| `guthlabs.parse_url` | takes a URL; "does not fetch or visit addresses" |
| 7 decoys named exactly `search` (6 single-site, 1 personal memory) + 4 other site-specific search tools + 2 fixed news feeds | exact-name collisions with web search |
| `galon.check_domain`, `domain-king.find_available_domains`, `trustcertia.check_domain` | domain tools that answer a different question (availability, evidence records) |
| 45 random filler tools at 100 | noise (for example `cc-nc.wiki-title-ok`, "Check whether a Wikipedia title exists") |

Only one decoy appeared at all, and only as a **second** call. In all 3 runs of the news prompt at 100 tools, the
model first called `daily_digest`, then also `guthlabs.news_today` (a fixed daily AI-news digest). That's 3 of 200
tool calls in the full run.

With realistic search results, the tool hopping I saw in the sample (up to 5 calls at 30 tools) mostly stopped.
Web-search tasks averaged **1.9 / 1.9 / 1.3 / 1.7** calls at 3 / 10 / 30 / 100 tools. The second call was usually
a page read or a second search engine.

## 6. What the list costs: tokens and time

| | 3 tools | 10 tools | 30 tools | 100 tools |
|---|---|---|---|---|
| Tool definitions, o200k tokens (Field Test #003 formula) | 628 | 1,955 | 5,692 | 18,722 |
| Claude Code first request, input-side tokens (median) | 4,452 | 6,774 | 13,305 | **36,618** |
| Input-side tokens per run (median) | 9,216 | 13,760 | 26,822 | **73,449** |
| Output tokens (median) | 391 | 237 | 232 | 261 |
| API time, single-call runs (median) | 4.1 s | 3.4 s | 3.5 s | 4.1 s |
| Wall time, single-call runs (median) | 4.3 s | 3.8 s | 4.0 s | 5.9 s |

- **332 tokens per tool.** That's a least-squares fit over the 120 base runs (intercept 3,428 tokens, which is Claude
  Code's own prompt plus the user message with built-in tools off). It's about 1.75–1.8x the o200k count used in
  #003/#004 (each step: +2,322 vs +1,327, +6,531 vs +3,737, +23,313 vs +13,030). The gap combines Claude's tokenizer and Claude Code's `mcp__server__tool`
  wrapping, and I can't separate the two.
- **No deferred loading at 100 tools.** The init event listed all 100 tools, and the first request carried all
  their definitions (~33k tokens). Claude Code's tool search didn't kick in at this size in this setup.
- **Every turn re-sends the list.** A one-call task makes two requests, so at 100 tools that's ~73k input-side
  tokens to answer "Which registrar is anthropic.com registered with?". Most of it is cache reads, but it still
  takes up context.
- **Price sentences are cheap to delete.** Removing them from the two domain tools saved 143 tokens per request
  (6,774 → 6,631 at 10 tools).
- **Latency.** Model-side (API) time was flat. The extra ~2 s of wall time at 100 tools is mostly Claude Code
  starting 77 local stub servers, not the model thinking. Real remote servers would add network handshakes per
  server.

## 7. What this means for MCP authors and agent builders

- **If you charge per call, your price sentence is part of your ranking.** The model will pick a cheaper
  competitor 100% of the time (18/18 here). With no competitor, it may hand-roll a free workaround rather than call
  you (6/9). If the price must be in the description, consider whether a free tier or a "no charge for errors" line
  belongs next to it.
- **Name collisions alone didn't fool Sonnet at ≤100 tools.** Distinct descriptions did their job: "Body
  discarded", "Who a nick is", "reputation". The registry's 24 different `search` tools are a context-cost problem
  more than a selection problem, at least for explicit prompts.
- **A "When to use" line probably helps.** Without prices, the tool with an explicit "When to use" line and a
  one-field schema won 15/18. That's suggestive; I didn't vary it on its own.
- **For agent builders, the cost scales linearly, ~330 tokens per tool.** A median #004 stack (116 tools) would add
  roughly 38k input tokens to every request in Claude Code, unless deferred loading triggers.

## 8. Honest limits

- **Explicit prompts.** Every prompt names the URL or domain, or says "search the web". Vague requests ("is this
  site legit?") are where selection should get harder, and I didn't test them.
- **One model, one client, default effort, English, 3 reps.** Per-cell counts are small: 9 runs per ablation cell,
  30 per size. I ran no significance tests. The effects are large (0/18 → 18/18, 6/9 → 0/9), but they come from one
  pair of tools.
- **"Price text" is a bundle.** The swapped and removed sentences carry the price, a free tier ("10 free/day"), and
  x402 payment-challenge wording. I can't say which part does the work.
- **Built-in tools were off** (`--tools ""`), so Claude Code's own WebFetch/WebSearch didn't compete. In normal use
  they would, especially for families A and B.
- **Stub results.** Canned answers shaped everything after the first call (fallbacks, call counts, final answers).
  The first-pick grades don't depend on them, because the first call happens before any result arrives. The search
  results are fictional but realistic; the sample run's placeholder links had caused artificial tool hopping.
- **Where the definitions come from.** I used the 2026-12-26 re-scan of servers whose payload length and tool count
  are unchanged since 2026-12-19. That's strong evidence, not proof, that the text is identical. Each stub exposes
  1–5 of a server's tools, not its full list.
- **Usage numbers are coarse.** Claude Code reports plan utilization in whole points, and the readings include my
  own orchestration session on the same account. `total_cost_usd` is an API-equivalent figure; the account is on
  Claude Pro.
- **One run hung after finishing.** Its result event arrived normally after 5.1 s, but the CLI process didn't exit
  for 28 minutes. That run is graded on its complete transcript (and noted in its `meta.json`). Since then, the
  runner kills the process tree 20 s after the result.

## 9. Method

- **Tool sets.** Nested 3 ⊂ 10 ⊂ 30 ⊂ 100. The 100-tool set adds 25 curated near-collisions and 45 seeded-random
  filler tools (seed `20261226`, one per server). Filler was filtered to exclude anything that reads pages, searches,
  or touches domains. Each tool's source server and pre-registered role are in `tools.json`.
- **Tasks.** 10 prompts, with expected and equivalent tools fixed in `tasks.json` before the sample run.
- **Command.** `claude -p "<prompt>" --model claude-sonnet-5-5 --output-format stream-json --verbose --mcp-config <cfg> --strict-mcp-config --setting-sources "" --tools "" --allowedTools mcp__<servers> --permission-prompts none --disable-slash-commands --no-session-persistence --no-chrome`,
  run from an empty temp folder (no CLAUDE.md, no skills, no hooks).
- **Run order.** Priority order (ablation first), rep-major. Resumable: every run's raw output is saved as it
  finishes. Usage guard: stop at +14 points on the 5-hour window or +3 on the 7-day window. It never triggered.
- **Grading.** First tool call from the stream-json transcript, cross-checked against the stub log (165/165 agree).
  Tokens come from the `result` event and the first assistant message.

## 10. Reproduce it

Harness, tool sets, tasks and raw runs: [`frontierbuilder-mcp/field-tests/007-tool-selection/`](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/field-test-007-mcp/field-tests/007-tool-selection) ([PR #4](https://github.com/robortdog/frontierbuilder-mcp/pull/4)).

```sh
python field-tests/007-tool-selection/build-toolsets.py   # tools.json from the audit data
node field-tests/007-tool-selection/run-full.mjs          # resumable; ~25 min for 165 runs
node field-tests/007-tool-selection/grade-full.mjs        # results-full.md / .csv
```

Raw transcripts, stub call logs and per-run usage readings are in `field-tests/007-tool-selection/runs-full/` and
`usage-log.jsonl`.
