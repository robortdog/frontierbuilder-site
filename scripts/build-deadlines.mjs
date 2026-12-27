#!/usr/bin/env node
// Validate data/deadlines.json and regenerate the static page deadlines/index.html from it.
//   node scripts/build-deadlines.mjs          validate + write deadlines/index.html and the
//                                             "Upcoming deadlines" block (next 5) in index.html
//   node scripts/build-deadlines.mjs --check  validate + fail if either output is out of date
// Exit code 0 = ok, 1 = problems (listed on stderr).
// Option:
//   --as-of=YYYY-MM-DD  count "in N days" / "next 30 days" from this day instead of data.updated
//                       (the daily refresh passes today). --check reuses the day the page was built for.
//
// Data rules: only dated, announced changes to AI agent tools, MCP servers, model APIs and agent
// platforms (shutdowns, deprecations, auth/key changes, pricing changes, API/endpoint and model
// retirements). Every entry needs an official source URL that states the date, the date exactly as
// the vendor states it, the evidence type and the day the source was checked. No inferred dates.
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = 'data/deadlines.json';
const OUT = 'deadlines/index.html';
const HOME = 'index.html';
const HOME_COUNT = 5;
const CHECK = process.argv.includes('--check');
const AS_OF_ARG = (process.argv.find((a) => a.startsWith('--as-of=')) || '').slice('--as-of='.length);

const CHANGE_TYPES = {
  'model-retirement': 'Model retirement',
  'api-retirement': 'API retirement',
  'shutdown': 'Shutdown',
  'deprecation': 'Deprecation',
  'auth-change': 'Auth / key change',
  'pricing-change': 'Pricing change',
};
const EVIDENCE = new Set(['docs', 'changelog', 'official-blog']);
const FIELDS = ['id', 'tool', 'vendor', 'change_type', 'date', 'summary', 'agent_impact', 'source_url',
  'evidence', 'checked_on'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTPS = /^https:\/\/\S+$/;
const errors = [];

const doc = JSON.parse(readFileSync(DATA, 'utf8').replace(/^﻿/, ''));
if (!doc || !Array.isArray(doc.entries)) errors.push('top level must be an object with an "entries" array');
for (const k of ['description', 'updated', 'fields', 'entries']) if (!(k in (doc || {}))) errors.push(`missing top-level "${k}"`);
if (doc.updated && !DAY.test(doc.updated)) errors.push('"updated" must be YYYY-MM-DD');

const realDay = (s) => DAY.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const ids = new Set();
(doc.entries || []).forEach((e, i) => {
  const at = `entries[${i}]${e && e.id ? ` (${e.id})` : ''}`;
  const keys = Object.keys(e || {});
  for (const f of FIELDS) if (!keys.includes(f)) errors.push(`${at}: missing "${f}"`);
  for (const k of keys) if (!FIELDS.includes(k)) errors.push(`${at}: unknown field "${k}"`);
  for (const f of FIELDS) if (typeof e[f] !== 'string' || !e[f].trim()) errors.push(`${at}: "${f}" must be a non-empty string`);
  if (!ID.test(e.id || '')) errors.push(`${at}: id must be kebab-case`);
  if (ids.has(e.id)) errors.push(`${at}: duplicate id`);
  ids.add(e.id);
  if (!(e.change_type in CHANGE_TYPES)) errors.push(`${at}: change_type must be one of ${Object.keys(CHANGE_TYPES).join(', ')}`);
  if (!EVIDENCE.has(e.evidence)) errors.push(`${at}: evidence must be one of ${[...EVIDENCE].join(', ')}`);
  if (!realDay(e.date || '')) errors.push(`${at}: date must be a real YYYY-MM-DD day`);
  if (!realDay(e.checked_on || '')) errors.push(`${at}: checked_on must be a real YYYY-MM-DD day`);
  if (!HTTPS.test(e.source_url || '')) errors.push(`${at}: source_url must be an https URL`);
  if (/frontierbuilder\.ai/.test(e.source_url || '')) errors.push(`${at}: source_url must be the vendor's own page`);
});
const sorted = [...(doc.entries || [])].sort((a, b) => (a.date + a.vendor + a.tool).localeCompare(b.date + b.vendor + b.tool));
if (JSON.stringify(sorted.map((e) => e.id)) !== JSON.stringify((doc.entries || []).map((e) => e.id))) {
  errors.push('entries must be sorted by date, then vendor, then tool');
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const human = (d) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`;
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
// Day the countdowns are computed from. Default: the day the data was last checked.
let builtAsOf = '';
if (CHECK && !AS_OF_ARG) {
  try { builtAsOf = (readFileSync(OUT, 'utf8').match(/data-as-of="(\d{4}-\d{2}-\d{2})"/) || [])[1] || ''; } catch {}
}
const asOf = AS_OF_ARG || (builtAsOf >= doc.updated ? builtAsOf : '') || doc.updated;
if (!realDay(asOf) || asOf < doc.updated) {
  console.error(`--as-of must be a real YYYY-MM-DD day on or after "updated" (${doc.updated}), got ${JSON.stringify(asOf)}`);
  process.exit(1);
}
const host = (u) => new URL(u).hostname.replace(/^www\./, '');

function item(e) {
  const d = daysBetween(asOf, e.date);
  const soon = d >= 0 && d <= 30;
  const when = d < 0 ? `${-d} days ago` : d === 0 ? 'today' : `in ${d} days`;
  return `        <li class="radar-item dl-item${soon ? ' dl-soon' : ''}${d < 0 ? ' dl-past' : ''}" id="${esc(e.id)}" data-date="${esc(e.date)}">
          <div>
            <p class="dl-date"><time datetime="${esc(e.date)}">${esc(human(e.date))}</time> <span class="dl-when">${esc(when)}</span></p>
            <h3>${esc(e.tool)}</h3>
            <div class="radar-meta"><span class="pill cat">${esc(CHANGE_TYPES[e.change_type])}</span><span class="pill">${esc(e.vendor)}</span></div>
          </div>
          <div>
            <p class="label">What changes</p>
            <p class="dl-text">${esc(e.summary)}</p>
          </div>
          <div>
            <p class="label">Impact on agents</p>
            <p class="dl-text">${esc(e.agent_impact)}</p>
            <p class="price">Source: <a href="${esc(e.source_url)}" target="_blank" rel="noopener">${esc(host(e.source_url))}</a> (${esc(e.evidence)}, checked ${esc(e.checked_on)})</p>
          </div>
        </li>`;
}

// Compact card for the homepage "Upcoming deadlines" block; full details stay on /deadlines/.
function homeItem(e) {
  const d = daysBetween(asOf, e.date);
  const soon = d >= 0 && d <= 30;
  const when = d === 0 ? 'today' : `in ${d} days`;
  return `        <li class="radar-item dl-item${soon ? ' dl-soon' : ''}" data-date="${esc(e.date)}">
          <div>
            <p class="dl-date"><time datetime="${esc(e.date)}">${esc(human(e.date))}</time> <span class="dl-when">${esc(when)}</span></p>
            <h3><a href="/deadlines/#${esc(e.id)}">${esc(e.tool)}</a></h3>
            <div class="radar-meta"><span class="pill cat">${esc(CHANGE_TYPES[e.change_type])}</span><span class="pill">${esc(e.vendor)}</span></div>
          </div>
          <div>
            <p class="label">What changes</p>
            <p class="dl-text">${esc(e.summary)}</p>
          </div>
          <div>
            <p class="label">Impact on agents</p>
            <p class="dl-text">${esc(e.agent_impact)}</p>
            <p class="price">Source: <a href="${esc(e.source_url)}" target="_blank" rel="noopener">${esc(host(e.source_url))}</a></p>
          </div>
        </li>`;
}

const upcoming = sorted.filter((e) => e.date >= asOf);
const soonCount = upcoming.filter((e) => daysBetween(asOf, e.date) <= 30).length;
const in90 = upcoming.filter((e) => daysBetween(asOf, e.date) <= 90).length;
const last = upcoming.length ? upcoming[upcoming.length - 1].date : asOf;
const DESC = `Dated, officially announced changes to AI agent tools, MCP servers and model APIs: shutdowns, model retirements, auth and pricing changes. ${upcoming.length} upcoming deadlines, each with its vendor source.`;

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AI Tool Deadline Calendar · Frontier Builder</title>
  <meta name="description" content="${esc(DESC)}">
  <meta name="theme-color" content="#07090E">
  <link rel="canonical" href="https://frontierbuilder.ai/deadlines/">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" href="/feed.xml" title="Frontier Builder">
  <link rel="alternate" type="application/json" href="/data/deadlines.json" title="AI tool deadlines (JSON)">
  <meta property="og:site_name" content="Frontier Builder">
  <meta property="og:type" content="website">
  <meta property="og:title" content="AI Tool Deadline Calendar · Frontier Builder">
  <meta property="og:description" content="${esc(DESC)}">
  <meta property="og:url" content="https://frontierbuilder.ai/deadlines/">
  <meta property="og:image" content="https://frontierbuilder.ai/og-image.png">
  <meta property="og:image:width" content="1600">
  <meta property="og:image:height" content="900">
  <meta property="og:image:alt" content="Frontier Builder: hands-on AI agent field tests, pain-point radar and micro-tools">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@fbuilder_ai">
  <meta name="twitter:title" content="AI Tool Deadline Calendar · Frontier Builder">
  <meta name="twitter:description" content="${esc(DESC)}">
  <meta name="twitter:image" content="https://frontierbuilder.ai/og-image.png">
  <link rel="stylesheet" href="/styles.css?v=d4f4678c">
  <link rel="stylesheet" href="/deadlines/deadlines.css?v=1">
</head>
<body>
<!--email_off-->
  <header class="topbar">
    <div class="wrap topbar-inner">
      <a class="logo" href="/" aria-label="Frontier Builder home">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0F1420"/><path d="M9 23V9h12M9 16h9" stroke="#22D3EE" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="23.5" cy="22.5" r="2.5" fill="#22D3EE"/></svg>
        <span>Frontier Builder</span>
      </a>
      <nav class="nav nav-sub" aria-label="Sections">
        <a href="/mcp/servers/">Servers</a>
        <a href="/deadlines/">Deadlines</a>
        <a href="/radar/">Radar</a>
        <a href="/deep-tests/">Deep Tests</a>
        <a href="/field-tests/">Field Tests</a>
        <a href="/weekly/">Weekly</a>
        <a href="/tools/">Tools</a>
      </nav>
    </div>
  </header>

  <main>
    <section class="section wrap list-page">
      <div class="section-head">
        <p class="eyebrow">frontierbuilder.ai/deadlines</p>
        <h1>AI Tool Deadline Calendar</h1>
        <p>What will break or change for an AI agent tool in the next 30 or 90 days. Only dated changes the vendor has announced on its own docs, changelog or blog: shutdowns, model retirements, endpoint retirements, auth or key changes and pricing changes. Each entry links the official page and gives the date exactly as the vendor states it. No rumors, no inferred dates.</p>
        <p>Machine-readable: <a href="/data/deadlines.json">/data/deadlines.json</a> (CORS open). Checked ${esc(doc.updated)}; covers dates through ${esc(human(last))}.</p>
        <ul class="tags">
          <li>Upcoming: <b>${upcoming.length}</b></li>
          <li class="warn">Next 30 days: <b class="dl-count-30">${soonCount}</b></li>
          <li>Next 90 days: <b class="dl-count-90">${in90}</b></li>
        </ul>
      </div>
      <p class="radar-status dl-status" role="status">Days are counted from ${esc(asOf)}. Highlighted: within 30 days.</p>
      <ol class="radar-list dl-list" data-as-of="${esc(asOf)}">
${sorted.map(item).join('\n')}
      </ol>
      <p class="dl-note">Missed a deadline, or a date changed? Email <a href="mailto:hi@frontierbuilder.ai">hi@frontierbuilder.ai</a> with the official link. Vendors move dates; always re-check the source before acting.</p>
    </section>
  </main>

  <footer class="footer">
    <div class="wrap footer-inner">
      <div>
        <strong>Frontier Builder</strong>
        <p class="muted small">Independent, hands-on, no sponsored rankings.</p>
      </div>
      <ul class="footer-links">
        <li><a href="/">frontierbuilder.ai</a></li>
        <li><a href="mailto:hi@frontierbuilder.ai">hi@frontierbuilder.ai</a></li>
        <li><a href="/feed.xml">RSS</a></li>
        <li><a href="/llms.txt">/llms.txt</a></li>
        <li><a href="/guides/">Guides</a></li>
        <li><a href="https://x.com/robortdog" target="_blank" rel="noopener">X @robortdog</a></li>
        <li><a href="https://x.com/fbuilder_ai" target="_blank" rel="noopener">X @fbuilder_ai</a></li>
      </ul>
    </div>
  </footer>
<!--/email_off-->
  <script src="/deadlines/deadlines.js?v=1" defer></script>
</body>
</html>
`;

const HOME_START = '      <!-- deadlines:start (generated by scripts/build-deadlines.mjs) -->';
const HOME_END = '      <!-- deadlines:end -->';
const HOME_RE = /      <!-- deadlines:start[^\n]*-->\n[\s\S]*?      <!-- deadlines:end -->/;
const next = upcoming.slice(0, HOME_COUNT);
const homeBlock = [HOME_START,
  next.length
    ? `      <ol class="radar-list dl-list">\n${next.map(homeItem).join('\n')}\n      </ol>`
    : '      <p class="radar-status">No announced deadlines ahead right now.</p>',
  HOME_END].join('\n');
const homeCur = readFileSync(HOME, 'utf8').replace(/\r\n/g, '\n');
if (!HOME_RE.test(homeCur)) {
  console.error(`${HOME}: no deadlines:start / deadlines:end markers`);
  process.exit(1);
}
const home = homeCur.replace(HOME_RE, () => homeBlock);

if (CHECK) {
  let cur = '';
  try { cur = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'); } catch {}
  const stale = [cur !== html && OUT, homeCur !== home && HOME].filter(Boolean);
  if (stale.length) {
    console.error(`${stale.join(' and ')} out of date: run node scripts/build-deadlines.mjs`);
    process.exit(1);
  }
  console.log(`ok: ${sorted.length} entries, ${OUT} and ${HOME} up to date`);
} else {
  writeFileSync(OUT, html);
  if (home !== homeCur) writeFileSync(HOME, home);
  console.log(`ok: ${sorted.length} entries, wrote ${OUT} and the ${HOME} deadlines block (next ${next.length})`);
}
