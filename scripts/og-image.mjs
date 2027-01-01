// Open Graph card renderer: a 1200x630 PNG with the page's key number in plain type, in the site's dark style.
// Build time, no dependencies, no external service: a small single-stroke font (digits, A-Z, a few signs) drawn
// with anti-aliased round-capped strokes, encoded with node:zlib. Text is set in capitals.
import { deflateSync } from "node:zlib";

export const W = 1200, H = 630;
const COLORS = { bg: "#07090E", card: "#0F1420", text: "#E8EDF5", muted: "#8D97AB", accent: "#22D3EE", line: "#1E2638" };

// --- font: glyphs on a cap height of 10 units, y grows downwards; [advance width, ...polylines] ---
const arc = (cx, cy, rx, ry, a0, a1, n = 28) => {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return pts;
};
const G = {
  "0": [6, arc(3, 5, 3, 5, 0, 360)],
  "1": [4, [[0.5, 2], [2.8, 0], [2.8, 10]]],
  "2": [6, [...arc(3, 3, 3, 3, 170, 375), [0, 10], [6, 10]]],
  "3": [6, arc(3, 2.6, 2.7, 2.6, 205, 450), arc(3, 7.5, 3, 2.5, 270, 520)],
  "4": [6.5, [[4.6, 10], [4.6, 0], [0, 7], [6.5, 7]]],
  "5": [6, [[5.6, 0], [0.9, 0], [0.5, 4.8], ...arc(3, 6.9, 3, 3.1, 222, 515)]],
  "6": [6, arc(3, 7, 3, 3, 0, 360), arc(6.2, 7, 6.2, 7, 180, 252)],
  "7": [6, [[0, 0], [6, 0], [2, 10]]],
  "8": [6, arc(3, 2.5, 2.6, 2.5, 0, 360), arc(3, 7.4, 3, 2.6, 0, 360)],
  "9": [6, arc(3, 3, 3, 3, 0, 360), arc(-0.2, 3, 6.2, 7, 0, 72)],
  A: [7, [[0, 10], [3.5, 0], [7, 10]], [[1.3, 6.6], [5.7, 6.6]]],
  B: [6.3, [[0, 5], [3.4, 5], ...arc(3.4, 2.5, 2.5, 2.5, 90, -90), [0, 0], [0, 10], [3.6, 10], ...arc(3.6, 7.5, 2.7, 2.5, 90, -90)]],
  C: [7, arc(4, 5, 4, 5, 38, 322)],
  D: [6.6, [[0, 0], [0, 10], [2.2, 10], ...arc(2.2, 5, 4.4, 5, 90, -90), [0, 0]]],
  E: [5.8, [[5.8, 0], [0, 0], [0, 10], [5.8, 10]], [[0, 5], [4.8, 5]]],
  F: [5.6, [[5.6, 0], [0, 0], [0, 10]], [[0, 5], [4.6, 5]]],
  G: [7.8, [...arc(4, 5, 4, 5, 322, 90), ...arc(4, 5, 4, 5, 90, 12), [7.9, 5.4], [4.6, 5.4]]],
  H: [6.5, [[0, 0], [0, 10]], [[6.5, 0], [6.5, 10]], [[0, 5], [6.5, 5]]],
  I: [0, [[0, 0], [0, 10]]],
  J: [4.6, [[4.6, 0], [4.6, 7.6], ...arc(2.3, 7.6, 2.3, 2.4, 0, 180)]],
  K: [6.2, [[0, 0], [0, 10]], [[6, 0], [0, 6.4]], [[2.1, 4.2], [6.2, 10]]],
  L: [5.4, [[0, 0], [0, 10], [5.4, 10]]],
  M: [8, [[0, 10], [0, 0], [4, 8.6], [8, 0], [8, 10]]],
  N: [6.6, [[0, 10], [0, 0], [6.6, 10], [6.6, 0]]],
  O: [8, arc(4, 5, 4, 5, 0, 360)],
  P: [6.2, [[0, 10], [0, 0], [3.5, 0], ...arc(3.5, 2.75, 2.7, 2.75, -90, 90), [0, 5.5]]],
  Q: [8, arc(4, 5, 4, 5, 0, 360), [[5.2, 7.4], [8.2, 10.6]]],
  R: [6.2, [[0, 10], [0, 0], [3.5, 0], ...arc(3.5, 2.75, 2.7, 2.75, -90, 90), [0, 5.5]], [[3.2, 5.5], [6.2, 10]]],
  S: [6, arc(3, 2.6, 3, 2.6, 335, 90), arc(3, 7.4, 3, 2.6, 270, 515)],
  T: [7, [[0, 0], [7, 0]], [[3.5, 0], [3.5, 10]]],
  U: [6.5, [[0, 0], [0, 6.8], ...arc(3.25, 6.8, 3.25, 3.2, 180, 0), [6.5, 0]]],
  V: [7, [[0, 0], [3.5, 10], [7, 0]]],
  W: [10, [[0, 0], [2.5, 10], [5, 1.6], [7.5, 10], [10, 0]]],
  X: [6.6, [[0, 0], [6.6, 10]], [[6.6, 0], [0, 10]]],
  Y: [7, [[0, 0], [3.5, 5.2], [7, 0]], [[3.5, 5.2], [3.5, 10]]],
  Z: [6.5, [[0, 0], [6.5, 0], [0, 10], [6.5, 10]]],
  "%": [7.5, arc(1.6, 1.9, 1.6, 1.9, 0, 360, 20), arc(5.9, 8.1, 1.6, 1.9, 0, 360, 20), [[6.6, 0], [0.9, 10]]],
  ",": [1.2, [[1.1, 9.4], [0.2, 11.8]]],
  ".": [0.6, [[0.3, 9.7], [0.3, 9.75]]],
  ":": [0.6, [[0.3, 3.6], [0.3, 3.65]], [[0.3, 9.7], [0.3, 9.75]]],
  ";": [1.2, [[1, 3.6], [1, 3.65]], [[1.1, 9.4], [0.2, 11.8]]],
  "-": [4, [[0.3, 6], [3.7, 6]]],
  "+": [5.6, [[0.2, 6], [5.4, 6]], [[2.8, 3.4], [2.8, 8.6]]],
  "/": [4.6, [[0, 10.6], [4.6, -0.6]]],
  "(": [2.6, arc(4, 5, 3.6, 6.2, 112, 248)],
  ")": [2.6, arc(-1.4, 5, 3.6, 6.2, -68, 68)],
  "#": [7, [[2.4, 0.5], [1.4, 9.5]], [[5.6, 0.5], [4.6, 9.5]], [[0.4, 3.4], [7, 3.4]], [[0, 6.6], [6.6, 6.6]]],
  "'": [0.4, [[0.2, 0], [0.2, 2.6]]],
  '"': [1.6, [[0.2, 0], [0.2, 2.6]], [[1.4, 0], [1.4, 2.6]]],
  "~": [5, [...arc(1.25, 6.3, 1.25, 1, 180, 360, 10), ...arc(3.75, 6.3, 1.25, 1, 180, 0, 10)]],
  "$": [6, arc(3, 3.3, 2.8, 1.9, 335, 90), arc(3, 7.1, 2.8, 1.9, 270, 515), [[3, -0.6], [3, 10.6]]],
  "·": [0.6, [[0.3, 5.4], [0.3, 5.45]]],
  "=": [5.4, [[0.2, 4.6], [5.2, 4.6]], [[0.2, 7.4], [5.2, 7.4]]],
  "?": [5.4, [...arc(2.7, 2.6, 2.7, 2.6, 190, 420), [2.7, 6.6]], [[2.7, 9.7], [2.7, 9.75]]],
  " ": [3.6],
};
const GAP = 2.4; // space between glyphs, in font units
const glyph = (c) => G[c] ?? G[c.toUpperCase()] ?? G["?"];
const norm = (t) => String(t).replace(/&/g, "and").replace(/[‒-―−]/g, "-").replace(/[‘’]/g, "'").replace(/…/g, "...").toUpperCase();

/** Characters of `text` the font has no glyph for (they would render as "?"). */
export const missingGlyphs = (text) => [...new Set([...norm(text)].filter((c) => !(c in G)))];

/** Width in px of `text` at cap height `size`. */
export function measure(text, size, tracking = 0) {
  let w = 0;
  const chars = [...norm(text)];
  chars.forEach((c, i) => { w += glyph(c)[0] + (i < chars.length - 1 ? GAP + tracking : 0); });
  return (w * size) / 10;
}

/** Greedy word wrap to `maxW` px; at most `maxLines` lines (the last one ends with "..." if cut). */
export function wrap(text, size, maxW, maxLines = 3, tracking = 0) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (measure(next, size, tracking) <= maxW || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && measure(`${last}...`, size, tracking) > maxW) last = last.replace(/\s*\S+$/, "");
    kept[maxLines - 1] = `${last}...`;
    return kept;
  }
  return lines;
}

// --- raster ---
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export class Canvas {
  constructor(w = W, h = H, bg = COLORS.bg) {
    this.w = w; this.h = h;
    this.px = new Uint8Array(w * h * 3);
    const [r, g, b] = rgb(bg);
    for (let i = 0; i < w * h; i++) { this.px[i * 3] = r; this.px[i * 3 + 1] = g; this.px[i * 3 + 2] = b; }
  }
  /** Composite a coverage mask (Float32Array, 0..1) in one colour. */
  blend(cov, color) {
    const [r, g, b] = rgb(color);
    for (let i = 0; i < cov.length; i++) {
      const a = cov[i];
      if (a <= 0) continue;
      const j = i * 3;
      this.px[j] += Math.round((r - this.px[j]) * a);
      this.px[j + 1] += Math.round((g - this.px[j + 1]) * a);
      this.px[j + 2] += Math.round((b - this.px[j + 2]) * a);
    }
  }
  mask() { return new Float32Array(this.w * this.h); }
  /** Round-capped segment of half-width r into a coverage mask (max). */
  seg(cov, x0, y0, x1, y1, r) {
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r - 1)), maxX = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + r + 1));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r - 1)), maxY = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + r + 1));
    const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1e-9;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
        const d = Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
        const a = Math.max(0, Math.min(1, r + 0.5 - d));
        const i = y * this.w + x;
        if (a > cov[i]) cov[i] = a;
      }
    }
  }
  rect(x, y, w, h, color, radius = 0) {
    const cov = this.mask();
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(this.h, Math.ceil(y + h)); yy++) {
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(this.w, Math.ceil(x + w)); xx++) {
        const cx = Math.max(x + radius, Math.min(xx + 0.5, x + w - radius)), cy = Math.max(y + radius, Math.min(yy + 0.5, y + h - radius));
        const d = Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy);
        cov[yy * this.w + xx] = Math.max(0, Math.min(1, radius + 0.5 - d + (radius ? 0 : 0.5)));
      }
    }
    this.blend(cov, color);
  }
  /** Text in capitals with its cap top at y. `weight` is the stroke width in px. Returns the advance in px. */
  text(str, x, y, size, color, { weight = size / 9, tracking = 0 } = {}) {
    const cov = this.mask();
    const k = size / 10, r = weight / 2;
    let cx = x;
    for (const c of norm(str)) {
      const [adv, ...lines] = glyph(c);
      for (const line of lines) {
        for (let i = 0; i < line.length; i++) {
          const [ax, ay] = line[i], [bx, by] = line[Math.min(i + 1, line.length - 1)];
          this.seg(cov, cx + ax * k, y + ay * k, cx + bx * k, y + by * k, r);
          if (line.length === 1) break;
        }
      }
      cx += (adv + GAP + tracking) * k;
    }
    this.blend(cov, color);
    return cx - x;
  }
  png() { return encodePng(this.w, this.h, this.px); }
}

// --- PNG (RGB, 8-bit, no filter) ---
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
export function encodePng(w, h, px) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(px.buffer, px.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
/** [width, height] from a PNG's IHDR, or null. */
export function pngSize(buf) {
  if (!buf || buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

/**
 * The card: logo and "FRONTIER BUILDER", a kicker line (page kind), the key number large, a label under it, and a
 * footer line. card: { kicker, number, label, footer }.
 */
export function renderCard({ kicker, number, label, footer }) {
  const c = new Canvas();
  const M = 72;
  // logo mark (the favicon: rounded square, F stroke, dot)
  c.rect(M, 56, 44, 44, COLORS.card, 10);
  const k = 44 / 32, lx = M, ly = 56, cov = c.mask();
  for (const [a, b] of [[[9, 23], [9, 9]], [[9, 9], [21, 9]], [[9, 16], [18, 16]]]) c.seg(cov, lx + a[0] * k, ly + a[1] * k, lx + b[0] * k, ly + b[1] * k, 1.5 * k);
  c.seg(cov, lx + 23.5 * k, ly + 22.5 * k, lx + 23.5 * k, ly + 22.5 * k, 2.5 * k);
  c.blend(cov, COLORS.accent);
  c.text("Frontier Builder", M + 62, 68, 20, COLORS.text, { weight: 2.6, tracking: 1.2 });
  // kicker
  c.text(kicker, M, 148, 22, COLORS.accent, { weight: 2.8, tracking: 1.6 });
  // key number: as large as fits, in the accent colour (as on the field-test covers)
  let size = 132;
  while (size > 56 && measure(number, size) > W - 2 * M) size -= 4;
  c.text(number, M, 200, size, COLORS.accent, { weight: Math.max(8, size / 8) });
  // label under the number
  const top = 200 + size + 40;
  const lines = wrap(label, 28, W - 2 * M, 3, 0.6);
  lines.forEach((l, i) => c.text(l, M, top + i * 44, 28, COLORS.text, { weight: 3.2, tracking: 0.6 }));
  // footer
  c.rect(M, H - 86, W - 2 * M, 1, COLORS.line);
  let fs = 17;
  while (fs > 11 && measure(footer, fs, 1) > W - 2 * M) fs -= 1;
  c.text(footer, M, H - 62, fs, COLORS.muted, { weight: 2.2, tracking: 1 });
  return c.png();
}
