// Tests for /check/: the input cleaner (what may leave the browser) and the check-block builder.
//   node --test scripts/check-page.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { block, withBlock, relatedFor } from "./build-check-block.mjs";

const require = createRequire(import.meta.url);
const { sanitizeServerInput: clean } = require("../check/check.js");

test("URL query string with a token is stripped", () => {
  const r = clean("https://mcp.example.com/mcp?token=abc");
  assert.equal(r.value, "https://mcp.example.com/mcp");
  assert.deepEqual(r.removed, ["query string"]);
  assert.ok(!r.value.includes("abc"));
});

test("credentials, query and fragment are all removed", () => {
  const r = clean("  https://user:s3cret@mcp.example.com:8443/v1/mcp?api_key=k&x=1#frag ");
  assert.equal(r.value, "https://mcp.example.com:8443/v1/mcp");
  assert.deepEqual(r.removed, ["credentials", "query string", "fragment"]);
  for (const s of ["s3cret", "user", "api_key", "frag"]) assert.ok(!r.value.includes(s), s);
});

test("bare host/path without a scheme is cleaned but kept scheme-less", () => {
  assert.equal(clean("mcp.example.com/mcp?token=abc").value, "mcp.example.com/mcp");
  const r = clean("key:pw@mcp.example.com/sse#x");
  assert.equal(r.value, "mcp.example.com/sse");
  assert.deepEqual(r.removed, ["credentials", "fragment"]);
  assert.equal(clean("example.com").value, "example.com");
});

test("names and registry names pass through, minus anything after ? or #", () => {
  assert.equal(clean("GreenlandAI").value, "GreenlandAI");
  assert.equal(clean("io.github.owner/repo").value, "io.github.owner/repo");
  assert.equal(clean("My   Server").value, "My Server");
  assert.equal(clean("some server?token=abc").value, "some server");
});

test("rejects empty, non-http schemes and over-long input", () => {
  assert.equal(clean("   ").error, "empty");
  assert.equal(clean("?token=abc").error, "empty");
  assert.equal(clean("javascript://alert(1)").error, "scheme");
  assert.equal(clean("file:///etc/passwd").error, "scheme");
  assert.equal(clean("x".repeat(301)).error, "too-long");
});

test("check block: inserted once, then replaced in place", () => {
  const html = "<main>\n    <article>\n      <div>text</div>\n    </article>\n    <p class=\"article-back\"><a href=\"/field-tests/\">back</a></p>\n  </main>";
  const rel = [{ path: "/a/", title: "A & B" }, { path: "/b/", title: "C" }];
  const once = withBlock(html, block(rel));
  assert.equal(once.match(/check-block:start/g).length, 1);
  assert.ok(once.indexOf("check-block:end") < once.indexOf("article-back"));
  assert.ok(once.includes('href="/check/"') && once.includes("/plugin install frontier-builder@frontierbuilder"));
  assert.ok(once.includes("A &amp; B"));
  assert.equal(withBlock(once, block(rel)), once);
  assert.equal(withBlock(once, block([rel[1], rel[0]])).match(/check-block:start/g).length, 1);
});

test("related tests fall back to date neighbours when an id has no entry", () => {
  const pages = ["n1", "n2", "n3"].map((key, i) => ({ key, path: `/${key}/`, title: key, date: `2027-01-0${3 - i}` }));
  assert.deepEqual(relatedFor(pages[1], pages).map((p) => p.key), ["n3", "n1"]);
});
