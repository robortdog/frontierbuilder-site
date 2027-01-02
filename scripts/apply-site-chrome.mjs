#!/usr/bin/env node
// Writes the shared nav and footer links (scripts/site-chrome.mjs) into every committed HTML page.
//   node scripts/apply-site-chrome.mjs           rewrite pages whose nav, footer links or styles.css key differ
//   node scripts/apply-site-chrome.mjs --check   write nothing; fail if a page differs or has no section nav
// Pages without a footer-links list (stand-alone test fixtures) are left alone.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { applyChrome } from "./site-chrome.mjs";

const SKIP = new Set([".git", ".github", "node_modules", "scripts", "data", "server-cards"]);
const CHECK = process.argv.includes("--check");
const root = process.cwd();

function* walk(dir) {
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) { if (!SKIP.has(d.name)) yield* walk(join(dir, d.name)); }
    else if (d.name.endsWith(".html")) yield join(dir, d.name);
  }
}

const urlPath = (file) => {
  const rel = relative(root, file).split(sep).join("/");
  return rel === "index.html" ? "/" : rel.endsWith("/index.html") ? `/${rel.slice(0, -"index.html".length)}` : `/${rel}`;
};

let changed = 0, pages = 0;
const missing = [];
for (const file of walk(root)) {
  const html = readFileSync(file, "utf8").replace(/\r\n/g, "\n"); // Windows checkouts may have CRLF
  if (!html.includes('<ul class="footer-links">')) continue;
  pages++;
  if (!/aria-label="Sections">/.test(html)) missing.push(urlPath(file));
  const out = applyChrome(html, urlPath(file));
  if (out === html) continue;
  changed++;
  if (CHECK) console.error(`differs: ${urlPath(file)}`);
  else writeFileSync(file, out);
}
if (missing.length) console.error(`no section nav: ${missing.join(", ")}`);
console.log(`site chrome: ${pages} pages, ${changed} ${CHECK ? "differ" : "rewritten"}`);
if (CHECK && (changed || missing.length)) process.exit(1);
