// Unit tests for parser.js. Run from the repo root:
//   node --test tools/agent-license/test/parser.test.js
// Fixtures in ./fixtures are synthetic: hand-written lines that follow the
// Claude Code / Codex log schema. They contain no real session content.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../parser.js');

const fx = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

function claudeStats() {
  const st = P.createStats({ utc: true });
  P.parseText(st, fx('claude-main.jsonl'), 'p/s1.jsonl');
  P.parseText(st, fx('claude-subagent.jsonl'), 'p/s1/subagents/agent-ag1.jsonl');
  return st;
}

test('Claude Code: counts prompts, replies, sessions and days for one year', () => {
  const s = P.summarize(claudeStats(), { year: 2026 });
  assert.equal(s.files.claude, 2);
  assert.equal(s.badLines, 1);
  assert.equal(s.sessions, 2);
  assert.equal(s.activeDays, 2);
  // prompts: u1, u4, u5, u7 (/clear), u8. Not: tool result, meta, sub-agent.
  assert.equal(s.messages.prompts, 5);
  // replies: msg_1 (two lines, one id), msg_2, msg_3, msg_5, msg_6.
  // Not: <synthetic> msg_4, sub-agent msg_8.
  assert.equal(s.messages.replies, 5);
  assert.equal(s.messages.total, 10);
  assert.equal(s.firstDay, '2026-03-02');
  assert.equal(s.lastDay, '2026-03-05');
});

test('Claude Code: usage is deduped by message id, sub-agent tokens included', () => {
  const t = P.summarize(claudeStats(), { year: 2026 }).tokens;
  assert.deepEqual(
    { input: t.input, output: t.output, cacheRead: t.cacheRead, cacheWrite: t.cacheWrite },
    { input: 19, output: 69, cacheRead: 600, cacheWrite: 30 }
  );
  assert.equal(t.reported, 718);
  // msg_5 has no usage field: 40 chars / 4
  assert.equal(t.estimated, 10);
  assert.equal(t.total, 728);
});

test('Claude Code: peak hour, longest session, tools, model', () => {
  const s = P.summarize(claudeStats(), { year: 2026 });
  assert.deepEqual(s.peakHour, { hour: 9, count: 2 });
  // s1 gaps 10+50+1140+30+40 s; the 70-minute gap is left out
  assert.deepEqual(s.longestSession, { ms: 1270000, source: 'claude' });
  assert.deepEqual(s.topTools, [
    { name: 'Shell', count: 2 }, { name: 'Grep', count: 1 }, { name: 'Read', count: 1 }
  ]);
  assert.deepEqual(s.favoriteModel, { name: 'claude-opus-x', count: 4 });
  assert.equal(s.phrases, null, 'phrases are off unless asked for');
});

test('phrases are opt-in and normalized', () => {
  const s = P.summarize(claudeStats(), { year: 2026, includePhrases: true });
  assert.deepEqual(s.phrases, [{ text: 'continue', count: 3 }]);
});

test('year filter: null means all time', () => {
  const s = P.summarize(claudeStats(), { year: null });
  assert.equal(s.sessions, 3);
  assert.equal(s.messages.total, 12);
  assert.equal(s.tokens.reported, 720);
  assert.equal(P.summarize(claudeStats(), { year: 2025 }).sessions, 1);
});

test('Codex (current format): token_usage_record deduped by response_id, injected context skipped', () => {
  const st = P.createStats({ utc: true });
  P.parseText(st, fx('codex-new.jsonl'), 'sessions/2026/04/01/rollout-a.jsonl');
  const s = P.summarize(st, { year: 2026 });
  assert.equal(s.files.codex, 1);
  assert.equal(s.sessions, 1);
  assert.equal(s.messages.prompts, 1);
  assert.equal(s.messages.replies, 1);
  assert.deepEqual(
    { input: s.tokens.input, cacheRead: s.tokens.cacheRead, output: s.tokens.output, estimated: s.tokens.estimated },
    { input: 400, cacheRead: 1800, output: 80, estimated: 0 }
  );
  assert.equal(s.tokens.total, 2280);
  assert.deepEqual(s.topTools.map((x) => x.name), ['Shell', 'apply_patch', 'web_search']);
  assert.deepEqual(s.favoriteModel, { name: 'gpt-x', count: 1 });
  assert.deepEqual(s.longestSession, { ms: 25000, source: 'codex' });
});

test('Codex (older format): event_msg messages and running token_count totals', () => {
  const st = P.createStats({ utc: true });
  P.parseText(st, fx('codex-old.jsonl'), 'sessions/2026/04/02/rollout-b.jsonl');
  const s = P.summarize(st, { year: 2026 });
  assert.equal(s.messages.prompts, 1);
  assert.equal(s.messages.replies, 1);
  // deltas of the running total; the repeated event adds nothing
  assert.equal(s.tokens.reported, 940);
  assert.equal(s.tokens.estimated, 0);
});

test('Codex without any usage fields: tokens are estimated and flagged', () => {
  const st = P.createStats({ utc: true });
  P.parseText(st, fx('codex-nousage.jsonl'), 'sessions/2026/04/03/rollout-c.jsonl');
  const s = P.summarize(st, { year: 2026 });
  assert.equal(s.tokens.reported, 0);
  assert.equal(s.tokens.estimated, 5); // (8 + 12 chars) / 4
});

test('parseBlob streams in chunks, including multi-byte characters split across chunks', async () => {
  const text = fx('claude-main.jsonl').replace('fix the failing test', '修复失败的测试 ✓') + fx('codex-new.jsonl');
  const a = P.createStats({ utc: true });
  P.parseText(a, fx('claude-main.jsonl').replace('fix the failing test', '修复失败的测试 ✓'), 'x');
  P.parseText(a, fx('codex-new.jsonl'), 'y');

  const b = P.createStats({ utc: true });
  const seen = [];
  await P.parseBlob(b, new Blob([fx('claude-main.jsonl').replace('fix the failing test', '修复失败的测试 ✓')]), 'x', (n) => seen.push(n), 7);
  await P.parseBlob(b, new Blob([fx('codex-new.jsonl')]), 'y', null, 7);

  assert.ok(text.length > 0 && seen.length > 10, 'reported progress per chunk');
  const sa = P.summarize(a, { year: null, includePhrases: true });
  const sb = P.summarize(b, { year: null, includePhrases: true });
  assert.deepEqual(sb, sa);
  assert.equal(b.badLines, 1);
  assert.ok(b.shortPrompts.some((p) => p.text === '修复失败的测试 ✓'));
});

test('a mixed folder: both sources together, unknown jsonl ignored', () => {
  const st = P.createStats({ utc: true });
  P.parseText(st, fx('claude-main.jsonl'), 'a');
  P.parseText(st, fx('codex-new.jsonl'), 'b');
  P.parseText(st, '{"display":"something","timestamp":1767225600000}\n', 'history.jsonl');
  const s = P.summarize(st, { year: 2026 });
  assert.deepEqual(s.files, { claude: 1, codex: 1, unknown: 1 });
  assert.deepEqual(s.sources, { claude: 10, codex: 2 });
  assert.equal(s.sessions, 3);
});

test('empty input gives an empty, well-formed summary', () => {
  const s = P.summarize(P.createStats(), { year: 2026 });
  assert.equal(s.sessions, 0);
  assert.equal(s.tokens.total, 0);
  assert.equal(s.peakHour, null);
  assert.equal(s.longestSession, null);
  assert.equal(s.favoriteModel, null);
  assert.deepEqual(s.topTools, []);
});

test('most-used tools: Claude Code Bash and Codex shell tools count together as Shell', () => {
  const st = P.createStats({ utc: true });
  P.parseText(st, fx('claude-main.jsonl'), 'a');        // Bash x2, Read x1
  P.parseText(st, fx('codex-new.jsonl'), 'b');          // shell x1, apply_patch, web_search
  P.parseText(st, fx('codex-nousage.jsonl'), 'c');      // shell x1
  P.parseText(st, [
    '{"timestamp":"2026-04-04T08:00:00.000Z","type":"session_meta","payload":{"id":"cx4"}}',
    '{"timestamp":"2026-04-04T08:00:01.000Z","type":"response_item","payload":{"type":"function_call","name":"shell_command","arguments":"{}","call_id":"k1"}}',
    '{"timestamp":"2026-04-04T08:00:02.000Z","type":"response_item","payload":{"type":"local_shell_call","call_id":"k2"}}',
    // a Claude-style name inside a Codex log is not merged
    '{"timestamp":"2026-04-04T08:00:03.000Z","type":"response_item","payload":{"type":"function_call","name":"Bash","arguments":"{}","call_id":"k3"}}'
  ].join('\n'), 'd');
  const s = P.summarize(st, { year: 2026 });
  const byName = Object.fromEntries(s.topTools.map((x) => [x.name, x.count]));
  assert.equal(s.topTools[0].name, 'Shell');
  assert.equal(byName.Shell, 2 + 1 + 1 + 2); // Bash x2 + shell x2 + shell_command + local_shell
  assert.equal(byName.Bash, 1, 'only Claude Code Bash is relabeled');
  assert.equal(byName.shell, undefined);
});
