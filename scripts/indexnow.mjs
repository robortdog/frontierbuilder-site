#!/usr/bin/env node
// IndexNow (https://www.indexnow.org/documentation): tell Bing and the other IndexNow engines which indexable pages
// changed between two commits. No secrets: the key is public by design and is served at /<KEY>.txt.
//   node scripts/indexnow.mjs --before <sha> --after <sha> [--dry-run] [--wait-live]
// Picks index.html files changed in before..after, maps them to URLs, keeps only URLs listed in sitemap.xml whose
// page has no robots noindex, and POSTs them (max 10,000 per request) to https://api.indexnow.org/indexnow.
// --wait-live first checks that up to 20 of those URLs answer 200 on the live site (new pages are live).
// Always exits 0: an IndexNow problem must never fail a deploy. It logs the response codes.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

export const SITE = "https://frontierbuilder.ai";
export const HOST = "frontierbuilder.ai";
export const KEY = "284ff12db1227cf08837803b972f685a";
export const KEY_LOCATION = `${SITE}/${KEY}.txt`;
export const ENDPOINT = "https://api.indexnow.org/indexnow";
export const MAX_PER_REQUEST = 10000;

/** "index.html" -> "/", "field-tests/x/index.html" -> "/field-tests/x/"; anything else -> null. */
export function urlFor(file) {
  const p = file.replace(/\\/g, "/").replace(/^\.\//, "");
  if (p === "index.html") return `${SITE}/`;
  const m = /^(.+\/)index\.html$/.exec(p);
  return m ? `${SITE}/${m[1]}` : null;
}

export const sitemapUrls = (xml) => new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()));
export const isNoindex = (html) => /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html);

/** Changed files -> unique, sorted indexable URLs (in the sitemap, page present and not noindex). */
export function indexableUrls(files, sitemap, readPage) {
  const out = new Set();
  for (const f of files) {
    const u = urlFor(f);
    if (!u || !sitemap.has(u)) continue;
    const html = readPage(f);
    if (html === null || isNoindex(html)) continue;
    out.add(u);
  }
  return [...out].sort();
}

export const chunks = (xs, n = MAX_PER_REQUEST) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

export const payload = (urlList) => ({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList });

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function waitLive(urls) {
  const sample = urls.slice(0, 20);
  for (let attempt = 1; attempt <= 10; attempt++) {
    const codes = await Promise.all(sample.map((u) => fetch(u, { method: "HEAD", redirect: "manual" }).then((r) => r.status, () => 0)));
    const bad = sample.filter((_, i) => codes[i] !== 200);
    if (!bad.length) { console.log(`live check: ${sample.length} URL(s) answer 200`); return true; }
    console.log(`live check ${attempt}/10: ${bad.length} not 200 yet (e.g. ${bad[0]}); waiting 30 s`);
    await new Promise((r) => setTimeout(r, 30000));
  }
  return false;
}

async function main() {
  const before = arg("--before"), after = arg("--after") || "HEAD";
  const dry = process.argv.includes("--dry-run");
  if (!before || /^0+$/.test(before)) { console.log("indexnow: no base commit; nothing to send"); return; }
  let files;
  try {
    files = execFileSync("git", ["diff", "--name-only", "--diff-filter=AMR", `${before}..${after}`], { encoding: "utf8" }).split("\n").filter(Boolean);
  } catch (e) {
    console.log(`indexnow: git diff ${before}..${after} failed (${e.message.split("\n")[0]}); nothing sent`);
    return;
  }
  const sitemap = sitemapUrls(readFileSync("sitemap.xml", "utf8"));
  const urls = indexableUrls(files, sitemap, (f) => (existsSync(f) ? readFileSync(f, "utf8") : null));
  console.log(`indexnow: ${files.length} changed file(s) in ${before.slice(0, 8)}..${after.slice(0, 8)}, ${urls.length} indexable URL(s)`);
  if (!urls.length) return;
  for (const u of urls.slice(0, 15)) console.log(`  ${u}`);
  if (urls.length > 15) console.log(`  ... +${urls.length - 15} more`);
  if (dry) { console.log("indexnow: dry run, nothing sent"); return; }
  if (process.argv.includes("--wait-live") && !(await waitLive(urls))) console.log("indexnow: some pages still not 200; sending anyway (engines re-crawl later)");
  for (const list of chunks(urls)) {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload(list)),
      });
      const text = (await res.text()).slice(0, 300);
      console.log(`indexnow: POST ${list.length} URL(s) -> HTTP ${res.status}${text ? ` ${text}` : ""}`);
    } catch (e) {
      console.log(`indexnow: POST failed: ${e.message}`);
    }
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/indexnow.mjs")) {
  main().catch((e) => console.log(`indexnow: error ${e.message}`)).finally(() => process.exit(0));
}
