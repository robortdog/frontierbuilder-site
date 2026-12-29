import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fieldCards } from './home-field-tests.mjs';

const feed = JSON.parse(readFileSync('field-tests/index.json', 'utf8'));

test('numbered reports keep their own charts, article titles and links', () => {
  const ids = ['010-lookup-cost', '009-tests-passed', '008-mcp-credentials'];
  const html = fieldCards(feed.filter(e => ids.includes(e.id)).reverse());
  assert.equal(html.match(/<circle /g).length, 46);
  assert.match(html, /113,648.*10,743/);
  assert.match(html, /17 of 41 allowlist runs/);
  assert.match(html, /25\.1%.*8\.6% overall/);
  for (const id of ids) {
    const article = readFileSync(`field-tests/${id}/article.md`, 'utf8');
    assert.ok(html.includes(article.match(/^title: "(.+)"/m)[1]));
    assert.equal(html.split(`href="/field-tests/${id}/"`).length, 4);
  }
});

test('new reports use escaped feed text without a chart or cover', () => {
  const report = { id: '999-new', date: '2099-01-01', title: 'A & B', summary: '<sample>',
    key_pitfall: 'Caution', time_spent: '1 hour', real_cost: '$5' };
  const html = fieldCards([...feed, report, { ...report, id: 'quick-extra', date: '2099-01-02' }]);
  assert.equal(html.match(/<article /g).length, 3);
  const first = html.split('</article>')[0];
  assert.doesNotMatch(first, /<svg|<img|quick-extra/);
  for (const value of ['#999', 'A &amp; B', '&lt;sample&gt;', 'Caution', '1 hour', '$5']) {
    assert.ok(first.includes(value));
  }
});
