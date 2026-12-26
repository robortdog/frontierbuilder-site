# Daily radar update prompt (Orca automation)
<!-- The repo root is the public site root, so this file is publicly readable. Keep Drive ids and other private details out of it. -->

Owner-approved flow (2026-12-26): one morning PR per run, the owner approves and merges.
Suggested schedule: daily, about 06:30 SGT (after the Grok file lands around 06:05).
The Drive folder id for 「鬼点子summary vault」 is in the Frontier 技术 bot's automation 8014c942; paste it
where the prompt says `<FOLDER_ID>`.

## Prompt

> Radar update. Resumable: safe to run late, twice, or after missed days. Never merge, never push to `main`.
>
> 1. Repo `frontierbuilder-site`: `git fetch origin`. If an open PR from a branch named `radar/*` exists,
>    check out that branch and rebase it on `origin/main`; otherwise create `radar/<today YYYY-MM-DD>` from
>    `origin/main`. Only ever have ONE open radar PR.
> 2. Read `data/radar.json` (on that branch). Let D = the newest `date`; collect all `id`s.
> 3. Google Drive connector: list folder 「鬼点子summary vault」 (`parentId = '<FOLDER_ID>'`,
>    orderBy modifiedTime desc). Take every file titled `YYYY-MM-DD 每日鬼点子.md` with a date after D
>    (oldest first, at most 7). If none, report "no new 鬼点子 file after D" and stop without a PR.
> 4. From each file read the JSON block under `## radar.json 条目`. For each entry whose `id` is not already
>    present, clean it:
>    - Scope: keep only AI tools / AI-agent developer tools with a real pitfall for builders. Drop consumer
>      products, toys, non-AI utilities, and anything about revenue, income or money-making.
>    - Verify the link: Product Hunt pages return 403 to scripts, so do not ship a PH URL on its own. Find the
>      product's own site, docs, GitHub repo, app store page or vendor blog, confirm it loads (HTTP 200) and is
>      the same product (name and what it does match). Use that as `url`. If no non-PH source confirms it,
>      or two different products share the name and you cannot tell which, drop the entry.
>    - `category`: kebab-case, reuse an existing one when it fits (coding-agent, devtools, agent-security,
>      agent-eval, agent-infra, agent-analytics, ai-research). Add a new one only if none fits.
>    - `source`: short, e.g. `Product Hunt #N (YYYY-MM-DD)` or `<vendor> docs & Product Hunt #N (YYYY-MM-DD)`.
>    - `pricing`: only what a source states, else `Not disclosed`. Do not copy unverified numbers or vendor
>      benchmark claims into pain points.
>    - English only, plain ASCII punctuation, `status: "tracked"`, exactly the fields in README.md.
> 5. Merge the kept entries into `data/radar.json` sorted newest first. Run
>    `node scripts/validate-radar.mjs`; fix until it passes.
> 6. Commit `Radar: add N entries (YYYY-MM-DD..YYYY-MM-DD)`, push the branch, and open the PR (or update the
>    existing one) against `main`. PR body: a table of added entries (date, name, category, url) and a list
>    of dropped entries with the reason. Wait for the `Radar check` status; if it fails, fix and push.
>    Do NOT merge.
> 7. Report in this chat, in Chinese, 3-5 lines: the PR link, how many added (names), how many dropped and
>    why, the check status, and "等你确认后合并". Merging to `main` publishes the site and the MCP; only
>    the owner approves that.

## Notes

- Catch-up is driven by D, so a day the PC was off is picked up by the next run. After the owner merges, D
  moves forward and the next run starts from there.
- The MCP at mcp.frontierbuilder.ai reads the live `data/radar.json` (5-minute cache), so it updates on its
  own after a merge. No MCP deploy is needed.
