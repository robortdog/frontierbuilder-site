// Generates the synthetic sample logs used by the "Try with sample data"
// button: ../sample/claude-sample.jsonl and ../sample/codex-sample.jsonl.
// Everything is made up from a seeded random generator; no real session
// content. Re-run with:  node tools/agent-license/test/make-sample.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');

let seed = 20261228;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(rand() * a.length)];
const iso = (t) => new Date(t).toISOString();

const PROMPTS = ['continue', 'run the tests', 'yes', 'fix the lint errors', 'commit this', 'continue',
  'explain this error', 'add a test for this', 'looks good, ship it', 'try again', 'yes', 'continue'];
const CLAUDE_TOOLS = ['Bash', 'Bash', 'Bash', 'Read', 'Read', 'Edit', 'Edit', 'Grep', 'Write', 'TodoWrite'];
const CODEX_TOOLS = ['shell', 'shell', 'apply_patch'];
// evening-heavy hour weights (UTC hours)
const HOURS = [0, 1, 9, 10, 11, 14, 15, 16, 20, 21, 21, 22, 22, 22, 23];

function day(n) { return Date.UTC(2026, 0, 1) + n * 86400000; }

const claude = [];
const codex = [];
let id = 0;
for (let s = 0; s < 24; s++) {
  const isCodex = s % 4 === 3;
  const start = day(Math.floor(rand() * 355)) + pick(HOURS) * 3600000 + Math.floor(rand() * 3600000);
  const turns = 3 + Math.floor(rand() * 9);
  let t = start;
  const sid = 'sample-' + s;
  const model = isCodex ? 'gpt-5-codex' : (rand() < 0.7 ? 'claude-opus-5-5' : 'claude-sonnet-5-5');
  if (isCodex) {
    codex.push({ file: sid, line: { timestamp: iso(t), type: 'session_meta', payload: { id: sid } } });
    codex.push({ file: sid, line: { timestamp: iso(t), type: 'turn_context', payload: { model } } });
  }
  for (let k = 0; k < turns; k++) {
    t += 20000 + Math.floor(rand() * 240000);
    const prompt = pick(PROMPTS);
    if (isCodex) {
      codex.push({ file: sid, line: { timestamp: iso(t), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: prompt }] } } });
      const calls = 1 + Math.floor(rand() * 3);
      for (let c = 0; c < calls; c++) {
        t += 5000;
        codex.push({ file: sid, line: { timestamp: iso(t), type: 'response_item', payload: { type: 'function_call', name: pick(CODEX_TOOLS), arguments: '{}', call_id: 'c' + (++id) } } });
      }
      t += 8000;
      codex.push({ file: sid, line: { timestamp: iso(t), type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Done.' }] } } });
      const input = 8000 + Math.floor(rand() * 40000);
      codex.push({ file: sid, line: { timestamp: iso(t), type: 'token_usage_record', payload: { response_id: 'r' + (++id), model, usage: { input_tokens: input, cached_input_tokens: Math.floor(input * 0.8), output_tokens: 300 + Math.floor(rand() * 2000) } } } });
    } else {
      claude.push({ type: 'user', uuid: 'u' + (++id), sessionId: sid, timestamp: iso(t), message: { role: 'user', content: prompt } });
      const steps = 1 + Math.floor(rand() * 4);
      for (let c = 0; c < steps; c++) {
        t += 4000 + Math.floor(rand() * 30000);
        const tu = 'tu' + (++id);
        claude.push({ type: 'assistant', uuid: 'a' + id, sessionId: sid, timestamp: iso(t), message: {
          id: 'msg_' + id, role: 'assistant', model,
          content: [{ type: 'tool_use', id: tu, name: pick(CLAUDE_TOOLS), input: {} }],
          usage: { input_tokens: 2 + Math.floor(rand() * 50), output_tokens: 80 + Math.floor(rand() * 900), cache_read_input_tokens: 20000 + Math.floor(rand() * 120000), cache_creation_input_tokens: Math.floor(rand() * 4000) }
        } });
      }
    }
  }
}

const out = path.join(__dirname, '..', 'sample');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'claude-sample.jsonl'), claude.map((o) => JSON.stringify(o)).join('\n') + '\n');
// Codex writes one rollout file per session; the sample does the same.
const bySession = new Map();
codex.forEach((r) => { if (!bySession.has(r.file)) bySession.set(r.file, []); bySession.get(r.file).push(r.line); });
const names = [];
bySession.forEach((lines, sid) => {
  const name = 'codex-' + sid + '.jsonl';
  names.push(name);
  fs.writeFileSync(path.join(out, name), lines.map((o) => JSON.stringify(o)).join('\n') + '\n');
});
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(['claude-sample.jsonl'].concat(names), null, 1) + '\n');
console.log('wrote', 1 + names.length, 'sample files to', out);
