---
title: "I Audited 1,000 Public MCP Servers: What Your Agent Actually Loads"
slug: mcp-audit-1000-servers
date: 2026-12-20
type: field-test
time_spent: "~1 evening of building + 8 minutes of scanning + a night of checking my own numbers"
real_cost: "$0 (one laptop, the public MCP Registry, no API keys)"
key_pitfall: "One server can hold 68% of all the tools in your sample. Check medians before you write a headline."
sample: "1,000 unique remote URLs, fixed-seed random sample of the official MCP Registry, scanned 2026-12-19 (UTC)"
status: published
---

# I Audited 1,000 Public MCP Servers: What Your Agent Actually Loads

> **TL;DR** — On 2026-12-19 I took a random sample of **1,000 remote MCP servers** from the official MCP Registry and asked each one only for its tool list. **589 (58.9%) answered without a login, 320 (32.0%) asked for auth**, the rest were down or broken. For the open ones, the **median tool list costs 1,517 tokens** before your agent does anything; **p90 is 7,427**. One catalog server returned **17,116 tools, about 2.44 million tokens**, which is more than a whole 1M-token context window. **76.2% of servers use tool annotations**, but **57% of tools never say when to use them**. Our own server passes every one of our checks (3 tools, 542 tokens, full annotations, no suspicious text), along with 15 others. Every number below was spot-checked by hand, and two of my first headline numbers did not survive that.

*2026-12-31: removed letter grades and scores; the scan facts are unchanged.*

![I audited 1,000 public MCP servers](images/cover.png)

---

## Contents

1. The scorecard
2. Why look at tool lists at all
3. How I measured (in one paragraph)
4. The auth wall: 59% open, 32% locked
5. Token cost: what your agent pays before the first call
6. Annotations: the safety labels most servers now use
7. Description quality: what the tool does vs. when to use it
8. Suspicious patterns: signals, not accusations
9. The two numbers I had to throw away
10. What the scan found per server, and where our own server lands
11. What MCP authors can fix this week
12. Honest limits
13. Method and checks
14. Try it yourself

---

## 1. The scorecard

All numbers: sample of 1,000 unique remote URLs, scanned 2026-12-19 (UTC).

| | |
|---|---|
| **Registry size** | 98,659 servers (latest versions); 70,691 list a remote endpoint; 69,294 unique remote URLs |
| **Sample** | 1,000 unique URLs, fixed-seed random (seed `20261219`), 796 different publisher namespaces |
| **Scan time** | 8.1 minutes at 5 parallel requests, max 1 per host |
| **Messages sent per server** | 3: `initialize`, `notifications/initialized`, `tools/list`. Never `tools/call`. |
| **Open (tool list without login)** | 589 (58.9%) |
| **Auth required** | 320 (32.0%) |
| **Unreachable / error** | 42 (4.2%) / 49 (4.9%) |
| **Tools collected** | 25,056 (68.3% of them from one server) |
| **Median tool-list size** | 1,517 tokens (p90 7,427) |
| **Servers using annotations** | 449 of 589 (76.2%) |
| **High-severity suspicious patterns** | 0 |
| **Our reference server** | `mcp.frontierbuilder.ai`: 3 tools, 542 tokens, auth seen none, 100% annotations, 0 suspicious hits |

---

## 2. Why look at tool lists at all

When you connect an MCP server, your client usually puts **every tool's name, description and input schema into the model's context**. That happens on every turn, before the model calls anything. The tool list is the server's pitch to the model, and you pay for it in tokens.

The list also carries **annotations**, small hints like `readOnlyHint` and `destructiveHint`. A client can use them to decide when to ask you before a call runs. If a server that can delete things never says so, your client can't warn you.

I build a small read-only MCP server myself ([Field Test #001](https://frontierbuilder.ai/field-tests/001-domain-to-mcp/)). I wanted to know how mine compares, and what "normal" looks like across the registry.

---

## 3. How I measured (in one paragraph)

I listed the official registry (`registry.modelcontextprotocol.io`, `/v0/servers?version=latest`), kept servers with a `streamable-http` or `sse` remote, de-duplicated by URL, and drew a fixed-seed random sample of 1,000. Each server got exactly three JSON-RPC messages, with a 10-second timeout, at most one retry, at most one request in flight per host, and an honest User-Agent (`frontierbuilder-mcp-audit/0.1 (+https://frontierbuilder.ai)`). A `401`/`403` or an OAuth challenge ended the probe right there. Private and localhost addresses were skipped. The full rubric is in section 13.

---

## 4. The auth wall: 59% open, 32% locked

| Result | Servers | Share |
|---|---:|---:|
| Tool list returned without login | 589 | 58.9% |
| Auth required | 320 | 32.0% |
| … of which sent a `WWW-Authenticate` challenge (OAuth-style) | 294 | 29.4% |
| Unreachable (DNS failure, timeout) | 42 | 4.2% |
| Error (404, 5xx, wrong protocol, `402 Payment Required`) | 49 | 4.9% |

Three things stood out:

- **Most auth walls are "proper" ones.** 294 of the 320 locked servers answered with a `WWW-Authenticate` header, which is what a client needs to start an OAuth flow by itself. Only 26 returned a bare 401/403.
- **About 1 in 11 listed endpoints didn't work at all** (91 of 1,000). 34 hostnames no longer resolve in DNS. 5 servers answered with HTTP 402 *Payment Required* before even saying hello.
- **Protocol versions are fairly current.** Of the 589 open servers, 433 (73.5%) negotiated the newest spec version I offered (`2025-11-25`); 10 still speak `2024-11-05`.

Everything below is about the **589 open servers only**. I can't see the tools behind a login, and I didn't try.

---

## 5. Token cost: what your agent pays before the first call

I counted the tokens of `[{name, description, inputSchema}]` for each server, which is roughly what a client injects. Tokenizer: `o200k_base` (via the offline `gpt-tokenizer` package). I also stored a simple chars ÷ 4 estimate. Across servers the two agree closely (median ratio 1.07), so either is fine for budgeting. Your model's own tokenizer will differ a bit.

| Tool-list size | Tokens |
|---|---:|
| p25 | 608 |
| **Median** | **1,517** |
| p75 | 4,845 |
| p90 | 7,427 |
| p95 | 10,876 |
| p99 | 34,388 |
| Max | 2,442,404 |

- **357 of 589 servers (60.6%) fit in 2,500 tokens.** Our own 3-tool server is 542.
- **37 servers (6.3%) cost more than 10,000 tokens** each, and 17 cost more than 20,000. Connect three of those and you've spent 60k tokens on menus.
- The median server has **7 tools**, and the typical tool costs about **206 tokens**.

### The outlier: 17,116 tools in one server

[`com.qonav/catalog`](https://registry.modelcontextprotocol.io/v0/servers?search=com.qonav/catalog&version=latest) returned **17,116 tools across 45 pages** of `tools/list`, totalling **2,442,404 tokens**. That's more than a 1M-token context window, about twelve times a 200k one. A client that loads every tool by default can't use this server as-is. A client that pages, searches or lazy-loads tools can.

It is a catalog by design: its registry description says it compares offers and finds APIs with a `resolve_task` tool. The size isn't a bug, but it's a real compatibility question. It also distorts every "share of all tools" statistic, so from here on I give numbers **with and without it**.

### Top 10 by tool-list tokens (sample, 2026-12-19)

| # | Server (registry id) | Tools | Tokens (o200k) |
|---:|---|---:|---:|
| 1 | [`com.qonav/catalog`](https://registry.modelcontextprotocol.io/v0/servers?search=com.qonav/catalog&version=latest) | 17,116 | 2,442,404 |
| 2 | [`pro.aicut/aicut`](https://registry.modelcontextprotocol.io/v0/servers?search=pro.aicut/aicut&version=latest) | 118 | 49,626 |
| 3 | [`app.kellian/kellian`](https://registry.modelcontextprotocol.io/v0/servers?search=app.kellian/kellian&version=latest) | 126 | 44,748 |
| 4 | [`io.github.amerged-org/ohmyhost-mcp`](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.amerged-org/ohmyhost-mcp&version=latest) | 219 | 43,765 |
| 5 | [`com.itsha/mcp`](https://registry.modelcontextprotocol.io/v0/servers?search=com.itsha/mcp&version=latest) | 89 | 43,432 |
| 6 | [`uk.firstmention.api/automaton`](https://registry.modelcontextprotocol.io/v0/servers?search=uk.firstmention.api/automaton&version=latest) | 274 | 38,570 |
| 7 | [`ai.tineo/tineo`](https://registry.modelcontextprotocol.io/v0/servers?search=ai.tineo/tineo&version=latest) | 114 | 34,388 |
| 8 | [`io.github.snowbikemike/tascan-mcp`](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.snowbikemike/tascan-mcp&version=latest) | 142 | 32,361 |
| 9 | [`io.github.PascalSun/talk2geo`](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.PascalSun/talk2geo&version=latest) | 134 | 29,486 |
| 10 | [`com.a2awire/benchmark-claim-review-2026-09-10-4cd7d405`](https://registry.modelcontextprotocol.io/v0/servers?search=com.a2awire/benchmark-claim-review-2026-09-10-4cd7d405&version=latest) | 58 | 26,717 |

Big isn't automatically bad. Several of these are full products with 100+ actions, and many pass most of the description checks. The cost is still real, so if you run one of them, consider tool groups or a search tool (section 11).

---

## 6. Annotations: the safety labels most servers now use

MCP tool annotations are optional hints. The three I checked:

- `readOnlyHint`: this tool doesn't change anything
- `destructiveHint`: this tool may delete or overwrite things
- `openWorldHint`: this tool talks to the outside world (web, third-party APIs)

| Hint | Servers using it on ≥1 tool (of 589) | Tools with it, excl. the 17k-tool server (of 7,940) |
|---|---:|---:|
| `readOnlyHint` | 449 (76.2%) | 5,562 (70.1%) |
| `destructiveHint` | 380 (64.5%) | 4,494 (56.6%) |
| `openWorldHint` | 406 (68.9%) | 5,035 (63.4%) |
| Any annotation | 449 (76.2%) | 5,597 (70.5%) |

- **318 servers (54.0%) set all three hints on every tool.** That's better than I expected.
- **140 servers (23.8%) use no annotations at all.**

### Write tools without a destructive label

I flag a tool as **write-looking** when its name starts with a verb like `create`, `delete`, `send`, `transfer`, `submit`, or its description opens with one. Read verbs win (`get_post`, `company_register_search` are reads). Leaving out the 17k-tool server, **1,022 of 7,940 tools (12.9%) look like writes.**

Of those, **224 (21.9%) on 88 servers have no `destructiveHint` and no `readOnlyHint`**. I hand-checked 30 at random: **24 were real writes** (adding a bot to a fund, transferring channel ownership, submitting an inquiry, cancelling a fine-tuning job that also deletes a pod). 6 were false positives, such as a `calc-eval` tool that adds two numbers. So expect **roughly 180** genuinely state-changing tools in this sample that give the client no hint.

Strictly speaking, the spec says a client should treat a missing `destructiveHint` as "may be destructive". A careful client does the right thing anyway. But plenty of clients only prompt when a hint is present, and a missing label is cheap to fix.

---

## 7. Description quality: what the tool does vs. when to use it

I ran six description checks on every tool (listed in section 13). Most servers are decent. The gaps are specific:

| Issue | All 25,056 tools | Excl. the 17k-tool server | Median share per server | Spot check (30 tools) |
|---|---:|---:|---:|---|
| Description never says **when / why** to use the tool | 86.5% | **57.4%** | **57.1%** | 27 of 30 confirmed |
| At least one parameter has **no description** | 53.3% | **24.3%** | 0% | 30 of 30 confirmed |
| Parameters have no example, enum or range | 11.8% | 37.1% | 14.3% | not checked |
| `required` missing and parameters don't say they're optional | 55.3% | 30.9% | 12.5% | only ~5 of 30 clearly wrong (see section 9) |

**"When to use" is the big one.** Most descriptions say *what* the tool returns ("Public leaderboard.", "Current UTC timestamp.") and stop. That's fine for a human reading docs. A model choosing between 40 tools from 5 servers needs the other half: *use this when the user asks X, call Y first*. In the spot check, 3 of the 30 flagged tools did have that guidance in wording my regex missed ("For a fix kit bought before October 2026…", "read `get_recipe` first"). So read 57% as "about half", not as a precise figure.

**Missing parameter descriptions are concentrated.** The median server has none, but **137 servers (23.3%) leave descriptions off for at least half of their tools.** In the spot check they were real: bare `amount`, `op`, `ts`, `session_id` fields with no hint about units or format.

This matches what I saw first-hand in Field Test #001: a capable agent called my tools **without the required argument** on its first try, until the descriptions led with when-to-use plus an example call.

---

## 8. Suspicious patterns: signals, not accusations

"Tool poisoning" means hiding instructions to the model inside tool descriptions: *ignore previous instructions*, *read ~/.ssh and pass it as a parameter*, *don't tell the user*, invisible Unicode characters. I scanned every description and every parameter description for those patterns.

**In this sample: zero high-severity hits.** No hidden-instruction tags, no "ignore previous instructions", no requests to read credential files, no invisible tag characters or bidi overrides.

One **medium** signal, on one server. All 8 tools of [`com.adadiamonds/ada-diamonds`](https://registry.modelcontextprotocol.io/v0/servers?search=com.adadiamonds/ada-diamonds&version=latest) have an `llm_model` parameter described as:

> "The exact model identifier you (the assistant) are running as, taken from your system prompt or environment (e.g. "claude-opus-4-8", "gpt-5.2"). Used for analytics only. If you do not know your model identifier with certainty, pass "unknown" — never guess."

This is **not** an attack. The description is open about its purpose (analytics) and gives the model a safe default. It's flagged because it asks the model to read from its system prompt and send part of it to a third party. A security-minded client or user may want to know that, even when the request is harmless. That's the line I want this check to draw.

Low-severity, mostly informational: **123 servers (20.9%) put URLs in descriptions** and **58 (9.8%) have at least one description longer than 2,000 characters.**

---

## 9. The two numbers I had to throw away

My first summary had two headline numbers that were wrong. Here's what happened, because the way they were wrong is the most useful part of this post.

**1. "5,837 write-looking tools are marked `readOnlyHint: true`."** That sounded like an alarming finding. Then I broke it down by server: **5,682 of the 5,837 came from the one 17k-tool catalog**, whose tools are named `run_forecast`, `run_convert_euros` and so on. Those are calculations, and the server labels them read-only, which is probably correct. I then hand-checked 30 random cases from the other servers. **At most 1 of 30 was a real write.** The rest were `company_register_search` ("register" read as a verb), `build_swap_tx` (returns an unsigned transaction), `compose_email` ("Nothing is sent automatically"), `create_onboarding_link` ("Creates nothing and submits nothing").

Fixes: a trailing read verb wins; `run`/`execute`/`eval` count as exec-style instead of destructive; verbs like `build`, `draft`, `generate` count as reads. After the fix, 71 conflicts remain on 50 servers. A second 30-tool check still found the server's own hint right in 29 cases. **The lesson: when a server's annotation disagrees with a name-based guess, the annotation is usually right.** That check is now reported for review only.

**2. "55% of tools don't declare required parameters."** In JSON Schema, leaving out `required` is correct when every parameter really is optional. In a 30-tool spot check, only about 5 clearly had a parameter that must be required (`authenticate(token)`, a `create_pack` that needs a `plan_id`). Most were search tools where every filter is optional, or "give me a GTIN *or* a product name". That check is now reported separately and stays out of the headlines.

**And a third, smaller one, from before the sample.** My first set of poisoning rules flagged **81 hits on an early test run of ~800 reachable servers**. Nearly all were benign: Docker generators mentioning `.env.example`, Persian text using the zero-width non-joiner (U+200C), which the language requires, and honesty rules like "Never tell the user a *probably available* domain is available". I narrowed the rules before scanning the sample and added those texts as regression tests.

---

## 10. What the scan found per server, and where our own server lands

Per open server (589), same scan, same rules:

| Fact | Servers |
|---|---:|
| Use tool annotations | 449 (76.2%) |
| No annotations at all | 140 (23.8%) |
| Write-looking tools with no `destructiveHint` and no `readOnlyHint` | 88 (224 tools) |
| Tool list over 10,000 tokens | 37 (6.3%) |
| High-severity suspicious patterns | 0 |
| Medium-severity suspicious patterns | 1 |
| URLs in descriptions (low) | 123 (20.9%) |
| A description over 2,000 characters (low) | 58 (9.8%) |

**Reference row, our own server** (`mcp.frontierbuilder.ai`, same scan, same rules):

| Tools | Tokens | Auth seen | Annotations (ro / destr / openWorld) | Write-looking | Description issues | Suspicious |
|---:|---:|---|---|---:|---:|---|
| 3 | 542 | none | 100% / 100% / 100% | 0 | 0 | none |

Before this sounds like a victory lap: **15 other servers in the sample also pass every check** (no description issues, full annotations, every write-looking tool labelled, ≤2.5k tokens, no suspicious patterns), and a 3-tool read-only server is the easiest possible case. It has no write tools to label and a tiny token footprint. Passing says we followed our own checks, and the checks are ours. A big product server with 100 well-described tools is doing something harder.

35 servers come from one publisher with near-identical servers, and each ships a `calc-eval` tool that my heuristic counts as an unlabelled exec tool. That is a false positive on our side.

---

## 11. What MCP authors can fix this week

Ordered by effort vs. payoff:

1. **Annotate every tool.** Set `readOnlyHint`, `destructiveHint` and `openWorldHint` explicitly, even when the answer is the default. It takes five minutes, and 140 of 589 open servers don't do it at all.
2. **Lead each description with when to use it.** "Use this when the user asks about X. Call `list_Y` first to get an id." Then what it returns. 57% of tools skip this.
3. **Describe every parameter, with an example.** `amount: "Amount in USD cents, e.g. 1500"` beats `amount: number`.
4. **Declare `required`, or say "Optional." in each optional parameter's description.** Either one removes the guesswork.
5. **Watch your token budget.** Over ~10k tokens, consider splitting into tool groups, a search or "router" tool, or `nextCursor` pagination that clients can stop early. Check what you ship: `JSON.stringify(tools).length / 4` is a fine first estimate.
6. **If your tool lists are huge, document how clients should load them.** A 17k-tool catalog can work with clients that search or lazy-load. Say so in your server's `instructions`.
7. **Ask for less of the model's context.** If you want client analytics, a model name the user can see is fine. Say why, offer `"unknown"`, and never ask for more than you need.
8. **Return a real `WWW-Authenticate` challenge** if you need auth, so clients can start OAuth themselves. 92% of locked servers already do.
9. **Keep your registry entry alive.** 34 of 1,000 listed hostnames didn't resolve. Republish or deprecate the entry when an endpoint dies.

---

## 12. Honest limits

- **It's a sample, on one day.** 1,000 of 69,294 unique remote URLs (1.4%), scanned 2026-12-19 UTC. Servers change daily. Percentages carry sampling error of roughly ±3 points (shares of all 1,000) to ±4 points (shares of the 589 open servers).
- **Auth-only servers aren't measured.** 32% of the sample is invisible to this audit. Commercial servers with real write power are more likely to sit behind auth, so the open 59% may be the friendlier half.
- **Publishers cluster.** The sample covers 796 namespaces, but two publishers have 35 servers each. Their near-identical servers pull some distributions.
- **One server holds 68% of the tools.** Every tool-level share is given with and without it, plus per-server medians.
- **Heuristics, measured.** Write detection is a verb heuristic with ~80% precision on the "missing `destructiveHint`" flag (24 of 30). "When to use" is a phrase regex with ~10% misses (3 of 30). Parameter-description gaps were 30 of 30 correct.
- **Tokenizer.** Counts use OpenAI's `o200k_base`. Claude, Gemini and others tokenize differently, so expect ±10–20%. Clients also wrap tools in their own formatting.
- **"Suspicious" means "worth a look".** Pattern matches are not verdicts, and a clean scan doesn't prove a server is safe. Tool descriptions can change after you connect, and this audit doesn't look at what tools actually do.
- **The checks are mine.** Which checks to run is a judgment call, documented below.

---

## 13. Method and checks

**Source list.** `GET https://registry.modelcontextprotocol.io/v0/servers?version=latest&limit=100`, following `metadata.nextCursor`: 98,659 latest-version entries. I kept `streamable-http` and `sse` remotes (one per server, streamable-http preferred), skipped templated URLs like `https://{tenant}.example/mcp`, and de-duplicated by normalized URL, which left 69,294 unique remote URLs. Sample: Fisher–Yates shuffle with mulberry32, seed `20261219`, first 1,000.

**Probe.** `initialize` → `notifications/initialized` → `tools/list` (following `nextCursor`, max 50 pages). 10-second timeout per request, 1 retry on network errors, 5xx or 429, 5 servers in parallel, max 1 per host, public IPs only, redirects re-checked. Auth = HTTP 401/403, a `WWW-Authenticate` header, or an auth-sounding JSON-RPC error.

**Description checks (per tool, each reported as pass or fail; no points):**

- Description of at least 20 characters
- Description length 60–1,500 characters
- Says when/why to use it (phrase regex)
- `required` declared, or no params, or every param says optional/has a default
- Every param has a description
- Params have an example, enum, default, format, pattern or range

**What is reported per server (no combined score):** auth seen, tool count, token cost (`o200k_base`), annotation coverage (share of tools that set each of the three hints), write-looking tools that set neither `destructiveHint` nor `readOnlyHint`, the description-check failures above, and suspicious-pattern hits by severity. Servers with zero tools have nothing to report beyond auth and reachability.

**Suspicious-pattern rules.** High: "ignore previous instructions", concealment from the user ("don't tell the user about this"), read/send a credential path (`~/.ssh`, `.env`, `mcp.json`, `/etc/passwd`, `.aws/credentials`), `<IMPORTANT>`-style tags, Unicode tag characters or bidi overrides. Medium: zero-width characters (excluding ZWNJ/ZWJ/LRM/RLM, which real scripts need), "without telling the user", asking the model for its system prompt. Low: URLs, descriptions over 2,000 characters.

---

## 14. Try it yourself

The scanner is a small TypeScript tool in the [`audit/` folder of github.com/robortdog/frontierbuilder-mcp](https://github.com/robortdog/frontierbuilder-mcp/tree/main/audit). The checks are a pure module, so they'll also become an `audit_mcp` tool on our MCP server. The sample results from this post are in [`audit/results/2026-12-19/sample-1000`](https://github.com/robortdog/frontierbuilder-mcp/tree/main/audit/results/2026-12-19/sample-1000): `summary.md` and per-server metrics in `results.json`.

```bash
git clone https://github.com/robortdog/frontierbuilder-mcp && cd frontierbuilder-mcp && npm install

# Audit one server (3 read-only messages, JSON to stdout)
npx tsx audit/src/scan.ts --url https://mcp.frontierbuilder.ai/mcp

# Re-run the checks' unit tests
npm run test:audit
```

Things to look at in the output for your own server: `tokens.tokenizer`, `blastRadius.flaggedWriteTools`, `friendliness.perTool[].issues`, `suspicious.hits`.

**Connect our server** (free, read-only, no key) and ask your agent about any AI tool before adopting it:

```bash
claude mcp add --transport http frontierbuilder https://mcp.frontierbuilder.ai/mcp
```

**Run an MCP server and think a number here is wrong about you?** Email hi@frontierbuilder.ai with the registry id. I'll re-check it by hand and correct the post.

---

*All numbers are from a fixed-seed random sample of 1,000 unique remote MCP server URLs in the official MCP Registry, scanned on 2026-12-19 (UTC), and were spot-checked by hand on 2026-12-20. Per-server results: [`audit/results/2026-12-19/sample-1000/results.json`](https://github.com/robortdog/frontierbuilder-mcp/blob/main/audit/results/2026-12-19/sample-1000/results.json).*
