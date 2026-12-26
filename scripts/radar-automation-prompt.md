# Proposed prompt for the daily radar update (Orca automation)
<!-- Note: the repo root is the public site root, so this file is publicly readable. Keep Drive ids and other private details out of it. -->

Not active. This is a proposed replacement for step b) of the Frontier 技术 bot automation
8014c942 「每日读 Grok 资讯（技术线）」, or a separate automation at about 06:30 SGT.
The owner must approve it before it is switched on.

Why: the current prompt says "radar.json 条目只列出来，不改网站、不提交", so the entries Grok writes
every day are reported in chat and then dropped. Nothing has been added since 2026-12-19.

Prompt:

> Radar update (resumable; safe to run late or twice).
> 1. In the frontierbuilder-site repo, `git fetch origin` and start a branch `radar/<today>` from `origin/main`.
>    If an open PR titled `Radar: ...` already exists, update that branch instead of opening another.
> 2. Read `data/radar.json` and note the newest `date` (call it D) and all ids.
> 3. With the Google Drive connector, list folder 「鬼点子summary vault」 (folder id: see automation 8014c942)
>    (parentId, orderBy modifiedTime desc). For every `YYYY-MM-DD 每日鬼点子.md` dated after D (catch up
>    missed days, at most 7), read its `## radar.json 条目` JSON block.
> 4. For each entry whose id is not already present: map `category` to an existing kebab-case category
>    (coding-agent, devtools, agent-security, agent-eval, ...) or a new kebab-case one; keep `status`
>    `tracked`; prefer the product's own site for `url` when it loads, otherwise keep the Product Hunt link;
>    shorten `source` to `Product Hunt #N (YYYY-MM-DD, P points)`. Skip any entry whose product page you
>    cannot confirm exists, and say so. Never invent pricing.
> 5. Prepend the new entries (newest first), run `node scripts/validate-radar.mjs`, commit
>    `Radar: add N entries (dates)`, push the branch and open a PR. Do not merge.
> 6. Report in chat, in Chinese, 2-3 lines: how many added, which skipped and why, the PR link.

Once the owner has watched a few PRs and trusts them, step 5 can become "merge when Radar check passes"
(owner's decision, it publishes to the live site).

## If the PC being off is a problem

Orca automations run on this PC. The prompt above catches up on every missed day the next time it
runs, so a skipped morning only delays entries. For a run that does not need the PC at all:

- Claude Code cloud scheduled task (`/schedule`): same prompt, runs in the cloud. Needs the owner to
  connect GitHub for cloud sessions and keep the Google Drive connector signed in.
- GitHub Action on a cron: needs a Google service account the owner creates, shares the Drive folder
  with (read-only), and stores as a repo secret (e.g. `GDRIVE_SA_JSON`). Fully unattended, but the
  normalisation and URL check in step 4 would need an LLM call (another secret, e.g. an API key) or
  stricter output from the Grok bot (kebab-case categories, real product URLs).
