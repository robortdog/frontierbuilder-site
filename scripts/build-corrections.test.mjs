// node --test scripts/build-corrections.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { claimUrl, correctionsPage, forServer, issueUrl, replaceBlock, serverBlock, serverFromPage, validateCorrections } from "./corrections.mjs";
import { plan } from "./build-corrections.mjs";
import { serverPage } from "./build-mcp-servers.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EMPTY = { corrections: [], responses: [] };
const srv = (o = {}) => ({
  slug: "io-github-acme-weather", name: "Acme <Weather> & Co", registryId: "io.github.acme/weather", url: "https://w.example/mcp", transport: "streamable-http",
  tracking: "daily", lastScanned: "2026-12-29", lastStatus: "ok", lastOk: "2026-12-29", auth: "none", authEvidence: "answered", toolCount: 2,
  writeTools: [], destructiveTools: [], suspiciousRules: [], recent: null, ...o,
});
const ISSUE = "https://github.com/robortdog/frontierbuilder-site/issues/123";
const DATA = {
  corrections: [
    { date: "2026-12-30", server: "io.github.acme/weather", slug: "io-github-acme-weather", field: "Auth seen", before: "unknown", after: "OAuth", source_issue: ISSUE },
    { date: "2026-12-31", server: "io.github.acme/weather", field: "Tools", before: "2", after: "3 <b>", source_issue: ISSUE, note: "re-scanned" },
    { date: "2026-12-30", server: "com.other/x", field: "URL", before: "a", after: "b", source_issue: ISSUE },
  ],
  responses: [
    { date: "2026-12-30", server: "io.github.acme/weather", slug: "io-github-acme-weather", text: "Auth moved to OAuth on 2026-12-28. <script>x</script>", verified_by: "namespace", source_issue: ISSUE },
  ],
};

test("validate accepts the committed data file and rejects bad entries", async () => {
  validateCorrections(JSON.parse(await readFile(join(ROOT, "data", "corrections.json"), "utf8")));
  validateCorrections(structuredClone(DATA));
  const bad = (patch) => assert.throws(() => validateCorrections(patch(structuredClone(DATA))));
  bad((d) => { d.corrections[0].date = "30-12-2026"; return d; });
  bad((d) => { d.corrections[0].source_issue = "https://evil.example/issues/1"; return d; });
  bad((d) => { d.corrections[0].after = ""; return d; });
  bad((d) => { d.corrections[0].slug = "../x"; return d; });
  bad((d) => { d.responses[0].verified_by = "trust-me"; return d; });
  bad((d) => { d.responses[0].text = "x".repeat(601); return d; });
  assert.throws(() => validateCorrections({ corrections: [] }));
});

test("issue link opens the Data correction form with the server filled in", () => {
  const u = new URL(issueUrl(srv()));
  assert.equal(u.origin + u.pathname, "https://github.com/robortdog/frontierbuilder-site/issues/new");
  assert.equal(u.searchParams.get("template"), "data-correction.yml");
  assert.equal(u.searchParams.get("title"), "[Correction] Acme <Weather> & Co");
  assert.equal(u.searchParams.get("server"), "Acme <Weather> & Co | io.github.acme/weather | https://frontierbuilder.ai/mcp/servers/io-github-acme-weather/");
  assert.ok(!issueUrl(srv()).includes("+"), "spaces encoded as %20");
});

test("server block: link always; response and notes only when the data has them; escaped", () => {
  const plain = serverBlock(srv(), EMPTY);
  assert.ok(plain.includes(">Report a correction</a>"));
  assert.ok(plain.includes('target="_blank" rel="noopener"'));
  assert.ok(!plain.includes("Maintainer response"));
  assert.ok(!plain.includes("Correction 2026"));
  const full = serverBlock(srv(), DATA);
  assert.ok(full.includes("<th scope=\"row\">Maintainer response</th>"));
  assert.ok(full.includes("&lt;script&gt;x&lt;/script&gt;") && !full.includes("<script>x"));
  assert.ok(full.includes("issue #123"));
  assert.ok(full.indexOf("Correction 2026-12-31") < full.indexOf("Correction 2026-12-30"), "newest first");
  assert.ok(full.includes("“3 &lt;b&gt;”"));
  assert.ok(!full.includes("com.other/x"));
  assert.ok(!serverBlock(srv({ slug: "io-github-other", registryId: "io.github.other/x" }), DATA).includes("Maintainer response"));
  assert.equal(forServer(DATA.corrections, srv()).length, 2, "matches slug, or registry name when no slug is given");
});

test("server page from build-mcp-servers carries the block; build-corrections rewrites it in place", () => {
  const page = serverPage(srv(), EMPTY);
  assert.ok(page.includes("<!-- corrections:start"));
  assert.ok(page.includes('<li><a href="/corrections/">Corrections</a></li>'));
  const s = serverFromPage(page, "io-github-acme-weather");
  assert.deepEqual(s, { slug: "io-github-acme-weather", name: "Acme <Weather> & Co", registryId: "io.github.acme/weather" });
  const updated = replaceBlock(page, s, DATA);
  assert.equal(updated, serverPage(srv(), DATA), "block rewrite equals a full rebuild");
  assert.equal(replaceBlock(updated, s, EMPTY), page);
  assert.equal(replaceBlock("<html></html>", s, DATA), null);
});

test("corrections page: sections, registry citation, plain empty states, no email field, no scores", () => {
  const empty = correctionsPage(EMPTY);
  for (const t of ["How to report", 'id="ownership"', "io.github.&lt;user&gt;", ".well-known/frontierbuilder-verify.txt", "README", "What we do", "Re-check", "dated correction note", "Re-test on request", "Corrections log", "https://registry.modelcontextprotocol.io", "No corrections yet.", "No maintainer responses yet.", "issues/new?template=data-correction.yml", '<link rel="canonical" href="https://frontierbuilder.ai/corrections/">']) {
    assert.ok(empty.includes(t), t);
  }
  assert.ok(!/<input|<form|type="email"/i.test(empty), "no email collection");
  assert.ok(!/\b(dangerous|risky|unsafe|grade|score:)\b/i.test(empty));
  const full = correctionsPage(DATA, (slug) => slug === "io-github-acme-weather");
  assert.ok(!full.includes("No corrections yet."));
  assert.ok(full.includes('<a href="/mcp/servers/io-github-acme-weather/"><code>io.github.acme/weather</code></a>'));
  assert.ok(full.indexOf("2026-12-31") < full.indexOf("<td>2026-12-30"), "log is newest first");
  assert.ok(full.includes("&lt;script&gt;") && !full.includes("<script>x"));
});

test("plan: writes the page, rewrites blocks, refuses unknown slugs and pages without a block", async () => {
  const root = await mkdtemp(join(tmpdir(), "corr-"));
  await mkdir(join(root, "data"), { recursive: true });
  await mkdir(join(root, "mcp", "servers", "io-github-acme-weather"), { recursive: true });
  await writeFile(join(root, "mcp", "servers", "io-github-acme-weather", "index.html"), serverPage(srv(), EMPTY));
  await writeFile(join(root, "mcp", "servers", "io-github-acme-weather", "scan.json"), "{}");
  // a list page (no scan.json) is not a server page and is left alone
  await mkdir(join(root, "mcp", "servers", "oauth"), { recursive: true });
  await writeFile(join(root, "mcp", "servers", "oauth", "index.html"), "<h1>MCP servers that ask for OAuth</h1>");
  await writeFile(join(root, "data", "corrections.json"), JSON.stringify(DATA));
  const files = await plan(root);
  assert.equal(files.length, 2);
  assert.ok(files[0].next.includes("Corrections log"));
  assert.equal(files[1].next, serverPage(srv(), DATA));
  await writeFile(join(root, "data", "corrections.json"), JSON.stringify({ corrections: [{ ...DATA.corrections[0], slug: "nope" }], responses: [] }));
  await assert.rejects(plan(root), /no server page for slug nope/);
  await writeFile(join(root, "data", "corrections.json"), JSON.stringify(EMPTY));
  await writeFile(join(root, "mcp", "servers", "io-github-acme-weather", "index.html"), "<th scope=\"row\">Server</th><td>A</td> <th scope=\"row\">Registry name</th><td><code>a/b</code></td>");
  await assert.rejects(plan(root), /no corrections block/);
});

test("issue template: Data correction with the required fields and the maintainer checkbox, no email", async () => {
  const yml = await readFile(join(ROOT, ".github", "ISSUE_TEMPLATE", "data-correction.yml"), "utf8");
  assert.ok(/^name: Data correction$/m.test(yml));
  for (const id of ["server", "field", "wrong", "evidence", "maintainer"]) assert.ok(new RegExp(`^    id: ${id}$`, "m").test(yml), id);
  assert.ok(yml.includes("- label: I maintain this server"));
  assert.ok(yml.includes("https://registry.modelcontextprotocol.io"));
  assert.ok(!/email/i.test(yml));
});

test("claim: every server block has 'Is this your server? Claim it' linking to the claim form, plus badge and feed links", () => {
  const u = new URL(claimUrl(srv()));
  assert.equal(u.origin + u.pathname, "https://github.com/robortdog/frontierbuilder-site/issues/new");
  assert.equal(u.searchParams.get("template"), "claim-server.yml");
  assert.equal(u.searchParams.get("title"), "[Claim] Acme <Weather> & Co");
  assert.equal(u.searchParams.get("server"), "Acme <Weather> & Co | io.github.acme/weather | https://frontierbuilder.ai/mcp/servers/io-github-acme-weather/");
  const b = serverBlock(srv(), EMPTY);
  assert.ok(b.includes("<b>Is this your server?</b>"));
  assert.ok(b.includes(">Claim it</a>"));
  assert.ok(b.includes("issues/new?template=claim-server.yml"));
  assert.ok(b.includes('href="#badge"'));
  assert.ok(b.includes('href="/mcp/servers/io-github-acme-weather/feed.xml"'));
  assert.ok(b.includes("no email address collected by us"));
  assert.ok(!b.includes("<Weather>"), "escaped");
  const page = correctionsPage(EMPTY);
  assert.ok(page.includes('id="claim"'));
  assert.ok(page.includes("issues/new?template=claim-server.yml"));
});

test("issue template: Claim your server asks for no email and no account, covers corrections, badge and feed", async () => {
  const yml = await readFile(join(ROOT, ".github", "ISSUE_TEMPLATE", "claim-server.yml"), "utf8");
  assert.ok(/^name: Claim your server$/m.test(yml));
  for (const id of ["server", "wants", "ownership", "corrections"]) assert.ok(new RegExp(`^    id: ${id}$`, "m").test(yml), id);
  assert.ok(!/^    id: .*(email|mail|contact)/im.test(yml), "no email or contact field");
  assert.ok(yml.includes("we do not collect an email address"));
  assert.ok(yml.includes("README badge") && yml.includes("feed.xml"));
  assert.ok(yml.includes("https://registry.modelcontextprotocol.io"));
  assert.ok(/^\s+required: true$/m.test(yml.split("id: server")[1].split("- type:")[0]), "server is required");
});
