#!/usr/bin/env node
// RSS 2.0 feed for the Weekly MCP Change Report, built from the issue cards on weekly/index.html.
//   node scripts/build-weekly-feed.mjs          rewrite weekly/feed.xml and its sitemap lastmod
//   node scripts/build-weekly-feed.mjs --check  fail if either is out of date (CI)
// weekly/index.html stays the single source: each <article class="card"> is one issue (title and link from
// its <h3><a>, date from the first <time datetime>, summary from the first plain <p>, cover from the card image).
// All URLs in the feed are absolute. No network, no dependencies.
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Working copies on Windows may be CRLF (core.autocrlf); compare and rebuild on LF.
const readText = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

export const SITE = "https://frontierbuilder.ai";
export const FEED_PATH = "weekly/feed.xml";
export const FEED_URL = `${SITE}/${FEED_PATH}`;

const decode = (s) =>
  s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (href) => new URL(href, `${SITE}/weekly/`).href;

/** Issues on the weekly page, newest first: { title, url, date, summary, label, cover }. */
export function parseIssues(html) {
  const issues = [];
  for (const m of html.matchAll(/<article class="card"[^>]*>([\s\S]*?)<\/article>/g)) {
    const card = m[1];
    const h = /<h3[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h3>/.exec(card);
    const date = /<time datetime="(\d{4}-\d{2}-\d{2})"/.exec(card);
    if (!h || !date) throw new Error(`weekly card without an <h3><a> title or <time datetime>: ${decode(card).slice(0, 80)}`);
    const label = /<p class="label">([\s\S]*?)<\/p>/.exec(card);
    const summary = /<p>([\s\S]*?)<\/p>/.exec(card);
    const img = /<img src="([^"]+\.png)"/.exec(card);
    issues.push({
      title: decode(h[2]),
      url: abs(h[1]),
      date: date[1],
      label: label ? decode(label[1]) : "",
      summary: summary ? decode(summary[1]) : "",
      cover: img ? img[1] : null,
    });
  }
  issues.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return issues;
}

/** RFC 822 date for a YYYY-MM-DD day (issues go out at 00:00 UTC of their date). */
export const rfc822 = (day) => new Date(`${day}T00:00:00Z`).toUTCString();

export function buildFeed(issues, { coverSize = () => null } = {}) {
  const items = issues.map((i) => {
    const cover = i.cover ? abs(i.cover) : null;
    const size = i.cover ? coverSize(i.cover) : null;
    const desc = [i.label, i.summary].filter(Boolean).join(". ");
    return [
      "    <item>",
      `      <title>${esc(i.title)}</title>`,
      `      <link>${esc(i.url)}</link>`,
      `      <guid isPermaLink="true">${esc(i.url)}</guid>`,
      `      <pubDate>${rfc822(i.date)}</pubDate>`,
      `      <description>${esc(desc)}</description>`,
      cover && size ? `      <enclosure url="${esc(cover)}" length="${size}" type="image/png"/>` : null,
      "    </item>",
    ].filter(Boolean).join("\n");
  });
  const last = issues.length ? rfc822(issues[0].date) : null;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>Weekly MCP Change Report · Frontier Builder</title>",
    `    <link>${SITE}/weekly/</link>`,
    `    <atom:link href="${FEED_URL}" rel="self" type="application/rss+xml"/>`,
    "    <description>What changed each week in MCP servers listed in the official MCP Registry, from our daily read-only scans: tools added or removed, breaking parameter changes and new write/delete-type tools. Facts, not scores.</description>",
    "    <language>en</language>",
    last ? `    <lastBuildDate>${last}</lastBuildDate>` : null,
    "    <ttl>1440</ttl>",
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].filter((l) => l !== null).join("\n");
}

const SITEMAP_RE = new RegExp(`<url><loc>${FEED_URL.replace(/[.]/g, "\\.")}</loc><lastmod>([^<]+)</lastmod></url>`);

/** sitemap.xml with the feed entry present and its lastmod set to the newest issue date. */
export function withSitemapEntry(xml, day) {
  const line = `<url><loc>${FEED_URL}</loc><lastmod>${day}</lastmod></url>`;
  if (SITEMAP_RE.test(xml)) return xml.replace(SITEMAP_RE, line);
  const weekly = `<url><loc>${SITE}/weekly/</loc>`;
  const at = xml.indexOf(weekly);
  if (at === -1) throw new Error("sitemap.xml: no /weekly/ entry to place the feed after");
  const eol = xml.indexOf("\n", at);
  const indent = /\n([ \t]*)$/.exec(xml.slice(0, at))?.[1] ?? "  ";
  return `${xml.slice(0, eol + 1)}${indent}${line}\n${xml.slice(eol + 1)}`;
}

export function build(root) {
  const issues = parseIssues(readText(join(root, "weekly/index.html")));
  if (!issues.length) throw new Error("weekly/index.html: no issue cards found");
  const coverSize = (href) => {
    const p = join(root, new URL(href, `${SITE}/weekly/`).pathname);
    return existsSync(p) ? statSync(p).size : null;
  };
  const feed = buildFeed(issues, { coverSize });
  const sitemap = withSitemapEntry(readText(join(root, "sitemap.xml")), issues[0].date);
  return { issues, feed, sitemap };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
  const { issues, feed, sitemap } = build(root);
  const feedFile = join(root, FEED_PATH);
  const smFile = join(root, "sitemap.xml");
  if (process.argv.includes("--check")) {
    const stale = [];
    if (!existsSync(feedFile) || readText(feedFile) !== feed) stale.push(FEED_PATH);
    if (readText(smFile) !== sitemap) stale.push("sitemap.xml (weekly feed entry)");
    if (stale.length) {
      console.error(`Out of date: ${stale.join(", ")}. Run: node scripts/build-weekly-feed.mjs`);
      process.exit(1);
    }
    console.log(`${FEED_PATH} is up to date (${issues.length} issue(s), newest ${issues[0].date}).`);
  } else {
    writeFileSync(feedFile, feed);
    writeFileSync(smFile, sitemap);
    console.log(`Wrote ${FEED_PATH} (${issues.length} issue(s), newest ${issues[0].date}) and its sitemap entry.`);
  }
}
