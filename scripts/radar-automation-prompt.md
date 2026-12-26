# Daily radar update prompt (Orca automation)
<!-- The repo root is the public site root, so this file is publicly readable. Keep Drive ids and other private details out of it. -->

Owner-approved flow (2026-12-26): one morning PR per run; the owner approves and merges.
The radar has two tiers: `confirmed` (reported pitfalls with evidence) and `watch` (new AI tools, no
user reports yet). Suggested schedule: daily, about 06:30 SGT (the Grok file lands around 06:05).
The Drive folder id for 「鬼点子summary vault」 is in the Frontier 技术 bot's automation 8014c942; paste it
where the prompt says `<FOLDER_ID>`. Rules and exact fields are in README.md, "Add a radar entry".

## Prompt

> Radar update. Resumable: safe to run late, twice, or after missed days. Never merge, never push to `main`.
>
> 1. Repo `frontierbuilder-site`: `git fetch origin`. If an open PR from a branch named `radar/*` exists,
>    check out that branch and rebase it on `origin/main`; otherwise create `radar/<today YYYY-MM-DD>` from
>    `origin/main`. There is only ever ONE open radar PR.
> 2. Read `data/radar.json` and README.md "Add a radar entry" (both tiers). Let D = the newest date already
>    checked: the newest `date` in `data/radar.json` (either tier), or the newest date listed in the open
>    radar PR body under "Files checked", whichever is later. Collect all `id`s and tool names.
> 3. Google Drive connector: list folder 「鬼点子summary vault」 (`parentId = '<FOLDER_ID>'`,
>    orderBy modifiedTime desc). Take the `YYYY-MM-DD 每日鬼点子.md` files dated after D, at most the 7 newest
>    (process them oldest first). If none, say "no new 鬼点子 file after D" in chat and stop without touching the PR.
> 4. Treat the file's products and its `## radar.json 条目` block as LEADS, not entries. Read the tool's own
>    page; do not trust the lead's wording. Sort each lead into exactly one bucket:
>    a) CONFIRMED: an AI tool with a real reported pitfall (cost surprise, silent failure, breaking change,
>       limit, security/permission gotcha, misleading claim), AND a source that opens (HTTP 200) and itself
>       shows it: a GitHub issue/discussion, the official changelog/docs/status page, a public user report
>       with specifics (numbers, error, repro), research with a method, or a Frontier Builder Field Test.
>       Product Hunt pages, launch posts and directory blurbs do not count as evidence.
>    b) WATCH: a genuine new AI tool (or AI developer tool) with no reported pitfall yet, whose own page opens
>       (HTTP 200) and is clearly the same product.
>    c) DROP: not an AI tool (plain dev utilities, consumer apps, toys), revenue/money-only content, dead or
>       ambiguous links (two products share the name and you cannot tell which), or already on the radar
>       (same tool name in the same tier).
>    If you find a real, sourced pitfall for a tool that is already a `watch` entry, PROMOTE it: set
>    `tier` to `confirmed`, replace `claim` with `evidence` / `pain_points` / `workaround`, point
>    `source_url` at the evidence, set `status` to `tracked`, and keep its `id`.
>    Also welcome: a pitfall found in a new Frontier Builder Field Test (confirmed, evidence `our-test`).
> 5. Write entries with exactly the README fields for their tier. English, ASCII punctuation, kebab-case
>    `category` (reuse coding-agent, devtools, mcp, agent-security, agent-eval, agent-infra,
>    agent-analytics, ai-research, ai-image when they fit), no tool ideas, no revenue content.
>    - Confirmed: `tier` `confirmed`, `url` = the tool's own page, `source` = short description,
>      `source_url` = the page that shows the pitfall, `evidence` = `issue` | `changelog` | `docs` |
>      `user-report` | `research` | `our-test`, `pain_points` = 1-3 facts stated in that source (numbers as
>      the source gives them, nothing speculative), `workaround` from the source or a plain safe default,
>      `status` `tracked`.
>    - Watch: `tier` `watch`, `url` = the tool's own page, `source` = e.g. `<Tool> site; Product Hunt #N
>      (YYYY-MM-DD)`, `source_url` = its own page or launch post (Product Hunt acceptable), `claim` = one
>      sentence of what the tool says it solves, in its own terms, with no judgement and no pitfall claims,
>      `pricing` only if stated (else `Not stated`), `status` `new`.
> 6. If anything was added or promoted: put entries into `data/radar.json` (confirmed first, then watch,
>    each newest first), run `node scripts/validate-radar.mjs` until it passes, commit
>    `Radar: +N confirmed, +M watch (dates)`, push the branch, and open the PR against `main` (or update
>    the existing one). Wait for the `Radar check` status; fix and push if it fails. Do NOT merge.
>    Keep the PR body current (create the PR only when there is at least one change): "Files checked:
>    <dates>", a table of confirmed entries (name, pitfall in a few words, evidence, source_url), a table
>    of watch entries (name, claim, url), promotions, and dropped leads with a one-line reason each.
> 7. Report in this chat, in Chinese, 3-6 lines: files checked, the PR link (or "今天没有新条目，未开 PR"),
>    confirmed added (names + evidence type), watch added (names), promotions, how many leads dropped and
>    the main reasons, the check status, and "等你确认后合并". Merging to `main` publishes the site and the
>    MCP; only the owner approves that.

## Notes

- Catch-up is driven by D, so a day the PC was off is picked up by the next run (the 7 newest files). On days with nothing added and no open PR, D does not move, so the next run re-reads those files; the 7-file cap keeps it moving forward to new days.
- Expect most Grok leads to land on the watchlist; confirmed entries are rarer and that is fine.
- The MCP at mcp.frontierbuilder.ai reads the live `data/radar.json` (5-minute cache), so it updates on its
  own after a merge.
