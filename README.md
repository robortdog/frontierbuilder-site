# Frontier Builder

Hands-on AI Agent field tests, pain-point radar, and micro-tools you can actually use.
Live site: https://frontierbuilder.ai

Pure static HTML + CSS + vanilla JS. No build step, no dependencies. The repo root is the site root.

```
index.html          page markup (English only)
styles.css          styles
app.js              UI strings, waitlist link, radar loader; CONFIG constant at the top
data/radar.json     Pain-Point Radar data
llms.txt            machine-readable site summary for LLMs
favicon.svg
_headers            Cloudflare Pages response headers
_redirects          Cloudflare Pages redirects (moved URLs)
.github/ISSUE_TEMPLATE/submit-tool.yml   "Submit Tool / Pain Point" issue form
```

## Local preview

`fetch('/data/radar.json')` needs an HTTP server (opening `index.html` via `file://` will show the radar error message).

```bash
python -m http.server 8000
# or
npx serve .
```

Open http://localhost:8000.

## Configure

Edit the `CONFIG` object at the top of `app.js`:

- `SUBMIT_URL`: replace `YOUR_GITHUB_USERNAME` with your GitHub username. Also update the same link in `llms.txt`.
- Waitlist: "Join Pro Waitlist" is a plain link to the Tally form https://tally.so/r/BEZG55 (new tab, `rel="noopener"`, no embed script). The URL is in `index.html` and `CONFIG.WAITLIST_URL` in `app.js`.

## Add a radar entry

The radar has two tiers (owner, 2026-12-26). `tier` defaults to `confirmed`.

### Tier 1: confirmed pitfalls (`"tier": "confirmed"`)

A **reported pitfall of an existing AI tool** (cost surprise, silent failure, breaking change, limit, security/permission gotcha, misleading claim), not a launch summary and not our own idea.

1. Each pitfall needs a source link that opens and shows it: a GitHub issue/discussion, an official changelog/docs/status page, a public user report with specifics (numbers, error, repro), research with a method, or our own Field Tests on frontierbuilder.ai. Product Hunt pages and launch blurbs alone do not count.
2. Record the evidence type and, where possible, a workaround or alternative.
3. No tool ideas; no speculative pain points.
4. English only, kebab-case categories, no revenue/money content. Fewer, solid entries beat many weak ones.

```json
{
  "id": "2026-12-26-foo-agent-silent-retry",
  "date": "2026-12-26",
  "tier": "confirmed",
  "name": "Foo Agent",
  "url": "https://foo.example",
  "source": "GitHub issue #123 (12 reports)",
  "source_url": "https://github.com/foo/agent/issues/123",
  "evidence": "issue",
  "category": "coding-agent",
  "pricing": "Free tier, Pro $20/mo",
  "pain_points": ["Retries failed tool calls silently and bills each retry"],
  "workaround": "Set max_retries=0 and retry in your own code",
  "status": "tracked"
}
```

- `url` is the tool's own page; `source_url` is where the pitfall is shown (never a Product Hunt page).
- `evidence`: `issue`, `changelog`, `docs`, `user-report`, `research`, `our-test`. `pain_points`: 1-3 strings.
- `status`: `new`, `tracking`, `tracked`, `building`, `shipped`.

### Tier 2: watchlist (`"tier": "watch"`)

A **new AI tool with no reported pitfall yet**. The site labels it "New - no user reports yet" and shows it in a separate, quieter "Watchlist - new, unverified" block under the confirmed radar.

- `claim` says only what the tool claims to solve, taken from its own site or launch post. Product Hunt is acceptable as the source here.
- No `pain_points`, no `workaround`, no tool ideas, no revenue content. English only. `pricing` only if the tool states it, else `Not stated`.
- The tool's own page (`url`) must open. Skip non-AI tools, dead links and money-only products.
- When a real pitfall with an openable source appears, promote the entry: set `tier` to `confirmed`, replace `claim` with `evidence` / `pain_points` / `workaround`, point `source_url` at the evidence, and set `status` to `tracked`.

```json
{
  "id": "2026-12-26-bar-agent",
  "date": "2026-12-26",
  "tier": "watch",
  "name": "Bar Agent",
  "url": "https://bar.example",
  "source": "Bar site; Product Hunt #3 (2026-12-25)",
  "source_url": "https://bar.example",
  "category": "agent-eval",
  "pricing": "Not stated",
  "claim": "Replays failed agent runs so you can test a fix against the same inputs.",
  "status": "new"
}
```

### Both tiers

- `id` must be unique; `date` is `YYYY-MM-DD`. `category` is kebab-case; new categories automatically appear as filter chips, which filter both tiers.
- Validate before pushing: `node scripts/validate-radar.mjs`. The `Radar check` GitHub Action runs the same script on every PR and push that touches `data/radar.json`.

### Where new entries come from

The owner's Grok "鬼点子" bot writes `YYYY-MM-DD 每日鬼点子.md` (about 06:05 SGT) into Google Drive. Its products and `## radar.json 条目` block are leads, not radar data. A daily Orca automation (prompt: `scripts/radar-automation-prompt.md`) reads new files. Leads with a verifiable reported pitfall become confirmed entries, and other genuine new AI tools go on the watchlist. It opens one PR for the owner to approve. Merging to `main` redeploys Cloudflare Pages, and the MCP at `mcp.frontierbuilder.ai` picks the new file up within 5 minutes.

## AI tool deadline calendar

`data/deadlines.json` is the source; `/deadlines/index.html` is generated from it. After editing the JSON run:

```bash
node scripts/build-deadlines.mjs          # validate + regenerate deadlines/index.html
node scripts/build-deadlines.mjs --check  # what CI runs (.github/workflows/deadlines-check.yml)
```

Rules: only dated, officially announced changes to AI agent tools, MCP servers, model APIs and agent platforms (shutdowns, deprecations, auth/key changes, pricing changes, API/endpoint and model retirements). Each entry needs the vendor's own page as `source_url` (docs, changelog or official blog, recorded in `evidence`), the date exactly as the vendor states it, and `checked_on`. No rumors, third-party-only claims or inferred dates; a month without a day (e.g. "February 2027") does not qualify. Keep entries sorted by date, then vendor, then tool. Past entries stay in the file (the page dims them); prune them when they are a month old. `deadlines/deadlines.js` recounts "in N days" and the 30-day highlight in the visitor's browser.

### Daily deadline watcher

`.github/workflows/deadline-watch.yml` runs `scripts/watch-deadlines.mjs` every day at 05:41 UTC. It fetches every `source_url` in `data/deadlines.json` plus the vendor pages in `scripts/deadline-watch-sources.json` (OpenAI, Anthropic and Gemini deprecations, Stripe API changelog, GitHub changelog "Retired" posts, MCP spec draft changelog) and compares each page with the last run: sha256 of the visible text and the full dates it mentions. It opens an issue labelled `deadline-watch` when an entry's date disappears from its source page, a page mentions a future date it did not mention before, or a page that worked starts failing; the issue lists each source link. It never edits `data/deadlines.json`: check the vendor page and update the entry by hand in a PR. State lives in the Actions cache (a missing cache only means a silent new baseline). Run it locally with `node scripts/watch-deadlines.mjs --state=.deadline-watch`; tests: `node --test scripts/watch-deadlines.test.mjs`. To watch another page, add it to `scripts/deadline-watch-sources.json`.

## Tool: 2026 Agent Driver's License (unlisted)

Owner decision 2026-12-27: not linked from the nav, homepage or /tools/; the page stays online by direct link and in the sitemap.

`tools/agent-license/` turns local Claude Code / Codex session logs into a PNG card, entirely client-side.

- `parser.js`: the log parser (no dependencies; works in the browser, a Web Worker and Node). Keep it readable: people audit it.
- `worker.js` runs the parser off the main thread; `card.js` draws the 1200×675 card; `license-app.js` is the page logic.
- `_headers` gives `/tools/agent-license/*` a strict Content-Security-Policy (`connect-src 'self'`), so the page cannot send data to another host. Note this also blocks any third-party script Cloudflare might inject on that path.
- Tests: `node --test tools/agent-license/test/parser.test.js`. Fixtures in `test/fixtures/` are hand-written synthetic lines. Never commit real logs.
- Sample data for the "Try with sample data" button: `node tools/agent-license/test/make-sample.js` (seeded, synthetic).
- Sample PNG / `og.png`: serve the repo, open `/tools/agent-license/test/render-sample.html?utc=1&phrases=1&issued=YYYY-MM-DD` and screenshot at 1200×675, e.g. `chrome --headless=new --window-size=1200,675 --force-device-scale-factor=1 --virtual-time-budget=8000 --screenshot=og.png <url>`.

## Corrections (maintainer correction channel)

`data/corrections.json` is the source for `/corrections/` (how to report, how maintainers show ownership, what we do, the public corrections log and maintainer responses) and for the corrections block on every server page (a "Report a correction" link that opens `.github/ISSUE_TEMPLATE/data-correction.yml` with the server filled in, plus the maintainer response and dated correction notes when the data has them). Owner plan 2026-12-27, item 89. Facts only, no scores, no email collection.

```json
{
  "corrections": [
    { "date": "2027-01-04", "server": "io.github.acme/weather", "slug": "io-github-acme-weather", "field": "Auth seen", "before": "unknown", "after": "OAuth", "source_issue": "https://github.com/robortdog/frontierbuilder-site/issues/123", "note": "optional" }
  ],
  "responses": [
    { "date": "2027-01-04", "server": "io.github.acme/weather", "slug": "io-github-acme-weather", "text": "Up to 600 characters, published as written.", "verified_by": "namespace", "source_issue": "https://github.com/robortdog/frontierbuilder-site/issues/123" }
  ]
}
```

- `server` is the registry name; `slug` (optional) is the page under `/mcp/servers/` and must exist. Without `slug`, entries match a page by registry name.
- `verified_by`: `namespace` (issue opened from the GitHub account of the `io.github.<user>` namespace), `verify-file` (`https://<domain>/.well-known/frontierbuilder-verify.txt` with the issue number) or `readme` (a line with the issue number in the repo README). Only add a response after the maintainer has shown ownership one of these ways.
- `source_issue` must be an issue in `robortdog/frontierbuilder-site` or `robortdog/frontierbuilder-mcp`.

After editing run `node scripts/build-corrections.mjs` (rewrites `corrections/index.html` and only the block between the `corrections:start` / `corrections:end` markers in each server page; no servers.json needed). CI runs `--check` and `node --test scripts/build-corrections.test.mjs` (`.github/workflows/corrections-check.yml`); the daily refresh runs it too, and `scripts/build-mcp-servers.mjs` renders the same block on full rebuilds.

## README badge for MCP server maintainers

Owner plan item 89. Every server page under `/mcp/servers/<slug>/` has a "README badge" section with a preview, the Markdown line and a Copy button:

```markdown
[![Frontier Builder: scanned 2026-12-30 · auth seen: none](https://frontierbuilder.ai/mcp/servers/<slug>/badge.svg)](https://frontierbuilder.ai/mcp/servers/<slug>/)
```

- `mcp/servers/<slug>/badge.svg` is a static SVG written by `scripts/build-mcp-servers.mjs` next to each page (`badgeSvg`, `badgeMarkdown`), so the daily refresh keeps the date current. No Worker, nothing in frontierbuilder-mcp.
- Facts only: label "Frontier Builder", value "scanned <lastScanned> · auth seen: <none|OAuth|unknown>". One neutral colour, never a score, rating, colour coding or pass/fail.
- `_headers` serves it as `image/svg+xml` with `Cache-Control: public, max-age=3600` and `default-src 'none'`. GitHub's image proxy caches it, so the date can lag a few hours.
- One extra file per page (1,000 today), well under Cloudflare Pages' 20,000-file limit. CI checks every page has a badge.

## Deploy: GitHub + Cloudflare Pages

1. Create the GitHub repo and push:

   ```bash
   gh repo create frontierbuilder-site --public --source=. --remote=origin --push
   # or, without gh: create an empty repo named frontierbuilder-site on github.com, then
   git remote add origin https://github.com/YOUR_GITHUB_USERNAME/frontierbuilder-site.git
   git push -u origin main
   ```

2. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → pick `frontierbuilder-site`.
3. Build settings:
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: `/`
4. **Save and Deploy**. Every push to `main` redeploys automatically.

## Custom domain: frontierbuilder.ai + www

1. In the Pages project → **Custom domains** → **Set up a custom domain** → `frontierbuilder.ai` → activate. If the domain's DNS is on Cloudflare, the record is created for you.
2. Repeat for `www.frontierbuilder.ai`.
3. Optional: redirect `www` to the apex. Cloudflare dashboard → the `frontierbuilder.ai` zone → **Rules** → **Redirect Rules** → create a rule: hostname equals `www.frontierbuilder.ai` → dynamic redirect to `concat("https://frontierbuilder.ai", http.request.uri.path)`, status 301, preserve query string.
4. SSL/TLS is issued automatically; wait until both domains show **Active**.

## MCP config check (/check/config/)

`check/config/` lets a visitor paste a `claude_desktop_config.json`, `.mcp.json` or Cursor / VS Code `mcp.json`. `check/mcp-config.js` parses it in the browser; the only values sent are the remote server URLs after cleaning (credentials, query string, fragment and key-like path segments removed), one `GET https://mcp.frontierbuilder.ai/check?server=` each, without cookies or referrer. Headers, env values, commands, arguments and local (stdio) servers are never sent; local servers are shown as not scanned with the package name (npx, uvx, pipx, docker run). Remote servers behind `npx mcp-remote <URL>` are looked up by that URL.

The block between `// shared:start` and `// shared:end` in `check/mcp-config.js` is a verbatim copy of `stripJsonc`, `serversFromConfig`, `secretLike`, `cleanUrl` and `safeDecode` from the GitHub Action (`robortdog/frontierbuilder-mcp` `action/check.mjs`). `node --test scripts/mcp-config.test.mjs` (run by the Check page workflow) fetches the Action's current source and fails when the copy differs; set `FB_ACTION_SRC=<path to check.mjs>` to compare offline. When the Action changes, copy the functions over.

## Weekly MCP Change Report feed

`weekly/feed.xml` (RSS 2.0, absolute URLs) has one item per issue card on `weekly/index.html`, which stays the only place an issue is added. After adding a card (newest first: `<article class="card">` with an `<h3><a>` title, a `<time datetime>` in the label and a summary `<p>`), run `node scripts/build-weekly-feed.mjs`; it rewrites the feed and the feed's `sitemap.xml` entry (lastmod = newest issue). CI (`.github/workflows/weekly-feed-check.yml`) runs `--check`, the tests (`node --test scripts/build-weekly-feed.test.mjs`) and an XML parse. The weekly page links the feed in its `<head>` and body; `llms.txt` and `index.json` list it too.

## Package facts on server pages

`scripts/packages.mjs` adds a "Packages (npm / PyPI)" section to a server page when the server's official MCP Registry entry also lists an npm or PyPI package that frontierbuilder-mcp's package profiles workflow (`.github/workflows/packages.yml`, daily) has read. `scripts/build-mcp-servers.mjs` loads `drift-data/latest/packages.json` and only the `latest/packages/part-NNN.json` files its servers hash to (part = FNV-1a of the lowercased registry ID, same as `registryIdPart` in frontierbuilder-mcp `src/packages.ts`); with `DRIFT_DIR` set it reads a local drift-data checkout instead. Facts only, as reported by the MCP Registry and npm / PyPI (latest version and date, 90-day release count, maintainers, publisher, owner changes seen, install command, repository), each section citing those sources; no score or rating. If the manifest is missing, pages build without the section. Method text: `/mcp/servers/#packages`. Tests: `node --test scripts/packages.test.mjs`.

## Deep Tests

`deep-tests/index.html` and the homepage "Deep Tests" section are generated from `data/deep-tests/*.json` (newest first, homepage shows the latest 3). Each JSON needs `id` (`NNN-slug`, same as the file name), `title`, `url`, `date` and `card.summary`, `card.target`, `card.key_pitfall`. After adding one, run `node scripts/build-deep-tests.mjs`; CI (`--check`) fails until you do, and the daily refresh also runs it.

Version tracking: `.github/workflows/deep-test-versions.yml` runs daily (09:17 UTC) `node scripts/check-deep-test-versions.mjs`, which reads `package.name` / `package.version` (and optional `package.registry`: `npm`, the default, or `pypi`) from each deep-test JSON and looks up the latest release in the registry metadata (nothing is installed). It writes `data/deep-test-versions.json`: per test `tested_version`, `latest_version`, `newer_since` (first day a newer release was seen) and `retest_pending`, plus `retest_queue` (pending tests, oldest first), which the nightly deep-test run reads before starting a new server. The "Version" tag on `/deep-tests/` and each article header comes from that file ("tested 1.17.0, latest 1.18.0 on npm (since …), re-test pending"); `build-deep-tests.mjs` adds the `deep-tests:version` markers after an article's "Target:" tag the first time. A test that falls behind also gets one GitHub issue. After a re-test, update `package.version` in the deep-test JSON; the next check clears the pending state. The MCP server reads the same file for check_tool / check_mcp_server. Tests: `node --test scripts/check-deep-test-versions.test.mjs`.

## Per-page social images

Test pages and `/state/` have their own Open Graph image (`og.png`, 1200x630) showing the page's key number in plain type. They are generated at build time by `scripts/og-image.mjs`, which has no dependencies and calls no external service: it uses a small stroke font and `node:zlib`.

- Test pages: add or edit the card in `data/og-cards.json` (`page`, `kicker`, `date`, `number`, `label`; facts from the page's own title or summary), then run `node scripts/build-og-images.mjs`. It writes `<page>/og.png` and points the page's `og:image` / `twitter:image` at it. CI runs `--check`.
- `/state/`: `scripts/build-state.mjs` redraws `state/og.png` from `data/state.json` with each daily refresh.
