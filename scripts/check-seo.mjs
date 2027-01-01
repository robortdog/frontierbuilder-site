#!/usr/bin/env node
// Site-wide SEO checks over the committed pages. No network, no dependencies.
//   node scripts/check-seo.mjs [root]
// Fails when: a sitemap URL appears twice or has no <lastmod>; a public page (an index.html
// without a robots noindex meta) is missing from sitemap.xml; a noindex page or a URL with
// no page is listed (feed .xml files that exist are allowed); robots.txt does not point at the sitemap; two indexable pages share a
// <title> or a meta description; or a page has no title or description.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SITE = "https://frontierbuilder.ai";
const SKIP_DIRS = new Set([".git", ".github", "node_modules", "scripts", "data", "server-cards"]);

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

export function pageMeta(html) {
  const title = /<title>([\s\S]*?)<\/title>/i.exec(html);
  const desc = /<meta\s+name="description"\s+content="([^"]*)"/i.exec(html);
  return {
    title: title ? decode(title[1]) : "",
    description: desc ? decode(desc[1]) : "",
    noindex: /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html),
  };
}

function* walk(dir, root) {
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) {
      if (!SKIP_DIRS.has(d.name)) yield* walk(join(dir, d.name), root);
    } else if (d.name === "index.html") {
      const rel = relative(root, dir).split(sep).join("/");
      yield { url: rel ? `${SITE}/${rel}/` : `${SITE}/`, file: join(dir, d.name) };
    }
  }
}

export function sitemapEntries(xml) {
  return [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)].map((m) => ({
    loc: m[1],
    lastmod: (/<lastmod>([^<]+)<\/lastmod>/.exec(m[2]) || [])[1] || "",
  }));
}

export function check(root) {
  const errors = [];
  const pages = new Map();
  for (const p of walk(root, root)) pages.set(p.url, { ...p, ...pageMeta(readFileSync(p.file, "utf8")) });

  const entries = sitemapEntries(readFileSync(join(root, "sitemap.xml"), "utf8"));
  const counts = new Map();
  for (const e of entries) {
    counts.set(e.loc, (counts.get(e.loc) || 0) + 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.lastmod)) errors.push(`sitemap: ${e.loc} has no valid <lastmod>`);
    const p = pages.get(e.loc);
    // Feeds (e.g. /weekly/feed.xml) may be listed too, as long as the file exists.
    if (!p && /.xml$/.test(e.loc) && e.loc.startsWith(SITE + "/") && existsSync(join(root, e.loc.slice(SITE.length + 1)))) continue;
    if (!p) errors.push(`sitemap: ${e.loc} has no index.html`);
    else if (p.noindex) errors.push(`sitemap: ${e.loc} is noindex`);
  }
  for (const [loc, n] of counts) if (n > 1) errors.push(`sitemap: ${loc} listed ${n} times`);
  const indexable = [...pages.values()].filter((p) => !p.noindex);
  for (const p of indexable) if (!counts.has(p.url)) errors.push(`sitemap: public page ${p.url} missing`);

  const robots = existsSync(join(root, "robots.txt")) ? readFileSync(join(root, "robots.txt"), "utf8") : "";
  if (!new RegExp(`^Sitemap:\\s*${SITE}/sitemap\\.xml\\s*$`, "m").test(robots)) errors.push("robots.txt: no Sitemap line for /sitemap.xml");

  for (const key of ["title", "description"]) {
    const by = new Map();
    for (const p of indexable) {
      if (!p[key]) { errors.push(`${key}: ${p.url} has none`); continue; }
      by.set(p[key], [...(by.get(p[key]) || []), p.url]);
    }
    for (const [v, urls] of by) if (urls.length > 1) errors.push(`${key} shared by ${urls.length} pages ("${v.slice(0, 80)}"): ${urls.join(", ")}`);
  }
  return { errors, urls: entries.length, pages: pages.size, indexable: indexable.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = process.argv[2] || join(fileURLToPath(new URL(".", import.meta.url)), "..");
  const r = check(root);
  for (const e of r.errors) console.error(e);
  console.log(`seo: ${r.urls} sitemap URLs, ${r.pages} pages (${r.indexable} indexable), ${r.errors.length} problems`);
  process.exit(r.errors.length ? 1 : 0);
}
