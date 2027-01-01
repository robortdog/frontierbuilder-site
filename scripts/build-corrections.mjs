#!/usr/bin/env node
// Builds the maintainer correction channel from data/corrections.json:
//   corrections/index.html             how to report, ownership, what we do, corrections log, maintainer responses
//   mcp/servers/<slug>/index.html      the corrections block between the corrections markers is rewritten
//                                      (Report a correction link, maintainer response, dated correction notes)
// Server pages are otherwise left alone; scripts/build-mcp-servers.mjs renders the same block on full rebuilds.
// Usage:
//   node scripts/build-corrections.mjs           # validate + regenerate
//   node scripts/build-corrections.mjs --check   # what CI runs: fails if any output is stale
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_PATH, correctionsPage, replaceBlock, serverFromPage, validateCorrections } from "./corrections.mjs";

export async function loadCorrections(root) {
  const p = join(root, DATA_PATH);
  if (!existsSync(p)) return { corrections: [], responses: [] };
  return validateCorrections(JSON.parse(await readFile(p, "utf8")));
}

/** Returns [{ path, next, prev }] for every output file. */
export async function plan(root) {
  const data = await loadCorrections(root);
  const dir = join(root, "mcp", "servers");
  // Server pages only: each has its scan.json next to it (list pages such as /mcp/servers/oauth/ do not).
  const slugs = existsSync(dir) ? (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "scan.json"))).map((d) => d.name) : [];
  const pages = new Set(slugs);
  for (const e of [...data.corrections, ...data.responses]) {
    if (e.slug && !pages.has(e.slug)) throw new Error(`${DATA_PATH}: no server page for slug ${e.slug}`);
  }
  const out = [];
  const read = async (p) => (existsSync(p) ? readFile(p, "utf8") : null);
  const cp = join(root, "corrections", "index.html");
  out.push({ path: cp, prev: await read(cp), next: correctionsPage(data, (slug) => pages.has(slug)) });
  for (const slug of slugs.sort()) {
    const p = join(dir, slug, "index.html");
    const prev = await read(p);
    if (prev === null) continue;
    const s = serverFromPage(prev, slug);
    if (!s) throw new Error(`${p}: cannot read the server name and registry name`);
    const next = replaceBlock(prev, s, data);
    if (next === null) throw new Error(`${p}: no corrections block; rebuild with scripts/build-mcp-servers.mjs`);
    out.push({ path: p, prev, next });
  }
  return out;
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const check = process.argv.includes("--check");
  const files = await plan(root);
  const stale = files.filter((f) => f.prev !== f.next);
  if (check) {
    if (stale.length) {
      console.error(`Stale (run node scripts/build-corrections.mjs): ${stale.slice(0, 10).map((f) => f.path).join(", ")}${stale.length > 10 ? ` and ${stale.length - 10} more` : ""}`);
      process.exit(1);
    }
    console.log(`corrections: up to date (${files.length} files)`);
    return;
  }
  for (const f of stale) {
    await mkdir(dirname(f.path), { recursive: true });
    await writeFile(f.path, f.next);
  }
  console.log(`corrections: ${stale.length} of ${files.length} files written`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
}
