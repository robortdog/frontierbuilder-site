#!/usr/bin/env node
// Validate data/radar.json before it ships. The site (app.js) and the frontierbuilder MCP
// (mcp.frontierbuilder.ai, which fetches this file live) both break or fall back to a stale
// snapshot if it is invalid, so run this on every change:
//   node scripts/validate-radar.mjs [path]
// Exit code 0 = ok, 1 = problems (listed on stderr).
import { readFileSync } from 'node:fs';

const path = process.argv[2] || 'data/radar.json';
const STATUSES = new Set(['example', 'new', 'tracking', 'tracked', 'building', 'shipped']);
const REQUIRED = ['id', 'date', 'name', 'url', 'source', 'category', 'pricing', 'pain_points', 'tool_idea', 'status'];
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
  for (const k of REQUIRED) if (!(k in r)) errors.push(`${at}: missing "${k}"`);
  for (const k of Object.keys(r)) if (!REQUIRED.includes(k)) errors.push(`${at}: unknown field "${k}"`);
  for (const k of ['id', 'date', 'name', 'url', 'source', 'category', 'pricing', 'tool_idea', 'status']) {
    if (k in r && (typeof r[k] !== 'string' || !r[k].trim())) errors.push(`${at}: "${k}" must be a non-empty string`);
  }
  if (typeof r.id === 'string') {
    if (ids.has(r.id)) errors.push(`${at}: duplicate id`);
    ids.add(r.id);
  }
  if (typeof r.date === 'string' && (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || isNaN(Date.parse(r.date)))) {
    errors.push(`${at}: "date" must be YYYY-MM-DD`);
  }
  if (typeof r.url === 'string' && !/^https:\/\/\S+$/.test(r.url)) errors.push(`${at}: "url" must be an https URL`);
  // Categories become filter chips on the site; keep them kebab-case so they stay consistent.
  if (typeof r.category === 'string' && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.category)) {
    errors.push(`${at}: "category" must be kebab-case (e.g. "coding-agent"), got "${r.category}"`);
  }
  if (typeof r.status === 'string' && !STATUSES.has(r.status)) {
    errors.push(`${at}: "status" must be one of ${[...STATUSES].join(', ')}`);
  }
  if ('pain_points' in r) {
    if (!Array.isArray(r.pain_points) || r.pain_points.length === 0 ||
        r.pain_points.some((p) => typeof p !== 'string' || !p.trim())) {
      errors.push(`${at}: "pain_points" must be a non-empty array of strings`);
    }
  }
});

if (errors.length) {
  console.error(`${path}: ${errors.length} problem(s)`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
const newest = data.map((r) => r.date).sort().pop();
console.log(`${path}: ok, ${data.length} entries, newest ${newest}`);
