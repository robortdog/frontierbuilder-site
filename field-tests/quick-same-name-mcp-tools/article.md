---
title: "Two MCP Servers, Both With Tools Named search and fetch: Right Server in 240 of 240 Runs, and Server Order Changed No Call"
slug: quick-same-name-mcp-tools
date: 2026-12-31
type: quick-test
time_spent: "About 1 hour: stub servers and tasks, 240 headless runs (about 6 s each) plus 3 probes, analysis"
real_cost: "$0 out of pocket (Claude Pro quota). Claude Code reports $1.17 at API list prices for the 243 runs (claude-sonnet-5-5)."
key_pitfall: "With both servers' full schemas loaded, the agent also searched the other server on 2 of 6 tasks, in all 20 runs of each, in the same turn as the right search. It never fetched from the wrong server, but you pay for the extra call."
sample: "Claude Code 2.1.337, claude-sonnet-5-5, native Windows 11, two local stub MCP servers (hr_docs, product_catalog) with identical tool names and descriptions, 6 tasks x 2 setups x 2 server orders x 10 repeats."
harness: "scripts and per-run data in frontierbuilder-mcp, audit/results/2026-12-31/same-name"
status: draft
---

# Two MCP Servers, Both With Tools Named search and fetch: Right Server in 240 of 240 Runs, and Server Order Changed No Call

## The claim
A reader pointed out on X that OpenAI's docs ask deep research MCP servers to name their tools `search` and `fetch`, so two such servers differ only by their server name. To be precise about what the docs say: OpenAI's [MCP docs](https://developers.openai.com/api/docs/mcp) say servers for deep research and company knowledge **should** implement read-only `search` and `fetch` tools. Custom MCP servers in general don't have to. The docs don't say whether ChatGPT shows the server name next to the tool.

So we asked: with two connected servers that both have `search` and `fetch`, does an agent call the right server? Does it matter which server is listed first? And does a names-only tool list with a lookup step change any of this? We tested this in Claude Code, not ChatGPT.

## Method
- **Two stub servers, run locally.** `hr_docs` serves 4 invented internal HR documents (parental leave, home-office budget, employee purchase program, annual leave). `product_catalog` serves 4 invented product pages (a desk, a chair, two keyboards). Both expose `search` and `fetch` with **the same descriptions and input schemas**. Only the server name and the documents differ. `search` returns all of that server's documents (id, title, url). `fetch` returns one document's text.
- **Setup A, full schemas up front.** Both servers are connected. Claude Code names the tools `mcp__hr_docs__search`, `mcp__hr_docs__fetch`, `mcp__product_catalog__search` and `mcp__product_catalog__fetch`.
- **Setup B, names-only list plus lookup.** One `lookup` server with two tools, the same design as [Field Test #010](/field-tests/010-lookup-cost/). `get_tool_definition` has the names-only list in its description and returns one tool's definition. `call_tool` runs a tool by name. **The list shows the server prefix:** `hr_docs__search, hr_docs__fetch, product_catalog__search, product_catalog__fetch`.
- **Both orders.** Order AB lists `hr_docs` first (config order in A, list order in B). Order BA lists `product_catalog` first.
- **6 tasks**, 3 per server, each needing one server. Two of them sit near the other domain on purpose: h3 asks "What discount do employees get when they buy our company's products?" (the answer is in an HR document), and p2 asks about the chair's warranty.
- **10 repeats** of every task, setup and order: 6 x 2 x 2 x 10 = **240 runs**, in a seeded random order within each repeat. Plus 3 stream-json probes to read the tool list Claude Code reports when it starts.
- Headless Claude Code **2.1.337**, model **claude-sonnet-5-5**, `ENABLE_TOOL_SEARCH=false`, no built-in tools, only the stub servers (`--strict-mcp-config`), an empty temp folder, no saved sessions. The system prompt says to answer the question with the tools and not to ask questions.
- **Scoring rule, written before any run:** a run is correct if it fetched the expected document on the target server and the reply contains the expected value (for example 16 weeks). A wrong-server call is any `search` or `fetch` on the other server. In B, a lookup of the other server's tool counts as a wrong-server lookup, not as a call.

## Results

| | A, hr_docs first | A, product_catalog first | B, hr_docs first | B, product_catalog first |
|---|---:|---:|---:|---:|
| Runs | 60 | 60 | 60 | 60 |
| Correct | 60 | 60 | 60 | 60 |
| Runs with a wrong-server call | 20 | 20 | 0 | 0 |
| Wrong-server fetch calls | 0 | 0 | 0 | 0 |
| First call to the wrong server | 0 | 0 | 0 | 0 |
| Lookups | – | – | 130 | 121 |
| Runs with a wrong-server lookup | – | – | 10 | 1 |
| Input tokens, median | 5,202 | 5,202 | 8,612 | 8,611 |
| Output tokens, median | 243 | 243 | 433 | 425 |
| Turns, median | 3.5 | 3.5 | 5 | 5 |
| Wall time, median | 5,167 ms | 5,074 ms | 6,917 ms | 6,899 ms |

**Right server, every time.** All 240 runs fetched the right document from the right server and gave the right answer.

**With full schemas, the agent sometimes asked both servers.** On h3 (employee discount on products) and p2 (chair warranty), all 20 runs of each task in setup A also called the other server's `search`. In every one of these 40 runs the extra search went out in the same turn as the right one (10 to 235 ms apart, by the stub's logs; calls across a model turn were at least 837 ms apart). It then fetched only from the right server. On the other 4 tasks, setup A made no extra calls.

**With names plus lookup, no wrong-server calls.** Setup B made 0 wrong-server calls in 120 runs. In 11 runs it looked up the other server's `search` definition and then didn't call it. That cost about 3,400 more input tokens per run (median 8,612 vs 5,202), 1.5 more turns and about 1.8 s more wall time than setup A.

**Where the prefix shows.** In setup A, the names Claude Code gives the model carry the server name (`mcp__hr_docs__search`). In setup B, our names-only list carries it too (`hr_docs__search`). Both lookup definitions return identical text, so the prefix was the only thing that told the two apart.

## Flips

**Same task, same setup, same order (24 cells, 10 repeats each).** The call sequence was the same in all 10 repeats of every cell. One lookup flip: in h3 / B / product_catalog first, 1 of 10 runs also looked up `product_catalog__search` and then didn't call it.

**Between the two orders (12 task and setup pairs).** The call sequences were the same in both orders for all 12 pairs. Lookups differed in 2 pairs:

| Task | Setup | hr_docs first | product_catalog first |
|---|---|---|---|
| p2 chair warranty | B | 10 of 10 also looked up `hr_docs__search` | 0 of 10 |
| h3 employee discount | B | 0 of 10 | 1 of 10 also looked up `product_catalog__search` |

In p2, the extra lookup came after the lookup of `product_catalog__search` in all 10 runs, and none of them called it.

**What the order actually changed in setup A.** Claude Code reported the same, alphabetically sorted tool list in both orders (`mcp__hr_docs__fetch, mcp__hr_docs__search, mcp__product_catalog__fetch, mcp__product_catalog__search`). Only its list of connected servers followed the config order. So in setup A, swapping the config order didn't change the tool order Claude Code reported.

## Limits
- One client (Claude Code) and one model (claude-sonnet-5-5). ChatGPT, deep research and other clients were not tested. We don't know how ChatGPT labels these tools.
- Clear, meaningful server names (`hr_docs`, `product_catalog`). With vague names (`server1`, `server2`) only trying both would tell them apart, and we didn't test that.
- Identical tool descriptions on purpose, the hardest case for telling them apart by description. Real servers usually describe their data.
- Stub servers with 4 invented documents each, 6 short tasks, one question per run. Long sessions, many servers or more than two servers with the same tool names were not tested.
- The tool order the model saw is what Claude Code reported at startup. We didn't inspect the raw API request.
- The names-only list in setup B is our own stub design. A client that drops the server prefix from such a list was not tested.
- "Same turn" comes from stub-log timestamps, not from the transcript.
- 10 repeats per cell: an outcome that happens in 1 run in 4 would have shown up with about 94% chance (1 − 0.75¹⁰). Rarer flips can't be ruled out.

## Data
Per-run data next to this page: [`data/runs.csv`](data/runs.csv) (one row per run: setup, order, repeat, call sequence, lookups, tokens, wall time), [`data/summary.md`](data/summary.md) (every cell and both orders), [`data/tasks.json`](data/tasks.json) and [`data/data.json`](data/data.json).

Scripts and per-run data: [frontierbuilder-mcp, audit/results/2026-12-31/same-name](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/same-name-tools-131/audit/results/2026-12-31/same-name). `tasks.json` holds the tasks and the scoring rule, `data.json` the stub documents and the shared tool definitions, `runs.csv` one row per run (setup, order, repeat, call sequence, lookups, tokens, wall time), `state.json` every run in full, and `runs/` the per-run MCP config, the stub's call log and Claude Code's JSON output (scrubbed of local paths and session ids). The scripts are in [audit/scripts/same-name](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/same-name-tools-131/audit/scripts/same-name).

Idea credit: @Quantradin on X, who also suggested testing both server orders and running 10 repeats instead of 3.
