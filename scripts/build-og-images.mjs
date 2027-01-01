#!/usr/bin/env node
// Per-page Open Graph images for the test pages: <page>/og.png (1200x630) with the page's key number in plain type,
// from data/og-cards.json, and the page's og:image / twitter:image meta pointed at it (the cover image in the article
// stays as it is). Build time, no dependencies, no external service (scripts/og-image.mjs).
//   node scripts/build-og-images.mjs           render the cards and update the meta tags
//   node scripts/build-og-images.mjs --check   fail if a card image is missing or a page's meta does not point at it
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { renderCard, pngSize, W, H } from "./og-image.mjs";

export const SITE = "https://frontierbuilder.ai";
export const CARDS = "data/og-cards.json";
export const OG_FILE = "og.png";

const escAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Card fields -> what the image shows. */
export const cardFor = (c) => ({ kicker: `${c.kicker} · ${c.date}`, number: c.number, label: c.label, footer: "frontierbuilder.ai · facts only, no scores" });
/** Short content hash for the image URL, so social caches pick up a changed card. */
export const version = (c) => createHash("sha256").update(JSON.stringify([c.kicker, c.date, c.number, c.label])).digest("hex").slice(0, 8);
export const imageUrl = (c) => `${SITE}/${c.page}${OG_FILE}?v=${version(c)}`;
export const altText = (c) => `${c.number} ${c.label} (${c.kicker}, ${c.date})`;

/** Sets og:image (+ width, height, alt) and twitter:image in a page head; inserts the tags that are missing. */
export function setOgMeta(html, { url, alt, width = W, height = H }) {
  // Edits the tags in place and leaves every other byte alone (some pages mix CRLF and LF line endings).
  let h = html;
  const eol = h.includes("\r\n") ? "\r\n" : "\n";
  const set = (re, tag, after) => {
    if (re.test(h)) h = h.replace(re, () => tag);
    else if (after.test(h)) h = h.replace(after, (m) => `${m}${eol}  ${tag}`);
    else throw new Error(`cannot place ${tag}`);
  };
  set(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escAttr(url)}">`, /<meta property="og:url" content="[^"]*">/);
  set(/<meta property="og:image:width" content="[^"]*">/, `<meta property="og:image:width" content="${width}">`, /<meta property="og:image" content="[^"]*">/);
  set(/<meta property="og:image:height" content="[^"]*">/, `<meta property="og:image:height" content="${height}">`, /<meta property="og:image:width" content="[^"]*">/);
  set(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${escAttr(alt)}">`, /<meta property="og:image:height" content="[^"]*">/);
  set(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${escAttr(url)}">`, /<meta name="twitter:card" content="[^"]*">/);
  return h;
}

export function validateCards(doc) {
  const seen = new Set();
  for (const c of doc.cards ?? []) {
    for (const k of ["page", "kicker", "date", "number", "label"]) if (typeof c[k] !== "string" || !c[k].trim()) throw new Error(`${CARDS}: ${c.page ?? "?"} needs ${k}`);
    if (!/^[a-z0-9-]+\/[a-z0-9-]+\/$/.test(c.page)) throw new Error(`${CARDS}: bad page ${c.page}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) throw new Error(`${CARDS}: bad date ${c.date}`);
    if (c.number.length > 24) throw new Error(`${CARDS}: ${c.page} number too long`);
    if (c.label.length > 150) throw new Error(`${CARDS}: ${c.page} label longer than 150 characters`);
    if (/\b(score|rating|dangerous|unsafe)\b/i.test(c.label)) throw new Error(`${CARDS}: ${c.page} label uses judgement words`);
    if (seen.has(c.page)) throw new Error(`${CARDS}: duplicate ${c.page}`);
    seen.add(c.page);
  }
  return doc.cards;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const check = process.argv.includes("--check");
  const cards = validateCards(JSON.parse(readFileSync(join(root, CARDS), "utf8")));
  const problems = [];
  for (const c of cards) {
    const page = join(root, c.page, "index.html");
    if (!existsSync(page)) { problems.push(`${c.page}: no index.html`); continue; }
    const png = join(root, c.page, OG_FILE);
    const cur = readFileSync(page, "utf8");
    const next = setOgMeta(cur, { url: imageUrl(c), alt: altText(c) });
    if (check) {
      const size = existsSync(png) ? pngSize(readFileSync(png)) : null;
      if (!size || size[0] !== W || size[1] !== H) problems.push(`${c.page}${OG_FILE}: missing or not ${W}x${H}`);
      if (cur !== next) problems.push(`${c.page}index.html: og:image meta does not point at ${OG_FILE}?v=${version(c)}`);
    } else {
      writeFileSync(png, renderCard(cardFor(c)));
      if (cur !== next) writeFileSync(page, next);
    }
  }
  if (problems.length) { console.error(`${problems.join("\n")}\nrun node scripts/build-og-images.mjs`); process.exit(1); }
  console.log(`og images: ${cards.length} cards ${check ? "up to date" : "written"}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
