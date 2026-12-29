// node --test scripts/watch-deadlines.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildReport, buildSources, compareSource, extractDates, fetchText, htmlToText, isReportable, safe, sha256, uniqueDates } from './watch-deadlines.mjs';

const TODAY = '2026-12-29';
const src = { url: 'https://vendor.example/deprecations', name: 'Vendor deprecations', entries: [{ id: 'vendor-model-x', date: '2027-03-01', tool: 'Model X' }] };
const page = (body) => ({ ok: true, text: htmlToText(`<html><head><title>t</title><script>var d="2030-01-01"</script></head><body>${body}</body></html>`) });

test('htmlToText drops scripts, styles, head and tags, keeps noscript, decodes entities', () => {
  const t = htmlToText('<head><meta content="2031-01-01"></head><style>a{}</style><p>Shutdown&nbsp;on <b>March&#32;1, 2027</b> &amp; more</p><noscript><pre>&lt;td&gt;May 7, 2027&lt;/td&gt;</pre></noscript><svg><text>2032-01-01</text></svg>');
  assert.ok(t.includes('Shutdown on March 1, 2027 & more'));
  assert.ok(t.includes('May 7, 2027'));
  assert.ok(!t.includes('2031') && !t.includes('2032') && !t.includes('a{}'));
});

test('extractDates: ISO, Month D, YYYY, Mon D YYYY, D Month YYYY; rejects month-only and impossible days', () => {
  const t = 'a 2027-02-24 b February 24, 2027 c Sept. 3 2027 d 4th Jan 2027 e 12 March 2027 f February 2027 g 2027-02-30 h Feb 30, 2027';
  assert.deepEqual(uniqueDates(extractDates(t)), ['2027-01-04', '2027-02-24', '2027-03-12', '2027-09-03']);
});

test('safe() strips Markdown, HTML, links and mentions from page text', () => {
  const s = safe('Hi @octocat see [x](https://evil.example) `code` <img src=x> **b**');
  assert.ok(!/[`<>\[\]()*]/.test(s));
  assert.ok(!s.includes('@octocat'));
  assert.ok(!s.includes('https://'));
});

test('buildSources merges entry URLs without fragment and keeps the extra list', () => {
  const deadlines = { entries: [
    { id: 'a', vendor: 'OpenAI', tool: 'A', date: '2027-01-01', source_url: 'https://developers.openai.com/api/docs/deprecations#one' },
    { id: 'b', vendor: 'OpenAI', tool: 'B', date: '2027-02-01', source_url: 'https://developers.openai.com/api/docs/deprecations#two' },
  ] };
  const extra = { sources: [{ name: 'OpenAI API deprecations', url: 'https://developers.openai.com/api/docs/deprecations' }, { name: 'MCP', url: 'https://modelcontextprotocol.io/specification/draft/changelog' }] };
  const s = buildSources(deadlines, extra);
  assert.equal(s.length, 2);
  assert.equal(s[0].name, 'OpenAI API deprecations');
  assert.deepEqual(s[0].entries.map((e) => e.id), ['a', 'b']);
});

test('the real config: every deadlines.json source and the six vendor pages are watched', () => {
  const deadlines = JSON.parse(readFileSync('data/deadlines.json', 'utf8').replace(/^﻿/, ''));
  const extra = JSON.parse(readFileSync('scripts/deadline-watch-sources.json', 'utf8'));
  const s = buildSources(deadlines, extra);
  const covered = s.flatMap((x) => x.entries.map((e) => e.id)).sort();
  assert.deepEqual(covered, deadlines.entries.map((e) => e.id).sort());
  for (const host of ['developers.openai.com', 'platform.claude.com', 'ai.google.dev', 'docs.stripe.com', 'github.blog', 'modelcontextprotocol.io']) {
    assert.ok(extra.sources.some((x) => new URL(x.url).hostname === host), host);
  }
});

test('first run records a baseline and reports nothing', () => {
  const { state, findings } = compareSource(src, undefined, page('<p>Model X shuts down March 1, 2027.</p>'), TODAY);
  assert.equal(findings.baseline, true);
  assert.equal(isReportable(findings), false);
  assert.deepEqual(state.dates, ['2027-03-01']);
  assert.equal(state.status, 'ok');
  assert.equal(buildReport([findings], TODAY), '');
});

test('unchanged page: nothing to report', () => {
  const r = page('<p>Model X shuts down March 1, 2027.</p>');
  const first = compareSource(src, undefined, r, TODAY).state;
  const { findings } = compareSource(src, first, r, TODAY);
  assert.equal(findings.textChanged, false);
  assert.equal(isReportable(findings), false);
});

test('moved entry date: old date missing, new date listed with a snippet', () => {
  const first = compareSource(src, undefined, page('<p>Model X shuts down March 1, 2027.</p>'), TODAY).state;
  const { findings } = compareSource(src, first, page('<p>Model X shuts down <b>April 15, 2027</b> (moved).</p>'), TODAY);
  assert.deepEqual(findings.missingEntryDates.map((e) => e.id), ['vendor-model-x']);
  assert.deepEqual(findings.newDates.map((d) => d.date), ['2027-04-15']);
  assert.ok(findings.newDates[0].snippet.includes('Model X shuts down April 15, 2027'));
  const md = buildReport([findings], TODAY, 'owner/repo');
  assert.ok(md.includes('`vendor-model-x`'));
  assert.ok(md.includes('New date 2027-04-15'));
  assert.ok(md.includes('Source: https://vendor.example/deprecations'));
  assert.ok(md.includes('https://github.com/owner/repo/blob/main/data/deadlines.json'));
  assert.ok(md.includes('Nothing was edited'));
});

test('new past dates and text-only changes do not open an issue on their own', () => {
  const first = compareSource(src, undefined, page('<p>Model X shuts down March 1, 2027.</p>'), TODAY).state;
  const { findings } = compareSource(src, first, page('<p>Model X shuts down March 1, 2027. Posted December 20, 2026. Edited.</p>'), TODAY);
  assert.equal(findings.textChanged, true);
  assert.equal(isReportable(findings), false);
  assert.equal(buildReport([findings], TODAY), '');
});

test('text-only changes are listed when another page triggers a report', () => {
  const other = { url: 'https://other.example/', name: 'Other', entries: [] };
  const a0 = compareSource(src, undefined, page('<p>March 1, 2027</p>'), TODAY).state;
  const b0 = compareSource(other, undefined, page('<p>v1</p>'), TODAY).state;
  const a = compareSource(src, a0, page('<p>March 1, 2027 and June 30, 2027</p>'), TODAY).findings;
  const b = compareSource(other, b0, page('<p>v2</p>'), TODAY).findings;
  const md = buildReport([a, b], TODAY);
  assert.ok(md.includes('Other pages whose text changed'));
  assert.ok(md.includes('Other: https://other.example/'));
});

test('fetch failure: reported once when a working page breaks, state keeps the last good dates', () => {
  const ok = compareSource(src, undefined, page('<p>March 1, 2027</p>'), TODAY).state;
  const fail = compareSource(src, ok, { ok: false, error: 'HTTP 503' }, TODAY);
  assert.equal(fail.findings.newError, 'HTTP 503');
  assert.deepEqual(fail.state.dates, ['2027-03-01']);
  assert.equal(fail.state.hash, ok.hash);
  const again = compareSource(src, fail.state, { ok: false, error: 'HTTP 503' }, TODAY);
  assert.equal(again.findings.newError, null);
  const back = compareSource(src, fail.state, page('<p>March 1, 2027</p>'), TODAY);
  assert.equal(isReportable(back.findings), false);
});

test('untrusted page text cannot inject Markdown into the report', () => {
  const first = compareSource(src, undefined, page('<p>March 1, 2027</p>'), TODAY).state;
  const { findings } = compareSource(src, first, page('<p>March 1, 2027. @admin [click](https://x.example) `rm` <b>July 1, 2027</b></p>'), TODAY);
  const md = buildReport([findings], TODAY);
  const line = md.split('\n').find((l) => l.includes('New date 2027-07-01'));
  assert.ok(!line.includes('@admin') && !line.includes('](') && !line.includes('`rm`'));
});

test('fetchText: HTTP errors, short pages and thrown errors become ok:false', async () => {
  const res = (status, body) => async () => ({ ok: status === 200, status, text: async () => body });
  assert.deepEqual(await fetchText('https://x', { fetchImpl: res(404, '') }), { ok: false, error: 'HTTP 404' });
  assert.equal((await fetchText('https://x', { fetchImpl: res(200, '<p>hi</p>') })).ok, false);
  const good = await fetchText('https://x', { fetchImpl: res(200, `<p>${'word '.repeat(60)} May 1, 2027</p>`) });
  assert.equal(good.ok, true);
  const boom = await fetchText('https://x', { fetchImpl: async () => { throw new Error('ECONNRESET'); } });
  assert.deepEqual(boom, { ok: false, error: 'ECONNRESET' });
  assert.equal(sha256('a').length, 64);
});
