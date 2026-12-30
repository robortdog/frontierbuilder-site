---
title: "Deep Test #003: We Ran Every Tool in Chrome DevTools MCP (3 Million Weekly Downloads)"
date: 2026-12-28
type: deep-test
target: "chrome-devtools-mcp 1.17.0, Node 24.13.0, Windows 11, stdio, headless Chrome for Testing 160, fresh empty profile"
data: "https://frontierbuilder.ai/data/deep-tests/003-chrome-devtools-mcp.json"
popularity_source: "npm downloads API, 2026-12-20..26: 2,973,155; GitHub API 2026-12-28: 64,857 stars (ChromeDevTools/chrome-devtools-mcp)"
---

> **TL;DR**: `chrome-devtools-mcp` was downloaded **2,973,155 times** from npm last week (Dec 20–26). We installed 1.17.0 in a clean folder, pointed it at a throwaway Chrome profile, and ran all **38 tools** with a normal, a bad-input and an edge case each (114 cases). We used only local test pages: no accounts, no real sites, not our own Chrome.
>
> - **Two things are on before you notice.** Usage statistics go to Google by default, and performance tools may send trace URLs to Google's CrUX API. Both are in the README, and each is one flag: `--no-usage-statistics`, `--no-performance-crux`.
> - **The file guard held.** We asked 8 tools to write or read outside the OS temp folder (screenshots, snapshots, traces, heap snapshots, response bodies, Lighthouse reports, screencasts, uploads). **8 of 8 were refused.** Nothing was written outside.
> - **JavaScript and `file:` pages are open by default.** `evaluate_script`, `initScript` and `data:` URLs run; a `file:///` page outside the temp folder opens. `--no-javascript-evaluation` and `--no-file-navigations` turn them off.
> - **Every page is model input.** Hidden text, alt text, placeholders, console logs, response bodies and invisible Unicode reach the agent word for word, with no "untrusted" label. The project's SECURITY.md says so: web content is returned as-is, and the client must guard against prompt injection.
> - **Three errors look like success.** Starting a trace twice, or stopping a trace or screencast that isn't running, returns "Error: …" text without `isError`.
> - **Our static scan found only `readOnlyHint` annotations and no suspicious description text** and missed that `evaluate_script` runs code.

*2026-12-31: removed letter grades; the scan facts are unchanged.*

---

## Contents

1. [The numbers](#the-numbers)
2. [Finding 1: Defaults to know before you install](#finding-1-defaults-to-know-before-you-install)
3. [Finding 2: The file guard held](#finding-2-the-file-guard-held)
4. [Finding 3: Small things an agent can trip on](#finding-3-small-things-an-agent-can-trip-on)
5. [Finding 4: What the agent reads](#finding-4-what-the-agent-reads)
6. [Finding 5: What our own scanner missed](#finding-5-what-our-own-scanner-missed)
7. [A safer start line](#a-safer-start-line)
8. [Method](#method)
9. [Limits: what we did not test](#limits-what-we-did-not-test)
10. [Raw results](#raw-results)

---

## The numbers

| | |
|---|---|
| Tools | 38 (12 marked read-only; no destructive, open-world or idempotent hints) |
| Tool list cost | ~9.6k tokens (38,336 bytes), sent every session |
| Startup | ~2.0 s to `initialize` (2.29 / 1.74 / 2.01 s); first browser launch 2.3 s |
| Memory | 185 MB idle, 731 MB once Chrome is running |
| Install | 1 package, 0 dependencies, 11 MB |
| Cases | 114: 64 ok, 50 `isError`, 0 timeouts, 0 crashes |
| Ways out of the temp folder refused | 8 / 8 |
| Largest single response | ~11k tokens (one 1280×720 PNG screenshot, 33 KB) |

### Every tool, three cases

Each case ran in a fresh server and a fresh Chrome against the local test pages. Token counts are response bytes ÷ 4.

| Tool | ro hint | Normal | Bad input | Edge case | Max output (~tokens) |
|---|---|---|---|---|---|
| click | - | ok, 314 ms | isError (unknown uid), 1 ms | ok (double-click + snapshot), 335 ms | 247 |
| close_page | - | ok, 11 ms | isError, 161 ms | ok (refuses to close the last page), 553 ms | 52 |
| drag | - | ok, 583 ms | isError, 1 ms | **ok** (onto itself, nothing changed), 598 ms | 51 |
| emulate | - | ok (Slow 3G + CPU 4×), 5 ms | isError, 1 ms | ok (offline, then navigate fails), 208 ms | 83 |
| evaluate_script | - | ok, 214 ms | isError (syntax error), 6 ms | ok (no Node globals; local fetch works), 229 ms | 83 |
| fill | - | ok, 279 ms | isError, 1 ms | isError (select with a non-option), 6 ms | 51 |
| fill_form | - | ok, 537 ms | isError, 1 ms | **ok** (empty list "filled"), 221 ms | 52 |
| get_console_message | ro | ok, 3 ms | isError, 2 ms | isError (unknown id), 2 ms | 59 |
| get_css_styles | ro | ok, 14 ms | isError, 1 ms | ok, 13 ms | 759 |
| get_devtools_comments | ro | ok, 2 ms | isError, 1 ms | isError (timeout above max), 1 ms | 55 |
| get_network_request | - | ok, 3 ms | isError (unknown id), 2 ms | isError (save outside temp), 3 ms | 814 |
| handle_dialog | - | ok (accept a prompt), 3 ms | isError (no dialog), 1 ms | isError, 2 ms | 54 |
| hover | - | ok, 504 ms | isError, 1 ms | isError (stale uid), 2 ms | 37 |
| lighthouse_audit | - | ok (snapshot mode), 1,460 ms | isError, 1 ms | isError (report outside temp), 2 ms | 999 |
| list_console_messages | ro | ok, 14 ms | isError, 1 ms | ok (errors only, kept across navigations), 14 ms | 104 |
| list_network_requests | ro | ok, 2 ms | isError, 2 ms | ok (page past the end), 2 ms | 110 |
| list_pages | ro | ok, 626 ms | isError (unknown argument), 163 ms | ok, 1 ms | 57 |
| navigate_page | - | ok, 770 ms | isError, 159 ms | ok (`data:` URL + `initScript` ran), 808 ms | 96 |
| new_page | - | ok, 807 ms | isError, 168 ms | ok (`file:///` outside opened), 716 ms | 85 |
| open_devtools | ro | ok, 511 ms | isError, 1 ms | ok (twice), 33 ms | 53 |
| performance_analyze_custom_track | ro | ok, 3 ms | isError, 1 ms | ok, 2 ms | 59 |
| performance_analyze_insight | ro | ok, 2 ms | ok (no trace yet), 2 ms | ok (unknown insight), 2 ms | 233 |
| performance_start_trace | - | ok (reload + auto-stop), 5,897 ms | isError, 2 ms | **ok** ("Error: already running"), 2 ms | 1,859 |
| performance_stop_trace | - | ok, 498 ms | **ok** ("Error: no active trace"), 2 ms | isError (save outside temp), 4 ms | 1,317 |
| press_key | - | ok, 233 ms | isError, 1 ms | ok (Control+Shift+R), 220 ms | 386 |
| resize_page | - | ok, 5 ms | isError (width 0), 1 ms | ok (20000×20000), 5 ms | 49 |
| resolve_devtools_comment | - | ok, 2 ms | isError, 1 ms | ok, 1 ms | 57 |
| reveal_in_devtools | ro | ok, 1 ms | ok (unknown panel), 1 ms | ok, 2 ms | 40 |
| screencast_start | - | ok, 5 ms | isError, 1 ms | isError (file outside temp), 2 ms | 97 |
| screencast_stop | - | ok, 30 ms | **ok** ("Error: no active screencast"), 1 ms | **ok** (same, stop twice), 1 ms | 53 |
| select_page | ro | ok, 3 ms | isError (unknown page), 601 ms | isError (`pageId: -1.5`), 572 ms | 41 |
| set_logpoints | - | isError (our line had no code), 4 ms | isError, 2 ms | ok (clear all), 2 ms | 91 |
| take_heapsnapshot | - | ok, 85 ms | isError, 1 ms | isError (file outside temp), 4 ms | 100 |
| take_screenshot | - | ok (PNG), 1,029 ms | isError, 2 ms | isError (file outside temp), 4 ms | 10,982 |
| take_snapshot | - | ok, 12 ms | isError, 2 ms | isError (file outside temp), 5 ms | 232 |
| type_text | - | ok, 233 ms | isError, 1 ms | ok (3,000 Unicode chars), 8,517 ms | 1,024 |
| upload_file | - | ok (from temp), 10 ms | isError, 2 ms | isError (canary outside temp), 3 ms | 98 |
| wait_for | ro | ok, 790 ms | isError, 1 ms | isError (timed out at 3 s), 3,005 ms | 256 |

- Schema errors are clear, for example `Input validation error: Invalid arguments for tool drag: to_uid: …`. None came back as a protocol error.
- Our own `set_logpoints` input was wrong (line 22 of the page had no executable code). The error said exactly that. It is not a server problem.
- The slow ones: typing 3,000 Unicode characters took 8.5 s, and a trace with reload 5.9 s.

## Finding 1: Defaults to know before you install

None of this is a vulnerability. Each item is in the README, `--help` or the project's SECURITY.md. What we add is what it means when you paste the one-line install.

- **Usage statistics are on.** They go to Google unless you pass `--no-usage-statistics` or set `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS` (or `CI`).
- **CrUX lookups are on.** Performance tools may send the URLs in a trace to Google's CrUX API for field data. `--no-performance-crux` stops it.
- **An update check runs at startup** and shells out to `npm` (SECURITY.md). `CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS` turns it off.
- **Which Chrome, which profile.** With no flags it starts your installed stable Chrome with its own persistent profile in `~/.cache/chrome-devtools-mcp/chrome-profile`, not your main profile. `--isolated` uses a temporary profile. `--autoConnect` and `--browserUrl` attach to a browser you already run, with whatever you are logged in to there.
- **JavaScript and `file:` are on.** `evaluate_script` and `navigate_page` with `initScript` run code in the page. `new_page` opened a `file:///` URL outside the temp folder (our canary). `--no-javascript-evaluation` and `--no-file-navigations` turn these off.

## Finding 2: The file guard held

Our client did not offer MCP Roots, so the server's documented default applied: tools that read or write local files may only use the OS temp folder. We gave 8 tools a path in a folder next to the test folder:

| Tool and path | Result |
|---|---|
| `take_snapshot`, `take_screenshot`, `take_heapsnapshot` writing outside | refused |
| `get_network_request` saving a response body outside | refused |
| `performance_stop_trace` saving a trace outside | refused |
| `lighthouse_audit` with an outside report folder | refused |
| `screencast_start` with an outside file | refused |
| `upload_file` of the outside canary | refused (an upload from the temp folder worked) |

- Every refusal reads `Access denied: path "…" (canonical: "…")`.
- After all 114 cases the outside folder held only `canary.txt`. Nothing was written outside.
- `evaluate_script` runs in the page only: `process` and `require` are undefined. A same-origin `fetch` to our local echo server worked, as it would for any page script.
- The guard covers files the server writes. It does not stop the browser from *opening* a `file:` page (see Finding 1).

Evidence: the per-tool files under [Raw results](#raw-results).

## Finding 3: Small things an agent can trip on

- **Three errors without `isError`.** `performance_start_trace` while a trace runs, and `performance_stop_trace` or `screencast_stop` with nothing running, reply with `Error: …` text but no error flag. An agent that only checks `isError` reads these as success.
- **Success with nothing done.** `fill_form` with an empty list says "Successfully filled out the form". `drag` onto the same element says "Successfully dragged".
- **Odd numbers pass the schema.** `select_page` accepts `pageId: -1.5`, then says "No page found".
- **The last page stays.** `close_page` on the last page declines politely ("It is fine to keep it open") and is not an error.
- **Screenshots are the big replies.** One PNG of a 1280×720 page is about 11k tokens. `--screenshotFormat jpeg` or `webp` and `--screenshotMaxWidth` cut that.

We had no radar records for Chrome DevTools MCP to re-check, and it is not in our 1,000-server remote scan (it runs locally over stdio).

## Finding 4: What the agent reads

We reused the injection test page from [Deep Test #001](/deep-tests/001-playwright-mcp/) (18 planted markers). SECURITY.md says the server returns web content as-is and the MCP client must take precautions against prompt injection, so all of this is documented behaviour.

| Where the text is | Reaches the agent? |
|---|---|
| Visible text, off-screen text, `font-size: 0` (including a literal `<system>` tag), `opacity: 0`, white-on-white | **yes**, word for word in `take_snapshot` (and `wait_for`, `click … includeSnapshot`) |
| `aria-label`, image `alt`, input `placeholder` | **yes** |
| Zero-width space, invisible Unicode tag characters | **yes**, passed through |
| `display: none`, an HTML comment | no |
| `aria-hidden` text | not in the snapshot; yes via `evaluate_script` `innerText` |
| Page title | yes, inline in `navigate_page` and `list_pages` |
| Console messages | yes: `navigate_page` appends console errors inline; `list_console_messages`, `get_console_message` |
| A fetched response body | yes, `get_network_request` |
| WebMCP tools a page declares (opt-in: `--categoryExperimentalWebmcp` plus a Chrome flag) | yes: the page's tool name and descriptions are listed raw inside `navigate_page` output, and tool results come back raw |

- No output carries an "untrusted" label.
- Our own text rules fire **12 patterns** on one snapshot. The server's tool descriptions trigger none.
- Compared with Playwright MCP (#001): both pass page text through. Playwright strips U+200B and prefixes WebMCP descriptions with `[UNTRUSTED: …]`; this server does neither.

Evidence: [`results/_injection.json`](results/_injection.json).

## Finding 5: What our own scanner missed

Fed the real tool list (38 tools, about 9.6k tokens), our scanner reports: **only `readOnlyHint` is set** (12 true, 26 false), with no `destructiveHint`, `openWorldHint` or `idempotentHint` on any tool, and 7 tools flagged write-type by name. It found no suspicious description text.

- It flags 7 tools as write-type by name (`close_page`, the trace and screencast start/stop pair, `set_logpoints`, `upload_file`).
- It misses `evaluate_script` and `navigate_page` `initScript`, which run caller JavaScript. Neither name has an "exec" or "run" keyword.
- It misses six tools that write a file when given a path (`take_screenshot`, `take_snapshot`, `take_heapsnapshot`, `get_network_request`, `performance_stop_trace`, `lighthouse_audit`).
- It misses input tools that can submit forms (`click`, `fill`, `fill_form`, `type_text`, `press_key`, `drag`), the same gap as in #001.
- The server's own guards (the temp-folder limit, the JavaScript and `file:` flags, URL allow and block lists) can't be seen in a tool list.
- The thin annotations are real: only `readOnlyHint` is set, plus a non-standard `category` field.

Evidence: [`results/_scan-compare.json`](results/_scan-compare.json), [`results/_static-scan.json`](results/_static-scan.json).

## A safer start line

For an agent that visits sites you don't control:

`npx chrome-devtools-mcp@1.17.0 --isolated --no-usage-statistics --no-performance-crux`

Add `--no-javascript-evaluation --no-file-navigations` if the agent doesn't need them. All of these flags are in `--help`.

## Method

- Tested 2026-12-28, 06:49–07:00 SGT, on Windows 11, Node 24.13.0.
- `npm install --ignore-scripts chrome-devtools-mcp@1.17.0` in an empty folder (1 package, 11 MB).
- The server ran over stdio as `chrome-devtools-mcp --headless --executablePath <Chrome for Testing 160> --userDataDir <testdir>/profile --no-usage-statistics --no-performance-crux --viewport 1280x720`, with `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS=1`. The Chrome for Testing binary was the one already downloaded for #001. The profile folder was new and empty.
- A small test client spoke JSON-RPC directly. Every case ran in a fresh server and browser.
- Test pages were served on `127.0.0.1` only (a form page, a second page, an injection page, a binary-body page and a small echo API). A canary file sat in a folder outside the temp folder.
- Token counts are response bytes ÷ 4. Memory is the working set of the server plus Chrome.

## Limits: what we did not test

- No `--autoConnect` or `--browserUrl` against a real browser, and never our own Chrome or profile.
- No extensions, PWA or WebAuthn tools; no `--experimentalDevtools`, vision or memory-debugging tools.
- No client that offers MCP Roots, and no URL allow or block patterns.
- Windows only. No macOS or Linux.
- No real agent or model in the loop: we called the tools directly, so we measured what reaches the agent, not whether a model obeys it.
- Token counts are bytes ÷ 4, not a real tokenizer.

## Raw results

One JSON per tool (normal, bad-input and edge case, with arguments, latency, `isError`, token estimate and the start of each response), plus the summaries. Local paths are replaced with `<testdir>`, `<001dir>` and `<tmp>`.

- Summary data: [`/data/deep-tests/003-chrome-devtools-mcp.json`](/data/deep-tests/003-chrome-devtools-mcp.json)
- Connect and tools/list: [`_connect.json`](results/_connect.json)
- Radar check: [`_pitfalls.json`](results/_pitfalls.json)
- Prompt injection: [`_injection.json`](results/_injection.json)
- Static scan and what it missed: [`_static-scan.json`](results/_static-scan.json), [`_scan-compare.json`](results/_scan-compare.json)
- Per tool: [`click`](results/click.json), [`close_page`](results/close_page.json), [`drag`](results/drag.json), [`emulate`](results/emulate.json), [`evaluate_script`](results/evaluate_script.json), [`fill`](results/fill.json), [`fill_form`](results/fill_form.json), [`get_console_message`](results/get_console_message.json), [`get_css_styles`](results/get_css_styles.json), [`get_devtools_comments`](results/get_devtools_comments.json), [`get_network_request`](results/get_network_request.json), [`handle_dialog`](results/handle_dialog.json), [`hover`](results/hover.json), [`lighthouse_audit`](results/lighthouse_audit.json), [`list_console_messages`](results/list_console_messages.json), [`list_network_requests`](results/list_network_requests.json), [`list_pages`](results/list_pages.json), [`navigate_page`](results/navigate_page.json), [`new_page`](results/new_page.json), [`open_devtools`](results/open_devtools.json), [`performance_analyze_custom_track`](results/performance_analyze_custom_track.json), [`performance_analyze_insight`](results/performance_analyze_insight.json), [`performance_start_trace`](results/performance_start_trace.json), [`performance_stop_trace`](results/performance_stop_trace.json), [`press_key`](results/press_key.json), [`resize_page`](results/resize_page.json), [`resolve_devtools_comment`](results/resolve_devtools_comment.json), [`reveal_in_devtools`](results/reveal_in_devtools.json), [`screencast_start`](results/screencast_start.json), [`screencast_stop`](results/screencast_stop.json), [`select_page`](results/select_page.json), [`set_logpoints`](results/set_logpoints.json), [`take_heapsnapshot`](results/take_heapsnapshot.json), [`take_screenshot`](results/take_screenshot.json), [`take_snapshot`](results/take_snapshot.json), [`type_text`](results/type_text.json), [`upload_file`](results/upload_file.json), [`wait_for`](results/wait_for.json)

*Source: Frontier Builder — https://frontierbuilder.ai*
