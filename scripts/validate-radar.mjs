#!/usr/bin/env node
// Validate data/radar.json before it ships. The site (app.js) and the frontierbuilder MCP
// (mcp.frontierbuilder.ai, which fetches this file live) both break or fall back to a stale
// snapshot if it is invalid, so run this on every change:
//   node scripts/validate-radar.mjs [path]
// Exit code 0 = ok, 1 = problems (listed on stderr).
//
// Two tiers (`tier`, default "confirmed"):
//   confirmed: a reported pitfall of an existing AI tool, backed by a source you can open;
//              `evidence` says what kind of source it is.
//   watch:     a new AI tool with no user reports yet; `claim` is only what the tool says it solves.
// There is no `tool_idea` field: ideas stay out of the radar.
import { readFileSync } from 'node:fs';

const path = process.argv[2] || 'data/radar.json';
const TIERS = new Set(['confirmed', 'watch']);
const STATUSES = new Set(['new', 'tracking', 'tracked', 'building', 'shipped']);
const EVIDENCE = new Set(['issue', 'changelog', 'docs', 'user-report', 'research', 'our-test']);
const FIELDS = {
  confirmed: ['id', 'date', 'tier', 'name', 'url', 'source', 'source_url', 'evidence', 'category',
    'pricing', 'pain_points', 'workaround', 'status'],
  watch: ['id', 'date', 'tier', 'name', 'url', 'source', 'source_url', 'category', 'pricing', 'claim', 'status'],
};
const OPTIONAL = new Set(['tier']);
const HTTPS = /^https:\/\/\S+$/;
const errors = [];

let data;
try {
  data = JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
} catch (e) {
  console.error(`${path}: not valid JSON: ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(data)) {
  console.error(`${path}: top level must be an array`);
  process.exit(1);
}

const ids = new Set();
data.forEach((r, i) => {
  const at = `entry ${i} (${r && r.id ? r.id : 'no id'})`;
  if (!r || typeof r !== 'object' || Array.isArray(r)) { errors.push(`${at}: not an object`); return; }
  const tier = r.tier === undefined ? 'confirmed' : r.tier;
  if (!TIERS.has(tier)) { errors.push(`${at}: "tier" must be "confirmed" or "watch"`); return; }
  const fields = FIELDS[tier];
  for (const k of fields) if (!(k in r) && !OPTIONAL.has(k)) errors.push(`${at}: missing "${k}"`);
  for (const k of Object.keys(r)) if (!fields.includes(k)) errors.push(`${at}: unknown field "${k}" for tier "${tier}"`);
  for (const k of fields) {
    if (k === 'pain_points' || !(k in r)) continue;
    if (typeof r[k] !== 'string' || !r[k].trim()) errors.push(`${at}: "${k}" must be a non-empty string`);
  }
  if (typeof r.id === 'string') {
    if (ids.has(r.id)) errors.push(`${at}: duplicate id`);
    ids.add(r.id);
  }
  if (typeof r.date === 'string' && (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || isNaN(Date.parse(r.date)))) {
    errors.push(`${at}: "date" must be YYYY-MM-DD`);
  }
  for (const k of ['url', 'source_url']) {
    if (typeof r[k] === 'string' && !HTTPS.test(r[k])) errors.push(`${at}: "${k}" must be an https URL`);
  }
  // Product Hunt is fine as the source of a watch entry (what the tool claims), never for a confirmed pitfall.
  if (tier === 'confirmed' && typeof r.source_url === 'string' && /producthunt\.com/i.test(r.source_url)) {
    errors.push(`${at}: "source_url" cannot be a Product Hunt page; link the issue, changelog, docs, report or field test`);
  }
  if (tier === 'confirmed' && typeof r.evidence === 'string' && !EVIDENCE.has(r.evidence)) {
    errors.push(`${at}: "evidence" must be one of ${[...EVIDENCE].join(', ')}`);
  }
  // Categories become filter chips on the site; keep them kebab-case so they stay consistent.
  if (typeof r.category === 'string' && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.category)) {
    errors.push(`${at}: "category" must be kebab-case (e.g. "coding-agent"), got "${r.category}"`);
  }
  if (typeof r.status === 'string' && !STATUSES.has(r.status)) {
    errors.push(`${at}: "status" must be one of ${[...STATUSES].join(', ')}`);
  }
  if (tier === 'watch' && r.status !== 'new') errors.push(`${at}: watch entries use "status": "new"`);
  if (tier === 'confirmed' && 'pain_points' in r) {
    if (!Array.isArray(r.pain_points) || r.pain_points.length === 0 || r.pain_points.length > 3 ||
        r.pain_points.some((p) => typeof p !== 'string' || !p.trim())) {
      errors.push(`${at}: "pain_points" must be an array of 1-3 non-empty strings`);
    }
  }
  if (/[^\x00-\x7F]/.test(JSON.stringify(r))) errors.push(`${at}: use English / ASCII text only`);
});

if (errors.length) {
  console.error(`${path}: ${errors.length} problem(s)`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
const newest = data.map((r) => r.date).sort().pop();
const watchN = data.filter((r) => r.tier === 'watch').length;
console.log(`${path}: ok, ${data.length - watchN} confirmed + ${watchN} watch, newest ${newest}`);
