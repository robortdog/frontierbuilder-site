/*
 * Agent Driver's License: log parser.
 *
 * Reads Claude Code session logs (~/.claude/projects/**\/*.jsonl) and Codex
 * session logs (~/.codex/sessions/**\/*.jsonl) and turns them into a small
 * stats object. Pure JavaScript, no dependencies, no network access.
 *
 * Everything here runs on your own machine: in the browser (main thread or a
 * Web Worker) or in Node for the unit tests. Nothing is sent anywhere.
 *
 * Usage:
 *   var stats = AgentLicenseParser.createStats();
 *   await AgentLicenseParser.parseBlob(stats, file, file.name, onBytes);
 *   var summary = AgentLicenseParser.summarize(stats, { year: 2026 });
 *
 * Definitions (also shown on the page):
 *   prompt       a message you typed. Tool results, hook output, system
 *                reminders, compaction summaries, sub-agent prompts and
 *                injected context (AGENTS.md, environment) are not prompts.
 *   message      a prompt or an assistant reply. Claude Code writes one reply
 *                over several lines with the same message id; it counts once.
 *   session      Claude Code sessionId (sub-agent files fold into their parent
 *                session), or the Codex session id from session_meta.
 *   tokens       read from the usage fields in the logs: input + output +
 *                cache read + cache write. When a reply has no usage field,
 *                its tokens are estimated as characters / 4 and reported
 *                separately as "estimated".
 *   longest      the longest session measured as active time: the gaps
 *   session      between consecutive messages are added up, but any gap over
 *                30 minutes is left out (so a session resumed next week does
 *                not count as a week).
 *   peak hour    the local hour of day in which you sent the most prompts.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgentLicenseParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var IDLE_GAP_MS = 30 * 60 * 1000;
  var CHARS_PER_TOKEN = 4;
  var PHRASE_MAX_CHARS = 60;
  var PHRASE_MAX_WORDS = 8;
  var CHUNK_BYTES = 4 * 1024 * 1024;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  /**
   * @param {{utc?: boolean}} [opts] utc: bucket hours and days in UTC instead
   *   of local time (used by the tests so results do not depend on timezone).
   */
  function createStats(opts) {
    return {
      utc: !!(opts && opts.utc),
      files: { claude: 0, codex: 0, unknown: 0 },
      lines: 0,
      badLines: 0,
      ignoredLines: 0,
      // key -> {t, role, session, source, model, usage, estChars}
      messages: new Map(),
      // key -> {t, name}
      tools: new Map(),
      // [{t, text}] short prompts only, kept in memory for the optional
      // phrases feature. Never leaves the browser.
      shortPrompts: []
    };
  }

  function newFileCtx(path) {
    return {
      path: path || '',
      source: null,
      seq: 0,
      // Codex: buffered until the file ends, then one source of truth is chosen
      codex: {
        sessionId: null,
        model: null,
        riUser: [],
        riAssistant: [],
        evUser: [],
        evAssistant: [],
        records: new Map(),
        countDeltas: [],
        lastTotal: 0,
        estChars: 0,
        lastT: null
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  function toTime(v) {
    if (v == null) return null;
    var t = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v);
    return isFinite(t) ? t : null;
  }

  function num(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }

  function dateParts(stats, t) {
    var d = new Date(t);
    if (stats.utc) {
      return { y: d.getUTCFullYear(), h: d.getUTCHours(), day: d.toISOString().slice(0, 10) };
    }
    var m = d.getMonth() + 1, dd = d.getDate();
    return {
      y: d.getFullYear(),
      h: d.getHours(),
      day: d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd
    };
  }

  function putMessage(stats, key, m) {
    var prev = stats.messages.get(key);
    if (!prev) { stats.messages.set(key, m); return; }
    // Same reply seen again (streamed over several lines, or copied into a
    // resumed session): keep the first time and session, take the largest
    // usage numbers seen.
    if (m.usage) {
      if (!prev.usage) prev.usage = m.usage;
      else {
        for (var k in m.usage) prev.usage[k] = Math.max(prev.usage[k] || 0, m.usage[k] || 0);
      }
    }
    prev.estChars = Math.max(prev.estChars || 0, m.estChars || 0);
    if (!prev.model && m.model) prev.model = m.model;
  }

  function putTool(stats, key, t, name) {
    if (!name || stats.tools.has(key)) return;
    stats.tools.set(key, { t: t, name: String(name), source: key.split(':')[0] });
  }

  // Claude Code's Bash tool and Codex's shell tools do the same job, so the
  // most-used tools list counts them together as "Shell".
  var CODEX_SHELL_TOOLS = { shell: 1, shell_command: 1, local_shell: 1, exec_command: 1 };

  function toolLabel(x) {
    if (x.source === 'claude' && x.name === 'Bash') return 'Shell';
    if (x.source === 'codex' && CODEX_SHELL_TOOLS[x.name]) return 'Shell';
    return x.name;
  }

  function keepShortPrompt(stats, t, text) {
    if (!text) return;
    var s = String(text).replace(/\s+/g, ' ').trim();
    if (!s || s.length > PHRASE_MAX_CHARS) return;
    if (s.split(' ').length > PHRASE_MAX_WORDS) return;
    stats.shortPrompts.push({ t: t, text: s });
  }

  function blocksText(content, types) {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    var out = [];
    for (var i = 0; i < content.length; i++) {
      var b = content[i];
      if (b && types.indexOf(b.type) !== -1 && typeof b.text === 'string') out.push(b.text);
    }
    return out.join('\n');
  }

  // ---------------------------------------------------------------------------
  // Claude Code
  // ---------------------------------------------------------------------------

  var CLAUDE_NOT_PROMPT = /^\s*(<local-command-|<system-reminder>|<user-prompt-submit-hook>|<bash-|<task-notification>|Caveat: |\[Request interrupted)/;

  function claudePromptText(o) {
    if (o.isSidechain || o.isMeta || o.isCompactSummary || o.isVisibleInTranscriptOnly) return null;
    if (o.toolUseResult !== undefined) return null;
    var c = o.message && o.message.content;
    if (Array.isArray(c)) {
      for (var i = 0; i < c.length; i++) if (c[i] && c[i].type === 'tool_result') return null;
    }
    var text = blocksText(c, ['text']);
    var hasImage = Array.isArray(c) && c.some(function (b) { return b && b.type === 'image'; });
    if (!text.trim() && !hasImage) return null;
    if (CLAUDE_NOT_PROMPT.test(text)) return null;
    var cmd = /<command-name>([^<]*)<\/command-name>/.exec(text);
    if (cmd) text = cmd[1].trim();
    return text;
  }

  function ingestClaude(stats, o, ctx) {
    var t = toTime(o.timestamp);
    if (t == null) { stats.ignoredLines++; return; }
    var session = 'claude:' + (o.sessionId || ctx.path);
    var m = o.message || {};

    if (o.type === 'user') {
      var text = claudePromptText(o);
      if (text == null) return;
      putMessage(stats, 'claude:u:' + (o.uuid || ctx.path + ':' + ctx.seq++), {
        t: t, role: 'user', session: session, source: 'claude', model: null, usage: null, estChars: 0
      });
      keepShortPrompt(stats, t, text);
      return;
    }

    // assistant
    var model = m.model && m.model !== '<synthetic>' ? m.model : null;
    if (m.model === '<synthetic>') return; // locally generated notices, not model replies
    var u = m.usage;
    var usage = u ? {
      input: num(u.input_tokens),
      output: num(u.output_tokens),
      cacheRead: num(u.cache_read_input_tokens),
      cacheWrite: num(u.cache_creation_input_tokens)
    } : null;
    var estChars = 0;
    var content = Array.isArray(m.content) ? m.content : [];
    for (var i = 0; i < content.length; i++) {
      var b = content[i];
      if (!b) continue;
      if (b.type === 'text' && b.text) estChars += b.text.length;
      else if (b.type === 'thinking' && b.thinking) estChars += b.thinking.length;
      else if (b.type === 'tool_use') {
        if (b.input) estChars += JSON.stringify(b.input).length;
        putTool(stats, 'claude:' + (b.id || ctx.path + ':' + ctx.seq++), t, b.name);
      }
    }
    // Sub-agent replies: their tokens and tool calls count, but they are not
    // messages in your conversation.
    putMessage(stats, 'claude:a:' + (m.id || o.uuid || ctx.path + ':' + ctx.seq++), {
      t: t, role: o.isSidechain ? 'usage' : 'assistant', session: session, source: 'claude', model: model, usage: usage, estChars: estChars
    });
  }

  // ---------------------------------------------------------------------------
  // Codex
  // ---------------------------------------------------------------------------

  var CODEX_NOT_PROMPT = /^\s*(<|# AGENTS\.md instructions)/;

  function codexTokens(u) {
    if (!u) return null;
    var input = num(u.input_tokens), cached = num(u.cached_input_tokens), output = num(u.output_tokens);
    // OpenAI convention: input_tokens already includes cached_input_tokens.
    return { input: Math.max(0, input - cached), output: output, cacheRead: cached, cacheWrite: 0 };
  }

  function ingestCodex(stats, o, ctx) {
    var x = ctx.codex;
    var t = toTime(o.timestamp);
    if (t != null) x.lastT = t; else t = x.lastT;
    // Older Codex files put the item at the top level instead of in payload.
    var p = o.payload && typeof o.payload === 'object' ? o.payload : o;
    var type = o.type;

    if (type === 'session_meta' || (o.instructions !== undefined && o.id && !o.type)) {
      x.sessionId = p.id || p.session_id || x.sessionId;
      if (p.model) x.model = p.model;
      return;
    }
    if (type === 'turn_context') {
      if (p.model) x.model = p.model;
      return;
    }
    if (t == null) { stats.ignoredLines++; return; }

    if (type === 'token_usage_record') {
      var key = p.response_id || p.turn_id + ':' + ctx.seq++;
      if (p.model) x.model = x.model || p.model;
      x.records.set(key, { t: t, model: p.model || x.model, usage: codexTokens(p.usage) });
      return;
    }

    var itemType = p.type;

    if (type === 'event_msg') {
      if (itemType === 'token_count' && p.info && p.info.total_token_usage) {
        var tot = p.info.total_token_usage;
        var total = num(tot.total_tokens) || num(tot.input_tokens) + num(tot.output_tokens);
        if (total > x.lastTotal) {
          var prev = x.lastTotalUsage || {};
          x.countDeltas.push({
            t: t,
            model: x.model,
            usage: codexTokens({
              input_tokens: num(tot.input_tokens) - num(prev.input_tokens),
              cached_input_tokens: num(tot.cached_input_tokens) - num(prev.cached_input_tokens),
              output_tokens: num(tot.output_tokens) - num(prev.output_tokens)
            })
          });
          x.lastTotal = total;
          x.lastTotalUsage = tot;
        }
      } else if (itemType === 'user_message') {
        if (typeof p.message === 'string' && !CODEX_NOT_PROMPT.test(p.message)) x.evUser.push({ t: t, text: p.message });
      } else if (itemType === 'agent_message') {
        x.evAssistant.push({ t: t, chars: (p.message || '').length });
      }
      return;
    }

    if (type === 'response_item' || p === o) {
      if (itemType === 'message') {
        var text = blocksText(p.content, ['input_text', 'output_text', 'text']);
        if (p.role === 'user') {
          if (text.trim() && !CODEX_NOT_PROMPT.test(text)) x.riUser.push({ t: t, text: text });
        } else if (p.role === 'assistant') {
          x.riAssistant.push({ t: t, chars: text.length });
          x.estChars += text.length;
        }
      } else if (itemType === 'function_call' || itemType === 'custom_tool_call') {
        putTool(stats, 'codex:' + ctx.path + ':' + (p.call_id || p.id || ctx.seq++), t, p.name);
        x.estChars += String(p.arguments || p.input || '').length;
      } else if (itemType === 'local_shell_call') {
        putTool(stats, 'codex:' + ctx.path + ':' + (p.call_id || p.id || ctx.seq++), t, 'local_shell');
      } else if (itemType === 'web_search_call') {
        putTool(stats, 'codex:' + ctx.path + ':' + (p.id || ctx.seq++), t, 'web_search');
      } else if (itemType === 'function_call_output' || itemType === 'custom_tool_call_output') {
        x.estChars += String(p.output || '').length;
      }
      return;
    }
    stats.ignoredLines++;
  }

  function finishCodexFile(stats, ctx) {
    var x = ctx.codex;
    var session = 'codex:' + (x.sessionId || ctx.path);
    var base = 'codex:' + (x.sessionId || ctx.path) + ':';
    // response_item messages are the full transcript. Older files only have
    // event_msg user_message / agent_message, so fall back to those.
    var users = x.riUser.length ? x.riUser : x.evUser;
    var assistants = x.riAssistant.length ? x.riAssistant : x.evAssistant;
    var i;
    for (i = 0; i < users.length; i++) {
      putMessage(stats, base + 'u' + i, { t: users[i].t, role: 'user', session: session, source: 'codex', model: null, usage: null, estChars: 0 });
      keepShortPrompt(stats, users[i].t, users[i].text);
    }
    // Real token usage: prefer per-response records, else deltas of the
    // running total in token_count events. Attach usage to synthetic
    // "usage" entries so they are counted once and filtered by time.
    var usageList = x.records.size ? Array.from(x.records.values()) : x.countDeltas;
    for (i = 0; i < assistants.length; i++) {
      var est = !usageList.length && i === 0 ? x.estChars : 0;
      putMessage(stats, base + 'a' + i, {
        t: assistants[i].t, role: 'assistant', session: session, source: 'codex',
        model: x.model, usage: null, estChars: est, countsTokens: !usageList.length
      });
    }
    for (i = 0; i < usageList.length; i++) {
      putMessage(stats, base + 'k' + i, {
        t: usageList[i].t, role: 'usage', session: session, source: 'codex',
        model: usageList[i].model || x.model, usage: usageList[i].usage, estChars: 0
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Line / file entry points
  // ---------------------------------------------------------------------------

  var CODEX_TYPES = { session_meta: 1, response_item: 1, event_msg: 1, turn_context: 1, token_usage_record: 1, compacted: 1, world_state: 1 };

  function detect(o) {
    if (CODEX_TYPES[o.type] || (o.payload && typeof o.payload === 'object')) return 'codex';
    if (o.sessionId !== undefined || o.message) return 'claude';
    // Old Codex format: first line {id, timestamp, instructions}, then bare items.
    if (o.instructions !== undefined || o.record_type !== undefined) return 'codex';
    return null;
  }

  function ingestLine(stats, ctx, line) {
    if (!line) return;
    var s = line.trim();
    if (!s) return;
    stats.lines++;
    var o;
    try { o = JSON.parse(s); } catch (e) { stats.badLines++; return; }
    if (!o || typeof o !== 'object') { stats.ignoredLines++; return; }
    if (!ctx.source) ctx.source = detect(o);
    if (ctx.source === 'claude') {
      if ((o.type === 'user' || o.type === 'assistant') && o.message) ingestClaude(stats, o, ctx);
      else stats.ignoredLines++;
    } else if (ctx.source === 'codex') {
      ingestCodex(stats, o, ctx);
    } else {
      stats.ignoredLines++;
    }
  }

  function finishFile(stats, ctx) {
    if (ctx.source === 'codex') finishCodexFile(stats, ctx);
    stats.files[ctx.source || 'unknown']++;
  }

  /** Parse a whole file held as a string (handy for tests and small files). */
  function parseText(stats, text, path) {
    var ctx = newFileCtx(path);
    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) ingestLine(stats, ctx, lines[i]);
    finishFile(stats, ctx);
  }

  /**
   * Stream a Blob / File line by line in 4 MB slices, so a folder of several
   * hundred MB never has to sit in memory as one string.
   * @param onBytes optional callback(bytesReadSoFarInThisFile)
   */
  async function parseBlob(stats, blob, path, onBytes, chunkBytes) {
    var CHUNK = chunkBytes || CHUNK_BYTES;
    var ctx = newFileCtx(path);
    var decoder = new TextDecoder('utf-8');
    var rest = '';
    for (var pos = 0; pos < blob.size; pos += CHUNK) {
      var buf = await blob.slice(pos, Math.min(pos + CHUNK, blob.size)).arrayBuffer();
      var chunk = rest + decoder.decode(buf, { stream: true });
      var lines = chunk.split('\n');
      rest = lines.pop();
      for (var i = 0; i < lines.length; i++) ingestLine(stats, ctx, lines[i]);
      if (onBytes) onBytes(Math.min(pos + CHUNK, blob.size));
    }
    rest += decoder.decode();
    ingestLine(stats, ctx, rest);
    finishFile(stats, ctx);
  }

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------

  function topN(map, n) {
    return Array.from(map.entries())
      .sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); })
      .slice(0, n)
      .map(function (e) { return { name: e[0], count: e[1] }; });
  }

  function normalizePhrase(s) {
    return s.toLowerCase().replace(/[\s.!?,;:~。！？，；：…]+$/u, '').trim();
  }

  /**
   * @param {{year?: number|null, includePhrases?: boolean}} [opts]
   *   year: only count activity in this calendar year (local time); null = all.
   */
  function summarize(stats, opts) {
    opts = opts || {};
    var year = opts.year == null ? null : opts.year;
    var inRange = function (t) { return year == null || dateParts(stats, t).y === year; };

    var sessions = new Map();     // session -> [times]
    var days = new Set();
    var hours = new Array(24).fill(0);
    var models = new Map();
    var sources = { claude: 0, codex: 0 };
    var prompts = 0, replies = 0;
    var tok = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, estimated: 0 };
    var first = null, last = null;

    stats.messages.forEach(function (m) {
      if (!inRange(m.t)) return;
      if (m.usage) {
        tok.input += m.usage.input; tok.output += m.usage.output;
        tok.cacheRead += m.usage.cacheRead; tok.cacheWrite += m.usage.cacheWrite;
      } else if (m.role !== 'user' && (m.source === 'claude' || m.countsTokens)) {
        tok.estimated += Math.round((m.estChars || 0) / CHARS_PER_TOKEN);
      }
      if (m.role === 'usage') return; // token bookkeeping only, not a message
      var p = dateParts(stats, m.t);
      days.add(p.day);
      if (!sessions.has(m.session)) sessions.set(m.session, []);
      sessions.get(m.session).push(m.t);
      sources[m.source]++;
      if (first == null || m.t < first) first = m.t;
      if (last == null || m.t > last) last = m.t;
      if (m.role === 'user') { prompts++; hours[p.h]++; }
      else {
        replies++;
        if (m.model) models.set(m.model, (models.get(m.model) || 0) + 1);
      }
    });

    // Longest session by active time (idle gaps over 30 min left out)
    var longest = null;
    sessions.forEach(function (times, key) {
      times.sort(function (a, b) { return a - b; });
      var active = 0;
      for (var i = 1; i < times.length; i++) {
        var gap = times[i] - times[i - 1];
        if (gap <= IDLE_GAP_MS) active += gap;
      }
      if (!longest || active > longest.ms) longest = { ms: active, source: key.split(':')[0] };
    });

    var peak = null;
    for (var h = 0; h < 24; h++) if (hours[h] && (!peak || hours[h] > peak.count)) peak = { hour: h, count: hours[h] };

    var toolCounts = new Map();
    stats.tools.forEach(function (x) {
      if (!inRange(x.t)) return;
      var label = toolLabel(x);
      toolCounts.set(label, (toolCounts.get(label) || 0) + 1);
    });

    var phrases = null;
    if (opts.includePhrases) {
      var pc = new Map();
      stats.shortPrompts.forEach(function (sp) {
        if (!inRange(sp.t)) return;
        var k = normalizePhrase(sp.text);
        if (k) pc.set(k, (pc.get(k) || 0) + 1);
      });
      phrases = topN(pc, 5).filter(function (x) { return x.count >= 2; })
        .map(function (x) { return { text: x.name, count: x.count }; });
    }

    var reported = tok.input + tok.output + tok.cacheRead + tok.cacheWrite;
    var favorite = topN(models, 1)[0] || null;

    return {
      year: year,
      files: { claude: stats.files.claude, codex: stats.files.codex, unknown: stats.files.unknown },
      lines: stats.lines,
      badLines: stats.badLines,
      sources: sources,
      sessions: sessions.size,
      activeDays: days.size,
      firstDay: first == null ? null : dateParts(stats, first).day,
      lastDay: last == null ? null : dateParts(stats, last).day,
      messages: { total: prompts + replies, prompts: prompts, replies: replies },
      tokens: {
        total: reported + tok.estimated,
        reported: reported,
        estimated: tok.estimated,
        input: tok.input,
        output: tok.output,
        cacheRead: tok.cacheRead,
        cacheWrite: tok.cacheWrite
      },
      hours: hours,
      peakHour: peak,
      longestSession: longest && longest.ms > 0 ? longest : null,
      topTools: topN(toolCounts, 5),
      favoriteModel: favorite ? { name: favorite.name, count: favorite.count } : null,
      models: topN(models, 10),
      phrases: phrases
    };
  }

  return {
    createStats: createStats,
    parseText: parseText,
    parseBlob: parseBlob,
    summarize: summarize,
    // exposed for tests / auditing
    _internal: { newFileCtx: newFileCtx, ingestLine: ingestLine, finishFile: finishFile, detect: detect, IDLE_GAP_MS: IDLE_GAP_MS }
  };
});
