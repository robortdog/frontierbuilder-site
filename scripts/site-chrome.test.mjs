// Tests for the shared nav and footer (scripts/site-chrome.mjs).
//   node --test scripts/site-chrome.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { SECTIONS, sectionFor, navHtml, footerLinksHtml, applyChrome } from "./site-chrome.mjs";

test("three sections, in order: Check, Data, Tests", () => {
  assert.deepEqual(SECTIONS.map((s) => s.label), ["Check", "Data", "Tests"]);
});

test("every nav item links a committed page, and every #anchor exists on it", () => {
  for (const s of SECTIONS) for (const [href] of s.items) {
    const [p, id] = href.split("#");
    const file = `.${p}index.html`;
    assert.ok(existsSync(file), href);
    if (id) assert.ok(readFileSync(file, "utf8").includes(`id="${id}"`), href);
  }
});

test("section of a path: longest prefix wins", () => {
  assert.equal(sectionFor("/tools/mcp-drift/").label, "Data");
  assert.equal(sectionFor("/tools/").label, "Check");
  assert.equal(sectionFor("/mcp/servers/com-x-x/").label, "Data");
  assert.equal(sectionFor("/field-tests/011-agent-checkout-traps/").label, "Tests");
  assert.equal(sectionFor("/privacy/"), null);
});

test("nav marks the current page and section; works without JavaScript (details/summary)", () => {
  const html = navHtml("/state/");
  assert.match(html, /<a href="\/state\/" aria-current="page">/);
  assert.equal(html.match(/aria-current/g).length, 1);
  assert.equal(html.match(/data-current/g).length, 1);
  assert.equal(html.match(/<details class="nav-group" name="site-nav"/g).length, 3);
  assert.match(html, /<a href="\/check\/x402\/">Payment endpoint check<\/a>/);
  assert.doesNotMatch(html, /<script/);
});

test("footer keeps privacy, corrections, claim your server, CC BY 4.0 and the X link", () => {
  const f = footerLinksHtml();
  for (const s of ['href="/privacy/"', 'href="/corrections/"', 'href="/corrections/#claim"', "CC BY 4.0", "https://x.com/robortdog"]) assert.ok(f.includes(s), s);
});

test("applyChrome replaces both header styles and is idempotent", () => {
  const page = '<nav class="sections" aria-label="Sections">\n  <a href="/x/">X</a>\n</nav>\n<ul class="footer-links">\n<li>a</li>\n</ul>\n<link href="/styles.css?v=old">';
  const once = applyChrome(page, "/tests/");
  assert.match(once, /<nav class="sections site-nav"/);
  assert.doesNotMatch(once, /v=old/);
  assert.equal(applyChrome(once, "/tests/"), once);
});
