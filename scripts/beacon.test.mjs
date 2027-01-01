// Usage beacon (/beacon.js): only fixed labels leave the browser, never a searched value; the pages that load
// it allow its endpoint in their CSP; the privacy page documents every label. Run: node --test scripts/beacon.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const B = require("../beacon.js");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("download links map to fixed file ids; anything else is not counted", () => {
  const cases = {
    "/data/state.json": "state-json",
    "https://frontierbuilder.ai/data/scan-stats.json": "scan-stats-json",
    "/data/radar.json": "radar-json",
    "/data/deadlines.json": "deadlines-json",
    "https://mcp.frontierbuilder.ai/data/servers.csv": "servers-csv",
    "https://mcp.frontierbuilder.ai/data/servers.json": "servers-json",
    "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/servers.json": "servers-index-json",
    "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/timeline.json": "timeline-json",
    "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/latest/drift.json": "drift-json",
    "/mcp/servers/ai-example-server/scan.json": "scan-json",
    "/data/state.json?x=1#y": "state-json",
  };
  for (const [href, id] of Object.entries(cases)) assert.equal(B.fileId(href), id, href);
  for (const href of ["/state/", "/data/", "https://mcp.frontierbuilder.ai/data/", "https://example.com/data/state.json",
    "https://raw.githubusercontent.com/robortdog/frontierbuilder-mcp/drift-data/registry/2027-01-01.json", "/mcp/servers/a/b/scan.json", "mailto:hi@frontierbuilder.ai", "javascript:void 0"])
    assert.equal(B.fileId(href), null, href);
  for (const id of Object.values(cases)) assert.ok(B.FILES.includes(id));
});

test("the body holds only a fixed event and label; a value never goes out", () => {
  assert.equal(B.body("check_search", "form"), '{"e":"check_search","s":"form"}');
  assert.equal(B.body("check_search", "example"), '{"e":"check_search","s":"example"}');
  assert.equal(B.body("check_search", "link"), '{"e":"check_search","s":"link"}');
  assert.equal(B.body("download", "servers-csv"), '{"e":"download","f":"servers-csv"}');
  for (const [e, l] of [["check_search", "https://api.githubcopilot.com/mcp/"], ["check_search", undefined], ["download", "secret-token"], ["pageview", "form"]])
    assert.equal(B.body(e, l), null, `${e} ${l}`);
  assert.equal(B.send("check_search", "GreenlandAI"), false);
  assert.equal(B.ENDPOINT, "https://mcp.frontierbuilder.ai/event");
});

test("/check/ counts each lookup with its source label only", () => {
  const js = read("check/check.js");
  assert.match(js, /FBBeacon\.send\('check_search', source\)/);
  const calls = [...js.matchAll(/(?<!function )\brun\(([^()]*)\)/g)].map((m) => m[1]);
  assert.ok(calls.length >= 3);
  for (const args of calls) assert.match(args, /, '(form|example|link)'$/, `run(${args}) passes a fixed source`);
  // The send sits after the input is cleaned and validated, so an empty or rejected input is not counted.
  assert.ok(js.indexOf("FBBeacon.send") > js.indexOf("if (clean.error)"));
  const html = read("check/index.html");
  assert.ok(html.indexOf('src="/beacon.js?v=') > 0 && html.indexOf('src="/beacon.js?v=') < html.indexOf('src="/check/check.js'), "beacon loads before check.js");
});

test("every page that loads the beacon allows its endpoint and loads it once", () => {
  const pages = ["check/index.html", "state/index.html", "downloads/index.html", "mcp/servers/index.html"];
  const dir = fileURLToPath(new URL("../mcp/servers/", import.meta.url));
  const server = readdirSync(dir, { withFileTypes: true }).find((d) => d.isDirectory() && existsSync(join(dir, d.name, "scan.json")));
  if (server) pages.push(`mcp/servers/${server.name}/index.html`);
  const headers = read("_headers");
  for (const p of pages) {
    const html = read(p);
    assert.equal(html.split('src="/beacon.js?v=').length - 1, 1, `${p} loads beacon.js once`);
    const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";
    assert.match(csp, /connect-src 'self' https:\/\/mcp\.frontierbuilder\.ai;/, `${p} CSP`);
  }
  assert.match(headers, /\/check\/\*\r?\n  Content-Security-Policy: [^\n]*connect-src 'self' https:\/\/mcp\.frontierbuilder\.ai;/);
});

test("the privacy page documents every label the beacon can send", () => {
  const html = read("privacy/index.html");
  assert.match(html, /id="usage"/);
  assert.match(html, /mcp\.frontierbuilder\.ai\/event/);
  for (const label of [...B.SOURCES, ...B.FILES, "site_check_search", "site_download"]) assert.ok(html.includes(`<code>${label}</code>`), label);
});
