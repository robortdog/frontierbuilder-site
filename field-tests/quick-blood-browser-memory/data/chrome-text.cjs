// Sequential: one page reused, goto (load) + 1 s settle, then document.body.innerText. usage: node chrome-text.cjs <cdp> <urls> <out.jsonl>
const { chromium } = require(process.env.PW_CORE);
const fs = require('fs');
(async () => {
  const [cdp, list, out] = process.argv.slice(2);
  const urls = fs.readFileSync(list, 'utf8').trim().split(/\r?\n/);
  const browser = await chromium.connectOverCDP(cdp);
  const ctx = browser.contexts()[0]; const page = await ctx.newPage();
  const lines = [];
  for (const u of urls) {
    const t = Date.now(); let text = '', err = null, title = '';
    try { await page.goto(u, { waitUntil: 'load', timeout: 30000 }); await page.waitForTimeout(1000);
      title = await page.title(); text = await page.evaluate(() => document.body ? document.body.innerText : ''); }
    catch (e) { err = String(e.message).split('\n')[0].slice(0, 200); }
    lines.push(JSON.stringify({ url: u, ms: Date.now() - t, title, chars: text.length, text, err }));
  }
  fs.writeFileSync(out, lines.join('\n') + '\n'); await browser.close().catch(() => {});
})();
