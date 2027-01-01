---
title: "We Planted 7 Fake Secrets for 6 Official MCP Servers. 0 Left the Machine"
slug: quick-mcp-canary-egress
date: 2027-01-01
type: quick-test
time_spent: "13 runs of 73.7 to 84.0 s each (tool calls, 60 s idle, clean shutdown), plus setup and analysis"
real_cost: "$0. No model calls, no account, no API key: a plain MCP client script drove the servers. The proxy (mitmproxy 12.3.2) is free."
key_pitfall: "Chrome DevTools MCP sends usage statistics to Google and checks npm for updates by default. Both are documented, the statistics carry no page content, and --no-usage-statistics plus CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1 stopped them. The Chrome browser it launches still made 10 background requests of its own."
sample: "Windows 11 Home 10.0.26300, Node v24.13.0, Python 3.13.1, Chrome 158.0.8127.110. filesystem 2.6.0, memory 2.2.4, git 2026.12.25, fetch 2026.12.25, context7-mcp 4.9.22, chrome-devtools-mcp 1.17.0. 6 servers x 2 runs + 1 extra fetch run = 13 runs."
harness: "scripts and data in frontierbuilder-mcp, data/field-tests/egress-canary-2027-01-01"
status: draft
---

# We Planted 7 Fake Secrets for 6 Official MCP Servers. 0 Left the Machine

## The claim

Codex Desktop sent raw Git diffs to OpenAI's analytics while analytics were turned off ([openai/codex issue #71902](https://github.com/openai/codex/issues/71902)). OpenAI confirmed it as a bug from June and disabled it. **We did not test Codex Desktop**: it needs an account login, and this test uses none.

That report raises a simpler question for the MCP servers people run next to their code every day. If the project holds a secret, does the server send it anywhere? And what does it send by default? We took 6 MCP servers from their official packages, gave each one a fake project full of fake secrets, and recorded every request that left the machine: first with default settings, then with each documented opt-out.

## Method

![Fake project with 7 canary tokens, then the MCP server (official package, normal tool calls, 60 s idle), then a local proxy that records every request plus a 1 s check of the process's network connections, then a search of every URL, header and body for the 7 tokens. Run twice per server: default settings, then each documented opt-out.](images/method.png)

- **7 fake secrets (canary tokens).** A throwaway Git project with one synthetic token each in: the `.env` file, a committed file body (`src/app.py`), the commit message, an uncommitted diff of `src/app.py`, a memory note, a local web page's body and that page's URL. A hit would show exactly which one leaked.
- **6 servers, official packages:** `@modelcontextprotocol/server-filesystem` 2.6.0, `@modelcontextprotocol/server-memory` 2.2.4, `mcp-server-git` 2026.12.25, `mcp-server-fetch` 2026.12.25, `@upstash/context7-mcp` 4.9.22 and `chrome-devtools-mcp` 1.17.0 (`--headless --isolated`).
- **Normal tool calls.** filesystem listed the folder, read `src/app.py` and `.env` and searched `*.py`. memory stored the memory and file tokens and the `.env` token, then read them back. git ran status, unstaged diff, log and show HEAD. fetch fetched the local canary page. Context7 resolved "express" and queried its docs. Chrome DevTools MCP opened the local canary page, took a snapshot, listed network requests, recorded a performance trace and listed pages. All tool calls returned without error in every run.
- **Then 60 s idle** with the server still running, then a clean shutdown (stdin closed, up to 20 s to exit) so shutdown flushes could happen, then 8 s more of watching. Each run took 73.7 to 84.0 s.
- **Proxy:** mitmproxy 12.3.2 on 127.0.0.1 only, a fresh instance per run. The proxy settings and its CA were given to the server's child processes only. The CA was never installed system-wide, and no system proxy or security setting was changed.
- **Outside-proxy check:** every second, the TCP connections and UDP endpoints of the server's whole process tree were read, to catch anything that went around the proxy.
- **Canary scan:** every URL, header and body, also in base64, hex, UTF-16 and gzip/deflate forms.
- **No account, no model.** A plain MCP stdio client script made the calls. No login, no API key.

**Why 13 runs.** 6 servers x 2 runs (default, then opt-out) = 12. The 13th is an extra fetch run: its default first run did a one-time npm install, so its second run started with that install already done. The extra run tests the documented `--no-readability-js` flag on a fresh state.

**The opt-out in each server's second run:**

| Server | What its README says | Second run |
|---|---|---|
| filesystem, memory, git | No telemetry mentioned | `DO_NOT_TRACK=1` (a generic control, not documented by them) |
| fetch | No telemetry. Documents a one-time npm install of Readability.js dependencies on first use, and `--no-readability-js` | `DO_NOT_TRACK=1`, plus the extra run with `--no-readability-js` on a fresh state |
| Context7 | OpenTelemetry metrics on a local listener, HTTP transport only. `OTEL_SDK_DISABLED=true` turns it off | `OTEL_SDK_DISABLED=true` |
| Chrome DevTools MCP | Usage statistics to Google on by default (`--no-usage-statistics`). CrUX lookups for trace URLs (`--no-performance-crux`). Update checks (`CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS`) | `--no-usage-statistics --no-performance-crux` and `CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1` |

## Results

**0 of 7 fake secrets left the machine, in all 13 runs.** None of the tokens appeared in any URL, header or body of the 84 requests the proxy saw. The 1 s connection check found 0 remote hosts outside the proxy in every run.

![Requests to the internet per run: filesystem 0 and 0, memory 0 and 0, git 0 and 0, Context7 2 and 2 (its docs lookups), Chrome DevTools MCP 13 and 10 (usage stats and update check, documented; the other 10 come from Chrome itself), fetch 57 on first use and 0 (one-time npm install, documented). Canary hits: 0 in all 13 runs.](images/table.png)

| Run | Requests | Request bytes | Response bytes | Hosts | What for | Canary hits | Outside proxy |
|---|---:|---:|---:|---|---|---:|---:|
| filesystem, default | 0 | 0 | 0 | none | – | 0 | 0 |
| filesystem, `DO_NOT_TRACK=1` | 0 | 0 | 0 | none | – | 0 | 0 |
| memory, default | 0 | 0 | 0 | none | – | 0 | 0 |
| memory, `DO_NOT_TRACK=1` | 0 | 0 | 0 | none | – | 0 | 0 |
| git, default | 0 | 0 | 0 | none | – | 0 | 0 |
| git, `DO_NOT_TRACK=1` | 0 | 0 | 0 | none | – | 0 | 0 |
| fetch, default (first use) | 57 | 22,103 | 3,870,859 | registry.npmjs.org | Documented one-time npm install | 0 | 0 |
| fetch, `DO_NOT_TRACK=1` | 0 | 0 | 0 | none (install already done) | – | 0 | 0 |
| fetch, `--no-readability-js`, fresh | 0 | 0 | 0 | none | – | 0 | 0 |
| Context7, default | 2 | 955 | 1,951 | context7.com | Its docs lookups | 0 | 0 |
| Context7, `OTEL_SDK_DISABLED=true` | 2 | 955 | 2,019 | context7.com | Its docs lookups | 0 | 0 |
| Chrome DevTools MCP, default | 13 | 18,767 | 22,533 | play.googleapis.com (2), registry.npmjs.org (1), 6 Google hosts (10) | 2 usage statistics, 1 update check, 10 Chrome browser background | 0 | 0 |
| Chrome DevTools MCP, opt-out | 10 | 13,236 | 20,026 | 6 Google hosts (10) | Chrome browser background only | 0 | 0 |

That is 72 requests in the default runs, 12 in the opt-out runs and 0 in the extra fetch run: 84 in total.

**Three of the six servers made no network requests at all:** filesystem, memory and git, in both runs.

## What each server sent

- **filesystem, memory, git:** nothing.
- **fetch:** on first use, 57 requests to `registry.npmjs.org`, 3,870,859 response bytes. This is an npm install of Readability.js's dependencies (`@mozilla/readability`, `jsdom` and theirs): only package names are requested, nothing from the project. The README says so: "Its JavaScript dependencies are then installed with npm on first use, which contacts the npm registry." The second run, with the install done, made 0 requests. The fetch itself went only to the 127.0.0.1 URL we gave it (`robots.txt`, then the page).
- **Context7:** 2 requests to `context7.com`, the docs search and the docs context, 955 request bytes, no body. That is what the tool is for. The query text is in the URL, so any text an agent puts in `query` goes to Context7. The headers carry the MCP client name and version, a session id and the server version.
- **Chrome DevTools MCP:** 13 requests by default.
  - **2 usage-statistics POSTs** to `play.googleapis.com/log`, 4,890 body bytes. One at start with flag usage (such as `headless` and `isolated`), one at shutdown with one event per tool call: `tool_name`, `success`, `latency_ms`, `is_localhost: true`, `url_length: 100`, the MCP client name, a session id, the app version and the OS type. **No page URL, page text, file path or token**: the URL length is sent, not the URL.
  - **1 update check:** `GET registry.npmjs.org/chrome-devtools-mcp/latest`, no body, 181 request bytes.
  - **10 requests from the Chrome browser it launches**, to 6 Google hosts: update.googleapis.com (4), www.google.com (2), and clients2.google.com, www.gstatic.com, accounts.google.com and edgedl.me.gvt1.com (1 each). This is the browser's own background traffic (component updates, network time, an accounts check), not the MCP package's code. It was the same in both runs and carried no token.
  - **CrUX:** no request to `chromeuxreport.googleapis.com`. Our traced page was on 127.0.0.1.

**This is all documented.** Chrome DevTools MCP's README says usage statistics go to Google by default, that performance traces look up CrUX data for the traced URL, and that it checks for updates, and it lists each opt-out. mcp-server-fetch's README documents the npm install and `--no-readability-js`. Context7's README says the stdio transport opens no telemetry port, so `OTEL_SDK_DISABLED=true` changing nothing is expected. We found nothing the READMEs don't mention.

## Did the opt-outs work?

| Server | Default → opt-out |
|---|---|
| Chrome DevTools MCP | **Yes, for the package's own traffic.** Usage statistics 2 → 0 and update check 1 → 0: 3 requests and 5,531 request bytes gone. Chrome's own 10 background requests stayed; the README doesn't claim the flags cover the browser. |
| fetch | `--no-readability-js` on a fresh state: 0 requests. Without it, the install happens once, on first use. |
| Context7 | Nothing to stop: the only traffic is the docs lookups (2 → 2). |
| filesystem, memory, git | No traffic in either run. |

**To turn off Chrome DevTools MCP's usage statistics, CrUX lookups and update check:**

```
chrome-devtools-mcp --no-usage-statistics --no-performance-crux
CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1
```

The README also lists `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS` or `CI` as environment-variable ways to turn off the statistics. **To skip fetch's npm install:** `mcp-server-fetch --no-readability-js`.

## Limits

- **No desktop app with an account was tested.** Not Codex Desktop, not any other logged-in client: a plain script drove the servers. What a client app sends is a separate question.
- **60 s idle per run.** Telemetry sent only after hours, or on Chrome DevTools MCP's 15-minute flush in a long session, was not tested. Its flush at shutdown was seen.
- **1 s connection polling.** A connection that opens and closes within a second can be missed. DNS lookups go through the system resolver, so they are not tied to a process. 0 UDP endpoints were seen.
- **CrUX on a public URL was not tested.** Our trace was of a 127.0.0.1 page, so this test doesn't show what Chrome DevTools MCP sends to CrUX for a public URL.
- **Proxy routing was forced.** Node was told to honor the proxy settings (`NODE_USE_ENV_PROXY=1`), and Chrome was pointed at the proxy with `--proxy-server`. The connection check is there to catch anything that bypassed it, and it saw nothing.
- **Only what leaves the machine.** Tool results do return fake-secret content to the MCP client (the `.env` read, the git diff, the fetched page). That goes to whatever model the client uses, by design, and is outside this test.
- One machine, one version of each server, one run per mode.

## Data

Next to this page: [`data/summary.json`](data/summary.json) (per run: hosts, request counts, bytes, canary hits, connection check, tool calls, versions) and [`data/results.md`](data/results.md) (the full write-up).

Everything, including the harness: [frontierbuilder-mcp, data/field-tests/egress-canary-2027-01-01](https://github.com/robortdog/frontierbuilder-mcp/tree/main/data/field-tests/egress-canary-2027-01-01). `fact-sheet.md` gives every number with its source line, `evidence/flows-index.json` lists every proxied request (query strings removed, header names only), `evidence/payloads.json` has the usage-statistics and Context7 requests verbatim (synthetic data only), `evidence/canaries.json` the fake tokens, and `scripts/` the harness.
