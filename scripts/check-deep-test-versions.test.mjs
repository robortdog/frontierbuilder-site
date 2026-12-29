// node --test scripts/check-deep-test-versions.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRows, compareVersions, latestVersion, nextFile, readDeepTests, registryUrl, versionLine } from './check-deep-test-versions.mjs';

const t = (id, version, extra = {}) => ({ id, url: `https://frontierbuilder.ai/deep-tests/${id}/`, package: `pkg-${id}`, registry: 'npm', tested_version: version, ...extra });

test('compareVersions', () => {
  assert.equal(compareVersions('1.18.0', '1.17.0'), 1);
  assert.equal(compareVersions('1.17.0', '1.17.0'), 0);
  assert.equal(compareVersions('0.0.9', '0.0.88'), -1);
  assert.equal(compareVersions('0.0.89', '0.0.88'), 1);
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('2.0.0-alpha.1', '2.0.0'), -1);
  assert.equal(compareVersions('2.0.0', '2.0.0-rc.1'), 1);
  assert.equal(compareVersions('2026.12.25', '2026.1.5'), 1);
  assert.equal(compareVersions('1.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.post1', '1.0'), 1);
  assert.equal(compareVersions('1.0rc1', '1.0'), -1);
  assert.equal(compareVersions('v1.2.3', '1.2.3'), 0);
});

test('registryUrl: npm scoped names and PyPI', () => {
  assert.equal(registryUrl('npm', '@playwright/mcp'), 'https://registry.npmjs.org/@playwright%2Fmcp/latest');
  assert.equal(registryUrl('npm', 'chrome-devtools-mcp'), 'https://registry.npmjs.org/chrome-devtools-mcp/latest');
  assert.equal(registryUrl('pypi', 'mcp-server-fetch'), 'https://pypi.org/pypi/mcp-server-fetch/json');
});

test('latestVersion reads npm .version and PyPI .info.version, retries, stops on 404', async () => {
  const calls = [];
  const fake = (answers) => async (url) => {
    calls.push(url);
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return { ok: a.status === 200, status: a.status, json: async () => a.body };
  };
  assert.equal(await latestVersion('npm', 'x', fake([{ status: 200, body: { version: '1.2.3' } }])), '1.2.3');
  assert.equal(await latestVersion('pypi', 'y', fake([{ status: 200, body: { info: { version: '2026.12.25' } } }])), '2026.12.25');
  calls.length = 0;
  assert.equal(await latestVersion('npm', 'x', fake([new Error('reset'), { status: 503 }, { status: 200, body: { version: '9.0.0' } }])), '9.0.0');
  assert.equal(calls.length, 3);
  calls.length = 0;
  await assert.rejects(latestVersion('npm', 'gone', fake([{ status: 404 }, { status: 200, body: { version: '1' } }])), /HTTP 404/);
  assert.equal(calls.length, 1);
  await assert.rejects(latestVersion('npm', 'x', fake([{ status: 200, body: {} }, { status: 200, body: {} }, { status: 200, body: {} }])), /no version/);
});

test('buildRows: newer release -> pending with today as newer_since, queued oldest first', () => {
  const tests = [t('001-a', '1.0.0'), t('002-b', '2.0.0'), t('003-c', '3.0.0')];
  const previous = {
    tests: [{ ...t('003-c', '3.0.0'), latest_version: '3.1.0', newer_since: '2026-12-20', retest_pending: true }],
  };
  const latest = new Map([['001-a', '1.0.0'], ['002-b', '2.1.0'], ['003-c', '3.2.0']]);
  const { rows, retest_queue, warnings } = buildRows(tests, latest, previous, '2026-12-30');
  assert.deepEqual(warnings, []);
  assert.deepEqual(rows.map((r) => [r.id, r.latest_version, r.newer_since, r.retest_pending]), [
    ['001-a', '1.0.0', null, false],
    ['002-b', '2.1.0', '2026-12-30', true],
    // registry moved on again: newer_since stays the first day it fell behind
    ['003-c', '3.2.0', '2026-12-20', true],
  ]);
  assert.deepEqual(retest_queue.map((q) => q.id), ['003-c', '002-b']);
  assert.deepEqual(Object.keys(retest_queue[0]), ['id', 'package', 'registry', 'tested_version', 'latest_version', 'newer_since', 'url']);
});

test('buildRows: re-test done (tested version bumped) clears the pending state', () => {
  const previous = { tests: [{ ...t('003-c', '1.17.0'), latest_version: '1.18.0', newer_since: '2026-12-20', retest_pending: true }] };
  const { rows, retest_queue } = buildRows([t('003-c', '1.18.0')], new Map([['003-c', '1.18.0']]), previous, '2026-12-31');
  assert.equal(rows[0].retest_pending, false);
  assert.equal(rows[0].newer_since, null);
  assert.deepEqual(retest_queue, []);
});

test('buildRows: re-tested on 1.18.0 but 1.19.0 is out -> new newer_since', () => {
  const previous = { tests: [{ ...t('003-c', '1.17.0'), latest_version: '1.19.0', newer_since: '2026-12-20', retest_pending: true }] };
  const { rows } = buildRows([t('003-c', '1.18.0')], new Map([['003-c', '1.19.0']]), previous, '2026-12-31');
  assert.equal(rows[0].newer_since, '2026-12-31');
});

test('buildRows: registry latest older than the tested version is not pending', () => {
  const { rows } = buildRows([t('001-a', '2.0.0')], new Map([['001-a', '1.9.0']]), null, '2026-12-30');
  assert.equal(rows[0].retest_pending, false);
  assert.equal(rows[0].latest_version, '1.9.0');
});

test('buildRows: failed lookup keeps the previous row and warns; no previous -> latest null', () => {
  const previous = { tests: [{ ...t('002-b', '2.0.0'), latest_version: '2.1.0', newer_since: '2026-12-20', retest_pending: true }] };
  const latest = new Map([['001-a', new Error('HTTP 503')], ['002-b', new Error('HTTP 503')]]);
  const { rows, retest_queue, warnings } = buildRows([t('001-a', '1.0.0'), t('002-b', '2.0.0')], latest, previous, '2026-12-30');
  assert.equal(warnings.length, 2);
  assert.deepEqual(rows.map((r) => [r.latest_version, r.newer_since, r.retest_pending]), [[null, null, false], ['2.1.0', '2026-12-20', true]]);
  assert.deepEqual(retest_queue.map((q) => q.id), ['002-b']);
});

test('nextFile: "updated" moves only when the content changes', () => {
  const { rows, retest_queue } = buildRows([t('001-a', '1.0.0')], new Map([['001-a', '1.0.0']]), null, '2026-12-29');
  const first = nextFile(null, rows, retest_queue, '2026-12-29');
  assert.equal(first.updated, '2026-12-29');
  const same = buildRows([t('001-a', '1.0.0')], new Map([['001-a', '1.0.0']]), first, '2026-12-30');
  assert.equal(nextFile(first, same.rows, same.retest_queue, '2026-12-30').updated, '2026-12-29');
  const newer = buildRows([t('001-a', '1.0.0')], new Map([['001-a', '1.1.0']]), first, '2026-12-30');
  assert.equal(nextFile(first, newer.rows, newer.retest_queue, '2026-12-30').updated, '2026-12-30');
});

test('versionLine', () => {
  assert.equal(
    versionLine({ tested_version: '1.17.0', latest_version: '1.18.0', registry: 'npm', newer_since: '2026-12-30', retest_pending: true }),
    'tested 1.17.0, latest 1.18.0 on npm (since 2026-12-30), re-test pending',
  );
  assert.equal(versionLine({ tested_version: '0.0.88', latest_version: '0.0.88', registry: 'npm', retest_pending: false }), 'tested 0.0.88, still the latest on npm (checked daily)');
  assert.equal(versionLine({ tested_version: '2.6.0' }), 'tested 2.6.0');
  assert.equal(versionLine(null), '');
});

test('readDeepTests: every site deep test names a package and version on npm or PyPI', () => {
  const tests = readDeepTests();
  assert.ok(tests.length >= 3);
  for (const d of tests) {
    assert.ok(d.package && d.tested_version, d.id);
    assert.ok(['npm', 'pypi'].includes(d.registry), d.id);
  }
});
