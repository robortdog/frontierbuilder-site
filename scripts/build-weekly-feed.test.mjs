// node --test scripts/build-weekly-feed.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseIssues, buildFeed, withSitemapEntry, rfc822, build, FEED_URL, SITE } from "./build-weekly-feed.mjs";

const read = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

const CARD = (n, day, title = `Week ${n} &amp; more`) => `
  <article class="card">
    <a class="card-cover" href="/field-tests/00${n}/" tabindex="-1" aria-hidden="true"><img src="/field-tests/00${n}/images/cover.png" alt=""></a>
    <p class="label">Week ${n} · <time datetime="${day}">${day}</time> · covers</p>
    <h3><a href="/field-tests/00${n}/">${title}</a></h3>
    <p>Summary ${n} with <code>x</code> &lt;tag&gt;.</p>
  </article>`;

test("parseIssues reads cards newest first with absolute URLs", () => {
  const issues = parseIssues(`<div>${CARD(1, "2026-12-26")}${CARD(2, "2027-01-02")}</div>`);
  assert.equal(issues.length, 2);
  assert.equal(issues[0].date, "2027-01-02");
  assert.equal(issues[0].url, `${SITE}/field-tests/002/`);
  assert.equal(issues[1].title, "Week 1 & more");
  assert.equal(issues[1].summary, "Summary 1 with x <tag>.");
});

test("parseIssues rejects a card without a date", () => {
  assert.throws(() => parseIssues('<article class="card"><h3><a href="/x/">X</a></h3></article>'), /time datetime/);
});

test("buildFeed is well-formed RSS 2.0 with escaped text and only absolute URLs", () => {
  const xml = buildFeed(parseIssues(CARD(1, "2026-12-26")), { coverSize: () => 123 });
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/);
  assert.ok(xml.includes(`<atom:link href="${FEED_URL}" rel="self" type="application/rss+xml"/>`));
  assert.ok(xml.includes("<title>Week 1 &amp; more</title>"));
  assert.ok(xml.includes("&lt;tag&gt;"));
  assert.ok(xml.includes(`<pubDate>${rfc822("2026-12-26")}</pubDate>`));
  assert.equal(rfc822("2026-12-26"), "Sat, 26 Dec 2026 00:00:00 GMT");
  assert.ok(xml.includes('length="123" type="image/png"'));
  for (const m of xml.matchAll(/(?:href|url)="([^"]+)"|<(?:link|guid)[^>]*>([^<]+)</g)) {
    const u = m[1] || m[2];
    if (u.startsWith("http://www.w3.org")) continue;
    assert.match(u, /^https:\/\/frontierbuilder\.ai\//, `not absolute: ${u}`);
  }
  // Balanced elements (no raw & or < in text).
  assert.doesNotMatch(xml.replace(/&(amp|lt|gt|quot|#39);/g, ""), /&/);
  const open = [...xml.matchAll(/<(item|channel|rss)[ >]/g)].length;
  const close = [...xml.matchAll(/<\/(item|channel|rss)>/g)].length;
  assert.equal(open, close);
});

test("withSitemapEntry adds the feed after /weekly/ once and updates lastmod", () => {
  const sm = `<urlset>\n  <url><loc>${SITE}/weekly/</loc><lastmod>2026-12-27</lastmod></url>\n</urlset>\n`;
  const once = withSitemapEntry(sm, "2026-12-26");
  assert.ok(once.includes(`  <url><loc>${FEED_URL}</loc><lastmod>2026-12-26</lastmod></url>\n</urlset>`));
  const twice = withSitemapEntry(once, "2027-01-02");
  assert.equal(twice.split(FEED_URL).length - 1, 1);
  assert.ok(twice.includes("<lastmod>2027-01-02</lastmod>"));
});

test("committed weekly/feed.xml, sitemap and page links are current", () => {
  const { feed, sitemap, issues } = build(".");
  assert.equal(read("weekly/feed.xml"), feed);
  assert.equal(read("sitemap.xml"), sitemap);
  const page = read("weekly/index.html");
  assert.ok(page.includes(`<link rel="alternate" type="application/rss+xml" href="${FEED_URL}"`), "head alternate link");
  assert.ok(new RegExp(`<main>[\\s\\S]*href="${FEED_URL}"`).test(page), "body link");
  assert.ok(read("llms.txt").includes(FEED_URL), "llms.txt");
  assert.ok(issues.length >= 1);
});
