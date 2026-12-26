# Daily radar update prompt (Orca automation)
<!-- The repo root is the public site root, so this file is publicly readable. Keep Drive ids and other private details out of it. -->

Owner-approved flow (2026-12-26): one morning PR per run; the owner approves and merges.
Suggested schedule: daily, about 06:30 SGT (the Grok file lands around 06:05).
The Drive folder id for 「鬼点子summary vault」 is in the Frontier 技术 bot's automation 8014c942; paste it
where the prompt says `<FOLDER_ID>`. Selection rules are in README.md, "Add a radar entry".

## Prompt

> Radar update. Resumable: safe to run late, twice, or after missed days. Never merge, never push to `main`.
>
> 1. Repo `frontierbuilder-site`: `git fetch origin`. If an open PR from a branch named `radar/*` exists,
>    check out that branch and rebase it on `origin/main`; otherwise create `radar/<today YYYY-MM-DD>` from
>    `origin/main`. There is only ever ONE open radar PR.
> 2. Read `data/radar.json` and README.md "Add a radar entry". Let D = the newest date already checked: the
>    newest `date` in `data/radar.json`, or the newest date listed in the open radar PR body under "Files
>    checked", whichever is later. Collect all `id`s.
> 3. Google Drive connector: list folder 「鬼点子summary vault」 (`parentId = '<FOLDER_ID>'`,
>    orderBy modifiedTime desc). Take the `YYYY-MM-DD 每日鬼点子.md` files dated after D, at most the 7 newest
>    (process them oldest first). If none, say "no new 鬼点子 file after D" in chat and stop without touching the PR.
> 4. Treat the file's products and its `## radar.json 条目` block as LEADS, not entries. For each lead,
>    keep it only if ALL hold:
>    - It is an existing AI tool with real users (not a launch from the last few weeks with no user
>      reports yet), and the problem is a real reported pitfall: cost surprise, silent failure, breaking
>      change, limit, security/permission gotcha, or misleading claim.
>    - You found a source that opens (HTTP 200) and itself shows the pitfall: a GitHub issue/discussion,
>      the official changelog/docs/status page, a public user report with specifics (numbers, error,
>      repro), research with a method, or a Frontier Builder Field Test. Product Hunt pages, launch posts
>      and directory blurbs do not count. Read the page; do not trust the lead's wording.
>    - No revenue, income or money-making content.
>    Also welcome: a pitfall found in a new Frontier Builder Field Test (evidence `our-test`).
> 5. For each kept lead write an entry with exactly the README fields: `url` = the tool's own page,
>    `source` = short description, `source_url` = the page that shows the pitfall, `evidence` = `issue` |
>    `changelog` | `docs` | `user-report` | `research` | `our-test`, `pain_points` = 1-3 facts stated in
>    that source (numbers as the source gives them, nothing speculative), `workaround` = a workaround or
>    alternative from the source or a plain safe default, `category` = kebab-case, reusing coding-agent,
>    devtools, mcp, agent-security, agent-eval when they fit, `status` = `tracked`. English, ASCII
>    punctuation. No tool ideas. Skip ids that already exist.
> 6. If at least one entry was kept: merge into `data/radar.json` newest first, run
>    `node scripts/validate-radar.mjs` until it passes, commit `Radar: add N entries (dates)`, push the
>    branch, and open the PR against `main` (or update the existing one). Wait for the `Radar check`
>    status; fix and push if it fails. Do NOT merge.
>    Either way, keep the PR body current (create the PR only when there is at least one entry):
>    "Files checked: <dates>", a table of added entries (name, pitfall in a few words, evidence,
>    source_url), and a list of dropped leads with a one-line reason each (new launch, no source shows it,
>    launch summary, not an AI tool, ...).
> 7. Report in this chat, in Chinese, 3-5 lines: files checked, the PR link (or "今天没有合格条目，未开 PR"),
>    entries added (names + evidence type), how many leads dropped and the main reasons, the check status,
>    and "等你确认后合并". Merging to `main` publishes the site and the MCP; only the owner approves that.

## Notes

- Catch-up is driven by D, so a day the PC was off is picked up by the next run (the 7 newest files). On days with no kept entry and no open PR, D does not move, so the next run re-reads those files; that is cheap and harmless, and the 7-file cap keeps it moving forward to new days.
- Most Grok leads are fresh launches and will be dropped; zero entries on a given day is normal.
- The MCP at mcp.frontierbuilder.ai reads the live `data/radar.json` (5-minute cache), so it updates on its
  own after a merge.
