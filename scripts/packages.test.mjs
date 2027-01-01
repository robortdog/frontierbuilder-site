import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fnv1a, loadPackages, packagesFor, packagesHtml, partPath, registryIdPart } from "./packages.mjs";
import { serverPage } from "./build-mcp-servers.mjs";

const ID = "io.github.acme/widget";
const pkg = (over = {}) => ({
  registryType: "npm", name: "@acme/widget-mcp", registryIds: [ID], registryVersion: "1.2.0", status: "ok",
  latestVersion: "1.3.0", latestPublished: "2026-12-20T10:00:00.000Z", firstPublished: "2025-03-01T00:00:00.000Z",
  versionCount: 14, releases90d: 3, maintainers: ["alice", "bob"], publishedBy: "GitHub Actions", trustedPublisher: true,
  ownerChanges: [{ seen: "2027-01-01", previous: "2026-12-31", field: "maintainers", added: ["carol"] }],
  install: "npm install @acme/widget-mcp", run: "npx -y @acme/widget-mcp",
  repository: { url: "https://github.com/acme/widget", source: "mcp-registry" },
  packageUrl: "https://www.npmjs.com/package/@acme/widget-mcp", lastRead: "2027-01-01", lastChecked: "2027-01-01",
  trackedSince: "2027-01-01", asOf: "2027-01-01", ...over,
});

test("fnv1a and registryIdPart match frontierbuilder-mcp (src/servers.ts, src/packages.ts)", () => {
  // FNV-1a 32-bit reference values.
  assert.equal(fnv1a(""), 0x811c9dc5);
  assert.equal(fnv1a("a"), 0xe40c292c);
  assert.equal(fnv1a("foobar"), 0xbf9cf968);
  assert.equal(registryIdPart(" IO.GitHub.Acme/Widget ", 64), fnv1a(ID) % 64);
  assert.equal(partPath("latest/packages/part-{n}.json", 7), "latest/packages/part-007.json");
});

async function fixture({ manifest = true } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "pk-"));
  await mkdir(join(dir, "latest", "packages"), { recursive: true });
  if (manifest) {
    await writeFile(join(dir, "latest", "packages.json"), JSON.stringify({ latestRun: "2027-01-01", parts: { count: 64, path: "latest/packages/part-{n}.json" }, names: { count: 16, path: "latest/packages/names-{n}.json" } }));
  }
  const n = registryIdPart(ID, 64);
  await writeFile(join(dir, partPath("latest/packages/part-{n}.json", n)), JSON.stringify({ part: n, latestRun: "2027-01-01", servers: { [ID]: [pkg(), { junk: true }] } }));
  return dir;
}

test("loadPackages reads only the needed parts and drops invalid rows", async () => {
  const pk = await loadPackages([ID, "io.github.other/thing"], { dir: await fixture() });
  assert.equal(pk.latestRun, "2027-01-01");
  assert.equal(pk.byId.get(ID).length, 1);
  assert.deepEqual(packagesFor({ registryId: "IO.GITHUB.ACME/WIDGET" }, pk).map((p) => p.name), ["@acme/widget-mcp"]);
  assert.deepEqual(packagesFor({ registryId: "io.github.other/thing" }, pk), []);
  assert.deepEqual(packagesFor({ registryId: ID }, null), []);
});

test("loadPackages rejects a missing or unsafe manifest", async () => {
  await assert.rejects(loadPackages([ID], { dir: await fixture({ manifest: false }) }));
  const fetchImpl = async () => ({ ok: true, json: async () => ({ latestRun: "2027-01-01", parts: { count: 64, path: "https://evil.example/{n}" } }) });
  await assert.rejects(loadPackages([ID], { fetchImpl }), /unexpected layout/);
});

test("packagesHtml states facts with sources, escapes values, and is empty without packages", () => {
  assert.equal(packagesHtml([], null), "");
  const html = packagesHtml([pkg({ maintainers: ["<script>"], deprecated: "use v2" })], { latestRun: "2027-01-01" });
  assert.match(html, /<h2>Packages \(npm \/ PyPI\)<\/h2>/);
  assert.match(html, /registry\.modelcontextprotocol\.io/);
  assert.match(html, /registry\.npmjs\.org/);
  assert.match(html, /pypi\.org/);
  assert.match(html, /1\.3\.0, published 2026-12-20 \(the MCP Registry entry names 1\.2\.0\)/);
  assert.match(html, /GitHub Actions \(trusted publishing\)/);
  assert.match(html, /maintainers added carol, seen 2027-01-01 \(previous read 2026-12-31\)/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /\b(score|rating:|safe|unsafe|trusted server)\b/i);
  const py = packagesHtml([pkg({ registryType: "pypi", name: "widget-mcp", packageUrl: "https://pypi.org/project/widget-mcp/", status: "not_found", latestVersion: null, publishedBy: null, trustedPublisher: false, organization: "acme", ownerChanges: [] })], null);
  assert.match(py, /not found on PyPI \(HTTP 404\)/);
  assert.match(py, /Owners \/ maintainers/);
  assert.match(py, /PyPI organization/);
});

test("server page gets the Packages section only when packages are known", async () => {
  const s = {
    slug: "io-github-acme-widget", name: "Widget", registryId: ID, url: "https://widget.example/mcp", transport: "streamable-http",
    tracking: "daily", lastScanned: "2027-01-01", lastStatus: "ok", lastOk: "2027-01-01", auth: "none",
    authEvidence: "tools/list answered without credentials on 2027-01-01", toolCount: 1, writeTools: [], destructiveTools: [],
    suspiciousRules: [], recent: null, uptime7d: { from: "2026-12-26", to: "2027-01-01", daysScanned: 7, daysUp: 7, pct: 100 },
  };
  const without = serverPage(s);
  assert.doesNotMatch(without, /id="packages"/);
  assert.equal(serverPage(s, undefined, { packages: { latestRun: "2027-01-01", byId: new Map() } }), without);
  const pk = await loadPackages([ID], { dir: await fixture() });
  const page = serverPage(s, undefined, { packages: pk });
  assert.match(page, /<section class="md-panel" id="packages">/);
  assert.match(page, /@acme\/widget-mcp/);
});
