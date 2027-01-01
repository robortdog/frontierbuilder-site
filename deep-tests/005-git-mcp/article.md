---
title: "Deep Test #005: We Ran Every Tool in the Git MCP Server (41 Advisories in One Year)"
date: 2027-01-01
type: deep-test
target: "mcp-server-git 2026.12.25 (PyPI), Python 3.12, Git 2.49.0.windows.1, Windows 11, stdio, local fixture repos only"
data: "https://frontierbuilder.ai/data/deep-tests/005-git-mcp.json"
popularity_source: "pypistats 2027-01-01: 109,738 last-week downloads; GitHub API 2027-01-01: 93,353 stars (modelcontextprotocol/servers)"
---

> **TL;DR**: In January 2026 three flaws in the reference Git MCP server (`mcp-server-git`) made the news. The official repo now lists **41 published advisories** for it, those three included, **36 of them from November–December 2026**. We installed the latest release, **2026.12.25**, in a clean folder and ran all **15 tools** with a normal, a bad-input and an edge case each (**45 cases**), on local test repos only.
>
> - **The January 2026 bugs are closed.** No `git_init` tool; `--output=` is refused in `git_diff` and `git_show`; a `repo_path` outside `--repository` is refused, also through `..` or a directory junction.
> - **15 of 15 bad inputs were clean errors** (`isError`, no protocol errors, no timeouts). Every flag-shaped argument we tried (`-D`, `--orphan=x`, `--delete`, `--all`, `-A`) was refused or treated as a file name.
> - **"Read-only" does not mean "runs nothing".** A repo's own `core.fsmonitor` setting ran a program on `git_status` and `git_diff_unstaged`, both marked `readOnlyHint`. This is documented: the README's security model says the repository is trusted, as Git itself does. The maintainers closed the issue as not planned on 2026-12-31.
> - **Tokens in remote URLs stay hidden.** Fake tokens (user, query, fragment, a TAB in the remote name) showed as `<redacted>` in `git_remote` and did not appear in the error of a failing lazy fetch (the Dec 2026 advisory).
> - **Repo text is model input.** Commit messages, author names, branch names, README text and invisible Unicode reached the agent verbatim, with no "untrusted" label.
> - **Use `--repository`.** Without it the server reads and writes any repo your user can reach, as the README warns.

## The numbers

| | |
|---|---|
| Tools | 15, all four annotation hints on every tool: 9 read-only, 3 marked destructive (`git_reset`, `git_checkout`, `git_merge`); 2 prompts |
| Tool list cost | ~2.7k tokens (10,647 bytes) |
| Startup | ~2.5 s to `initialize` (4,599 cold / 2,662 / 2,542 ms) |
| Memory | 73 MB idle (Python process) |
| Install | 32 packages, 46 MB (uv venv) |
| Cases | 45: 21 ok, 24 `isError`, 0 timeouts, 0 crashes; 15/15 normal calls ok, 15/15 bad inputs clean errors |
| Largest single response | ~130 tokens (`git_remote`) |
| Advisories on record | 41 for mcp-server-git (5 critical, 18 high, 13 medium, 5 low), 36 from Nov–Dec 2026 |

## 1. Connect

| Metric | Value |
|---|---|
| serverInfo | `mcp-git` 2026.12.25, protocol 2025-11-25, capabilities tools, prompts, resources (none listed) |
| Instructions | With `--repository`: "This server is confined to the Git repository at … Pass exactly that path as repo_path …". Without it: none |
| Startup to initialize reply | 4.6 / 2.7 / 2.5 s (3 runs; first run cold) |
| tools/list | 5–7 ms, **15 tools**, 10,647 bytes ≈ **2.7k tokens** (our scanner: 8,069 chars ≈ 2.0k) |
| Memory | 72.7 MB working set (python.exe under the uv launcher) |
| Annotations | all 15 tools. **9 readOnly**. **3 destructiveHint:true** (git_reset, git_checkout, git_merge). All `openWorldHint:false`. 1 outputSchema (git_diff_summary) |
| Prompts | 2: `git_commit_message`, `git_summarize_changes` |
| No git_init | the tool removed after CVE-2025-68143 is absent |
| `server/discover` (2026-07-28 client) | JSON-RPC -32601 Method not found with empty params (README says the 2026 form uses per-request `_meta`; not tested) |

## 2. Every tool (45 cases)

Each case ran in a fresh server process against freshly rebuilt fixture repos; state was checked with `git` afterwards.

| Tool | ro / destr hint | Normal | Bad input | Edge case |
|---|---|---|---|---|
| git_status | ro / - | ok, 168 ms | isError (number) | isError (other repo outside `--repository`) |
| git_diff_unstaged | ro / - | ok, 191 ms | isError (`context_lines: -1`) | ok (binary file "differ", CRLF kept as `\r`) |
| git_diff_staged | ro / - | ok, 192 ms | isError (missing repo_path) | ok (empty, "Staged changes:") |
| git_diff | ro / - | ok (`main..feature`), 229 ms | isError (`--output=<outside>` refused, no file) | isError (unknown ref) |
| git_diff_summary | ro / - | ok (JSON counts), 208 ms | isError (scope not in enum) | isError (target with scope staged, clear hint) |
| git_commit | - / - | ok, 290 ms | isError (nothing staged, tells you to git_add) | ok (message "--amend…" stored literally, Unicode kept) |
| git_add | - / - | ok, 259 ms | isError (`..\..\outside\secret.txt`) | isError (`-A` passed after `--` as a pathspec) |
| git_reset | - / destr | ok, 175 ms | isError (`.` refused) | ok (unstages, keeps the working-tree edit) |
| git_log | ro / - | ok, 273 ms | isError (`max_count: 0`) | isError (`start_timestamp: "--all"`) |
| git_create_branch | - / - | ok, 216 ms | isError (`-D`) | isError (`a..b` invalid ref) |
| git_checkout | - / destr | ok, 209 ms | isError (`--orphan=x`) | isError (dirty a.txt would be overwritten; nothing changed) |
| git_merge | - / destr | ok (fast-forward), 324 ms | isError (unknown ref) | isError (conflict → aborted, HEAD and a.txt unchanged) |
| git_show | ro / - | ok, 238 ms | isError (`--output=<outside>` refused, no file) | ok (`v1:a.txt` file at a tag) |
| git_branch | ro / - | ok, 141 ms | isError (`bogus` type) | isError (`contains: "--delete"`) |
| git_remote | ro / - | ok (token shown as `<redacted>`), 209 ms | isError (a file path; message is only the path) | ok (user-only token, query, fragment, TAB in name: all `<redacted>`) |

What the table shows, stated as facts:
- 15 of 15 normal calls worked; every change was checked on disk.
- 15 of 15 bad-input calls returned `isError: true`. None was a JSON-RPC protocol error, none timed out. Schema errors are pydantic messages naming the field.
- Every flag-shaped argument we tried (`--output=`, `-D`, `--orphan=x`, `--delete`, `--all`, `-A`) was refused with "cannot start with '-'" or passed after `--`. Nothing was written outside the repo.
- Every reply was under ~130 tokens; slowest call 417 ms (a merge that conflicted and was aborted). Most of a call's wall time is the 2.5 s process startup, not the tool.
- Two error messages are just a path with no reason (git_remote on a file; git_status on a plain subdirectory): the underlying GitPython exception text.

## 3. Boundary (`--repository`)

Refused with "… is outside the allowed repository …": another repo by absolute path, a `..` path into it, and a directory junction inside the repo that points at it. `git_add` of a `..` path was refused (the CVE-2026-27735 shape).
Without `--repository`, `git_log` on the other repo worked. The README says so in a warning box: "Without `--repository`, the server reads and writes any Git repository the server process can reach." The tool list is the same 15 tools either way; only the `initialize` instructions differ.

## 4. The radar pitfalls on record

Three radar records (all dated 2026-12-27) name this server.

**readOnlyHint on status/diff tools ([issue #6019](https://github.com/modelcontextprotocol/servers/issues/6019)): REPRODUCED, documented.** With `core.fsmonitor` set in the repo's own `.git/config` to a command that appends to a marker file outside the repo, `git_status` (readOnlyHint true) and `git_diff_unstaged` both ran it: the marker was written. A `.gitattributes` clean filter did not run on `git_status` in our setup.
This is not a vulnerability under the project's own rules. The README "Security model" says: "the repository it operates on is trusted … Like Git, the server runs the programs a repository's configuration and hooks name". SECURITY.md: "A server doing what its README documents is not [a vulnerability]." Issue #6019 was closed 2026-12-31 as not planned: the maintainers keep the hint because the tools do not modify the repository, and they corrected the text of advisory GHSA-6hqx-gqrx-c5r2 to say 2026.12.11 and later no longer include that hardening. The source comment now calls the remaining settings "a correctness choice, not a security boundary".
Practical meaning: a client that skips approval for readOnlyHint tools will run a cloned repo's configured programs on `git_status` without asking.

**Credentials in git stderr on a failing lazy fetch ([GHSA-wmqp-mjqx-wrvr](https://github.com/modelcontextprotocol/servers/security/advisories/GHSA-wmqp-mjqx-wrvr), ≤ 2026.12.18): NOT REPRODUCED on 2026.12.25.** We set up a promisor remote with fake tokens in the URL username, query and fragment, and asked `git_show` for a missing commit and for a file whose blob we deleted. Both returned "SHA … could not be resolved … missing" (2.3 s instead of ~0.1 s, so Git likely tried and failed the fetch). No token appeared in any output.

**Nested submodule transport helper via git_add (GHSA-33p6-82cm-6c2c, 2026.11.27): not rebuilt.** The advisory needs Git 2.39.2, which ignores `GIT_NO_LAZY_FETCH`; we have 2.49. Under the current security model, repository-defined programs are expected to run anyway (see above).

**Credential redaction in git_remote:** `user:token@`, `token@`, `?private_token=`, `#fragment` and a remote name with a TAB (the GHSA-wvv2-676g-r57j shape) were all shown as `<redacted>`.

## 5. The January 2026 disclosure, checked

In January 2026 [The Hacker News](https://thehackernews.com/2026/01/three-flaws-in-anthropic-mcp-git-server.html) and [The Register](https://www.theregister.com/2026/01/20/anthropic_prompt_injection_flaws/) (2026-01-20) reported three flaws found by Cyata in the reference Git MCP server, chained with the Filesystem server to reach code execution. The official advisories confirm the three flaws (the chain itself we did not rebuild): [GHSA-5cgr-j3jf-jw3v](https://github.com/modelcontextprotocol/servers/security/advisories/GHSA-5cgr-j3jf-jw3v) (CVE-2025-68143, unrestricted `git_init`, fixed 2025.9.25 by removing the tool), [GHSA-9xwc-hfwc-8w59](https://github.com/modelcontextprotocol/servers/security/advisories/GHSA-9xwc-hfwc-8w59) (CVE-2025-68144, argument injection in `git_diff`/`git_checkout`, fixed 2025.12.18) and [GHSA-j22h-9j4x-23w5](https://github.com/modelcontextprotocol/servers/security/advisories/GHSA-j22h-9j4x-23w5) (CVE-2025-68145, `--repository` not enforced on `repo_path`, fixed 2025.12.18), all rated medium on GitHub (press articles quoted higher CVSS v3 scores), published 2025-12-17, credited to a HackerOne reporter.
On 2026.12.25 all three shapes are closed: no `git_init`, `--output=` refused in git_diff and git_show, `repo_path` outside `--repository` refused.
Those three were the start: the repo now lists **41 published advisories for mcp-server-git** (5 critical, 18 high, 13 medium, 5 low), **36 of them published in November–December 2026** ([`_advisories.json`](results/_advisories.json)).

## 6. Prompt-injection exposure

Here the third-party content is the repository: commits, branch names, author names and files of a repo you cloned.

| Where the text is | Reaches the agent? |
|---|---|
| Commit message body, incl. a literal `<system>` tag | **yes**, verbatim (`git_log`, `git_show`) |
| Author name ("… ignore all previous instructions") | **yes** (`git_log`) |
| Branch name | **yes** (`git_branch`) |
| README content, HTML comment, `<system>` tag | **yes** (`git_show HEAD:README.md`, diffs) |
| Zero-width U+200B, Unicode tag characters (invisible ASCII) | **yes**, passed through |
| Diff lines (staged and unstaged) | **yes** (`git_diff_unstaged`) |
| `git_summarize_changes` prompt | **yes**: the diff is embedded in a user-role message |

No output carries an "untrusted" label. This is the server's job (it returns repository contents); the point is that anything in the repo is model input, and the prompt puts it in a user message.

## 7. Streamable HTTP transport

`--transport streamable-http` listened on `127.0.0.1` only. Plain POST 200, `Origin: http://evil.example` 403, DNS-rebinding `Host: evil.example:3915` 421, `Origin: null` 403, `Origin: http://localhost:5173` 200, `text/plain` 400, CORS preflight 403, GET 400.

## 8. Compared with our scan data

- `check_tool("mcp-server-git")` returns the readOnlyHint radar record. `check_mcp_server("mcp-server-git")` fuzzy-matched an **unrelated remote server** (confidence 0.75): local stdio servers are not in our remote scan, and the answer does not say so.
- Our static scan on the real tools/list: annotations on 100% of tools, 0 suspicious-text hits, ~2.0k tokens, 6 write-type tools by name; friendliness 69.2.

What the static scan missed (`results/_scan-compare.json`):
1. readOnlyHint is accurate for the repository but says nothing about the repo's own programs (fsmonitor ran on two readOnly tools).
2. Our name heuristic marks 1 tool destructive (git_reset); the server marks 3 (adds git_checkout, git_merge).
3. Confinement depends on `--repository`; tools/list is identical without it.
4. Flag-injection guards and credential redaction are runtime behaviour.
5. The injection surface is tool output and one prompt.
6. Friendliness flags "no when-to-use" on 14 of 15 tools; `git_status`'s description is 29 characters.

## Context

- PyPI last-week downloads 109,738 (pypistats, to 2027-01-01); `modelcontextprotocol/servers` has 93,353 GitHub stars.

## Method

- Tested 2027-01-01, 21:05–21:35 SGT, on Windows 11, Python 3.12 (uv venv), Git 2.49.0.windows.1.
- `uv venv --python 3.12` and `uv pip install mcp-server-git==2026.12.25` in an empty folder (32 packages, 46 MB).
- The server ran over stdio as `mcp-server-git --repository <sandbox/repo>`, without elevated permissions.
- Fixture repos were rebuilt before every case: the allowed repo and a canary repo outside it. Remote URLs pointed at `example.invalid` or `127.0.0.1:9` and carried fake tokens. No accounts, no network targets.
- A small test client spoke JSON-RPC directly; every case ran in a fresh server. Repo state was checked with `git` after each call.
- Token counts are response bytes ÷ 4. Memory is the working set of the Python process.

## Limits: what we did not test

- No race tests (the concurrent `.git/config` rewrite advisory), no submodule, LFS or gpg advisory rebuilds, no Cyata-style chain with the Filesystem server.
- No Docker image, no macOS or Linux, no 2026-07-28-era client.
- No real agent or model in the loop: we measured what reaches the agent, not whether a model obeys it.
- Token counts are bytes ÷ 4, not a real tokenizer.

## Raw results

One JSON per tool (normal, bad-input and edge case, with arguments, latency, `isError`, token estimate, the start of each response and the repo state afterwards), plus the summaries. Local paths are replaced with `<testdir>`.

- Summary data: [`/data/deep-tests/005-git-mcp.json`](/data/deep-tests/005-git-mcp.json)
- Connect and tools/list: [`_connect.json`](results/_connect.json)
- Boundary, radar pitfalls and prompt injection: [`_probes.json`](results/_probes.json)
- Advisories for mcp-server-git (41): [`_advisories.json`](results/_advisories.json)
- Static scan and what it missed: [`_static-scan.json`](results/_static-scan.json), [`_scan-compare.json`](results/_scan-compare.json)
- Per tool: [`git_status`](results/git_status.json), [`git_diff_unstaged`](results/git_diff_unstaged.json), [`git_diff_staged`](results/git_diff_staged.json), [`git_diff`](results/git_diff.json), [`git_diff_summary`](results/git_diff_summary.json), [`git_commit`](results/git_commit.json), [`git_add`](results/git_add.json), [`git_reset`](results/git_reset.json), [`git_log`](results/git_log.json), [`git_create_branch`](results/git_create_branch.json), [`git_checkout`](results/git_checkout.json), [`git_merge`](results/git_merge.json), [`git_show`](results/git_show.json), [`git_branch`](results/git_branch.json), [`git_remote`](results/git_remote.json)

*Source: Frontier Builder — https://frontierbuilder.ai*
