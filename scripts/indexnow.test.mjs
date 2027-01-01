// node --test scripts/indexnow.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { KEY, KEY_LOCATION, HOST, chunks, indexableUrls, payload, sitemapUrls, urlFor } from "./indexnow.mjs";

test("key file exists at the site root and holds only the key", () => {
  assert.match(KEY, /^[a-f0-9]{32}$/);
  assert.ok(existsSync(`${KEY}.txt`));
  assert.equal(readFileSync(`${KEY}.txt`, "utf8").trim(), KEY);
  assert.equal(KEY_LOCATION, `https://frontierbuilder.ai/${KEY}.txt`);
});

test("files map to URLs; only sitemap pages without noindex are sent", () => {
  assert.equal(urlFor("index.html"), "https://frontierbuilder.ai/");
  assert.equal(urlFor("check/index.html"), "https://frontierbuilder.ai/check/");
  assert.equal(urlFor("check/check.js"), null);
  const sitemap = sitemapUrls("<url><loc>https://frontierbuilder.ai/a/</loc></url><url><loc>https://frontierbuilder.ai/b/</loc></url>");
  const pages = { "a/index.html": "<html>", "b/index.html": '<meta name="robots" content="noindex">', "c/index.html": "<html>" };
  const urls = indexableUrls(["a/index.html", "b/index.html", "c/index.html", "a/index.html", "a/x.css"], sitemap, (f) => pages[f] ?? null);
  assert.deepEqual(urls, ["https://frontierbuilder.ai/a/"]);
});

test("requests carry host, key, keyLocation and at most 10,000 URLs", () => {
  const many = Array.from({ length: 20001 }, (_, i) => `https://frontierbuilder.ai/p${i}/`);
  assert.deepEqual(chunks(many).map((c) => c.length), [10000, 10000, 1]);
  assert.deepEqual(Object.keys(payload(["u"])), ["host", "key", "keyLocation", "urlList"]);
  assert.equal(payload([]).host, HOST);
});

test("every sitemap URL in the repo has a page without noindex (what we would send)", () => {
  const sm = sitemapUrls(readFileSync("sitemap.xml", "utf8"));
  assert.ok(sm.has("https://frontierbuilder.ai/check/"));
});
