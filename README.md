# Frontier Builder

Hands-on AI Agent field tests, pain-point radar, and micro-tools you can actually use.
Live site: https://frontierbuilder.ai

Pure static HTML + CSS + vanilla JS. No build step, no dependencies. The repo root is the site root.

```
index.html          page markup (EN / 中文 strings are swapped by app.js)
styles.css          styles
app.js              i18n, waitlist form, radar loader; CONFIG constant at the top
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
- Waitlist: currently opens `mailto:hi@frontierbuilder.ai`. A commented hook in `app.js` (search for `HOOK:`) shows how to switch to Formspree or a Cloudflare Worker.

## Add a radar entry

A radar entry is a **reported pitfall of an existing AI tool** (cost surprise, silent failure, breaking change, limit, security/permission gotcha, misleading claim), not a launch summary and not our own idea. Rules (owner, 2026-12-26):

1. Each pitfall needs a source link that opens and shows it: a GitHub issue/discussion, an official changelog/docs/status page, a public user report with specifics (numbers, error, repro), research with a method, or our own Field Tests on frontierbuilder.ai. Product Hunt pages and launch blurbs alone do not count.
2. Record the evidence type and, where possible, a workaround or alternative.
3. No tool ideas; no speculative pain points. Brand-new launches with no real user reports do not go in.
4. English only, kebab-case categories, no revenue/money content. Fewer, solid entries beat many weak ones.

Prepend an object to the array in `data/radar.json` with exactly these fields:

```json
{
  "id": "2026-12-26-foo-agent-silent-retry",
  "date": "2026-12-26",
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

- `id` must be unique; `date` is `YYYY-MM-DD` (list is sorted newest first).
- `url` is the tool's own page; `source_url` is where the pitfall is shown (never a Product Hunt page).
- `evidence`: `issue`, `changelog`, `docs`, `user-report`, `research`, `our-test`.
- `pain_points`: 1-3 strings. `category` is kebab-case; new categories automatically appear as filter chips.
- `status`: `new`, `tracking`, `tracked`, `building`, `shipped`.
- Validate before pushing: `node scripts/validate-radar.mjs`. The `Radar check` GitHub Action runs the same script on every PR and push that touches `data/radar.json`.

### Where new entries come from

The owner's Grok "鬼点子" bot writes `YYYY-MM-DD 每日鬼点子.md` (about 06:05 SGT) into Google Drive. Its `## radar.json 条目` block is a lead list, not radar data: most are fresh launches with ideas attached. A daily Orca automation (prompt: `scripts/radar-automation-prompt.md`) reads new files, keeps only leads with a verifiable reported pitfall, and opens one PR for the owner to approve. Merging to `main` redeploys Cloudflare Pages, and the MCP at `mcp.frontierbuilder.ai` picks the new file up within 5 minutes.

## Tool: 2026 Agent Driver's License

`tools/agent-license/` turns local Claude Code / Codex session logs into a PNG card, entirely client-side.

- `parser.js`: the log parser (no dependencies; works in the browser, a Web Worker and Node). Keep it readable: people audit it.
- `worker.js` runs the parser off the main thread; `card.js` draws the 1200×675 card; `license-app.js` is the page logic.
- `_headers` gives `/tools/agent-license/*` a strict Content-Security-Policy (`connect-src 'self'`), so the page cannot send data to another host. Note this also blocks any third-party script Cloudflare might inject on that path.
- Tests: `node --test tools/agent-license/test/parser.test.js`. Fixtures in `test/fixtures/` are hand-written synthetic lines. Never commit real logs.
- Sample data for the "Try with sample data" button: `node tools/agent-license/test/make-sample.js` (seeded, synthetic).
- Sample PNG / `og.png`: serve the repo, open `/tools/agent-license/test/render-sample.html?utc=1&phrases=1&issued=YYYY-MM-DD` and screenshot at 1200×675, e.g. `chrome --headless=new --window-size=1200,675 --force-device-scale-factor=1 --virtual-time-budget=8000 --screenshot=og.png <url>`.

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
