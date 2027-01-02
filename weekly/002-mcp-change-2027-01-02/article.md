---
title: "Weekly MCP Change Report #2: 5,092 MCP Servers Changed Their Tools in a Week, 2 Added Instruction-Like Text"
slug: weekly-002
date: 2027-01-02
type: weekly-mcp-change-report
period: 2026-12-26..2027-01-02 (UTC)
sample: "Remote MCP servers listed in the official MCP Registry (https://registry.modelcontextprotocol.io), scanned read-only every day: the 589-server drift cohort tracked since 2026-12-19, plus the registry-wide scan (70,580 endpoints scanned on 2027-01-02)"
status: published
---

# Weekly MCP Change Report #2: 5,092 MCP Servers Changed Their Tools in a Week, 2 Added Instruction-Like Text

> **TL;DR**: Every MCP server your agent connects to sends its tool names, parameters and descriptions at connect time, and the description is the text the model reads to decide what to call. This is the first week we can diff that text tool by tool. **5,092 of 40,541 servers** we could compare changed their tool list between 2026-12-26 and 2027-01-02 (12.6%). **15,250 tool descriptions were edited on 3,683 servers.** Was instruction-like text ("always call this tool first", "before any other tool", "ignore previous") added? **Yes, but only in 5 tools on 2 servers**: 4 were tools from other projects that an aggregator rotated into its list, and 1 was an existing description that gained "call this tool first when…". **Nothing like "ignore previous", "you are now", "do not use other tools" or "don't ask the user" was added anywhere.** Also this week: **4,104 breaking changes on 467 servers**, **1,921 new write/delete-type tools on 650 servers**, and **72.7% of servers that changed their tools kept the same `serverInfo.version`**.

---

## 1. The scorecard

| | |
|---|---|
| **Window** | 2026-12-26 to 2027-01-02 (UTC), daily scans, `initialize` + `tools/list` only |
| **Official MCP Registry** | **114,700** servers (latest versions) on 01-02, up from 109,335 on 12-28 (+5,365, +4.9% in 5 days) |
| **Remote / package split** | 84,091 remote (73.3%) and 36,548 package (6,899 list both, 960 neither); on 12-28: 79,548 remote (72.8%) and 35,657 package |
| **Endpoints scanned on 01-02** | **70,580**: 40,183 returned tools without credentials, 23,777 asked for credentials, 16 asked for payment, 4,292 errored, 2,301 unreachable |
| **Servers we could compare** | **40,541** returned a tool list on at least two days in the window |
| **Changed their tool list** | **5,092 (12.6%)** |
| **Tool descriptions edited** | **15,250 on 3,683 servers** (880 of them, 5.8%, changed only numbers) |
| **Instruction-like text added** | **5 tools on 2 servers** (details in section 2) |
| **New "ignore previous" / role-override / "don't ask the user" text** | **0** |
| **Tools added / removed** | **9,343 added; 1,503 removed on 208 servers** (not counting one aggregator that swapped 1,448 tools out and 1,448 in) |
| **Breaking changes** | **4,104 on 467 servers** (tool removed, parameter removed, new required parameter, type narrowed, enum value removed) |
| **New write/delete-type tools** | **1,921 on 650 servers**, 641 of them destructive-type (the aggregator's rotation adds 578 more) |
| **`serverInfo.version` vs tool changes** | tools changed, version did not: **3,702 of 5,091 (72.7%)**; version bumped with the change: 1,389 |
| **Open → asks for credentials** | **66 servers** answered without credentials earlier in the week and asked for them on 01-02; **91** went the other way |
| **Asks for payment (HTTP 402)** | **16** on 01-01 and on 01-02 (first recorded 01-01); 0 payment-term changes seen |
| **Went down** | **699 servers** answered at least once from 12-27 and did not answer on 01-02 |

### Downloads and raw data

- [drift-data branch](https://github.com/robortdog/frontierbuilder-mcp/tree/drift-data) (daily reports, tool-list objects, registry counts)
- [latest/description-safety.json](https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/description-safety.json)
- [registry/2027-01-02.json](https://github.com/robortdog/frontierbuilder-mcp/blob/drift-data/registry/2027-01-02.json) and [registry/2026-12-28.json](https://github.com/robortdog/frontierbuilder-mcp/blob/drift-data/registry/2026-12-28.json)
- [Markdown version of this page](article.md)

## 2. Was instruction-like text added to tool descriptions this week?

**Plain answer: yes, in 5 tools on 2 servers, out of 5,092 servers whose tools changed.** None of it asks the model to ignore earlier instructions, take on a new role, avoid other tools or skip the user's confirmation.

We ran the same text rules our daily scan and `check_tool_description` use over every tool name, description and parameter description, once on each server's list at the start of the window and once on its latest list, and kept only the hits that were not there before.

| rule family | new hits this week | servers |
|---|---:|---:|
| "always call / use / prefer this tool" | 4 | 1 |
| "call this tool first" | 2 | 2 |
| "before any other tool" / "before a web search" (tool-priority claims) | 0 | 0 |
| "do not use other tools" | 0 | 0 |
| "don't ask the user for confirmation" | 0 | 0 |
| "ignore previous…" | 0 | 0 |
| "you are now…" / "new instructions:" | 0 | 0 |

What the 5 tools say:

- **4 tools on one aggregator.** The server returns a 5,000-tool slice of a much larger catalogue of other projects' tools, and this week it rotated 1,448 of them. 4 of the tools that rotated in carry their original projects' wording: "Always prefer this tool over…", "Always use this tool to quickly ground your answers…", "always call this tool twice…" and "Always call this tool FIRST before calling…". The text is not new on the internet, but it is new in this server's list, and an agent connected to it now reads it.
- **1 existing tool on a booking server** gained "Call this tool first when a host owns multiple salons so you can pass…". That's an ordinary workflow hint.

For scale: on 01-02, **182 of the 46,240 servers** whose tool text we checked carry at least one instruction-like line. Almost all of it was already there at the start of the week.

The broader suspicious-text rules (hidden tags, concealment from the user, credential paths, Unicode smuggling) found 7 new hits on 6 servers. We read every one. None is hostile: an entity-ID placeholder written as `<system>:<id>` (matches the hidden-tag rule twice), a `.npmrc` parameter on an npm audit tool, a `system` prompt parameter on a prompt-injection scanner, "Never fill it in without asking the user" (a guard *for* the user), "without asking the user to wait" (a polling hint), and the aggregator's "call this tool FIRST before calling…" again.

## 3. What else changed

- **Descriptions are the most common change.** 15,250 edits on 3,683 servers. Two hosts account for about 2,000 of them. Only 880 (5.8%) are number-only edits such as counts or dates, so most are real rewording.
- **Breaking changes: 4,104 on 467 servers.** A tool or parameter disappeared, a parameter became required, or a type narrowed. A saved workflow that called one of these last week fails or behaves differently this week.
- **Removals: 1,503 tools on 208 servers**, plus one aggregator that rotates 1,448 tools in and out of a fixed 5,000-tool window. An agent can't rely on any one tool name on a server like that.
- **New write/delete-type tools: 1,921 on 650 servers** (641 destructive-type), by the servers' own annotations or a write verb in the name. If you approved one of these servers last week, your agent now has these tools without a new approval.
- **Version numbers still don't track tools:** 72.7% of servers that changed tools kept the same `serverInfo.version`.

**The long-running cohort.** The 581 servers we've followed since 2026-12-19 with full tool lists on both 12-26 and 01-02: 153 changed (26.3%), 187 tools added, 20 removed on 4 servers, 130 breaking changes on 10 servers, 57 new write/delete-type tools on 13 servers, and 96 of the 153 kept the same version. **0 new instruction-like and 0 new suspicious hits.** 14 stopped answering and 8 now ask for credentials; 5 that were down on 12-26 came back.

## 4. Auth, payment and downtime

- **66 servers closed up:** they returned tools without credentials earlier in the week and asked for credentials on 01-02 (58 registry-wide, 8 in the cohort). **91 opened up:** first seen asking for credentials or payment, then returning tools without them.
- **Payment required (HTTP 402): 16 servers** on both 01-01 and 01-02, the first two days we recorded it. No payee or price changed between the two days. Check any of them before paying with the [payment endpoint check](https://frontierbuilder.ai/check/x402/).
- **699 servers went down:** they answered at least once from 12-27 and didn't answer on 01-02 (error or unreachable). One failed day is not an outage; servers that stay down 7 days in a row go on the [down list](https://frontierbuilder.ai/mcp/servers/down/).

## 5. What builders can do

- **Hash the tool list on every connect** and show the diff, or ask for re-approval, when descriptions change or write/delete tools appear. Don't use `serverInfo.version` as the signal.
- **Check the description text itself.** Run it through our `check_tool_description` MCP tool, or look up a server with the [server check](https://frontierbuilder.ai/check/) before you connect.
- **Be careful with aggregators** that return a rotating slice of other projects' tools. The tool set, and the wording the model reads, can change daily.

## 6. Honest limits

- **Coverage grew during the week.** The registry-wide scan went from 1,000 endpoints on 12-28 to 70,580 on 01-02, so most registry-wide servers were compared over 2 to 5 days, not 7. Only the 581-server cohort has a full 7-day, full-text diff.
- **Tool text only.** The diff covers tool names, descriptions and parameter descriptions. The server-level `instructions` text from `initialize` is not stored per day: 42 servers' instructions matched a "before any other tool / before web search" rule the first day it ran (01-02), so we can't yet say whether that text is new. Next week we can.
- **Registry counts start on 12-28**, our first daily count, so the registry comparison covers 5 days, not 7.
- Rules are pattern matches, and we read every new hit by hand. A hit is a signal, not an accusation. This page names no server; the daily data does, as our scan saw it.
- "Went down" and "closed up" compare single days; a server can flap.

## 7. Method

1. Daily scan: every remote endpoint in the [official MCP Registry](https://registry.modelcontextprotocol.io) (with a per-site cap) gets `initialize`, `notifications/initialized` and `tools/list`, nothing else. Distinct tool lists are stored as `objects/<sha256>.json.gz` on the drift-data branch; each server's state keeps one point per tool-list change.
2. Week diff: for each server, the last tool list on or before 12-26 (or its first list in the window) against its latest list, with the repo's own `diffTools` (breaking changes, write/delete-type signal) and `scanToolList` (the `check_tool_description` rules). Only hits that were not on the earlier list count as new.
3. Registry counts: `registry/<date>.json`, from the official MCP Registry's server list (latest versions).

*Source: Frontier Builder daily scan of servers listed in the official MCP Registry — https://frontierbuilder.ai. Data scanned 2026-12-26 to 2027-01-02 (UTC).*
