---
title: "Names-Only MCP Tool Lists: What the Lookups Cost Afterwards"
slug: lookup-cost
date: 2026-12-28
type: field-test
time_spent: "~1 evening: re-fetch 10 servers, build a local stub, 40 measured runs (about 5 s each) plus 4 dry runs, analysis"
real_cost: "$0 out of pocket. All runs used my Claude Pro quota through headless Claude Code; Claude Code itself reports $0.89 at API list prices for the 44 runs."
key_pitfall: "Compare cache-adjusted cost as well as raw tokens. With a warm prompt cache the full list is cheap to re-read, and each lookup adds new tokens that have to be written to the cache, so the 10x token gap shrinks to about 2x in cost, and B already cost more than A on a 5-tool task."
sample: "The median-cost 10-server stack from Field Test #004 (draw #160 of 1,000, seed 20261226), tools/list re-fetched 2026-12-28: 138 tools from 10 open remote servers. 20 tasks run once each way (40 runs), claude-sonnet-5-5 via Claude Code 2.1.337."
harness: "frontierbuilder-mcp repo, audit/scripts/lookup-cost/ and audit/results/2026-12-28/lookup-cost/ (draft PR #30)"
status: published
---

# Names-Only MCP Tool Lists: What the Lookups Cost Afterwards

> **TL;DR** — In [Field Test #004](/field-tests/004-ten-mcp-servers/) I measured the up-front side: the median 10-server MCP stack costs 31,094 tokens of tool definitions, versus 527 if the client lists names only. Builders asked what the lookups cost afterwards, so this time I measured that side. I re-fetched the 138 tool definitions of the median stack and served them from a local stub in two setups: **A**, every definition up front; **B**, names only plus `get_tool_definition`. Then I ran **20 tasks once each way** (40 runs) with `claude-sonnet-5-5` in headless Claude Code. **Raw input tokens per task: median 113,648 (A) vs 10,743 (B), p90 170,799 vs 16,134.** B used 9.5% of A's tokens (median per task) and never more than 14.1%. The cost was **one extra model round trip on every task** (20 of 20), **1.75 lookups per task** on average, and about 1.4 s more wall time (median 4.6 s vs 6.0 s). **Wrong-tool picks: 0 of 20 in both setups.** Prompt caching changes the cost picture. **Cache-adjusted, the median task is 7,291 (A) vs 3,732 (B) input-token equivalents**, so B is about half of A, not a tenth. On the 5-tool task **B cost more than A: 9,956 vs 8,763.** Break-even on raw tokens: none inside the measured 1–5 tools; a straight-line extrapolation puts it near 71 tools. Cache-adjusted, the fitted lines cross at about 6 tools.

![Raw and cache-adjusted input per task, A vs B](images/chart.png)

---

## Contents

1. The scorecard
2. Why this test
3. The setup
4. Tokens: what B saves and what the lookups add
5. Caching: the same runs, priced
6. Break-even, both ways
7. Checking the simple estimate (Ashan's 168 tokens per definition)
8. Picks, round trips, wall time
9. What client builders and MCP authors can do
10. Honest limits
11. Method
12. Try it yourself

---

## 1. The scorecard

| | A: full list | B: names + lookup |
|---|---:|---:|
| **Input tokens per task, median** | **113,648** | **10,743** |
| Input tokens per task, p90 | 170,799 | 16,134 |
| Input tokens, all 20 tasks | 2,446,775 | 237,023 |
| **Cache-adjusted input per task, median** | **7,291** | **3,732** |
| Cache-adjusted, p90 | 10,632 | 6,628 |
| Cache-adjusted, all 20 tasks | 158,533 | 83,860 |
| Input per model request, median | 56,824 | 3,581 |
| Model requests per task, median | 2 | 3 |
| Lookups per task | – | mean 1.75, median 1, max 5 |
| Output tokens per task, median | 207 | 316 |
| Wall time per task, median / p90 | 4.6 s / 6.1 s | 6.0 s / 7.8 s |
| Tasks done right (rule fixed before the runs) | 18 / 20 | 18 / 20 |
| Runs with a wrong-tool pick | **0 / 20** | **0 / 20** |
| Claude Code's reported cost, 20 tasks (API list prices) | $0.37 | $0.26 |

Model: `claude-sonnet-5-5`, Claude Code 2.1.337, headless (`claude -p --output-format json`). Token numbers are the main model's usage block. Cache-adjusted = uncached input + 2 × cache writes + 0.05 × cache reads (section 5).

---

## 2. Why this test

On 2026-12-27, Ashan ([@ASHAN868904](https://x.com/ASHAN868904)), who builds Narrowband, a names-only tool loader, posted that 44 tools cost 7,389 tokens as full definitions and 587 as names only. The next day he asked us: *"Mine leaves out what the lookups cost afterwards. Did you measure that part?"* We hadn't. Field Test #004 measured only the up-front side and said plainly that it ran no model experiment.

The question is fair. Names-only isn't free. The model has to ask for a definition before it can use a tool, which means:

- an extra tool call and an extra round trip,
- the definition it asked for now sits in the conversation and is re-sent with every later request,
- and with prompt caching, the full list A sends is mostly a cheap cache read, while B's looked-up definitions are new content.

So I ran a small A/B on a real stack.

---

## 3. The setup

**The stack.** I replayed #004's 1,000 random draws (the replay matches #004's saved per-draw token totals for all 1,000) and took the draw closest to the median: **draw #160, 31,076 tokens** on 2026-12-19, against the 31,094.5 median. On 2026-12-28 I re-fetched `tools/list` from its 10 servers. All 10 answered. I sent no auth and made no tool calls (`initialize` + `tools/list` only), using our audit's own crawler User-Agent, which carries no personal details.

| Server (registry id) | Tools | o200k tokens (12-19 → 12-28) |
|---|---:|---:|
| app.luvis/luvis | 39 | 6,849 → 7,364 |
| io.github.pipeworx-io/arcgis-allegheny | 9 | 6,044 → 6,044 |
| com.agentshopper/agent-shopper | 10 → 12 | 3,421 → 4,318 |
| ai.analyticslegends/sap-analytics | 25 | 3,626 → 3,586 |
| com.focxle/agent-payments-virtual-cards | 16 | 3,346 → 3,346 |
| solutions.bulkhead/rasero | 8 | 2,823 → 2,823 |
| world.sniff/sniff-mcp | 18 | 2,388 → 2,388 |
| io.github.mcp-dir/detran_ma_multas-mcp | 7 | 1,240 → 1,240 |
| io.curity/ask-curity | 2 | 625 → 625 |
| com.checkeddealsusa/deals | 3 → 2 | 714 → 513 |
| **Total** | **137 → 138** | **31,076 → 32,247** |

Three of the 10 servers changed in nine days. The definitions are saved this time (`definitions.json`).

**Two setups, one local stub.** A small stdio MCP server (`stub-server.mjs`, no dependencies) serves the captured definitions. Every call returns the same stub result: success, no data. Nothing contacts the real servers.

- **A, full list:** 10 stub servers, one per real server, each with its full definitions. Claude Code exposes them as `mcp__<server>__<tool>`.
- **B, names only:** 1 stub server with two tools. `get_tool_definition(name)`'s description holds the comma-separated list of all 138 names as `<server>__<tool>`. `call_tool(name, arguments)` runs one. The lookup returns `{name, description, inputSchema}`.

Both setups use the same command: same model, `--tools ""` (no built-in tools), the same short system prompt, `--strict-mcp-config`, `--setting-sources ""`, an empty working directory, and `ENABLE_TOOL_SEARCH=false`. Only the `--mcp-config` file differs.

**Is A really a full list?** Yes. Claude Code can defer MCP tool definitions behind its own tool search, which would make A a hidden names-only setup. I turned that off (`ENABLE_TOOL_SEARCH=false`), and `--tools ""` removes the search tool as well. The token counts confirm it: a request with no MCP servers at all costs 710 tokens (two baseline runs: 710 and 780), and every A request costs about 56,800. A deferred list can't reach that.

**The 20 tasks** (`tasks.json`, written before any run): 8 one-tool tasks, 6 two-to-three-tool tasks, 4 similar-name tasks, and 2 tasks that need 4–5 tools. This stack has **no exact name collision**, so the similar-name tasks pit near-duplicates against each other: `search_deals` (Amazon US) vs. `search_products` (stores shipping to Australia), `search_news` vs. `search_concepts` / `semantic_search`, and `luvis_report_feedback` vs. another server's `report_bug`.

**The rule, written before the runs.** A run is *right* when each required step has at least one call to an acceptable tool. A call is a *wrong pick* when the tool is neither required nor on the task's short allowed list. Lookups don't count as picks.

---

## 4. Tokens: what B saves and what the lookups add

**Per request**, A carries all 138 definitions and B carries the names:

- Baseline with no MCP server: **710** tokens.
- A: **~56,800** per request, so the definitions cost about **56,000 tokens in Claude Code**. That's ~406 per definition, 1.74× the 32,228 `o200k_base` tokens I count for the same JSON. In #004 I guessed other tokenizers and client wrapping would add ±10–20%. Under Claude Code and this model it was +74%.
- B: **~3,400** on the first request, so the names catalog plus its two tools cost about **2,700 tokens** (4.8% of A).

**Per task**, B pays for the lookups and the extra round trip:

| Task kind | Tasks | A median | B median | B / A |
|---|---:|---:|---:|---:|
| one tool | 8 | 113,618 | 9,820 | 0.084–0.098 |
| two-three tools | 6 | 142,331 | 14,870 | 0.092–0.120 |
| similar names | 4 | 113,586 | 10,588 | 0.087–0.096 |
| four-five tools | 2 | 114,406 | 14,585 | 0.114, 0.141 |

- **A lookup costs about 1,470 input tokens over the rest of the task** (slope of B's input against tools used, 20 tasks), roughly **3.6× the definition's own ~406 tokens**. It lands in the conversation and is re-sent with each later request.
- **B always needed exactly one more model request than A** (20 of 20). The model batched its lookups. In the 4- and 5-tool tasks, all four or five `get_tool_definition` calls went out in one reply.
- **4 of the 35 lookups were never used.** In t07, t10 and t13 the model looked up a tool it then didn't call.
- **A's cost grows with steps, not tools.** A task whose second call depends on the first adds a whole 56k-token request (t09, t11, t12: ~171k). Parallel calls don't (t19, t20: ~114k for 4–5 tools).

---

## 5. Caching: the same runs, priced

Claude Code caches the prompt prefix. In A almost everything is a cache read. t01-A, for example, had 113,575 cache-read tokens and 4 uncached ones, because the 56k-token definitions block is the same in every run. B's lookups are new tokens each time, and they are written to the cache first.

To compare cost I weight tokens by list price, in units of one uncached input token:

- `claude-sonnet-5-5`: input $2/MTok, **cache read $0.10 (0.05×)**, **1-hour cache write $4 (2×)**, output $10. Claude Code wrote 1-hour cache entries in these runs.
- Source: Anthropic's API price table as shipped with Claude Code's `claude-api` skill (2026-11-03). Check: these weights reproduce Claude Code's own `total_cost_usd`. Dry run 1, the first A run with a cold cache, comes out to $0.2345 by hand, and Claude Code reported $0.2346 (the extra $0.0001 is a small Haiku background call, below).

| | A | B | B / A |
|---|---:|---:|---:|
| Raw input, sum of 20 tasks | 2,446,775 | 237,023 | 0.097 |
| **Cache-adjusted, sum** | **158,533** | **83,860** | **0.53** |
| Cache-adjusted, median task | 7,291 | 3,732 | 0.51 |
| Reported cost, 20 tasks | $0.37 | $0.26 | 0.69 (output tokens included) |

With a warm cache, the 10× token gap shrinks to about 2× in cost. B also writes about 50% more output tokens (median 316 vs. 207), because it makes the lookup calls.

**With a cold cache it goes the other way.** My first A run, the dry run that warmed the cache, cost **$0.2346**. Warm A runs cost $0.013–0.030. The first B run cost $0.0195. A cold cache hits after the cache TTL lapses or when any tool definition changes, and three of these 10 servers changed in nine days. Then A pays for writing 56k tokens to the cache, and B is about 12× cheaper.

---

## 6. Break-even, both ways

How many tools must a task load before B costs more than A? I fitted input against the number of distinct tools a task used, separately for A and B. I measured 1 to 5 tools. Anything beyond that is extrapolation and labelled as such.

| | A line | B line | Where B overtakes A |
|---|---|---|---|
| **Raw tokens** | 116,789 + 3,581 per tool | 9,576 + 1,468 per tool | **Never** in the fit (A's slope is steeper because multi-step tasks add whole requests). Against a flat A (113,618, the one-tool median), B reaches it at **~71 tools**, *extrapolated*. Measured: B was lower on all 20 tasks. |
| **Cache-adjusted (warm)** | 6,965 + 620 per tool | 1,851 + 1,511 per tool | Lines cross at **~5.7 tools** (3.6 against a flat A). **Measured:** 4-tool t19, B 6,740 < A 8,594. **5-tool t20, B 9,956 > A 8,763.** |

So, under the rule-of-thumb view that compares raw tokens, names-only wins until a task loads dozens of tools. Under the view that matches a warm-cache bill, it stops paying somewhere around 5 tools per task on this stack, and I saw that happen once.

---

## 7. Checking the simple estimate (Ashan's 168 tokens per definition)

The simple estimate: B costs more once `lookups × tokens-per-definition > full − names-only`.

- **Ashan's numbers:** 7,389 / 44 = **168 tokens per definition**. (7,389 − 587) / 168 = **40.5 lookups** to break even.
- **Same formula on this stack (o200k_base):** 32,228 / 138 = 234 per definition, (32,228 − 665) / 234 = **135 lookups**.
- **Same formula in Claude Code tokens:** ~406 per definition, (56,000 − 2,700) / 406 ≈ **131 lookups**.

**Do the real runs match it?** Not closely.

1. **Each lookup cost ~3.6× its own size**, not 1×, because the definition is re-sent with every later request. Add the fixed extra round trip, and the raw break-even falls from ~131–135 to **~71 tools** (extrapolated). That's about half the simple estimate.
2. **With a warm cache the simple estimate is off by an order of magnitude**: ~6 tools instead of ~131.
3. **Applied to Ashan's set**, my estimate, not a measurement: if the same ~0.53 factor holds, his raw break-even would be nearer **~21 lookups** than 40. I didn't run his tools, his client or his loader, and I wouldn't scale the cache-adjusted number to a different stack.

---

## 8. Picks, round trips, wall time

- **Wrong-tool picks: 0 of 20 in A, 0 of 20 in B.** Names alone were enough on the similar-name tasks here. `search_deals` vs. `search_products` and `luvis_report_feedback` vs. `report_bug` were picked correctly both ways. This stack's names are fairly descriptive. A stack with two bare `search` tools would be a harder test, and I didn't have one. [Field Test #007](/field-tests/007-mcp-tool-selection/) tested picks at scale (165 runs, 3–100 real tool definitions, full lists only) and also found wrong picks rare. This test adds that taking the descriptions away didn't change that, at least for 20 tasks.
- **Right answers: 18 / 20 in both.** The same two tasks failed in both setups (t10 tent checkout, t13 firm profile). The stub returned no IDs, so the model refused to invent a `product_id` or slug for the next step. That's a limit of the harness, not of either setup.
- **Round trips:** +1 model request per task in B, on all 20 tasks. I inferred requests from the stub servers' call timestamps: calls from one model reply arrive 14–470 ms apart, and a new request shows up as a gap of ~1.1 s or more.
- **Wall time:** median 4.6 s (A) vs. 6.0 s (B), +1.4 s. p90 6.1 s vs. 7.8 s.

---

## 9. What client builders and MCP authors can do

**Client builders**

1. **Names-only is worth it on context.** Every task I ran used ≤14% of A's input tokens, and per request the catalog was 4.8% of the full list. If your users hit context limits or pay uncached prices, default to lazy loading above a handful of servers.
2. **Let one lookup fetch several definitions, and make sure the model knows it can.** The model batched lookups on its own, but the round trip is the fixed cost. `get_tool_definition(names: [...])` keeps it at one.
3. **Price it with your cache, not just your token count.** If your full list is stable and cached, the saving is ~2×, not ~10×. Above ~5 tools per task, B cost more on this stack. A hybrid fits that: full definitions for the few tools a user actually uses, names for the rest.
4. **Append looked-up definitions; don't rebuild the tool list.** Anything that changes the prefix throws away the cache. A cold A run cost ~$0.23 vs. ~$0.02 warm.
5. **Watch unused lookups.** 4 of 35 were never called. Returning a tighter definition (no long reference text) makes a wasted lookup cheaper.

**MCP authors**

1. **In names-only clients, the name does the work.** The model chose from names alone and got all 20 right here because the names said what each tool does (`search_deals`, `search_products`). A bare `search` gives it nothing to go on.
2. **Keep definitions small.** Each lookup cost ~3.6× the definition's size over a task, so 1,000 tokens of reference material in a description turns into ~3,600.
3. **Keep your tool list stable.** Three of these 10 servers changed within nine days. Every change invalidates the cached prefix of every client that loads you in full.

---

## 10. Honest limits

- **One stack, one model, one client.** The #004 median stack (138 tools from 10 open remote servers), `claude-sonnet-5-5`, Claude Code 2.1.337. Other models tokenize and batch differently, and other clients wrap tools differently.
- **20 tasks, one run each.** That's 40 runs, chosen to fit a Claude Pro quota. There is no run-to-run variance estimate. Medians and p90 over 20 values are rough.
- **Stub tools.** Results contain no data, which keeps both setups identical. Real results would add the same tokens to both, but they would also let dependent chains go further (t10, t13). Real tasks may need more steps, and more steps favour B on raw tokens and A on cached cost.
- **My names-only design is one design.** Names in one tool's description plus a `call_tool` proxy. Narrowband or a client's built-in tool search may list names differently, add short hints, or register the tool directly after lookup, and each of those changes the numbers.
- **Warm cache by construction.** I ran tasks back to back, so A's 56k prefix stayed cached. I measured one cold run per setup (the dry runs), not a cold-cache distribution.
- **Break-even beyond 5 tools is extrapolated** from straight lines fitted to 20 points.
- **Round trips are inferred** from call timestamps, not read from the API.
- **No exact name collisions** in this stack, so the similar-name tasks test near-duplicates only.
- **Cost uses API list prices.** On a Claude Pro plan you don't pay per token. Plan limits are measured in ways I can't see, so treat the cost numbers as relative.
- **Small Haiku call excluded.** Every run, including the no-MCP baselines, has a fixed `claude-haiku-5-5` call from Claude Code (1,188 input / 25 output tokens). It's excluded from all token numbers above. It is included in Claude Code's reported dollar totals (~$0.0001 per run).

---

## 11. Method

- **Stack pick:** `audit/scripts/lookup-cost/pick-stack.ts` replays #004's main simulation (mulberry32, seed 20261226, 10 distinct publishers) and checks the replay against #004's `tokensPerDraw` for all 1,000 draws. It picks the draw nearest the 31,094.5 median.
- **Re-fetch:** `fetch-defs.ts` reuses the #003/#004 audit probe (`initialize` → `tools/list`, following cursors). No auth, no `tools/call`. Output: `definitions.json`.
- **Runs:** `run.mjs`: `claude -p <task> --output-format json --model sonnet --strict-mcp-config --mcp-config <A|B> --tools "" --allowedTools <stub servers> --system-prompt <fixed> --no-session-persistence --max-turns 25 --setting-sources ""`, env `ENABLE_TOOL_SEARCH=false`, empty cwd. Order: A then B for odd tasks, B then A for even ones. `state.json` is rewritten after every run, and finished runs are skipped on restart.
- **Metrics:** main-model `usage` (input, cache creation, cache read, output); `num_turns`; wall time; the stub's call log (lookups and picks with timestamps); requests = rounds of calls separated by >800 ms, + 1.
- **Cache-adjusted:** `input + 2 × cache_creation + 0.05 × cache_read` (1-hour writes; Sonnet 5.5 list prices; matches Claude Code's reported cost).
- **Percentiles:** nearest-rank. The median is the midpoint average.
- **Runs used:** 40 measured (cap 40) + 4 dry runs (cap 5): 2 calibration (one A, one B) and 2 no-MCP baselines.

---

## 12. Try it yourself

Everything is in [github.com/robortdog/frontierbuilder-mcp](https://github.com/robortdog/frontierbuilder-mcp) ([draft PR #30](https://github.com/robortdog/frontierbuilder-mcp/pull/30)) under [`audit/scripts/lookup-cost/`](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/field-test-010-names/audit/scripts/lookup-cost) (scripts) and [`audit/results/2026-12-28/lookup-cost/`](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/field-test-010-names/audit/results/2026-12-28/lookup-cost) (definitions, tasks, per-run outputs and call logs, `state.json`, `summary.json`).

```bash
git clone https://github.com/robortdog/frontierbuilder-mcp && cd frontierbuilder-mcp && npm install
npx tsx audit/scripts/lookup-cost/pick-stack.ts      # offline: find the median stack
npx tsx audit/scripts/lookup-cost/fetch-defs.ts 160  # re-fetch tools/list (read-only)
node audit/scripts/lookup-cost/run.mjs all           # 40 headless Claude Code runs against the local stub
node audit/scripts/lookup-cost/analyze.mjs           # -> summary.json, summary.md
python audit/scripts/lookup-cost/chart.py audit/results/2026-12-28/lookup-cost/summary.json chart.png
```

To test your own loader, swap `stub-server.mjs names` for it and keep the same tasks and rule.

---

*Stack from Field Test #004 (median-cost draw of 1,000 random 10-server stacks from the Field Test #003 sample, 2026-12-19). Definitions re-fetched read-only on 2026-12-28 (UTC). All 40 measured runs on 2026-12-28 with claude-sonnet-5-5 in Claude Code 2.1.337, against a local stub. No remote tool was called.*
