// node --test scripts/build-mcp-servers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DOWN_DATA, DOWN_MIN_DAYS, REPROBE, downData, downFeed, isoWeek, LISTS, LIST_SLUGS, buildLists, downStreak, listPage, listRows, weekChanges, SITEMAP_START, badgeMarkdown, coveragePeriod, datasetProblems, badgeSvg, build, coverage, duplicateNames, esc, factRows, indexPage, isIndexable, pageServers, pageText, serverLabel, serverPage, summary, updateSitemap, validate } from "./build-mcp-servers.mjs";

const srv = (o = {}) => ({
  slug: "com-x-x", name: "X", registryId: "com.x/x", url: "https://x.example/mcp", transport: "streamable-http",
  tracking: "daily", lastScanned: "2026-12-27", lastStatus: "ok", lastOk: "2026-12-27", auth: "none",
  authEvidence: "tools/list answered without credentials on 2026-12-27", toolCount: 3,
  writeTools: ["create_a", "delete_b"], destructiveTools: ["delete_b"], suspiciousRules: [],
  recent: { from: "2026-12-19", to: "2026-12-27", added: ["create_a"], removed: [], versionFrom: "1", versionTo: "2", versionChanged: true },
  uptime7d: { from: "2026-12-21", to: "2026-12-27", daysScanned: 7, daysUp: 7, pct: 100 },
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

test("server page: facts, method link, source line; noindex below the indexing threshold", () => {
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

test("sitemap: CRLF input and duplicated blocks collapse to one block, each URL once", () => {
  const base = '<?xml version="1.0"?>\n<urlset>\n  <url><loc>https://frontierbuilder.ai/</loc><lastmod>2026-01-01</lastmod></url>\n</urlset>\n';
  const once = updateSitemap(base, IDX);
  const crlf = once.replace(/\n/g, "\r\n");
  assert.equal(updateSitemap(crlf, IDX), once);
  // Two generated blocks (the old CRLF bug), a stray copy of a block URL and a repeated page.
  const block = once.slice(once.indexOf(SITEMAP_START), once.indexOf("</urlset>"));
  const messy = once.replace("</urlset>", `${block}  <url><loc>https://frontierbuilder.ai/mcp/servers/com-x-x/</loc></url>\n  <url><loc>https://frontierbuilder.ai/</loc><lastmod>2026-01-01</lastmod></url>\n</urlset>`).replace(/\n/g, "\r\n");
  const fixed = updateSitemap(messy, IDX);
  assert.equal(fixed, once);
  const locs = [...fixed.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(locs).size, locs.length);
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
  assert.deepEqual(res, { pages: 2, indexable: 1, tracked: 2, lists: { "with-delete-tools": 1, "with-write-tools": 1, oauth: 0, "no-auth-seen": 1 } });
  assert.ok(existsSync(join(root, "mcp", "servers", "with-delete-tools", "index.html")));
  assert.ok(existsSync(join(root, "mcp", "servers", "com-x-x", "index.html")));
  assert.ok(existsSync(join(root, "mcp", "servers", "com-x-x", "badge.svg")));
  assert.ok(existsSync(join(root, "mcp", "servers", "com-y-y", "badge.svg")));
  assert.ok(!existsSync(join(root, "mcp", "servers", "gone")));
  assert.ok((await readFile(join(root, "sitemap.xml"), "utf8")).includes("com-x-x"));
});

test("shared head and nav: RSS alternate, Check/Data/Tests nav with Servers and Deadlines, footer claim and licence, one X account (@robortdog)", () => {
  for (const html of [serverPage(srv()), indexPage(IDX)]) {
    assert.ok(html.includes('<link rel="alternate" type="application/rss+xml" href="/feed.xml"'));
    assert.match(html, /<a href="\/mcp\/servers\/"( aria-current="page")?>Servers<\/a>/);
    assert.ok(html.includes('<a href="/deadlines/">Deadlines</a>'));
    for (const s of ["Check", "Data", "Tests"]) assert.ok(html.includes(`<summary>${s}</summary>`), s);
    assert.ok(html.includes('<a href="/corrections/#claim">Claim your server</a>') && html.includes("Licence: CC BY 4.0"));
    assert.ok(html.includes("https://x.com/robortdog") && !html.includes("fbuilder_ai"));
  }
});

test("registry-wide list: only sample servers get pages; new fields and OAuth are shown", async () => {
  const oauth = srv({
    slug: "com-o-o", name: "O", url: "https://o.example/mcp", scanList: "registry", inSample: true, trackedSince: "2026-12-29",
    lastScanned: "2026-12-29", lastStatus: "auth_required", lastOk: null, auth: "oauth", toolCount: null, writeTools: [], destructiveTools: [], recent: null,
    authEvidence: "credentials required on 2026-12-29; advertised: Bearer; OAuth protected-resource metadata lists https://auth.o.example",
    authScheme: "Bearer; OAuth protected-resource metadata lists https://auth.o.example", httpStatus: 401, reachable: true,
  });
  const fresh = srv({ slug: "com-n-n", name: "N", url: "https://n.example/mcp", scanList: "registry", trackedSince: "2026-12-29", httpStatus: 200, initializeMs: 120, toolsListMs: 80 });
  const idx = { latestScan: "2026-12-29", servers: [srv(), never, oauth, fresh] };
  assert.deepEqual(pageServers(idx).servers.map((s) => s.slug), ["com-x-x", "com-y-y", "com-o-o"]);
  const html = serverPage(oauth);
  assert.ok(html.includes("<th scope=\"row\">Auth seen</th><td>OAuth — "));
  assert.ok(html.includes("Auth the server advertised</th><td>Bearer; OAuth protected-resource metadata lists https://auth.o.example"));
  assert.ok(html.includes("HTTP status (latest scan)</th><td>401"));
  assert.ok(html.includes("Re-scanned daily since 2026-12-29 (registry-wide list)"));
  assert.ok(serverPage(fresh).includes("Latency (latest scan)</th><td>initialize 120 ms, tools/list 80 ms"));
  assert.ok(!serverPage(srv()).includes("Latency (latest scan)"));
  const index = indexPage(idx);
  assert.ok(!index.includes("never claim either"));
  assert.ok(index.includes("<i>OAuth</i>: the server refused"));
  assert.ok(!index.includes("/mcp/servers/com-n-n/"));
  const root = await mkdtemp(join(tmpdir(), "mcp-reg-"));
  await writeFile(join(root, "sitemap.xml"), "<urlset>\n</urlset>\n");
  const r = await build(idx, root);
  assert.equal(r.pages, 3);
  assert.ok(!existsSync(join(root, "mcp", "servers", "com-n-n")));
});

test("uptime and latency rows: percentage only with 7 scanned days, median tries, region caveat", () => {
  const seven = serverPage(srv({ initializeMs: 120, toolsListMs: 70, latencyTries: 3, httpStatus: 200, uptime7d: { from: "2026-12-23", to: "2026-12-29", daysScanned: 7, daysUp: 6, pct: 85.7 } }));
  assert.ok(seven.includes("Uptime, last 7 days</th><td>85.7% (answered on 6 of 7 days, 2026-12-23 to 2026-12-29)"));
  assert.ok(seven.includes("initialize 120 ms, tools/list 70 ms (median of 3 tries on 2026-12-27; measured from one GitHub Actions region, not your latency"));
  const few = serverPage(srv({ uptime7d: { from: "2026-12-23", to: "2026-12-29", daysScanned: 3, daysUp: 2, pct: null } }));
  assert.ok(few.includes("Answered on 2 of 3 scanned days (2026-12-23 to 2026-12-29); only 3 of 7 days scanned so far, so no percentage yet"));
  assert.ok(!few.replace(/href="[^"]*"/g, "").includes("%"), "no percentage outside link URLs");
  assert.ok(serverPage(srv({ uptime7d: undefined })).includes("Uptime, last 7 days</th><td>Not available yet"));
  assert.ok(!serverPage(never).includes("Uptime, last 7 days"), "scanned-once servers have no uptime row");
  assert.ok(serverPage(srv({ initializeMs: 300 })).includes("initialize 300 ms (1 try on 2026-12-27"));
  const idx = indexPage(IDX);
  for (const t of ["what counts as up", "Uptime, last 7 days</strong>", "Latency.", "ubuntu-latest", "not the latency you or your users will see", "never filled in"]) {
    assert.ok(idx.toLowerCase().includes(t.toLowerCase()), t);
  }
});

test("coverage counts servers.json plus part files, like check_mcp_server's servers_tracked", async () => {
  const reg = srv({ slug: "com-r-r", name: "R", url: "https://r.example/mcp", scanList: "registry", inSample: true });
  const idx = { latestScan: "2026-12-29", servers: [srv(), never, reg], parts: { count: 2, path: "servers/part-{n}.json", total: 5986 } };
  assert.deepEqual(coverage(idx), { total: 5989, cohortDaily: 1, registry: 5987, sampleOnce: 1 });
  assert.equal(coverage(IDX).total, 2, "no part files: just the servers array");
  const sum = summary(idx);
  assert.equal(sum.serversTracked, 5989);
  assert.equal(sum.serverPages, 3);
  assert.ok(sum.source.includes("registry.modelcontextprotocol.io"));
  const html = indexPage(idx);
  assert.ok(html.includes("tracks 5,989 remote MCP servers listed in the official MCP Registry"));
  assert.ok(html.includes("The other 5,986 are on the registry-wide daily scan and have no page yet"));
  assert.ok(html.includes('content="Read-only scan facts for 5,989 remote MCP servers from the official MCP Registry (3 with their own page)'));
  assert.ok(!indexPage(IDX).includes("registry-wide daily scan also covers"));
  const root = await mkdtemp(join(tmpdir(), "mcp-sum-"));
  await writeFile(join(root, "sitemap.xml"), "<urlset>\n</urlset>\n");
  const r = await build(idx, root);
  assert.equal(r.tracked, 5989);
  assert.equal(JSON.parse(await readFile(join(root, "data", "mcp-servers.json"), "utf8")).serversTracked, 5989);
});

const ldOf = (html) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);

test("search landing: title, description, H1 and a 2-sentence summary from scan fields only", () => {
  const html = serverPage(srv({ name: "Acme" }));
  assert.ok(html.includes("<title>Acme MCP server (x.example): tools, write/delete tools and auth (scanned 2026-12-27)</title>"));
  assert.ok(html.includes("<h1>Acme MCP server</h1>"));
  const d = /<meta name="description" content="([^"]*)"/.exec(html)[1];
  assert.equal(d, "Acme MCP server at x.example: auth seen: none, 3 tools (2 write/delete-type), 1 tool added and server version changed between 2026-12-19 and 2026-12-27. Read-only scan on 2026-12-27; facts only, no ratings.");
  const sum = /<p class="md-summary">([^<]*)<\/p>/.exec(html)[1];
  assert.equal(sum.split(/(?<=\.) (?=[A-Z])/).length, 2);
  assert.ok(sum.startsWith("Acme is a remote MCP server listed in the official MCP Registry as com.x/x, at x.example."));
  assert.ok(sum.includes("it listed 3 tools, 2 of them write/delete-type"));
  const no = pageText(never);
  assert.equal(no.title, `Y MCP server (${new URL(never.url).hostname}): auth and scan result (scanned 2026-12-19)`);
  assert.ok(no.summary[1].includes("never answered tools/list"));
  assert.deepEqual(serverLabel("Foo MCP Server"), { label: "Foo MCP server", plain: false });
  assert.equal(pageText(srv({ name: "Arclan MCP Registry" })).title, "Arclan MCP Registry (x.example): MCP server tools, write/delete tools and auth (scanned 2026-12-27)");
});

test("canonical, method link and the server's MCP Registry entry as source", () => {
  const html = serverPage(srv());
  assert.ok(html.includes('<link rel="canonical" href="https://frontierbuilder.ai/mcp/servers/com-x-x/">'));
  assert.ok(html.includes('How each field is measured: <a href="/mcp/servers/#method">method</a>'));
  assert.ok(html.includes('<a href="https://registry.modelcontextprotocol.io/v0/servers?search=com.x/x">official MCP Registry</a>'));
});

test("JSON-LD: WebPage + Dataset with dateModified; no ratings, reviews or scores; script-safe", () => {
  const ld = ldOf(serverPage(srv()));
  assert.equal(ld["@type"], "WebPage");
  assert.equal(ld.dateModified, "2026-12-27");
  assert.equal(ld.mainEntity["@type"], "Dataset");
  assert.equal(ld.mainEntity.isBasedOn, "https://registry.modelcontextprotocol.io/v0/servers?search=com.x/x");
  assert.equal(ld.mainEntity.measurementTechnique, "https://frontierbuilder.ai/mcp/servers/#method");
  const idxLd = ldOf(indexPage(IDX));
  assert.equal(idxLd.dateModified, "2026-12-27");
  for (const html of [serverPage(srv()), serverPage(never), indexPage(IDX)]) {
    const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1];
    assert.ok(!/"@type":"(Review|AggregateRating|Rating)"|"(review|reviews|aggregateRating|reviewRating|ratingValue|bestRating|score)":/i.test(raw), "facts only: no Review/Rating markup");
  }
  const evil = serverPage(srv({ name: "</script><script>alert(1)</script>" }));
  assert.ok(!evil.includes("</script><script>alert"));
  assert.equal(ldOf(evil).breadcrumb.itemListElement[2].name, "</script><script>alert(1)</script>");
});

test("Dataset JSON-LD meets Google's requirements; single-day coverage is one date; CC BY 4.0 licence", () => {
  const pages = [serverPage(srv({ trackedSince: "2026-12-19" })), serverPage(srv({ trackedSince: "2026-12-27" })), serverPage(never), indexPage({ ...IDX, baselineScan: "2026-12-19" }), indexPage(IDX)];
  for (const html of pages) {
    const d = ldOf(html).mainEntity;
    assert.deepEqual(datasetProblems(d), []);
    assert.equal(d.license, "https://creativecommons.org/licenses/by/4.0/");
  }
  assert.equal(ldOf(pages[0]).mainEntity.temporalCoverage, "2026-12-19/2026-12-27");
  assert.equal(ldOf(pages[1]).mainEntity.temporalCoverage, "2026-12-27");
  assert.equal(ldOf(pages[3]).mainEntity.temporalCoverage, "2026-12-19/2026-12-27");
  assert.ok(!("temporalCoverage" in ldOf(pages[4]).mainEntity));
  assert.equal(coveragePeriod("2026-12-31", "2026-12-31"), "2026-12-31");
  assert.deepEqual(datasetProblems({ "@type": "Dataset", name: "x", description: "too short", license: "https://creativecommons.org/licenses/by/4.0/" }), ["description length 9 (must be 50-5000)"]);
  assert.deepEqual(datasetProblems({ "@type": "Dataset", name: "x", description: "d".repeat(60) }), ["license missing or not a URL"]);
  const idxHtml = indexPage(IDX);
  assert.ok(idxHtml.includes('<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>; credit "Frontier Builder (frontierbuilder.ai)"'));
  assert.ok(idxHtml.includes("under its own terms, so our licence covers only our scan results"));
  assert.match(datasetProblems({ "@type": "Dataset", name: "x", description: "d".repeat(60), license: "https://creativecommons.org/licenses/by/4.0/", temporalCoverage: "2026-12-31/2026-12-19" })[0], /temporalCoverage/);
});

test("duplicate names get the registry name in the title so titles stay unique", async () => {
  const a = srv({ slug: "com-a-orbit", name: "Orbit", registryId: "com.a/orbit" });
  const b = srv({ slug: "com-b-orbit", name: "orbit", registryId: "com.b/orbit" });
  assert.deepEqual([...duplicateNames([a, b, srv()])], ["orbit"]);
  const root = await mkdtemp(join(tmpdir(), "mcp-dup-"));
  await writeFile(join(root, "sitemap.xml"), "<urlset>\n</urlset>\n");
  await build({ latestScan: "2026-12-27", servers: [a, b] }, root);
  const ta = /<title>([^<]*)</.exec(await readFile(join(root, "mcp", "servers", "com-a-orbit", "index.html"), "utf8"))[1];
  const tb = /<title>([^<]*)</.exec(await readFile(join(root, "mcp", "servers", "com-b-orbit", "index.html"), "utf8"))[1];
  assert.equal(ta, "Orbit MCP server (com.a/orbit): tools, write/delete tools and auth (scanned 2026-12-27)");
  assert.notEqual(ta, tb);
});

test("README badge: facts only (scan date, auth seen), one Markdown line linking to the page, escaped SVG", () => {
  assert.equal(
    badgeMarkdown(srv()),
    "[![Frontier Builder: scanned 2026-12-27 · auth seen: none](https://frontierbuilder.ai/mcp/servers/com-x-x/badge.svg)](https://frontierbuilder.ai/mcp/servers/com-x-x/)",
  );
  assert.ok(!badgeMarkdown(srv()).includes("\n"));
  const svg = badgeSvg(srv({ auth: "oauth" }));
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes("scanned 2026-12-27 · auth seen: OAuth"));
  assert.ok(!/<script|\son\w+=|href=/i.test(svg));
  assert.ok(!/\b(score|grade|pass|fail|safe|unsafe|risky|verified|trusted)\b/i.test(svg));
  const evil = badgeSvg(srv({ lastScanned: "<script>x</script>", auth: '"><a href="javascript:1">' }));
  assert.ok(!evil.includes("<script>") && !evil.includes('<a href'));
  const page = serverPage(srv());
  assert.ok(page.includes('id="badge"'));
  assert.ok(page.includes('<img src="/mcp/servers/com-x-x/badge.svg"'));
  assert.ok(page.includes('data-copy-target="badge-md"'));
  assert.ok(page.includes(esc(badgeMarkdown(srv()))));
  assert.ok(indexPage(IDX).includes("README badge."));
});

test("indexing threshold: daily, answered on 2+ of 7 days, tool list or identified OAuth", () => {
  const up = (n) => ({ from: "2026-12-25", to: "2026-12-31", daysScanned: 7, daysUp: n, pct: null });
  const oauth = { lastStatus: "auth_required", lastOk: null, toolCount: null, auth: "oauth", writeTools: [], destructiveTools: [], recent: null };
  assert.equal(isIndexable(srv()), true);
  assert.equal(isIndexable(srv({ uptime7d: up(2) })), true);
  assert.equal(isIndexable(srv({ uptime7d: up(1) })), false, "tool list but only one answered day");
  assert.equal(isIndexable(srv({ uptime7d: undefined })), false, "no daily history");
  assert.equal(isIndexable(srv({ ...oauth, uptime7d: up(2) })), true, "OAuth refusal with published metadata");
  assert.equal(isIndexable(srv({ ...oauth, auth: "unknown", uptime7d: up(5) })), false, "refusal, auth not identified");
  assert.equal(isIndexable(srv({ ...oauth, auth: "unknown", lastStatus: "unreachable", uptime7d: up(0) })), false, "unreachable");
  assert.equal(isIndexable(never), false, "scanned once");
  assert.equal(isIndexable(srv({ tracking: "once", uptime7d: up(7) })), false);
  assert.ok(serverPage(srv({ ...oauth, uptime7d: up(3) })).indexOf("noindex") === -1);
});

const day = (date, status, o = {}) => ({ date, inScan: true, status, httpStatus: status === "ok" ? 200 : null, ...o });

test("down: only after DOWN_MIN_DAYS failed daily scans in a row; HTTP 429 and gaps end the streak", () => {
  const down = srv({ lastStatus: "unreachable", lastStatusDetail: "timeout" });
  const h = (days) => ({ tracked: true, days, events: [] });
  assert.deepEqual(downStreak(down, h([day("2026-12-23", "auth_required"), day("2026-12-24", "ok"), day("2026-12-25", "error"), day("2026-12-26", "error"), day("2026-12-27", "unreachable")])), { days: 3, since: "2026-12-25", sinceAtLeast: false, basis: "daily records", lastAnswered: "2026-12-24", lastAnsweredBasis: "daily records" });
  // streak back to the first record: first seen down is "on or before"; last answered falls back to the last tool list
  const all = downStreak(srv({ lastStatus: "error", lastOk: "2026-12-10" }), h([day("2026-12-26", "error"), day("2026-12-27", "error")]));
  assert.deepEqual([all.since, all.sinceAtLeast, all.lastAnswered, all.lastAnsweredBasis], ["2026-12-26", true, "2026-12-10", "tools/list"]);
  assert.equal(downStreak(srv({ lastStatus: "error", lastOk: null }), h([day("2026-12-27", "error")])).lastAnswered, null);
  assert.equal(downStreak(down, h([day("2026-12-25", "error"), { date: "2026-12-26", inScan: false }, day("2026-12-27", "error")])).days, 1);
  assert.equal(downStreak(down, h([day("2026-12-25", "error"), day("2026-12-26", "error", { httpStatus: 429 }), day("2026-12-27", "error")])).days, 1);
  assert.equal(downStreak(srv({ lastStatus: "error", httpStatus: 429 }), h([day("2026-12-27", "error")])), null);
  assert.equal(downStreak(srv(), h([day("2026-12-27", "ok")])), null);
  // registry-wide list: 7-day summary only, every scanned day failed
  const reg = srv({ lastStatus: "error", uptime7d: { from: "2026-12-21", to: "2026-12-27", daysScanned: 4, daysUp: 0, pct: null } });
  assert.equal(downStreak(reg, null).days, 4);
  assert.equal(downStreak(reg, null).since, "2026-12-21");
  assert.equal(DOWN_MIN_DAYS, 7);
});

const week = (from, n, status = "error") => Array.from({ length: n }, (_, i) => day(new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10), status));
const histOf = (s, days) => ({ runs: days.map((d) => d.date), index: Object.fromEntries(days.map((d) => [d.date, d.inScan ? { [s.url]: { status: d.status, httpStatus: d.httpStatus } } : {}])), events: [] });

test("down list: 7 failed days in a row, first seen down, last answered; 6 days is not enough; leaves once it answers", () => {
  const s = srv({ lastStatus: "unreachable", lastStatusDetail: "timeout", lastScanned: "2027-01-01", lastOk: "2026-12-20" });
  const def = LISTS.find((l) => l.slug === "down");
  const idx = { latestScan: "2027-01-01", servers: [s] };
  const seven = histOf(s, [day("2026-12-25", "auth_required"), ...week("2026-12-26", 7)]);
  assert.equal(listRows(def, idx, { hist: seven }).length, 1);
  assert.equal(listRows(def, idx, { hist: histOf(s, [day("2026-12-26", "ok"), ...week("2026-12-27", 6)]) }).length, 0);
  assert.equal(listRows(def, { ...idx, servers: [{ ...s, lastStatus: "ok" }] }, { hist: seven }).length, 0, "answered today: off the list");
  const html = listPage(def, listRows(def, idx, { hist: seven }), idx, { hist: seven, editions: [] });
  assert.ok(html.includes("<th>First seen down</th><th>Last answered</th>"));
  assert.ok(html.includes("<td>2026-12-26</td><td>2026-12-25</td><td>7</td>"));
  assert.ok(html.includes("leave this list automatically once they answer"));
  assert.ok(html.includes(`${REPROBE.reallyDown} of ${REPROBE.sampled} were really down`) && html.includes(REPROBE.source));
  assert.ok(html.includes('href="https://registry.modelcontextprotocol.io"'));
  assert.ok(html.includes('<link rel="alternate" type="application/rss+xml" href="/mcp/servers/down/feed.xml"'));
  assert.ok(html.includes("weekly list"));
  assert.doesNotMatch(html, /(dead|broken|abandoned)/i, "neutral wording");
});

test("down data and feed: one frozen edition per ISO week, newest first, stable RSS", () => {
  assert.deepEqual(isoWeek("2027-01-01"), { week: "2026-W53", monday: "2026-12-28" });
  assert.deepEqual(isoWeek("2027-01-04"), { week: "2027-W01", monday: "2027-01-04" });
  const s = srv({ lastStatus: "error", lastScanned: "2027-01-01" });
  const h = histOf(s, week("2026-12-26", 7));
  const d1 = downData(null, [s], { latestScan: "2027-01-01" }, { hist: h });
  assert.equal(d1.editions.length, 1);
  assert.deepEqual(d1.current[0], { slug: "com-x-x", name: "X", registryId: "com.x/x", url: "https://x.example/mcp", firstSeenDown: "2026-12-26", firstSeenDownAtLeast: true, lastAnswered: "2026-12-27", lastAnsweredBasis: "tools/list", daysInARow: 7, latestResult: "error" });
  const d2 = downData(d1, [], { latestScan: "2027-01-03" }, { hist: h });
  assert.equal(d2.editions.length, 1, "same week: edition frozen");
  assert.equal(d2.editions[0].count, 1);
  assert.equal(d2.current.length, 0, "today's list is current");
  const d3 = downData(d2, [], { latestScan: "2027-01-04" }, { hist: h });
  assert.deepEqual(d3.editions.map((e) => [e.week, e.count]), [["2027-W01", 0], ["2026-W53", 1]]);
  const x = downFeed(d3);
  assert.ok(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.equal((x.match(/<item>/g) ?? []).length, 2);
  assert.ok(x.indexOf("Week 2027-W01") < x.indexOf("Week 2026-W53"));
  assert.ok(x.includes("first seen down on or before 2026-12-26, last answered 2026-12-27"));
  assert.ok(x.includes("https://registry.modelcontextprotocol.io") && x.includes(REPROBE.source));
  assert.equal(downFeed(d3), x);
  assert.equal(DOWN_DATA, "data/mcp-servers-down.json");
});

test("changed this week: tool-list change events whose previous scan is inside the 7 days", () => {
  const s = srv();
  const ev = (run, prev, o = {}) => ({ run, prev, url: s.url, status: "ok", kinds: { tool_added: 1 }, added: 1, removed: 0, ...o });
  const hist = { runs: [], index: {}, events: [ev("2026-12-27", "2026-12-26"), ev("2026-12-21", "2026-12-19"), ev("2026-12-26", "2026-12-25", { status: "error", kinds: {} })] };
  assert.deepEqual(weekChanges(s, hist, "2026-12-27").map((e) => e.run), ["2026-12-27"]);
  const def = LISTS.find((l) => l.slug === "changed-this-week");
  assert.deepEqual(listRows(def, IDX, { hist, latest: "2026-12-27" }).map((x) => x.slug), ["com-x-x"]);
});

test("list pages: definition, count, table linking to server pages, updated date, method, registry, neutral words", () => {
  for (const def of LISTS) {
    const ctx = { hist: { runs: [], index: {}, events: [] }, latest: IDX.latestScan };
    const html = listPage(def, listRows(def, IDX, ctx), IDX, ctx);
    assert.match(html, /<h1>MCP servers /);
    assert.match(html, /<b>\d+<\/b> of the 2 servers with a page here/);
    assert.match(html, /Last updated: <time datetime="2026-12-27">/);
    assert.ok(html.includes('href="/mcp/servers/#method"') && html.includes("Source: Frontier Builder"));
    assert.ok(html.includes('href="https://registry.modelcontextprotocol.io"'));
    assert.ok(!/noindex/.test(html));
    assert.doesNotMatch(html.replace(/<code>[^<]*<\/code>/g, ""), /(dangerous|unsafe|risky|score|rating|bad)/i);
  }
  const del = LISTS.find((l) => l.slug === "with-delete-tools");
  assert.ok(listPage(del, listRows(del, IDX, {}), IDX, {}).includes('<a href="/mcp/servers/com-x-x/">X</a>'));
  for (const s of LIST_SLUGS) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

const EMPTY_SITEMAP = ["<urlset>", "</urlset>", ""].join("\n");

test("list pages are in the sitemap and a server slug may not collide with one", async () => {
  const xml = updateSitemap(EMPTY_SITEMAP, IDX);
  for (const l of LISTS) assert.ok(xml.includes(`<loc>https://frontierbuilder.ai/mcp/servers/${l.slug}/</loc>`));
  const root = await mkdtemp(join(tmpdir(), "mcp-lists-"));
  await writeFile(join(root, "sitemap.xml"), EMPTY_SITEMAP);
  await assert.rejects(build({ latestScan: "2026-12-27", servers: [srv({ slug: "oauth" })] }, root), /collides/);
  const out = await buildLists(IDX, join(root, "x"), null);
  assert.equal(out["changed-this-week"], undefined);
  assert.equal(out["down"], undefined);
});
