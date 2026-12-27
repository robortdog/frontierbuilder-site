// node --test scripts/build-mcp-servers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SITEMAP_START, build, esc, factRows, indexPage, serverPage, updateSitemap, validate } from "./build-mcp-servers.mjs";

const srv = (o = {}) => ({
  slug: "com-x-x", name: "X", registryId: "com.x/x", url: "https://x.example/mcp", transport: "streamable-http",
  tracking: "daily", lastScanned: "2026-12-27", lastStatus: "ok", lastOk: "2026-12-27", auth: "none",
  authEvidence: "tools/list answered without credentials on 2026-12-27", toolCount: 3,
  writeTools: ["create_a", "delete_b"], destructiveTools: ["delete_b"], suspiciousRules: [],
  recent: { from: "2026-12-19", to: "2026-12-27", added: ["create_a"], removed: [], versionFrom: "1", versionTo: "2", versionChanged: true },
  ...o,
});
const never = srv({
  slug: "com-y-y", name: "Y", url: "https://y.example/mcp", tracking: "once", lastScanned: "2026-12-19", lastStatus: "auth_required",
  lastStatusDetail: "initialize: HTTP 401", lastOk: null, auth: "unknown", authEvidence: "credentials required", toolCount: null,
  writeTools: [], destructiveTools: [], recent: null,
});
const IDX = { latestScan: "2026-12-27", servers: [srv(), never] };

test("escapes untrusted text everywhere", () => {
  const evil = srv({ name: "<script>alert(1)</script>", writeTools: ['"><img src=x>'], destructiveTools: [] });
  const html = serverPage(evil);
  assert.ok(!html.includes("<script>alert"));
  assert.ok(!html.includes('"><img'));
  assert.equal(esc(`<&"'>`), "&lt;&amp;&quot;&#39;&gt;");
});

test("server page: facts, method link, source line; noindex only without a successful scan", () => {
  const ok = serverPage(srv());
  assert.ok(ok.includes("Write/delete-type tools</th><td>2: <code>create_a</code>, <code>delete_b</code>"));
  assert.ok(ok.includes("server version changed"));
  assert.ok(ok.includes('href="/mcp/servers/#method"'));
  assert.ok(ok.includes("Source: Frontier Builder — "));
  assert.ok(ok.includes("Data source: the official MCP Registry (<a href=\"https://registry.modelcontextprotocol.io\">"));
  assert.ok(ok.includes("Scan date: 2026-12-27."));
  assert.ok(ok.includes("check_mcp_server("));
  assert.ok(!ok.includes("noindex"));
  const no = serverPage(never);
  assert.ok(no.includes('<meta name="robots" content="noindex">'));
  assert.ok(no.includes("Not seen"));
  assert.ok(!factRows(never).some(([k]) => k === "Write/delete-type tools"));
});

test("no scores or judgement words", () => {
  for (const html of [serverPage(srv()), serverPage(never), indexPage(IDX)]) {
    assert.ok(!/\b(dangerous|risky|unsafe|grade)\b/i.test(html));
  }
});

test("index page lists every server and has the method section", () => {
  const html = indexPage(IDX);
  assert.ok(html.includes('id="method"'));
  assert.ok(html.includes('href="/mcp/servers/com-x-x/"'));
  assert.ok(html.includes('href="/mcp/servers/com-y-y/"'));
});

test("sitemap: indexable servers only, idempotent", () => {
  const base = '<?xml version="1.0"?>\n<urlset>\n  <url><loc>https://frontierbuilder.ai/</loc></url>\n</urlset>\n';
  const once = updateSitemap(base, IDX);
  assert.ok(once.includes("/mcp/servers/com-x-x/"));
  assert.ok(!once.includes("/mcp/servers/com-y-y/"));
  assert.ok(once.includes("<loc>https://frontierbuilder.ai/mcp/servers/</loc>"));
  assert.equal(updateSitemap(once, IDX), once);
  assert.equal(once.split(SITEMAP_START).length, 2);
});

test("validate rejects bad slugs and duplicates", () => {
  assert.throws(() => validate({ latestScan: "x", servers: [srv({ slug: "../x" })] }));
  assert.throws(() => validate({ latestScan: "x", servers: [srv(), srv()] }));
});

test("build writes pages and removes pages of servers that left the index", async () => {
  const root = await mkdtemp(join(tmpdir(), "mcp-pages-"));
  await writeFile(join(root, "sitemap.xml"), "<urlset>\n</urlset>\n");
  await mkdir(join(root, "mcp", "servers", "gone"), { recursive: true });
  const res = await build(IDX, root);
  assert.deepEqual(res, { pages: 2, indexable: 1 });
  assert.ok(existsSync(join(root, "mcp", "servers", "com-x-x", "index.html")));
  assert.ok(!existsSync(join(root, "mcp", "servers", "gone")));
  assert.ok((await readFile(join(root, "sitemap.xml"), "utf8")).includes("com-x-x"));
});

test("shared head and nav: RSS alternate, Servers and Deadlines links, both X accounts", () => {
  for (const html of [serverPage(srv()), indexPage(IDX)]) {
    assert.ok(html.includes('<link rel="alternate" type="application/rss+xml" href="/feed.xml"'));
    assert.ok(html.includes('<a href="/mcp/servers/">Servers</a>'));
    assert.ok(html.includes('<a href="/deadlines/">Deadlines</a>'));
    assert.ok(html.includes("https://x.com/robortdog") && html.includes("https://x.com/fbuilder_ai"));
  }
});
