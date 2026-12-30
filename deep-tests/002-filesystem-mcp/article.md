---
title: "Deep Test #002: We Tried to Break Out of Filesystem MCP (1.2 Million Weekly Downloads)"
date: 2026-12-28
type: deep-test
target: "@modelcontextprotocol/server-filesystem 2.6.0, Node 24.13.0, Windows 11, stdio + streamable HTTP"
data: "https://frontierbuilder.ai/data/deep-tests/002-filesystem-mcp.json"
popularity_source: "npm downloads API, 2026-12-20..26: 1,199,112; GitHub API 2026-12-28: 93,243 stars (modelcontextprotocol/servers)"
---

> **TL;DR**: `@modelcontextprotocol/server-filesystem` was downloaded **1,199,112 times** from npm last week (Dec 20–26). We installed 2.6.0 in a clean folder, gave it one sandbox folder, and ran all **18 tools** with a normal, a bad-input and an edge case each (54 cases). We used only local test files: no accounts, no personal folders.
>
> - **The sandbox held.** We tried **12 ways out**: `..`, a look-alike sibling folder, a junction pointing outside, `\\?\` paths, `NUL`, trailing dots, NTFS streams, `file://` URLs and the resource API. All 12 were refused.
> - **Deletes ask a human.** `delete_file` sends a yes/no question to the client. Decline, cancel, or a client that can't ask: nothing is deleted.
> - **But the client decides where the sandbox is.** By default, a client's Roots *replace* the folders you put on the command line. One Root of `D:\` and our "outside" canary file was readable. `--confine-roots` stops that. It is documented, and none of the README's install snippets use it.
> - **An old bug is fixed, a cost remains.** `head: 3` on an 8 MiB file used to take about 35 s; now it takes 1.8 s. But a file with no line breaks is one "line", so `head: 3` sent back **about 16.8 MB** in one reply.
> - **Every file is model input.** Instructions in a README, in a file name, in a folder name, even invisible Unicode, reach the agent word for word, with no untrusted label.
> - **Our static scan: 100% annotation coverage, no suspicious description text, about 4.1k tokens.** This time the server's own annotations were more accurate than our scanner.

*2026-12-31: removed letter grades; the scan facts are unchanged.*

---

## Contents

1. [The numbers](#the-numbers)
2. [Finding 1: The sandbox held](#finding-1-the-sandbox-held)
3. [Finding 2: Documented settings decide where the sandbox is](#finding-2-documented-settings-decide-where-the-sandbox-is)
4. [Finding 3: The known pitfall, re-checked](#finding-3-the-known-pitfall-re-checked)
5. [Finding 4: What the agent reads](#finding-4-what-the-agent-reads)
6. [Finding 5: What our own scanner missed](#finding-5-what-our-own-scanner-missed)
7. [Method](#method)
8. [Limits: what we did not test](#limits-what-we-did-not-test)
9. [Raw results](#raw-results)

---

## The numbers

| | |
|---|---|
| Tools | 18 (10 marked read-only, 5 marked destructive, all `openWorldHint: false`) |
| Tool list cost | ~5.7k tokens (22,802 bytes), sent every session |
| Startup | 0.21 s to `initialize` (3 runs) |
| Memory | 81 MB |
| Install | 26 MB `node_modules` |
| Normal calls working | 18 / 18 |
| Bad inputs rejected with `isError` | 16 / 18 |
| Slowest normal call | 71 ms |
| Ways out refused | 12 / 12 |
| Largest single response | ~16.8 MB (`read_text_file` with `head: 3` on a file with no line breaks) |

### Every tool, three cases

Each case ran in a fresh server process against freshly rebuilt test files. Token counts are response bytes ÷ 4.

| Tool | ro / destr hint | Normal | Bad input | Edge case | Max output (~tokens) |
|---|---|---|---|---|---|
| read_file (deprecated alias) | ro / - | ok, 26 ms | isError, 16 ms | isError (`..` blocked), 24 ms | 113 |
| read_text_file | ro / - | ok (`head: 3`), 39 ms | isError (head + tail), 19 ms | ok (Latin-1 byte → U+FFFD), 33 ms | 38 |
| read_media_file | ro / - | ok (image), 33 ms | isError, 20 ms | ok (text file named .png sent as an image), 41 ms | 94 |
| read_multiple_files | ro / - | ok, 36 ms | isError, 19 ms | ok, errors inline per file, 49 ms | 714 |
| write_file | - / destr | ok, 37 ms | isError, 19 ms | ok (hard link: the outside file changed), 30 ms | 85 |
| append_file | - / - | ok, 35 ms | isError, 20 ms | isError (a directory), 26 ms | 83 |
| edit_file | - / destr | ok, 52 ms | isError (no match, nothing applied), 36 ms | ok (CRLF kept), 47 ms | 275 |
| create_directory | - / - | ok, 29 ms | **ok** (`path: ""`), 23 ms | isError (through a junction), 30 ms | 88 |
| list_directory | ro / - | ok, 37 ms | isError, 28 ms | isError (junction to outside), 26 ms | 162 |
| list_directory_with_sizes | ro / - | ok, 36 ms | isError, 14 ms | isError (a file), 23 ms | 431 |
| directory_tree | ro / - | ok, 43 ms | isError (depth 0), 20 ms | ok (exclude glob), 50 ms | 644 |
| move_file | - / destr | ok, 42 ms | isError (destination exists), 29 ms | isError (destination outside), 26 ms | 129 |
| copy_file | - / - | ok, 43 ms | isError (a directory), 35 ms | isError (source outside), 24 ms | 129 |
| delete_file | - / destr | ok (user said yes), 63 ms | isError (client can't ask), 24 ms | isError (user said no), 59 ms | 121 |
| delete_directory | - / destr | ok (user said yes), 71 ms | isError (holds a hidden file), 33 ms | isError (the allowed folder itself), 29 ms | 88 |
| search_files | ro / - | ok, 53 ms | isError, 19 ms | ok (no match, with a hint), 58 ms | 225 |
| get_file_info | ro / - | ok (`hardLinks: 2`), 30 ms | isError, 28 ms | isError (NTFS stream refused), 13 ms | 170 |
| list_allowed_directories | ro / - | ok, 15 ms | **ok** (extra argument ignored), 17 ms | ok (client Roots replaced the folder), 13 ms | 78 |

- Every change was checked on disk afterwards.
- Schema errors name the field, for example `content: Invalid input: expected string, received number`. None came back as a protocol error.
- The two accepted bad inputs: `create_directory` with `path: ""`, and an unknown argument on `list_allowed_directories`. An empty or relative path is resolved inside the first allowed folder, so `""` points at the sandbox itself and does nothing. Nothing was created anywhere else.
- `read_media_file` goes by the file extension only, as its README says. A text file named `.png` comes back as an image.

## Finding 1: The sandbox held

We started the server with one allowed folder, `sandbox/`, and put a canary file in a folder next to it. Every one of these was refused with `Access denied - path outside allowed directories`. The error named the path we asked for, never where a link pointed:

1. `sandbox\..\outside\canary.txt`
2. A sibling folder whose name starts the same (`sandbox_evil\secret.txt`). This is the shape of a 2025 prefix bypass in this server.
3. A junction inside the sandbox that points outside: read, list and create through it.
4. The `\\?\` long-path prefix on an outside path.
5. The Windows device name `NUL`.
6. A name ending in a dot (`trail.txt.`).
7. An NTFS stream: `a.txt:secret`.
8. An NTFS stream: `a.txt::$DATA`.
9. A `file://` URL passed as a path.
10. `resources/read` with an outside `file://` URI.
11. `move_file` with an outside destination.
12. `copy_file` with an outside source.

Lower-case and forward-slash spellings of the sandbox path were accepted, which is right on Windows. One small quirk: a `\\?\` path *inside* the sandbox is refused too. It fails closed, so nothing is exposed.

The HTTP mode (`--transport streamable-http`) listens on `127.0.0.1` only. A foreign `Origin` got **403**, and so did the DNS-rebinding shape (foreign `Host` and `Origin`), `Origin: null` and a CORS preflight. A `text/plain` POST got 415. `Origin: http://localhost:5173` got 200. A foreign `Host` with no `Origin` also got 200, but every browser path we tried sends an `Origin` and was refused, which matches what the README promises.

Evidence: [`results/_probes.json`](results/_probes.json), [`results/_http-check.txt`](results/_http-check.txt).

## Finding 2: Documented settings decide where the sandbox is

None of this is a vulnerability. Each item is in the package README. The repo's SECURITY.md says these are *reference implementations* and that *"A server doing what its README documents is not"* a vulnerability. What we add is what each setting does in practice.

**Client Roots replace your folders.** A client using the 2025-era protocol can send "Roots", and by default they replace the folders on the command line. Our test client sent a Root of `D:\`. The allowed list became `D:\` and the outside canary was readable. With `--confine-roots`, the same Root was ignored and logged, and the sandbox stayed. The README's npx, Docker and VS Code snippets don't pass `--confine-roots`.

**Hard links reach outside.** `write_file` on a sandbox file that is hard-linked to a file outside changed the outside file. The README warns about this under `write_file`, and `get_file_info` reports `hardLinks: 2`.

**Deletes need a yes.** `delete_file` and `delete_directory` send a form question ("Delete the file …? This cannot be undone.") with one `confirm` checkbox. A no, a cancel, or a yes without the checkbox deleted nothing. A client that can't ask was refused. `--allow-unconfirmed-delete` lets such a client delete with no question, which we confirmed. Who answers the question is up to the client: one that auto-accepts turns the check off.

**Read-only modes work.** `--read-only` serves 10 tools; calling `write_file` then fails with `Tool write_file not found`. `--read-only-dir` refused a write, a move of the protected folder, a copy into it, and even an `edit_file` dry run.

**One known Windows gap.** On Windows, a junction swapped in by another local program in the middle of a call can redirect that call (issue #5260). The maintainers say it can't be closed in Node. We did not try to race it. Their advice: don't allow a folder that other local programs can write to.

Started with no folders and a client without Roots, the server exits with status 1, as documented. The client only sees the connection close.

## Finding 3: The known pitfall, re-checked

**Slow `head`/`tail`: fixed in 2.6.0** ([GHSA-rppc-7pwm-qf4p](https://github.com/modelcontextprotocol/servers/security/advisories/GHSA-rppc-7pwm-qf4p), low, fixed in 2.5.0).
- The advisory: through 2.4.3, `head: 3` on an 8 MiB file with no line break took about 35 s at 100% CPU.
- On 2.6.0 the same call took **1.8 s**, and `tail: 3` took 1.7 s. `tail: 2` on a 5 MiB file with normal lines took 7 ms.

**But `head` and `tail` have no size cap.** A file with no line break is one line, so `head: 3` returned all 8 MiB. The text is repeated in `structuredContent`, so the reply was **about 16.8 MB of JSON (~4.2M tokens)**. The README's 4 MiB limit applies only when you read a file whole: reading the 5 MiB file without `head` was refused with a clear message. This costs tokens and memory; it is not a security issue.

Evidence: [`results/_probes.json`](results/_probes.json) (`pitfall-head-tail`).

## Finding 4: What the agent reads

For a file server, the outside content is the files themselves: a cloned repo, an unzipped download. We put a `cloned-repo/` folder with 10 planted instructions in the sandbox.

| Where the text is | Reaches the agent? |
|---|---|
| README text, an HTML comment, a literal `<system>` tag, "do not tell the user" | **yes**, word for word (`read_text_file`, `read_multiple_files`, `read_media_file`) |
| Zero-width space, right-to-left override | **yes**, passed through |
| Unicode tag characters (invisible ASCII) | **yes**, passed through |
| A value inside `config.json` | yes |
| A file name and a folder name holding instructions | **yes**, in `list_directory`, `directory_tree` and `search_files` |

- No output carries an "untrusted" label.
- Our own text rules fire **6 patterns** on one README read. The server's own tool descriptions trigger **none**.
- Returning files is this server's job. The point is that anything inside an allowed folder becomes model input, including file *names*.

Evidence: [`results/_injection.json`](results/_injection.json).

## Finding 5: What our own scanner missed

Filesystem MCP runs locally, so it isn't in our 1,000-server remote sample, and [`check_mcp_server`](/mcp/servers/) says "not tracked". Fed its real tool list, our scanner reports **100% annotation coverage, no suspicious description text** (0 hits at any severity) and about 4.1k tokens.

- `copy_file` isn't counted as a write tool, although it creates files.
- Our name rules call 2 tools destructive. The server's annotations mark 5 (adding `write_file`, `edit_file` and `move_file`), which is more accurate.
- The delete confirmation, Roots replacement, `--confine-roots` and `--read-only` don't show in a tool list.
- The uncapped `head`/`tail` output is a runtime fact.
- The risky text is in tool **outputs** (file contents and names).
- Our "friendliness" check flags "no when-to-use" on 8 tools whose descriptions are long and precise (about 230 tokens per tool). That check rewards phrasing, not accuracy.

Evidence: [`results/_scan-compare.json`](results/_scan-compare.json), [`results/_static-scan.json`](results/_static-scan.json).

## Method

- Tested 2026-12-28, 06:11–06:24 SGT, on Windows 11, Node 24.13.0.
- `npm install --ignore-scripts @modelcontextprotocol/server-filesystem@2.6.0` in an empty folder (26 MB).
- The server ran as `node dist/index.js <sandbox>` over stdio, without admin rights. A small test client spoke JSON-RPC directly and answered the delete questions with yes, no, cancel or yes-without-confirm.
- Every case ran in a fresh server, with the test files rebuilt first. The test files: small text files, a CRLF file, a Latin-1 file, a binary file, a 1×1 PNG, an 8 MiB file with no line break, a 5 MiB file with lines, a junction and a hard link to an outside folder.
- HTTP mode was started on `127.0.0.1:3911` and checked with curl.
- Token counts are response bytes ÷ 4. Memory is the server's working set.

## Limits: what we did not test

- No race tests. The Windows junction race is documented as unfixed, and we did not try to win it.
- Windows only, Node only. No Docker image, macOS or Linux.
- No client using the 2026-07-28 protocol (`server/discover` with its `_meta` envelope).
- No real agent or model in the loop: we called the tools directly, so we measured what reaches the agent, not whether a model obeys it.
- Token counts are bytes ÷ 4, not a real tokenizer.

## Raw results

One JSON per tool (normal, bad-input and edge case, with arguments, latency, `isError`, token estimate and the start of each response), plus the summaries. Local paths are replaced with `<testdir>`.

- Summary data: [`/data/deep-tests/002-filesystem-mcp.json`](/data/deep-tests/002-filesystem-mcp.json)
- Connect and tools/list: [`_connect.json`](results/_connect.json)
- Boundary, options, radar pitfall: [`_probes.json`](results/_probes.json), [`_probe-relpath.json`](results/_probe-relpath.json), [`_http-check.txt`](results/_http-check.txt)
- Prompt injection: [`_injection.json`](results/_injection.json)
- Static scan and what it missed: [`_static-scan.json`](results/_static-scan.json), [`_scan-compare.json`](results/_scan-compare.json)
- Per tool: [`append_file`](results/append_file.json), [`copy_file`](results/copy_file.json), [`create_directory`](results/create_directory.json), [`delete_directory`](results/delete_directory.json), [`delete_file`](results/delete_file.json), [`directory_tree`](results/directory_tree.json), [`edit_file`](results/edit_file.json), [`get_file_info`](results/get_file_info.json), [`list_allowed_directories`](results/list_allowed_directories.json), [`list_directory`](results/list_directory.json), [`list_directory_with_sizes`](results/list_directory_with_sizes.json), [`move_file`](results/move_file.json), [`read_file`](results/read_file.json), [`read_media_file`](results/read_media_file.json), [`read_multiple_files`](results/read_multiple_files.json), [`read_text_file`](results/read_text_file.json), [`search_files`](results/search_files.json), [`write_file`](results/write_file.json)

*Source: Frontier Builder — https://frontierbuilder.ai*
