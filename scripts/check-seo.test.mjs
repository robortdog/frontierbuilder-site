import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, pageMeta } from "./check-seo.mjs";

const page = (title, desc, noindex = false) =>
  `<html><head><title>${title}</title><meta name="description" content="${desc}">${noindex ? '<meta name="robots" content="noindex">' : ""}</head></html>`;
const url = (p, d = "2026-12-30") => `  <url><loc>https://frontierbuilder.ai/${p}</loc><lastmod>${d}</lastmod></url>`;

async function site(files) {
  const root = await mkdtemp(join(tmpdir(), "seo-"));
  for (const [p, body] of Object.entries(files)) {
    await mkdir(join(root, p, ".."), { recursive: true });
    await writeFile(join(root, p), body);
  }
  return root;
}

test("pageMeta reads title, description and noindex", () => {
  assert.deepEqual(pageMeta(page("A &amp; B", "d", true)), { title: "A & B", description: "d", noindex: true });
});

test("clean site passes; noindex pages may stay out of the sitemap", async () => {
  const root = await site({
    "index.html": page("Home", "home"),
    "a/index.html": page("A", "a"),
    "b/index.html": page("B", "b", true),
    "robots.txt": "User-agent: *\nAllow: /\n\nSitemap: https://frontierbuilder.ai/sitemap.xml\n",
    "sitemap.xml": `<urlset>\n${url("")}\n${url("a/")}\n</urlset>\n`,
  });
  assert.deepEqual(check(root), { errors: [], urls: 2, pages: 3, indexable: 2 });
});

test("reports duplicates, missing pages, missing lastmod, noindex in sitemap, robots and shared meta", async () => {
  const root = await site({
    "index.html": page("Same", "same"),
    "a/index.html": page("Same", "same"),
    "b/index.html": page("B", "b", true),
    "c/index.html": page("C", "c"),
    "robots.txt": "User-agent: *\n",
    "sitemap.xml": `<urlset>\n${url("")}\n${url("")}\n  <url><loc>https://frontierbuilder.ai/a/</loc></url>\n${url("b/")}\n</urlset>\n`,
  });
  const errs = check(root).errors.join("\n");
  for (const want of ["listed 2 times", "a/ has no valid <lastmod>", "b/ is noindex", "c/ missing", "robots.txt", "title shared by 2", "description shared by 2"]) {
    assert.ok(errs.includes(want), `expected "${want}" in:\n${errs}`);
  }
});
