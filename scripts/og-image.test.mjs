// node --test scripts/og-image.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { renderCard, pngSize, measure, wrap, missingGlyphs, W, H } from "./og-image.mjs";
import { setOgMeta, validateCards, cardFor, imageUrl, altText, CARDS, OG_FILE } from "./build-og-images.mjs";
import { stateCard } from "./build-state.mjs";

const card = { kicker: "Field Test #011 · 2027-01-01", number: "0 of 15", label: "checkout traps", footer: "frontierbuilder.ai" };

test("renderCard: a valid 1200x630 RGB PNG whose pixels are the dark background plus text", () => {
  const png = renderCard(card);
  assert.deepEqual(pngSize(png), [W, H]);
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  const idat = png.indexOf("IDAT");
  const len = png.readUInt32BE(idat - 4);
  const raw = inflateSync(png.subarray(idat + 4, idat + 4 + len));
  assert.equal(raw.length, (W * 3 + 1) * H);
  assert.deepEqual([...raw.subarray(1, 4)], [0x07, 0x09, 0x0e]);
  let lit = 0;
  for (let i = 0; i < raw.length; i += 3) if (raw[i] > 0x60) lit++;
  assert.ok(lit > 5000, "text was drawn");
});

test("font: every character on every card has a glyph; wrap keeps lines inside the card", () => {
  const doc = JSON.parse(readFileSync(CARDS, "utf8"));
  const st = JSON.parse(readFileSync("data/state.json", "utf8"));
  for (const c of [...doc.cards.map(cardFor), stateCard(st)]) {
    for (const t of [c.kicker, c.number, c.label, c.footer]) assert.deepEqual(missingGlyphs(t), [], t);
    for (const line of wrap(c.label, 28, W - 144, 3, 0.6)) assert.ok(measure(line, 28, 0.6) <= W - 144, line);
    assert.ok(wrap(c.label, 28, W - 144, 3, 0.6).length <= 3);
  }
  assert.equal(measure("", 10), 0);
  assert.ok(measure("MW", 10) > measure("IL", 10));
});

test("setOgMeta: points og:image and twitter:image at the card, sets 1200x630 and alt, keeps other bytes", () => {
  const head = '<head>\r\n  <meta property="og:url" content="u">\r\n  <meta property="og:image" content="old.png">\n  <meta name="twitter:card" content="summary_large_image">\r\n</head>';
  const out = setOgMeta(head, { url: "https://frontierbuilder.ai/x/og.png?v=1", alt: 'a "b"' });
  assert.match(out, /<meta property="og:image" content="https:\/\/frontierbuilder\.ai\/x\/og\.png\?v=1">/);
  assert.match(out, /og:image:width" content="1200"/);
  assert.match(out, /og:image:height" content="630"/);
  assert.match(out, /og:image:alt" content="a &quot;b&quot;"/);
  assert.match(out, /<meta name="twitter:image" content="https:\/\/frontierbuilder\.ai\/x\/og\.png\?v=1">/);
  assert.ok(out.includes('content="old.png">') === false && out.includes('content="u">\r\n'));
  assert.equal(setOgMeta(out, { url: "https://frontierbuilder.ai/x/og.png?v=1", alt: 'a "b"' }), out);
});

test("cards: validated; neutral words; image URL carries a content version", () => {
  const doc = JSON.parse(readFileSync(CARDS, "utf8"));
  const cards = validateCards(doc);
  assert.ok(cards.length >= 20);
  assert.throws(() => validateCards({ cards: [{ ...cards[0], label: "a dangerous server" }] }), /judgement/);
  assert.match(imageUrl(cards[0]), /^https:\/\/frontierbuilder\.ai\/[a-z0-9-]+\/[a-z0-9-]+\/og\.png\?v=[0-9a-f]{8}$/);
  assert.ok(altText(cards[0]).startsWith(cards[0].number));
});

test("committed: every card page points at its og.png and the image exists at 1200x630; /state/ too", () => {
  for (const c of validateCards(JSON.parse(readFileSync(CARDS, "utf8")))) {
    const html = readFileSync(`${c.page}index.html`, "utf8");
    assert.ok(html.includes(`<meta property="og:image" content="${imageUrl(c)}">`), c.page);
    assert.ok(html.includes(`<meta name="twitter:image" content="${imageUrl(c)}">`), c.page);
    assert.ok(existsSync(`${c.page}${OG_FILE}`));
    assert.deepEqual(pngSize(readFileSync(`${c.page}${OG_FILE}`)), [W, H]);
  }
  assert.match(readFileSync("state/index.html", "utf8"), /<meta property="og:image" content="https:\/\/frontierbuilder\.ai\/state\/og\.png\?v=\d{4}-\d{2}-\d{2}">/);
  assert.deepEqual(pngSize(readFileSync("state/og.png")), [W, H]);
});
