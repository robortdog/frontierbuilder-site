---
title: "What Happens When an Agent Loads 10 MCP Servers at Once"
slug: ten-mcp-servers-at-once
date: 2026-12-25
type: field-test
time_spent: "~1 session of offline analysis on the saved #003 scan; the 1,000-draw simulation runs in about 2 seconds"
real_cost: "$0 (no new network requests, no API calls, no model calls)"
key_pitfall: "Clone servers from one publisher inflate collision rates from 32% to 49%. Draw from different publishers, or your headline measures the registry's spam, not real stacks."
sample: "589 MCP servers that answered tools/list in the Field Test #003 scan (fixed-seed random sample of the official MCP Registry, scanned 2026-12-19 UTC); 6 named stacks + 1,000 random 10-server stacks (seed 20261226)"
status: published
---

# What Happens When an Agent Loads 10 MCP Servers at Once

> **TL;DR** — [Field Test #003](https://frontierbuilder.ai/field-tests/003-mcp-audit/) measured MCP servers one at a time. Agents don't load them one at a time. I took the **589 open servers** from that scan and built 10-server stacks: four realistic ones, two worst cases, and **1,000 random draws** (10 different publishers each). The **median 10-server stack costs 31,094 tokens** of tool definitions before the user types anything. That's **15.5% of a 200k window** (3.1% of 1M). **p90 is 64,123 tokens (32% of 200k)**. **1% of draws go past 1M tokens**, all because one 17,116-tool catalog got drawn. **32% of stacks have at least one tool name that two servers share** (exact or near-duplicate, like two `search` tools). In the median stack, **57.5% of tools never say when to use them**. If a client lists tool **names only** and loads definitions on demand, the median stack drops from 31,094 to **527 tokens**. I did not run a model-selection experiment, so there are no wrong-tool-pick rates in this post.

![Load 10 MCP servers. Pay before you ask.](images/cover.png)

---

## Contents

1. The scorecard
2. Why stacks, not servers
3. How I built the stacks
4. Context cost: what 10 servers take from your window
5. Collisions: two tools called `search`
6. Selection risk: tools that don't say when to use them
7. What agent builders and MCP authors can do, with numbers
8. Honest limits
9. Method
10. Try it yourself

---

## 1. The scorecard

| | |
|---|---|
| **Data** | Field Test #003 scan, 2026-12-19 (UTC): 589 servers that returned ≥1 tool without auth (our own reference server excluded). No re-scan. |
| **Random stacks** | 1,000 draws of 10 servers, each from a different publisher, seed `20261226` |
| **Median stack** | 116 tools, **31,094 tokens** (15.5% of 200k · 3.1% of 1M) |
| **p90 stack** | 229 tools, **64,123 tokens** (32.1% of 200k · 6.4% of 1M) |
| **Stacks over 20k / 50k / 100k tokens** | 83.9% / 20.7% / 1.7% |
| **Stacks over 1M tokens** | 1.0% (each one contains the 17,116-tool catalog) |
| **Heaviest server's share of its stack** | median 36.1%, p90 60.0% |
| **Stacks with ≥1 shared tool name (exact or near)** | **32.0%** (exact only: 22.4%) |
| **Most common clash** | `search`: 24 servers from 24 publishers expose a tool named exactly `search` |
| **Tools with no "when to use" (median stack)** | **57.5%** (p90 71.4%) |
| **Names-only catalog, median stack** | 527 tokens (1.7% of the full definitions) |
| **Wrong-tool experiment** | **Not run** (see section 6) |

![Token cost of 1,000 random 10-server stacks](images/field-test-004-token-distribution.png)

---

## 2. Why stacks, not servers

In #003 the median open server cost 1,517 tokens. That sounds harmless. But people don't connect one server. They connect GitHub, a browser, a database, docs search, a memory server, and so on, and the client sends **every tool definition from every server** with each request, unless it does something smarter.

So the questions here are about the stack, not the single server:

- How much context do the 10 servers take together?
- Do tool names collide?
- How many of the tools help the model choose between them?

---

## 3. How I built the stacks

Every server below answered `tools/list` without a login in the 2026-12-19 scan. All counts come from the saved `results.json`. I sent no new requests.

**Hand-built stacks.** I picked servers by their name and tool list to match a plausible job. I used no grades or token counts when picking, so I wasn't selecting for good or bad numbers.

| Stack | Servers (registry id) |
|---|---|
| **Developer / ops** | `strale-io/web-reader`, `maddegen/synapse-web`, `gitshine` (GitHub stats), `0xmariowu/agentlint`, `aft.page` (deploy), `cyanheads/cisa-cybersecurity`, `Anon2052/doc-convert`, `BlueStarSystem/aura-ui`, `usefulapi/instatus`, `x1ds/tempm` (temp inbox) |
| **Productivity / assistant** | `theluckystrike/meeting-notes`, `theluckystrike/sheet-compare`, `wzltmp/mcp-automations`, `usefulapi/livewebinar`, `agentread` (web reading), `cyanheads/open-meteo` (weather), `breckenwander/travel-connector`, `SynapseLayer/synapse-layer` (memory), `Qaida-io/qaida` (addresses), `theluckystrike/invoice-reader` |
| **Data / research** | `cyanheads/eurostat`, `cyanheads/open-meteo`, `cyanheads/gbif-biodiversity`, `cyanheads/art-institute-chicago`, `datakoot/sec-edgar-filings`, `tradinglookup/data`, `datagokr`, `carteamare` (Romanian company data), `postcodecontext` (UK), `sigaihealth/ocean` |

**Random 10.** The first draw with seed `20261225`: 10 servers from 10 different publishers, mulberry32 PRNG, partial Fisher–Yates over the pool sorted by registry id.

**Worst case.** The heaviest server from each of the 10 heaviest publishers. I also built a second version without the 2.44M-token catalog, because that one server swamps everything.

**1,000 random draws.** Same rule as "Random 10" with seed `20261226`. **I required 10 different publishers per draw.** The registry has clone families: one publisher has dozens of near-identical 31-tool servers. If I allow clones, 31.4% of draws contain two servers from the same publisher, and the collision rate jumps from 32% to 49%. A real user rarely installs two copies of the same template, so I report the clone-allowed numbers only as a sensitivity check.

**A caveat up front.** The well-known servers people actually run, such as GitHub's official server, filesystem and Playwright, are either local (stdio) or behind auth. None of them is in the open remote sample. So my "developer stack" is the developer stack you could build from *open remote* servers on 2026-12-19, not the one most developers have installed.

---

## 4. Context cost: what 10 servers take from your window

Tokens are counted exactly as in #003: OpenAI's `o200k_base` over the JSON of `[{name, description, inputSchema}]`, summed across the 10 servers.

| Stack | Tools | Tokens | % of 200k | % of 1M | Heaviest server's share |
|---|---:|---:|---:|---:|---:|
| Developer / ops | 73 | 18,594 | 9.3% | 1.9% | 30.2% |
| Random 10 | 75 | 30,322 | 15.2% | 3.0% | 24.5% |
| Productivity / assistant | 70 | 35,850 | 17.9% | 3.6% | **52.7%** (weather server, 18,895) |
| Data / research | 104 | 63,943 | 32.0% | 6.4% | 35.8% |
| Worst case without the catalog | 1,298 | 367,788 | **184%** | 36.8% | 13.5% |
| Worst case | 18,390 | 2,785,497 | 1,393% | **279%** | 87.7% |

**1,000 random stacks (10 different publishers each):**

| | p10 | median | p90 | p99 | max |
|---|---:|---:|---:|---:|---:|
| Tokens | 17,822 | **31,094** | **64,123** | 2,455,497 | 2,507,879 |
| Tokens, catalog server excluded from the pool | 17,619 | 30,649 | 62,580 | 92,621 | 118,390 |
| Tools | 71 | 116 | 229 | 17,193 | 17,477 |

What this means in practice:

- **A typical 10-server stack takes about a sixth of a 200k window** before the conversation starts. On a 1M window it's about 3%, which is small, but you pay it again on every uncached request.
- **One heavy server usually decides the bill.** In the median draw, the single heaviest server is 36% of the stack's tokens. In the productivity stack, one weather server with 11 tools costs more than the other nine combined.
- **The tail is real.** 20.7% of draws cost over 50k tokens. 1.0% go past a full 1M window, all because they drew the 17,116-tool catalog. With that server removed, no draw passes 120k.

---

## 5. Collisions: two tools called `search`

I checked two kinds of overlap inside each stack:

- **Exact:** the same name string on two servers.
- **Near-duplicate:** the same name after lowercasing, treating `-`, `.` and camelCase as `_`, and stripping a server-wide namespace prefix. So `search-docs`, `search_docs` and `acme_search_docs` all count as one name. Common verbs like `get_` are never treated as a namespace.

| | Exact | Exact or near |
|---|---:|---:|
| **Random stacks with ≥1 collision** (10 different publishers) | **22.4%** | **32.0%** |
| Same, catalog server excluded from the pool | 20.8% | 28.9% |
| Same, clones from one publisher allowed | 39.1% | 48.8% |

- **Per stack:** median 0 colliding names, p90 2, max 10.
- **The usual suspects:** `search` (63 of 1,000 draws), `fetch` (21), `get_product` (20), `list_categories` (18), `search_products` (15), `get_quote` (14). In the whole pool, a tool named exactly `search` appears on **24 servers from 24 different publishers**, and `fetch` on 13.
- **The named stacks:** the developer, productivity and random stacks had **zero** collisions. The data stack had two exact clashes, `search` (tradinglookup vs. datagokr) and `list_datasets` (tradinglookup vs. ocean). It also had near-duplicates like `gbif_get_dataset` vs. `get_dataset`, and `eurostat_dataframe_query` vs. `openmeteo_dataframe_query`.
- **The rule is literal.** In a 20-pair sample of near-duplicates, every pair really was the same name under the rule. Most already had a namespace on one side (`tascan_list_projects` vs. `list_projects`), which is exactly what lets a model tell them apart.
- **One template family adds noise.** The names `enquiry_describe`, `enquiry_fields` and `submit_enquiry` show up under 13 "publishers" that look like one site template deployed on many domains. Those clashes are real for a client, but they say more about the registry than about independent authors.

**Does a collision break anything?** It depends on the client. Some clients rename MCP tools per server. Claude Code, for example, exposes them as `mcp__<server>__<tool>`, so two `search` tools don't clash at the API level. The model still has to choose between two tools whose names say nothing about which is which, and for that it falls back on the description. That leads to the next section.

---

## 6. Selection risk: tools that don't say when to use them

Same rubric as #003: a phrase regex that checks whether a description says *when or why* to use the tool. In #003's 30-tool spot check it missed about 1 in 10, so read these as "roughly".

| Stack | Tools with no "when to use" |
|---|---:|
| Developer / ops | 39.7% (29 of 73) |
| Productivity / assistant | 41.4% (29 of 70) |
| Data / research | 51.0% (53 of 104) |
| Random 10 | 54.7% (41 of 75) |
| Worst case without the catalog | 63.9% |
| Worst case | 97.6% |
| **1,000 random stacks** | **median 57.5%**, p10 37.8%, p90 71.4% |

So in the median stack, a model picking among 116 tools gets no usage guidance for about 67 of them. It has to infer intent from the name and a one-line "what it returns".

**What I did not measure.** The obvious next step is to give a model a stack plus 20 tasks and count wrong-tool picks. **I did not run that experiment.** The raw tool descriptions from the scan weren't kept on disk; only the per-tool scores were. Re-fetching them and running a model over many trials would have spent quota I chose to keep. So this post has **no** wrong-pick rate, and the share above is a risk indicator, not a measured error rate. If I run it later, I'll publish the model, the trial count and the task list.

---

## 7. What agent builders and MCP authors can do, with numbers

**For agent and client builders**

1. **Load tools lazily (tool search / deferred loading).** List names, or a search tool, up front and fetch full definitions on demand. In the median stack, names alone cost **527 tokens vs. 31,094** for full definitions, about **98% less**. In the worst case without the catalog, it's 6,769 vs. 367,788. Several clients now ship some form of tool search. If yours does, turn it on once you go past a handful of servers.
2. **Namespace every tool by server.** 32% of random stacks have a shared name, and 22% have an exact one. A `server__tool` prefix makes exact clashes impossible by construction. It also hands the model a hint about where the tool comes from, which a bare `search` doesn't.
3. **Budget per server, not per stack.** The heaviest server is 36% of the median stack and 60% at p90. Show users a per-server token count when they connect, and offer to defer just that one server. That alone cuts the median stack by about a third.
4. **Keep the catalog-style servers behind search.** 1% of random stacks exceed 1M tokens because of a single 17,116-tool server. A client that loads everything eagerly can't even start with it.

**For MCP server authors**

5. **Namespace your own tool names.** `acme_search` costs a few extra tokens and keeps you out of the 24-way `search` pile-up.
6. **Lead each description with when to use it.** 57.5% of tools in the median stack don't. This is the cheapest fix for selection risk, and it matters more in a stack than alone: your tool is now one of ~116.
7. **Trim your heaviest tools.** In the productivity stack, one 11-tool weather server is 52.7% of the stack's 35,850 tokens. Long enum lists and repeated parameter docs are the usual cause. Move reference material into a `describe_*` tool or into `instructions`.

---

## 8. Honest limits

- **Same sample as #003, one day.** The pool is 589 open servers out of 69,294 unique remote URLs in the registry, scanned 2026-12-19 UTC. Servers change daily.
- **Auth-gated and local servers are missing.** That covers most of the servers people actually run in a dev stack (GitHub, filesystem, browsers, databases). Real stacks of popular servers may be heavier or lighter. I can't tell from this data.
- **Hand-built stacks are my judgment.** They're plausible, not representative. The random draws are the representative part.
- **Tokens are summed per server.** Joining 10 arrays adds about 1 token per boundary, which I ignore. Clients also wrap tools in their own formatting, and Claude, Gemini and others tokenize differently than `o200k_base`, so expect ±10–20%.
- **Names-only is a lower bound.** Real tool search also needs a search tool's own definition, and full definitions for whatever gets loaded.
- **Collision rules are literal.** They match names, not meaning. Two tools can clash in meaning with different names (`find_docs` vs. `search_documentation`), and I don't catch that.
- **"Publisher" is the registry namespace.** At least one site template shows up under 13 namespaces, so some cross-publisher clashes are really one vendor.
- **"When to use" is a regex**, with ~10% misses in #003's spot check.
- **No model was run.** Nothing here measures how often a model actually picks the wrong tool.

---

## 9. Method

- **Input:** `audit/results/2026-12-19/sample-1000/results.json` from Field Test #003, per-server metrics. Per server I used `tokens.tokenizer` (o200k_base), `friendliness.perTool[].name` and `friendliness.perTool[].issues`.
- **Pool:** `status == "ok"`, `toolCount ≥ 1`, reference server excluded → 589.
- **Stack metrics:** token sum; share of the heaviest server; o200k_base count of the JSON array of tool names (names-only); share of tools with the `no_when_to_use` issue; exact and near-duplicate name collisions; cross-publisher flag (different registry namespace).
- **Random draws:** mulberry32 PRNG, partial Fisher–Yates over the pool sorted by registry id, skipping a server if its publisher is already in the stack. 1,000 draws, seed `20261226`. The single random stack uses seed `20261225`.
- **Percentiles:** nearest-rank over the 1,000 draws; the median is the midpoint average.

---

## 10. Try it yourself

The analysis is one script, [`audit/scripts/stacks.ts`](https://github.com/robortdog/frontierbuilder-mcp/blob/main/audit/scripts/stacks.ts), in [github.com/robortdog/frontierbuilder-mcp](https://github.com/robortdog/frontierbuilder-mcp). It runs offline on the published #003 results.

```bash
git clone https://github.com/robortdog/frontierbuilder-mcp && cd frontierbuilder-mcp && npm install
npx tsx audit/scripts/stacks.ts   # -> audit/results/2026-12-19/stacks-10/{stacks.json,stacks.md}
python audit/scripts/stacks_chart.py audit/results/2026-12-19/stacks-10/stacks.json chart.png
```

To check your own stack, add your servers' registry ids to the `HAND` table in the script, if they're in the sample. Or scan each one with `npx tsx audit/src/scan.ts --url <url>` and add up `tokens.tokenizer`.

---

*All numbers are derived from the Field Test #003 sample of 1,000 unique remote MCP server URLs in the official MCP Registry, scanned 2026-12-19 (UTC). Stack analysis run 2026-12-25. No servers were contacted for this post.*
