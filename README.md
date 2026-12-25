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

Append an object to the array in `data/radar.json`. Use exactly these fields:

```json
{
  "id": "coding-agent-foo-2026-12",
  "date": "2026-12-19",
  "name": "Foo Agent",
  "url": "https://foo.example",
  "source": "hands-on test",
  "category": "coding-agent",
  "pricing": "Free tier, Pro $20/mo",
  "pain_points": ["Loses context on large repos", "No per-task cost visibility"],
  "tool_idea": "Per-task cost meter",
  "status": "tracking"
}
```

- `id` must be unique; `date` is `YYYY-MM-DD` (list is sorted newest first).
- `category` is a kebab-case string; new categories automatically appear as filter chips.
- `status`: `example`, `new`, `tracking`, `building`, `shipped`. Remove the three `example` entries once you have real data.
- Validate before pushing: `python -m json.tool data/radar.json > /dev/null`.

Submissions from the GitHub issue form (`submit-tool.yml`) use the same field names, so you can copy them over directly.

## Add a revenue teardown

Revenue Teardowns live in `teardowns/NNN-<product>/` (`index.html`, `article.md`, `images/cover.png` at 1600×900), are listed in `teardowns/index.html`, `teardowns/index.json`, the homepage `#teardowns` block, `feed.xml` (category `Revenue Teardown`), `sitemap.xml` and `llms.txt`.

Article template (sections in this order):

1. The product: what it is, problem, features, pricing, who uses it
2. The books: verified revenue (cite the source and the date collected), what the numbers say; mark your own arithmetic as an estimate
3. The rebuild: what was replicated with an agent, time, cost, where it got stuck, what was not replicated
4. What this means if you build AI products
5. Try it yourself: link the replication code
6. **How it makes money** (fixed closing section, always last): **Pricing**, **Funnel**, **Traffic source**, **What you could copy**

Then a short bottom line and an italic sources footer.

**Quick Teardowns** are the short format, numbered separately (`teardowns/quick-NNN-<product>/`, label `Quick Teardown #NNN`): no rebuild, so keep sections 1, 2, 4 and 6 in the same order (the product, the books, what this means, how it makes money), then the bottom line and sources footer. Say which numbers were not checked against the product's own site.

Revenue Teardowns are the first section on the site: first block on the homepage after the hero and first item in every nav.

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
