#!/usr/bin/env node
// Result-first layout for field-test and deep-test pages (layout and order only; no finding is reworded):
//   first screen   the article header as it was (title, time, cost, key-pitfall line), then
//                  the page's own result section (its scorecard / numbers / results table, moved up) and a
//                  Downloads list built from the page's own links to raw data, runs, logs and scripts
//   then           the cover image (moved from above the body), the short plain-text summary (the lede paragraphs, or the claim/question section) and the
//                  method section(s), as they were
//   then           every other section, in its original order, inside a collapsed <details> block
// Sections are moved whole (from one <h2> to the next); the script checks that every original block is still in
// the page verbatim. Pages already converted are left alone.
//   node scripts/build-result-first.mjs          convert pages that are not converted yet
//   node scripts/build-result-first.mjs --check  fail if a page is not converted or lost a block
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const CHECK = process.argv.includes("--check");
const MARK = '<section class="result-first"';
const END_MARK = "<!-- check-block:start";

/** Page id -> id of its result section (the one moved to the top). */
export const RESULT_SECTION = {
  "001-domain-to-mcp": "s1-the-scorecard",
  "002-agent-harness-verifier": "en-2",
  "003-mcp-audit": "s1-the-scorecard",
  "004-ten-mcp-servers": "s1-the-scorecard",
  "005-boris-cherny-claude-code-workflow": "s1-the-scorecard",
  "006-mcp-drift-week-1": "s1-the-scorecard",
  "007-mcp-tool-selection": "s1-the-scorecard",
  "008-mcp-credentials": "s1-the-scorecard",
  "009-tests-passed": "s3-results",
  "010-lookup-cost": "s1-the-scorecard",
  "011-agent-checkout-traps": "result",
  "quick-blood-browser-memory": "claim-vs-measured-939-page-crawl-median-of-3",
  "quick-bun-claude-code": "claim-vs-measured-medians-windows-11-21337-21339",
  "quick-claude-code-cross-session": "results",
  "quick-mcp-canary-egress": "results",
  "quick-same-name-mcp-tools": "results",
  "deep:001-playwright-mcp": "the-numbers",
  "deep:002-filesystem-mcp": "the-numbers",
  "deep:003-chrome-devtools-mcp": "the-numbers",
  "deep:004-context7-mcp": "the-numbers",
  "deep:005-git-mcp": "the-numbers",
};
/** Sections that stay visible after the first screen: the short summary and the method. */
export const VISIBLE = /^(the-claim|the-question|method|s\d+-method(-and-rubric)?|s\d+-setup(-in-one-paragraph)?|s\d+-the-setup|s\d+-how-i-measured-in-one-paragraph)$/;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const text = (html) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

export function loadPages() {
  const field = JSON.parse(readFileSync("field-tests/index.json", "utf8").replace(/^﻿/, "")).map((e) => ({
    key: e.id, file: `field-tests/${e.id}/index.html`, finding: e.key_pitfall,
  }));
  const deep = readdirSync("data/deep-tests").filter((f) => f.endsWith(".json")).map((f) => {
    const d = JSON.parse(readFileSync(`data/deep-tests/${f}`, "utf8").replace(/^﻿/, ""));
    return { key: `deep:${d.id}`, file: `deep-tests/${d.id}/index.html`, finding: d.card?.key_pitfall };
  });
  return [...field, ...deep];
}

/** The prose body: from after <div class="prose"> to its closing </div> (the last </div> before the check block). */
export function proseBounds(html) {
  const open = '<div class="prose">';
  const a = html.indexOf(open);
  const endAt = html.indexOf(END_MARK);
  if (a < 0 || endAt < 0) return null;
  const b = html.lastIndexOf("</div>", endAt);
  if (b < a) return null;
  return { start: a + open.length, end: b };
}

/** Split prose into the lede (before the first <h2>) and whole sections. */
export function sections(body) {
  const parts = body.split(/(?=<h2 id=")/);
  const lede = parts[0].startsWith("<h2 id=") ? "" : parts.shift();
  return { lede, secs: parts.map((html) => ({ id: /<h2 id="([^"]+)"/.exec(html)[1], title: text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(html)[1]).replace(/^#\s*/, ""), html })) };
}

const DATA_LINK = /(^results\/|^[\w.-]+-data\/|\/data\/|github\.com\/robortdog\/|raw\.githubusercontent\.com\/robortdog\/|\.(json|jsonl|csv|zip|gz|patch|py|ts|mjs|sh|log|txt)$)/i;

/** The page's own links to raw data, runs, logs and scripts, in order of first appearance. */
export function downloadLinks(body) {
  const seen = new Set(), out = [];
  for (const m of body.matchAll(/<a href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const href = m[1];
    if (seen.has(href) || !DATA_LINK.test(href) || /\/(pull|issues|discussions)\/\d+/.test(href)) continue;
    seen.add(href);
    out.push({ href, label: text(m[2]) || href });
  }
  return out;
}

export function convert(html, page) {
  const pb = proseBounds(html);
  if (!pb) throw new Error(`${page.file}: prose or check block not found`);
  const body = html.slice(pb.start, pb.end);
  const { lede, secs } = sections(body);
  const resultId = RESULT_SECTION[page.key];
  const result = secs.find((s) => s.id === resultId);
  if (!result) throw new Error(`${page.file}: result section #${resultId} not found`);
  const visible = secs.filter((s) => s !== result && VISIBLE.test(s.id));
  const rest = secs.filter((s) => s !== result && !visible.includes(s));
  const links = downloadLinks(body);
  const md = html.includes('href="article.md"') ? [{ href: "article.md", label: "Markdown version of this page" }] : [];
  const MAX_LINKS = 8;
  const rawSec = rest.find((s) => /^(raw-results|data|s\d+-data-and-re-run|s\d+-try-it-yourself|s\d+-reproduce-it|run-it-yourself)$/.test(s.id));
  const dl = [...links.slice(0, MAX_LINKS), ...md];
  const more = links.length > MAX_LINKS
    ? `<p>${links.length - MAX_LINKS} more file${links.length - MAX_LINKS === 1 ? "" : "s"}${rawSec ? `: see <a href="#${rawSec.id}">${esc(rawSec.title)}</a> in the full write-up` : " are linked in the full write-up"}.</p>`
    : "";
  const first = [
    "",
    `<section class="result-first" aria-labelledby="${esc(result.id)}">`,
    result.html.trimEnd(),
    `<div class="downloads" id="downloads">`,
    `<p><strong>Downloads and raw data</strong></p>`,
    dl.length
      ? `<ul>\n${dl.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join("\n")}\n</ul>`
      : "<p>No raw data files were published for this test.</p>",
    more,
    "</div>",
    "</section>",
  ].filter((x, i) => i === 0 || x !== "").join("\n");
  const details = rest.length
    ? [
        `<details class="write-up">`,
        `<summary>Full write-up: ${rest.length} more section${rest.length === 1 ? "" : "s"} (${esc(rest.filter((s) => s.id !== "contents").map((s) => s.title).join(" · "))})</summary>`,
        rest.map((s) => s.html).join(""),
        "</details>",
      ].join("\n")
    : "";
  // The cover image sat between the header and the body; it now follows the result block.
  const before = html.slice(0, pb.start);
  const hero = /\n[ \t]*<figure class="article-hero">[\s\S]*?<\/figure>/.exec(before);
  const head = hero ? before.slice(0, hero.index) + before.slice(hero.index + hero[0].length) : before;
  const heroHtml = hero ? "\n" + hero[0].trim() : "";
  const out = [first, heroHtml, "\n", lede, visible.map((s) => s.html).join(""), details, "\n      "].join("");
  const next = head + out + html.slice(pb.end);
  for (const blk of [lede, hero ? hero[0] : "", ...secs.map((s) => s.html)]) {
    if (blk.trim() && !next.includes(blk.trim())) throw new Error(`${page.file}: a block was lost while moving (${blk.slice(0, 60)})`);
  }
  return next;
}

function main() {
  const problems = [];
  let changed = 0;
  for (const p of loadPages()) {
    const html = readFileSync(p.file, "utf8");
    if (html.includes(MARK)) continue;
    if (CHECK) { problems.push(`${p.file}: not in result-first layout`); continue; }
    try {
      writeFileSync(p.file, convert(html, p));
      changed++;
    } catch (e) { problems.push(e.message); }
  }
  if (problems.length) { console.error(problems.join("\n") + "\nRun: node scripts/build-result-first.mjs"); process.exit(1); }
  console.log(CHECK ? "result-first: all pages converted" : `result-first: converted ${changed} page(s)`);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/build-result-first.mjs")) main();
