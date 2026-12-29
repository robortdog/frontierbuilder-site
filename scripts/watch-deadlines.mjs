#!/usr/bin/env node
// Daily vendor deadline watcher. Fetches every source_url in data/deadlines.json plus the vendor
// deprecation/retirement pages in scripts/deadline-watch-sources.json, and compares each page with
// the previous run (sha256 of the visible text + the full dates it mentions).
//
//   node scripts/watch-deadlines.mjs --state=DIR [--report=FILE] [--today=YYYY-MM-DD]
//
// DIR/state.json is read (if present) and rewritten. If something worth a human look changed, the
// Markdown report is written to FILE (default DIR/report.md) and "changes=N" goes to $GITHUB_OUTPUT;
// the workflow (.github/workflows/deadline-watch.yml) opens an issue from it. Reported:
//   - a deadlines.json entry whose date was on its source page last run and is gone now
//   - dates after today that a page did not mention last run (with a short text snippet)
//   - a page that fetched fine last run and fails now
// Pages whose text changed without any of the above are listed only when an issue is opened anyway.
// The first run for a page only records a baseline. This script never edits data/deadlines.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const USER_AGENT = 'frontierbuilder-deadline-watch/1.0 (+https://frontierbuilder.ai/deadlines/)';
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: '...' };

// Visible text of an HTML page: drops scripts, styles, SVG, <head>, comments and tags, decodes entities,
// collapses whitespace. <noscript> is kept: Google AI Studio serves its docs only there.
// Good enough to hash and to find dates; not a full HTML parser.
export function htmlToText(html) {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/td|\/th)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[  -​ ]/g, ' ')
    .replace(/[ \t\f\v\r]+/g, ' ')
    .replace(/ *\n[\s]*/g, '\n')
    .trim();
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

const realDay = (y, m, d) => {
  const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
    new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s ? s : null;
};
const monthNo = (name) => MONTHS.findIndex((m) => m.startsWith(name.toLowerCase().replace('.', '').slice(0, 3))) + 1;

// Full dates (day, month and year) mentioned in the text, as { date: 'YYYY-MM-DD', index }.
// Formats: 2027-02-24, February 24, 2027, Feb 24 2027, 24 February 2027, 24 Feb. 2027.
// A month without a day does not count (same rule as data/deadlines.json).
export function extractDates(text) {
  const out = [];
  const add = (date, index) => { if (date) out.push({ date, index }); };
  const res = [
    [/\b(20\d{2})-(\d{2})-(\d{2})\b/g, (m) => realDay(m[1], +m[2], +m[3])],
    [new RegExp(`\\b${MONTH_RE} (\\d{1,2})(?:st|nd|rd|th)?,? (20\\d{2})\\b`, 'gi'), (m) => realDay(m[3], monthNo(m[1]), +m[2])],
    [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ${MONTH_RE},? (20\\d{2})\\b`, 'gi'), (m) => realDay(m[3], monthNo(m[2]), +m[1])],
  ];
  for (const [re, fn] of res) for (const m of text.matchAll(re)) add(fn(m), m.index);
  return out.sort((a, b) => a.index - b.index);
}

export const uniqueDates = (found) => [...new Set(found.map((f) => f.date))].sort();

// Text around the first mention of a date, made safe for an issue body: page text is untrusted,
// so no Markdown/HTML, links, mentions or code fences survive.
export function snippet(text, index, width = 110) {
  const s = text.slice(Math.max(0, index - width), index + width).replace(/\s+/g, ' ').trim();
  return safe(s);
}
export function safe(s) {
  return String(s)
    .replace(/[`<>*_|#!\[\]()~\\]/g, ' ')
    .replace(/@/g, '@​')
    .replace(/:\/\//g, ':/​/')
    .replace(/\s+/g, ' ')
    .trim();
}

const stripHash = (u) => { const x = new URL(u); x.hash = ''; return x.toString(); };

// Pages to fetch: one per URL (fragment dropped), with the deadlines.json entries that cite it.
export function buildSources(deadlines, extra) {
  const map = new Map();
  const get = (url, name) => {
    const key = stripHash(url);
    if (!map.has(key)) map.set(key, { url: key, name, entries: [] });
    return map.get(key);
  };
  for (const s of extra.sources || []) get(s.url, s.name);
  for (const e of deadlines.entries || []) {
    get(e.source_url, `${e.vendor}: ${new URL(e.source_url).hostname}`).entries.push({ id: e.id, date: e.date, tool: e.tool });
  }
  return [...map.values()];
}

// Compare one page's fetch result with its previous state. Pure; used by the tests.
//   result: { ok: true, text } | { ok: false, error }
export function compareSource(source, prev, result, today, now = new Date().toISOString()) {
  const findings = { url: source.url, name: source.name, missingEntryDates: [], newDates: [], newError: null, textChanged: false, baseline: false };
  if (!result.ok) {
    if (prev && prev.status === 'ok') findings.newError = result.error;
    const state = prev ? { ...prev, status: 'error', error: result.error, fetched: now } : { name: source.name, status: 'error', error: result.error, fetched: now, hash: null, dates: [] };
    return { state, findings };
  }
  const found = extractDates(result.text);
  const dates = uniqueDates(found);
  const hash = sha256(result.text);
  const state = { name: source.name, status: 'ok', error: null, fetched: now, lastOk: now, hash, dates };
  if (!prev || !prev.hash) { findings.baseline = true; return { state, findings }; }
  findings.textChanged = prev.hash !== hash;
  const before = new Set(prev.dates || []);
  const nowSet = new Set(dates);
  for (const e of source.entries) {
    if (before.has(e.date) && !nowSet.has(e.date)) findings.missingEntryDates.push(e);
  }
  for (const d of dates) {
    if (d > today && !before.has(d)) {
      const at = found.find((f) => f.date === d);
      findings.newDates.push({ date: d, snippet: snippet(result.text, at.index) });
    }
  }
  return { state, findings };
}

export const isReportable = (f) => f.missingEntryDates.length > 0 || f.newDates.length > 0 || !!f.newError;

export function buildReport(all, today, repo = process.env.GITHUB_REPOSITORY || 'robortdog/frontierbuilder-site') {
  const hits = all.filter(isReportable);
  if (!hits.length) return '';
  const quiet = all.filter((f) => !isReportable(f) && f.textChanged);
  const lines = [
    `Daily deadline watch, ${today}. Vendor pages changed in ways that may affect [data/deadlines.json](https://github.com/${repo}/blob/main/data/deadlines.json).`,
    '',
    'Nothing was edited. Check each source link and update the entry (date, summary, `checked_on`) by hand in a PR; a date counts only if the vendor page states it.',
    '',
  ];
  for (const f of hits) {
    lines.push(`### ${safe(f.name)}`, '', `Source: ${f.url}`, '');
    for (const e of f.missingEntryDates) {
      lines.push(`- **Entry date no longer on the page:** \`${e.id}\` (${safe(e.tool)}) has date ${e.date}; the page mentioned it last run and does not now. The date may have moved.`);
    }
    for (const d of f.newDates) lines.push(`- **New date ${d.date}:** "${d.snippet}"`);
    if (f.newError) lines.push(`- **Fetch now fails:** ${safe(f.newError)}`);
    lines.push('');
  }
  if (quiet.length) {
    lines.push('<details><summary>Other pages whose text changed (no new or removed dates)</summary>', '');
    for (const f of quiet) lines.push(`- ${safe(f.name)}: ${f.url}`);
    lines.push('', '</details>', '');
  }
  lines.push('Snippets are page text with links and formatting removed. Generated by `scripts/watch-deadlines.mjs`.');
  return lines.join('\n');
}

export async function fetchText(url, { timeoutMs = 30000, fetchImpl = fetch } = {}) {
  try {
    const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const text = htmlToText(await res.text());
    if (text.length < 200) return { ok: false, error: `page text too short (${text.length} chars)` };
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: String(err && err.name === 'TimeoutError' ? 'timeout' : err.message || err).slice(0, 200) };
  }
}

async function main() {
  const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
  const dir = arg('state');
  if (!dir) { console.error('usage: watch-deadlines.mjs --state=DIR [--report=FILE] [--today=YYYY-MM-DD]'); process.exit(2); }
  const reportPath = arg('report') || join(dir, 'report.md');
  const today = arg('today') || new Date().toISOString().slice(0, 10);
  const deadlines = JSON.parse(readFileSync('data/deadlines.json', 'utf8').replace(/^﻿/, ''));
  const extra = JSON.parse(readFileSync('scripts/deadline-watch-sources.json', 'utf8'));
  const sources = buildSources(deadlines, extra);
  mkdirSync(dir, { recursive: true });
  const statePath = join(dir, 'state.json');
  const prev = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { sources: {} };

  const results = new Array(sources.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < sources.length) { const i = next++; results[i] = await fetchText(sources[i].url); }
  }));

  const nextState = { version: 1, updated: new Date().toISOString(), sources: {} };
  const findings = [];
  sources.forEach((s, i) => {
    const { state, findings: f } = compareSource(s, prev.sources[s.url], results[i], today);
    nextState.sources[s.url] = state;
    findings.push(f);
    const tag = !results[i].ok ? `ERROR ${results[i].error}` : f.baseline ? 'baseline' : f.textChanged ? 'changed' : 'same';
    console.log(`${tag.padEnd(10)} ${state.dates.length} dates  ${s.url}`);
  });
  writeFileSync(statePath, JSON.stringify(nextState, null, 2) + '\n');
  const report = buildReport(findings, today);
  const n = findings.filter(isReportable).length;
  if (report) writeFileSync(reportPath, report + '\n');
  console.log(`${sources.length} pages, ${results.filter((r) => !r.ok).length} fetch errors, ${n} pages to report`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changes=${n}\nreport=${reportPath}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
