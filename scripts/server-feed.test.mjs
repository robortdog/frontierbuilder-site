// node --test scripts/server-feed.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eventText, plan, runDate, serverFeed } from "./server-feed.mjs";
import { build, serverPage } from "./build-mcp-servers.mjs";

const srv = (o = {}) => ({
  slug: "com-x-x", name: "X <&>", registryId: "com.x/x", url: "https://x.example/mcp", transport: "streamable-http",
  tracking: "daily", lastScanned: "2026-12-31", lastStatus: "ok", lastOk: "2026-12-31", auth: "none", authEvidence: "answered",
  toolCount: 2, writeTools: [], destructiveTools: [], suspiciousRules: [], recent: null, ...o,
});
const EV = [
  { run: "2026-12-30", previous: "2026-12-29", status: "ok", added: 2, removed: 1, breaking: 0, newWrite: 1, newDestructive: 0, suspiciousNew: 0, instructionNew: 0, kinds: { tool_added: 2, tool_removed: 1 }, examples: { added: ["a", "b"], removed: ["c"], newWrite: ["a"] } },
  { run: "2026-12-31.0757", previous: "2026-12-30", status: "ok", added: 0, removed: 0, breaking: 0, newWrite: 0, newDestructive: 0, suspiciousNew: 0, instructionNew: 0, kinds: { description_changed: 1 }, examples: {} },
];

test("feed: valid RSS 2.0, one item per change event, newest first, escaped, stable build date", () => {
  const x = serverFeed(srv(), EV);
  assert.ok(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"'));
  assert.ok(x.includes('<atom:link href="https://frontierbuilder.ai/mcp/servers/com-x-x/feed.xml" rel="self" type="application/rss+xml"/>'));
  assert.equal((x.match(/<item>/g) ?? []).length, 2);
  assert.ok(x.indexOf("#change-2026-12-31.0757") < x.indexOf("#change-2026-12-30"), "newest first");
  assert.ok(x.includes("2 tools added: a, b; 1 tool removed: c; 1 new write/delete-type: a"));
  assert.ok(x.includes("<pubDate>Thu, 31 Dec 2026 07:57:00 GMT</pubDate>"));
  assert.ok(x.includes("<lastBuildDate>Thu, 31 Dec 2026 02:00:00 GMT</lastBuildDate>"));
  assert.ok(x.includes("X &lt;&amp;&gt;") && !x.includes("X <&>"));
  assert.ok(x.includes("https://registry.modelcontextprotocol.io"));
  assert.ok(!/\b(score|grade|dangerous|unsafe|risky)\b/i.test(x));
  assert.equal(serverFeed(srv(), EV), x, "deterministic");
});

test("feed: servers outside the daily drift re-scan get an empty feed that says why", () => {
  const x = serverFeed(srv({ tracking: "once" }), null);
  assert.ok(!x.includes("<item>"));
  assert.ok(x.includes("not in the daily drift re-scan"));
  assert.equal(eventText({ kinds: {} }), "edits only");
  assert.equal(runDate("nope"), null);
});

test("server page links its feed in the head; build writes feed.xml; plan rebuilds it from scan.json", async () => {
  assert.ok(serverPage(srv()).includes('<link rel="alternate" type="application/rss+xml" href="/mcp/servers/com-x-x/feed.xml"'));
  const root = await mkdtemp(join(tmpdir(), "feeds-"));
  await writeFile(join(root, "sitemap.xml"), "<urlset>\n</urlset>\n");
  await build({ latestScan: "2026-12-31", servers: [srv()] }, root);
  const p = join(root, "mcp", "servers", "com-x-x", "feed.xml");
  assert.ok(existsSync(p));
  const files = await plan(root);
  assert.equal(files.length, 1);
  assert.equal(files[0].next, files[0].prev, "scan.json rebuild equals the full build");
  assert.equal(files[0].next, await readFile(p, "utf8"));
});
