#!/usr/bin/env node
// Set <lastmod> in sitemap.xml to the given day for pages whose files changed.
//   node scripts/update-sitemap-lastmod.mjs YYYY-MM-DD path/to/changed.html ...
// A file maps to its URL: index.html -> /, deadlines/index.html -> /deadlines/.
// Non-HTML files and pages without a sitemap entry are ignored. The block between the
// mcp-servers markers is skipped: scripts/build-mcp-servers.mjs owns those lastmods.
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://frontierbuilder.ai';
const [day, ...files] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) {
  console.error('usage: update-sitemap-lastmod.mjs YYYY-MM-DD [changed files...]');
  process.exit(1);
}

const urlFor = (f) => {
  const p = f.replace(/\\/g, '/').replace(/^\.\//, '');
  if (p === 'index.html') return `${SITE}/`;
  const m = /^(.+\/)index\.html$/.exec(p);
  return m ? `${SITE}/${m[1]}` : null;
};

const urls = new Set(files.map(urlFor).filter(Boolean));
const xml = readFileSync('sitemap.xml', 'utf8');
const start = xml.indexOf('<!-- mcp-servers:start');
const end = xml.indexOf('<!-- mcp-servers:end -->');
const inMcpBlock = (i) => start !== -1 && end !== -1 && i > start && i < end;
const updated = [];
const out = xml.replace(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g, (all, loc, old, i) => {
  if (!urls.has(loc) || inMcpBlock(i) || old === day) return all;
  updated.push(loc);
  return `<url><loc>${loc}</loc><lastmod>${day}</lastmod></url>`;
});
if (out !== xml) writeFileSync('sitemap.xml', out);
console.log(`sitemap lastmod -> ${day}: ${updated.length ? updated.join(', ') : 'no changes'}`);
