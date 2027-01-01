#!/usr/bin/env node
// Per-server RSS feed of tool changes: mcp/servers/<slug>/feed.xml, one item per tool-list change event the daily
// MCP drift radar recorded for that server (the same events as the page's "Tool changes" panel and scan.json's
// toolChangeEvents). Facts only. No email list: a feed reader is the way to follow a server.
//
// scripts/build-mcp-servers.mjs writes the feeds on every full rebuild. This script rebuilds them from the committed
// scan.json files alone (no network):
//   node scripts/server-feed.mjs           # regenerate every mcp/servers/<slug>/feed.xml
//   node scripts/server-feed.mjs --check   # what CI runs: fails if any feed is missing or stale
import { readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FEED_FILE, esc } from "./corrections.mjs";

export { FEED_FILE };
const SITE = "https://frontierbuilder.ai";
const BASE_PATH = "/mcp/servers/";
export const FEED_ITEMS = 50;

/** "2026-12-26.0757" -> RFC 822 date at 07:57 UTC; "2026-12-26" -> that day at 02:00 UTC (the daily scan time). */
export function runDate(run) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:\.(\d{2})(\d{2}))?/.exec(String(run ?? ""));
  if (!m) return null;
  return new Date(`${m[1]}T${m[2] ?? "02"}:${m[3] ?? "00"}:00Z`).toUTCString();
}
const runText = (r) => String(r ?? "").replace(/^(\d{4}-\d{2}-\d{2})\.(\d{2})(\d{2})$/, "$1 $2:$3 UTC");

const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const names = (xs, max = 12) => (xs?.length ? `: ${xs.slice(0, max).join(", ")}${xs.length > max ? `, +${xs.length - max} more` : ""}` : "");

/** Plain-text summary of one change event (the page panel says the same in HTML). */
export function eventText(e) {
  const ex = e.examples ?? {};
  const p = [];
  if (e.added) p.push(`${n(e.added, "tool")} added${names(ex.added)}`);
  if (e.removed) p.push(`${n(e.removed, "tool")} removed${names(ex.removed)}`);
  if (e.newWrite) p.push(`${e.newWrite} new write/delete-type${e.newDestructive ? ` (${e.newDestructive} destructive-looking)` : ""}${names(ex.newWrite)}`);
  if (e.breaking) p.push(n(e.breaking, "breaking change"));
  if (e.suspiciousNew) p.push(n(e.suspiciousNew, "new suspicious-text rule hit"));
  const kinds = Object.entries(e.kinds ?? {}).map(([k, c]) => `${k.replace(/_/g, " ")} ${c}`).join(", ");
  return `${p.length ? p.join("; ") : "edits only"}${kinds ? ` (${kinds})` : ""}`;
}

/**
 * RSS 2.0 for one server. `events`: toolChangeEvents (newest first), or null when the server is not in the daily
 * drift re-scan (then the feed has no items and says so). lastBuildDate is the scan date, so output is stable.
 */
export function serverFeed(s, events) {
  const page = `${SITE}${BASE_PATH}${s.slug}/`;
  const self = `${page}${FEED_FILE}`;
  const evs = [...(events ?? [])].sort((a, b) => (a.run < b.run ? 1 : a.run > b.run ? -1 : 0)).slice(0, FEED_ITEMS);
  const about = events
    ? `Tool changes the Frontier Builder daily read-only scan recorded for ${s.name} (${s.url}): tools added or removed, parameter, description and annotation edits, server version. One item per daily run with a change. Facts only, no scores; a change is a signal, not an accusation.`
    : `${s.name} (${s.url}) is not in the daily drift re-scan, so no per-run tool changes are recorded for it and this feed has no items. Its page still shows the latest scan.`;
  const items = evs.map((e) => {
    const title = `${s.name}: ${eventText(e)}`;
    const guid = `${page}#change-${e.run}`;
    const date = runDate(e.run);
    return `    <item>
      <title>${esc(title.length > 200 ? `${title.slice(0, 197)}...` : title)}</title>
      <link>${page}#tool-changes</link>
      <guid isPermaLink="false">${esc(guid)}</guid>
${date ? `      <pubDate>${date}</pubDate>\n` : ""}      <description>${esc(`${runText(e.previous)} → ${runText(e.run)}: ${eventText(e)}. From the daily read-only scan (initialize + tools/list only). Source: Frontier Builder, https://frontierbuilder.ai; server listed in the official MCP Registry, https://registry.modelcontextprotocol.io.`)}</description>
    </item>`;
  });
  const built = runDate(s.lastScanned);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(`${s.name}: MCP tool changes · Frontier Builder`)}</title>
    <link>${page}</link>
    <atom:link href="${esc(self)}" rel="self" type="application/rss+xml"/>
    <description>${esc(about)}</description>
    <language>en</language>
${built ? `    <lastBuildDate>${built}</lastBuildDate>\n` : ""}${items.length ? `${items.join("\n")}\n` : ""}  </channel>
</rss>
`;
}

/** [{ path, prev, next }] for every server page directory that has a scan.json. */
export async function plan(root) {
  const dir = join(root, "mcp", "servers");
  const out = [];
  if (!existsSync(dir)) return out;
  for (const d of (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const sp = join(dir, d, "scan.json");
    if (!existsSync(sp)) continue;
    const j = JSON.parse(await readFile(sp, "utf8"));
    const p = join(dir, d, FEED_FILE);
    out.push({ path: p, prev: existsSync(p) ? (await readFile(p, "utf8")).replace(/\r\n/g, "\n") : null, next: serverFeed(j.server, j.toolChangeEvents) });
  }
  return out;
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const files = await plan(root);
  const stale = files.filter((f) => f.prev !== f.next);
  if (process.argv.includes("--check")) {
    if (stale.length) {
      console.error(`Stale or missing (run node scripts/server-feed.mjs): ${stale.slice(0, 10).map((f) => f.path).join(", ")}${stale.length > 10 ? ` and ${stale.length - 10} more` : ""}`);
      process.exit(1);
    }
    console.log(`server feeds: ${files.length} up to date`);
    return;
  }
  for (const f of stale) await writeFile(f.path, f.next);
  console.log(`server feeds: ${stale.length} of ${files.length} written`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
}
