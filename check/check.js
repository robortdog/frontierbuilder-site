// /check/: look up one MCP server in Frontier Builder's daily scan.
// The input is cleaned in the browser first (credentials, query string and fragment removed) and only that
// cleaned name or URL is sent, as one read-only check_mcp_server call to our public MCP endpoint
// (https://mcp.frontierbuilder.ai/mcp, stateless, no auth, CORS open). Nothing else is sent, nothing is stored here.
(function (root) {
  'use strict';

  var MAX_LEN = 300;

  /**
   * Returns { value, removed[], error }. `value` is the only thing the page ever sends.
   * URLs: keep scheme, host, port and path; drop user:password@, ?query and #fragment.
   * Names: drop anything from the first ? or # on, collapse whitespace, cap the length.
   */
  function sanitizeServerInput(raw) {
    var s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    var removed = [];
    if (!s) return { value: '', removed: removed, error: 'empty' };
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
      var u;
      try { u = new URL(s); } catch (e) { return { value: '', removed: removed, error: 'bad-url' }; }
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return { value: '', removed: removed, error: 'scheme' };
      if (u.username || u.password) removed.push('credentials');
      if (u.search) removed.push('query string');
      if (u.hash) removed.push('fragment');
      var out = u.protocol + '//' + u.host + u.pathname;
      if (out.length > MAX_LEN) return { value: '', removed: removed, error: 'too-long' };
      return { value: out, removed: removed, error: null };
    }
    // No scheme: a name, a registry name (io.github.owner/repo) or a bare host/path. Kept as typed, minus
    // "user:pw@" in front of the host part and anything from the first ? or # on.
    var cut = s.search(/[?#]/);
    if (cut !== -1) { removed.push(s.charAt(cut) === '#' ? 'fragment' : 'query string'); s = s.slice(0, cut).trim(); }
    var cred = /^[^\/\s@]+@(?=[^\/\s@]+)/.exec(s);
    if (cred) { s = s.slice(cred[0].length); removed.unshift('credentials'); }
    s = s.replace(/\s+/g, ' ');
    if (!s) return { value: '', removed: removed, error: 'empty' };
    if (s.length > MAX_LEN) return { value: '', removed: removed, error: 'too-long' };
    return { value: s, removed: removed, error: null };
  }

  if (typeof module === 'object' && module.exports) module.exports = { sanitizeServerInput: sanitizeServerInput };
  if (typeof document === 'undefined') return;

  // Other pages (home): a form[data-check-redirect] opens /check/?q=<cleaned value>. Its input has no name, so
  // without JavaScript nothing typed is sent. On the home page the same box also takes a pasted MCP config
  // (starts with { or a comment): check/config/config.js checks it right there (form[data-config-ready]);
  // without that script the visitor is sent to /check/config/ and nothing of the config leaves the page.
  document.querySelectorAll('form[data-check-redirect]').forEach(function (f) {
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var inp = f.querySelector('input, textarea');
      if (/^\s*(\{|\/\/|\/\*)/.test(inp && inp.value)) {
        if (!f.hasAttribute('data-config-ready')) location.href = '/check/config/';
        return;
      }
      var c = sanitizeServerInput(inp && inp.value);
      location.href = '/check/' + (c.error ? '' : '?q=' + encodeURIComponent(c.value));
    });
  });
  if (!document.getElementById('check-form')) return;

  var ENDPOINT = 'https://mcp.frontierbuilder.ai/mcp';
  var SOURCE_LINE = 'Source: Frontier Builder daily scan of the official MCP Registry';
  var AUTH_TEXT = { none: 'None (answered without credentials)', api_key: 'API key', oauth: 'OAuth', unknown: 'Unknown' };
  var STATUS_TEXT = {
    ok: 'tools/list answered',
    auth_required: 'credentials required',
    payment_required: 'payment required (HTTP 402 with a payment offer)',
    unreachable: 'unreachable (DNS, timeout or connection error)',
    error: 'error (HTTP or protocol error)'
  };
  var ERRORS = {
    empty: 'Type an MCP server name, registry name or remote URL.',
    'bad-url': 'That does not parse as a URL. Try the server name instead.',
    scheme: 'Only http(s) URLs can be checked. Remote MCP servers use https.',
    'too-long': 'That is longer than 300 characters. Paste only the server URL or name.'
  };

  var form = document.getElementById('check-form');
  var input = document.getElementById('check-input');
  var status = document.getElementById('check-status');
  var out = document.getElementById('check-out');
  var button = form.querySelector('button[type="submit"]');
  // Preview and local copies count as test traffic in the MCP server's call counter.
  var isTest = location.hostname !== 'frontierbuilder.ai';
  var seq = 0;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var code = function (t) { return el('code', { text: t }); };
  function codeList(names, max) {
    max = max || 25;
    var f = document.createDocumentFragment();
    names.slice(0, max).forEach(function (n, i) { if (i) f.appendChild(document.createTextNode(', ')); f.appendChild(code(n)); });
    if (names.length > max) f.appendChild(document.createTextNode(', +' + (names.length - max) + ' more'));
    return f;
  }
  var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };

  function setBusy(b) {
    button.disabled = b;
    out.setAttribute('aria-busy', b ? 'true' : 'false');
  }

  async function callCheck(value) {
    var headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
    if (isTest) headers['x-fb-test'] = '1';
    var res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: headers,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_mcp_server', arguments: { server: value } } })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var text = await res.text();
    var msg = null;
    if (/^\s*\{/.test(text)) msg = JSON.parse(text);
    else text.split(/\r?\n/).forEach(function (line) { if (line.indexOf('data:') === 0) { var m = JSON.parse(line.slice(5)); if (m && m.id === 1) msg = m; } });
    var sc = msg && msg.result && msg.result.structuredContent;
    if (!sc) throw new Error((msg && msg.error && msg.error.message) || 'no structured result');
    return sc;
  }

  // Server pages exist for part of the tracked servers; check before linking so we never link a 404.
  async function pagePath(pageUrl) {
    if (!pageUrl) return null;
    var p;
    try { p = new URL(pageUrl); } catch (e) { return null; }
    if (p.origin !== 'https://frontierbuilder.ai' || !/^\/mcp\/servers\/[a-z0-9-]+\/$/.test(p.pathname)) return null;
    try {
      var r = await fetch(p.pathname, { method: 'HEAD', credentials: 'omit' });
      return r.ok ? p.pathname : null;
    } catch (e) { return null; }
  }

  function row(label, value) {
    return el('tr', null, [el('th', { scope: 'row', text: label }), el('td', null, [value])]);
  }

  function recentNode(s) {
    var r = s.recent_changes;
    if (!r) return document.createTextNode(s.tracking === 'once' ? 'Not available (scanned once, not re-scanned daily)' : 'Not available yet (fewer than two successful scans)');
    var f = document.createDocumentFragment();
    f.appendChild(document.createTextNode(r.from + ' → ' + r.to + ': '));
    if (!r.added.length && !r.removed.length && !r.version_changed) {
      f.appendChild(document.createTextNode('no tools added or removed, server version unchanged'));
      return f;
    }
    var parts = [];
    if (r.added.length) parts.push([plural(r.added.length, 'tool') + ' added: ', codeList(r.added)]);
    if (r.removed.length) parts.push([plural(r.removed.length, 'tool') + ' removed: ', codeList(r.removed)]);
    if (r.version_changed) parts.push(['server version changed: ', code(r.version_from || 'none'), ' → ', code(r.version_to || 'none')]);
    parts.forEach(function (p, i) {
      if (i) f.appendChild(document.createTextNode('; '));
      p.forEach(function (x) { f.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    });
    return f;
  }

  function sourceNode(sc) {
    return el('p', { class: 'check-source' }, [
      SOURCE_LINE + ' (' + (sc.data_date || 'latest') + '). ',
      el('a', { href: '/mcp/servers/#method', text: 'Method' }),
      '. Facts only, no scores.'
    ]);
  }

  function renderFound(sc, page) {
    var s = sc.server;
    var hasTools = s.tool_count !== null && s.tool_count !== undefined;
    var rows = [
      row('Tracked', document.createTextNode(s.tracking === 'daily' ? 'Yes, re-scanned daily' : 'Yes, scanned once (2026-12-19), not re-scanned daily')),
      row('Registry name', code(s.registry_id || s.name)),
      row('URL', code(s.url)),
      row('Last scan', document.createTextNode(s.last_scanned + ', result: ' + (STATUS_TEXT[s.last_status] || s.last_status))),
      row('Auth seen', document.createTextNode((AUTH_TEXT[s.auth_seen] || s.auth_seen) + (s.auth_evidence ? ' (' + s.auth_evidence + ')' : ''))),
      row('Tool count', document.createTextNode(hasTools ? String(s.tool_count) + (s.last_ok && s.last_ok !== s.last_scanned ? ' (as of ' + s.last_ok + ')' : '') : 'Not seen: tools/list never answered our scanner'))
    ];
    if (hasTools) {
      var w = el('span');
      w.appendChild(document.createTextNode(s.write_tools.length ? s.write_tools.length + ': ' : '0'));
      if (s.write_tools.length) w.appendChild(codeList(s.write_tools));
      if (s.destructive_tools && s.destructive_tools.length) {
        w.appendChild(document.createTextNode('. Delete/destructive-type among them: '));
        w.appendChild(codeList(s.destructive_tools));
      }
      rows.push(row('Write/delete-type tools', w));
    }
    rows.push(row('Recent tool changes', recentNode(s)));
    if (s.unstable) rows.push(row('Note', document.createTextNode('The tool list differed between two back-to-back calls in the latest scan.')));

    var title = el('h2', { id: 'check-result-h', tabindex: '-1' }, [s.name]);
    var conf = sc.match_confidence !== null && sc.match_confidence < 1
      ? el('p', { class: 'check-note' }, ['Closest match for ', code(sc.query), '. If this is not the server you meant, try its exact registry name or URL.'])
      : null;
    var link = page
      ? el('p', null, [el('a', { class: 'btn btn-primary btn-sm', href: page, text: 'Full server page →' })])
      : el('p', { class: 'check-note', text: 'This server has no page of its own on the site yet; the facts above are the full record from our scan.' });
    var others = (sc.other_matches || []).length
      ? el('p', { class: 'check-note' }, ['Other possible matches: ', codeList(sc.other_matches.map(function (m) { return m.name || m.registry_id || m.url || String(m); }), 5)])
      : null;
    return el('section', { class: 'check-result', 'aria-labelledby': 'check-result-h' }, [
      title, conf,
      el('div', { class: 'md-scroll' }, [el('table', null, [el('tbody', null, rows)])]),
      link, others, sourceNode(sc)
    ]);
  }

  function renderNotFound(sc) {
    var total = sc.servers_tracked ? Number(sc.servers_tracked).toLocaleString('en-US') : 'the';
    return el('section', { class: 'check-result', 'aria-labelledby': 'check-result-h' }, [
      el('h2', { id: 'check-result-h', tabindex: '-1', text: 'Not tracked: no data either way' }),
      el('p', null, ['We found no server matching ', code(sc.query), ' among the ' + total + ' servers in our latest scan. That says nothing good or bad about it: we simply have no facts on it.']),
      el('ul', null, [
        el('li', null, ['Try the exact URL of the remote endpoint (for example ', code('https://mcp.example.com/mcp'), ') or its MCP Registry name (', code('io.github.owner/repo'), ').']),
        el('li', null, ['We scan remote servers listed in the ', el('a', { href: 'https://registry.modelcontextprotocol.io', text: 'official MCP Registry' }), '. Local (stdio) packages are not scanned.']),
        el('li', null, ['Want it tracked? ', el('a', { href: 'https://github.com/robortdog/frontierbuilder-mcp/issues', text: 'Open an issue' }), ' or email ', el('a', { href: 'mailto:hi@frontierbuilder.ai', text: 'hi@frontierbuilder.ai' }), '.'])
      ]),
      sourceNode(sc)
    ]);
  }

  async function run(rawValue, fromUrl, source) {
    var clean = sanitizeServerInput(rawValue);
    var my = ++seq;
    out.replaceChildren();
    if (clean.error) {
      status.textContent = ERRORS[clean.error] || ERRORS.empty;
      return;
    }
    input.value = clean.value;
    // Usage count (beacon.js): only the fixed source label, never the value.
    if (root.FBBeacon) root.FBBeacon.send('check_search', source);
    // Shareable link with the cleaned value only (a pasted token never stays in the address bar).
    try { history.replaceState(null, '', '/check/?q=' + encodeURIComponent(clean.value)); } catch (e) { /* file:// or sandboxed */ }
    var sent = clean.removed.length ? ' Removed before sending: ' + clean.removed.join(', ') + '.' : '';
    status.textContent = 'Checking ' + clean.value + '…' + sent;
    setBusy(true);
    try {
      var sc = await callCheck(clean.value);
      var page = sc.found && sc.server ? await pagePath(sc.server.page_url) : null;
      if (my !== seq) return;
      out.replaceChildren(sc.found && sc.server ? renderFound(sc, page) : renderNotFound(sc));
      status.textContent = 'Sent only: ' + clean.value + '.' + sent;
      if (!fromUrl) { var h = document.getElementById('check-result-h'); if (h) h.focus(); }
    } catch (e) {
      if (my !== seq) return;
      status.textContent = 'Could not reach our MCP endpoint (' + (e && e.message ? e.message : 'network error') + '). Try again, or browse the server list at /mcp/servers/.';
      if (window.console && console.warn) console.warn('[check] lookup failed:', e && e.message);
    } finally {
      if (my === seq) setBusy(false);
    }
  }

  form.addEventListener('submit', function (ev) { ev.preventDefault(); run(input.value, false, 'form'); });
  document.querySelectorAll('[data-check-example]').forEach(function (b) {
    b.addEventListener('click', function () { input.value = b.getAttribute('data-check-example'); run(input.value, false, 'example'); });
  });
  var q = new URLSearchParams(location.search).get('q');
  if (q) run(q, true, 'link');
  else try { if (location.search) history.replaceState(null, '', '/check/'); } catch (e) { /* ignore */ }
})(this);
