// Sequential crawl of a fixed URL list over CDP in one already-running headless Chromium.
// One page reused (pool 1), wait for load + the page's own fetch to fill links, extract all <a href>.
// usage: node chrome-crawl.cjs <cdp-url> <urls.txt> <base> <out.jsonl>
const { chromium } = require(process.env.PW_CORE);
const fs = require('fs');
(async () => {
  const [cdp, list, base, out] = process.argv.slice(2);
  const urls = fs.readFileSync(list, 'utf8').trim().split(/\r?\n/);
  const browser = await chromium.connectOverCDP(cdp);
  const ctx = browser.contexts()[0] || await browser.newContext();
  const page = await ctx.newPage();
  const lines = [];
  const t0 = Date.now();
  for (const u of urls) {
    let links = [], err = null;
    try {
      await page.goto(base + u, { waitUntil: 'load', timeout: 30000 });
      await page.waitForFunction(() => document.querySelector('#nav') && document.querySelector('#nav').children.length > 0, null, { timeout: 5000 }).catch(() => { err = 'no-links-after-5s'; });
      links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.href));
    } catch (e) { err = String(e.message).slice(0, 200); }
    lines.push(JSON.stringify({ url: u, n: links.length, links, err }));
  }
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.error(`crawl_ms=${Date.now() - t0}`);
  await browser.close().catch(() => {});
})();
