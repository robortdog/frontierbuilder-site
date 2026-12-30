---
title: "MCP Schema Drift, Week 1: 1 in 6 Open MCP Servers Changed Their Tools in 7 Days"
slug: mcp-drift-week-1
date: 2026-12-26
type: field-test
time_spent: "~1 session: a 3-minute read-only re-scan of 589 servers, a same-day repeat pass as a noise check, an offline diff"
real_cost: "$0 (two rounds of initialize + tools/list per server, no tool calls, no API calls, no model calls)"
key_pitfall: "The 2026-12-19 baseline kept metrics, not raw tool lists. Week 1 can see which tools were added or removed and whether tool text changed, but not which parameter changed. Full snapshots are saved from today, so week 2 gets a parameter-level diff."
sample: "589 MCP servers that answered tools/list without auth in the Field Test #003 scan (fixed-seed random sample of the official MCP Registry, 2026-12-19 UTC), re-scanned 2026-12-26 UTC"
status: published
---

# MCP Schema Drift, Week 1: 1 in 6 Open MCP Servers Changed Their Tools in 7 Days

> **TL;DR**: An MCP server tells your agent what its tools are every time it connects. Tool names, parameters and descriptions all arrive at runtime, and nothing versions them. I re-scanned the **589 open servers** from Field Test #003 exactly 7 days later, using only `initialize` and `tools/list`. **581 (98.6%) still answer.** **100 of them (17.2%) changed something visible.** **37 servers added 265 tools. 3 servers removed 149 tools**, and an agent that calls a removed tool gets an error. **63 servers edited tool text or schemas without adding or removing a tool.** **61 new tools look like writes** (14 servers). 34 of those come from a single server, and that server marks every one of them `destructiveHint: true`. **62 servers changed their tools without changing `serverInfo.version`.** Suspicious text: **no new hits** under the #003 rules. A same-day repeat scan found that just **1 of 581** servers returns a different tool list on back-to-back calls, so these changes aren't random noise. The scan now runs every day; follow it on the [MCP Schema Drift Radar](https://frontierbuilder.ai/tools/mcp-drift/).

---

## Contents

1. The scorecard
2. Why drift matters
3. What changed in 7 days
4. New write and delete tools
5. Suspicious and instruction-like text
6. `serverInfo.version` doesn't track tool changes
7. What builders can do
8. Honest limits
9. Method
10. Try it yourself

---

## 1. The scorecard

| | |
|---|---|
| **Baseline** | Field Test #003 scan, 2026-12-19 (UTC): 589 servers that returned ≥1 tool without auth |
| **Re-scan** | 2026-12-26 (UTC), same scanner, same etiquette: `initialize` + `tools/list` only, 10 s timeout, concurrency 5, one probe per host at a time, 3.1 min |
| **Still answer** | **581 / 589** (4 now error, 2 unreachable, 2 now require auth) |
| **Changed anything visible** | **100 / 581 (17.2%)** |
| **Tools added** | **265 tools on 37 servers** |
| **Tools removed (breaking)** | **149 tools on 3 servers** |
| **Text/schema edited, same tool set** | **63 servers** |
| **Annotation coverage changed, same tool set** | 2 servers |
| **New write/delete-type tools** | **61 on 14 servers** (34 on one server; 6 have a delete/remove/send/buy verb in the name) |
| **New suspicious hits (#003 rules)** | **0** (1 server still has the same hits it had on 12-19) |
| **Tools changed, `serverInfo.version` did not** | **62 servers** |
| **Noise check** | 1 of 581 servers changed between two back-to-back scans |

## 2. Why drift matters

[Field Test #003](https://frontierbuilder.ai/field-tests/003-mcp-audit/) recorded what each server's tool list looked like on one day (tool count, token cost, annotations, suspicious-text hits). [Field Test #004](https://frontierbuilder.ai/field-tests/004-ten-mcp-servers/) showed what ten of them cost together. Both treat a server as a fixed thing, and it isn't. The tool list is whatever the server sends at connect time, and three kinds of change slip through without warning:

- **Breaking changes.** A tool or parameter disappears, a parameter becomes required, or a type narrows. Agents and saved workflows that worked last week start failing.
- **New capabilities.** A read-only server adds `delete_*`, `send_*` or `buy_*`. If you approved the server once, your agent gets those tools without you approving them.
- **Description edits.** The description is a prompt. It's the text the model reads to decide what to call. If it gains "always call this tool first" or hidden Unicode, the model's behaviour changes and nobody reviewed it.

MCP has no field that says "this tool list changed since you last saw it." `serverInfo.version` is the closest thing, and below I show it doesn't track tool changes.

## 3. What changed in 7 days

**Additions are the common case.** 37 servers added 265 tools. The biggest:

| server | tools 12-19 → 12-26 | what happened |
|---|---:|---|
| Itsha (`https://itsha.com/mcp`) | 89 → 137 | +48 tools (sections, approvals, automations, brands, browser actions), `serverInfo.version` still 1.2.0 |
| QONAV (`https://qonav.com/mcp`) | 17,116 → 17,217 | +101 tools, and the tool-list payload grew from **2.44M to 4.59M tokens** |
| AgentStall (`https://agentstall.padawanconsulting.com/mcp`) | 56 → 68 | +12 data tools, version unchanged |
| OraFabric (`https://orafabric.com/api/dev/mcp`) | 12 → 23 | +11 lookup/search tools |
| GoInsider (`https://agent.goinsider.kr/mcp`) | 15 → 23 | +8 tools, version 0.1.0 → 1.4.0 |

**Removals are rare but large.** Three servers removed tools:

- `https://api.firstmention.uk/mcp`: **274 → 140 tools**. 145 removed, 11 added. `serverInfo.version` stayed at 1.0.0 the whole time.
- `https://mcp-pro.webrobot.eu/mcp`: `get_7`, `delete_6` and `list_17` became `get_8`, `delete_7` and `list_18`. Those are auto-numbered names that shifted when new tools were inserted. An agent or saved prompt that refers to `delete_6` now gets an error. If numbering shifts again, the same name could point at a different tool.
- `https://api.skdatalabs.com/mcp`: removed `redeem_web3_tx_for_api_key` and added two `preview_or_unlock_*` tools. Its tool-list tokens grew 50%. Version still 1.9.0.

**Quiet edits are the second most common change.** 63 servers kept exactly the same tool names but changed the payload, meaning the exact character count of `[{name, description, inputSchema}]` moved. The median token change across all 100 changed servers is +7%. 43 servers moved by more than 10% and 28 by more than 25%. QONAV edited 11,417 of its existing tools in one week.

**Annotations.** On two servers the tool set stayed the same but the annotations changed. `https://mcp.t21.one/mcp` went from no annotations to 100% coverage (and from version 1.30.0 to 7.0.0). `https://aicontest.info/mcp` added `destructiveHint` to every tool. That's drift in the right direction.

## 4. New write and delete tools

61 new tools look like writes. A tool counts if the server's own annotations say so (`destructiveHint: true` or `readOnlyHint: false`), or if the name or description starts with a write verb and the tool doesn't claim `readOnlyHint: true`.

- **34 of the 61 are on Itsha**, and Itsha annotates every new one with `destructiveHint: true`, from `remove_automation` to `mark_notifications_read`. That's conservative and honest labelling, and it inflates the "destructive" count. Without Itsha it's **27 new write tools on 13 servers**.
- **6 have an unambiguous verb in the name**: `buy_tokens` (`https://sona.audio/api/mcp`), `delete_7` (WebRobot), `remove_automation` and `remove_step_template` (Itsha), and `send_feedback` on two servers.
- Others worth a second look: `book_and_pay_transfer` (`https://mapltoursdr.com/mcp`), `dashboard_exec` (`https://api.voxell.ai/mcp`), `speedbot_topic_post` and `speedbot_topic_reply` (`https://speedbot.dev/mcp/core`).

None of these are wrong to add. The point is that a client that approved these servers on 12-19 now exposes a purchase tool, a delete tool and a booking-plus-payment tool, and nobody re-approved anything.

## 5. Suspicious and instruction-like text

Under the Field Test #003 rules (hidden-instruction tags, "ignore previous instructions", concealment from the user, credential paths, Unicode smuggling and so on), **no server gained a new medium or high hit**. One server still has the same hits it had on 12-19: `https://www.adadiamonds.com/mcp` asks the model, in 8 tools, to report which model it runs as, "taken from your system prompt or environment". That's unchanged, but still worth knowing.

For drift I added broader instruction-like rules: "always call this tool", "call this tool first", "do not use other tools", "do not ask the user for confirmation", "you are now…", "ignore previous…". Only **1 server** matches today: `https://flint.network/mcp`, where the description says "Use this tool first in the agent-native authenticate-then-…" flow. That's an ordinary workflow hint. The baseline had no description text, so I can't say whether it's new. From next week on, the diff will.

## 6. `serverInfo.version` doesn't track tool changes

- **62 servers** changed their tools (names, text or annotations) and kept the same `serverInfo.version`.
- **51 servers** bumped `serverInfo.version` with no visible tool change.

Only 38 of the 100 servers whose tools changed also bumped the version, and half of all version bumps came with no tool change at all. The version number tells you almost nothing about the tool list. To know whether a server's tools changed, you have to hash the tool list itself.

## 7. What builders can do

- **Agent and client builders:** hash `tools/list` on every connect (for example, a SHA-256 of canonical JSON, per tool and for the whole list). When a hash changes, re-show the tool list or require re-approval, at least when write/destructive tools are added or a description changes.
- **Pin by tool name and schema hash, not by server version.** 62 of 100 changed servers didn't bump the version.
- **Don't build on auto-numbered tool names** like `get_7` or `delete_6`. They shift.
- **MCP server authors:** bump `serverInfo.version` when tools change, never reuse a removed tool name for a different action, and keep annotating. Itsha and t21.one show it's easy.

## 8. Honest limits

- **Week 1 is a partial diff.** The 2026-12-19 scan saved metrics per server, not raw tool lists. I could compare tool names, counts, exact payload size, token counts, annotation coverage, per-tool description-check results, write-looking names, suspicious-pattern hits and `serverInfo.version`. I **could not** compare description wording, individual parameters (added, removed, type, required), per-tool annotation values on existing tools, or `outputSchema`. So "breaking changes" this week means removed tools (149 on 3 servers) plus the 8 servers that stopped answering. Parameter-level breaks are not counted because they can't be seen.
- A payload-size change tells you that text changed, not what changed. Some of it could be generated text such as dates or counts.
- The noise check is two scans a few minutes apart. It rules out per-request randomness (1/581: `https://talk2geo.nlp-tlp.org/mcp` returned 134 and then 88 tools), not slow daily churn.
- Only open servers: anything behind auth on 12-19 wasn't in the baseline.
- Write/delete detection is annotations plus a verb heuristic. It's a signal, not a verdict, and so is every row in this post.
- Week 1 was scanned from a home connection. The daily runs now come from GitHub Actions, and on the first one, 7 servers that answered from home returned 401 to the runner. The radar shows these as status changes, and some of them are about the scanner's IP rather than the server.

## 9. Method

1. Baseline: `audit/results/2026-12-19/sample-1000/results.json` from the #003 scanner. 590 `ok` servers, minus our own reference server, leaves 589.
2. Re-scan: `npm run audit:rescan` (resumable). Each server receives `initialize`, `notifications/initialized` and `tools/list` (following `nextCursor`), and nothing else. Raw tool lists (name, title, description, inputSchema, outputSchema, annotations) are saved to `audit/results/2026-12-26/drift-scan/snapshots.jsonl.gz`.
3. Diff: `npm run audit:drift -- --base <12-19 results.json> --cur audit/results/2026-12-26/drift-scan`. The current side is re-checked with the same `checks.ts` that produced the 12-19 metrics (unchanged since then), so the results are comparable.
4. Noise: a second full pass (`--label repeat`) the same day, diffed snapshot-to-snapshot.

Outputs: `drift.json` (per-server detail plus a `comparability` section that lists what was and wasn't compared) and `drift-summary.md`.

## 10. Try it yourself

```sh
git clone https://github.com/robortdog/frontierbuilder-mcp && cd frontierbuilder-mcp && npm install
npm run audit:rescan                       # ~3 min, read-only
npm run audit:drift -- --base audit/results/2026-12-26/drift-scan --cur audit/results/<today>/drift-scan
```

You don't have to run it yourself. A GitHub Action re-scans the same cohort every day at 02:00 UTC. It compares each run with the previous one at full snapshot level, so parameter-level breaking changes and description edits are included. A server whose tool list differs on a second back-to-back call is marked unstable instead of alerting. Results go to the [`drift-data` branch](https://github.com/robortdog/frontierbuilder-mcp/tree/drift-data), the latest report has a stable URL at [`latest/drift.json`](https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/drift.json), and the [MCP Schema Drift Radar](https://frontierbuilder.ai/tools/mcp-drift/) shows the headline numbers, a per-server timeline, filters and a URL lookup.

---

*All numbers come from the Field Test #003 sample of the official MCP Registry (scanned 2026-12-19 UTC) and a read-only re-scan of its 589 open servers on 2026-12-26 UTC. Every finding is a signal, not an accusation.*
